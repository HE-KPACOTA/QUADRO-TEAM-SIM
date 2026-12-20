import { readFile } from 'node:fs/promises';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { createConnection } from 'node:net';
import { WebSocketServer } from 'ws';
import { Engine } from './engine.mjs';
import { workshopProtocol } from '../../src/betaflight/workshopProfile.js';
import { workshopLoad } from './workshop-load.mjs';
import { ArmWindow } from './arm-window.mjs';
import { controls, local, neutral } from './contract.mjs';
import { openConfigurator } from './msp.mjs';
import { assertInstalled } from './paths.mjs';

const base = '/__quadro_bf/';
const limit = 8 * 1024 * 1024;

// Temporary diagnostics, off unless QUADRO_BF_DEBUG is set.
const dbgFile = process.env.QUADRO_BF_DEBUG_FILE || '/tmp/quadro-dbg-sitl.log';
function dbg(obj) {
  if (!process.env.QUADRO_BF_DEBUG) return;
  try { appendFileSync(dbgFile, JSON.stringify({ wall:Date.now(), ...obj }) + '\n'); } catch {}
}

export function flightSockets() {
  return new WebSocketServer({noServer:true, maxPayload:limit, perMessageDeflate:false});
}

// Only a single, local same-origin pilot. No shell, path, arbitrary gRPC,
// arbitrary port, file upload or development hook in the application API.
export function attach(server) {
  const http = server.httpServer;
  if (!http) return;
  const wss = flightSockets();
  let owner = null;
  server.middlewares.use((req,res,next) => {
    if (!req.url?.startsWith(base)) return next();
    const reply = (code,type,bytes) => {
      res.writeHead(code, {'Content-Type':type, 'Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'});
      res.end(bytes);
    };
    if (req.method !== 'GET' || !local(req)) return reply(403,'text/plain','Local only');
    try {
      const paths = assertInstalled();
      if (req.url === base+'status') return reply(200,'application/json',JSON.stringify({
        ready:true, busy:!!owner,
        workshopProtocol:typeof Engine.prototype.loadWorkshop === 'function' ? workshopProtocol : null,
      }));
      if (req.url === base+'font.png') {
        readFile(join(paths.ofs,'godot/ui/osd_font.png')).then(bytes => reply(200,'image/png',bytes),
          () => reply(404,'text/plain','Missing font'));
        return;
      }
    } catch { return reply(503,'application/json','{"ready":false}'); }
    reply(404,'text/plain','Not found');
  });
  const upgrade = (req,socket,head) => {
    if (req.url !== base+'flight') return;
    if (!local(req,true) || owner) return socket.destroy();
    let paths;
    try { paths = assertInstalled(); } catch { return socket.destroy(); }
    wss.handleUpgrade(req,socket,head, ws => {
      owner = ws;
      serve(ws,paths).catch(e => console.error('[SITL]',e)).finally(() => { owner = null; });
    });
  };
  http.on('upgrade',upgrade);
  const close = () => {
    http.off('upgrade',upgrade);
    owner?.terminate();
    wss.close();
  };
  http.once('close',close);
  // A WS may otherwise keep the preview server alive on shutdown.
  server.watcher?.once('close', () => owner?.terminate());
}

// Temporary: poll the FC's MSP for rcData and arming flags during a debug run.
let activeMspW = null;
function stopMspW() {
  if (activeMspW) activeMspW.stop = true;
  activeMspW = null;
}
function startMspW(gen, port) {
  stopMspW();
  const w = { stop:false };
  activeMspW = w;
  (async () => {
    const sleepMs = ms => new Promise(r => setTimeout(r, ms));
    while (!w.stop) {
      let tcp;
      try {
        tcp = createConnection({ host:'127.0.0.1', port });
        await new Promise((res, rej) => {
          const t = setTimeout(() => rej(new Error('connect timeout')), 3000);
          tcp.once('connect', () => { clearTimeout(t); res(); });
          tcp.once('error', rej);
        });
        tcp.setNoDelay(true);
      } catch (e) { dbg({k:'mspConnectFail', gen, err:String(e.message)}); await sleepMs(1000); continue; }
      let buf = Buffer.alloc(0), dead = false;
      tcp.on('data', c => { if (!dead) buf = Buffer.concat([buf, c]); });
      tcp.on('error', () => { dead = true; });
      const nextFrame = async () => {
        for (let i = 0; i < 40 && !dead; i++) {
          while (buf.length >= 6) {
            if (!(buf[0] === 0x24 && buf[1] === 0x4d && (buf[2] === 0x3e || buf[2] === 0x7e || buf[2] === 0x21))) {
              buf = buf.subarray(1); continue;
            }
            const size = buf[3] + 6;
            if (buf.length < size) break;
            const f = buf.subarray(0, size);
            buf = buf.subarray(size);
            return f;
          }
          await sleepMs(50);
        }
        return null;
      };
      const request = async cmd => {
        const body = Buffer.from([0, cmd]);
        tcp.write(Buffer.concat([Buffer.from('$M<'), body, Buffer.from([body[0] ^ body[1]])]));
        const f = await nextFrame();
        if (!f) throw new Error('timeout ' + cmd);
        if (f[4] !== cmd) throw new Error('bad reply ' + cmd);
        return f.subarray(5, f.length - 1);
      };
      while (!w.stop && !dead) {
        try {
          const rc = await request(105);
          const st = await request(101);
          const rcv = [];
          for (let i = 0; i < 8 && i * 2 + 2 <= rc.length; i++) rcv.push(rc.readUInt16LE(i * 2));
          const byteCount = st.length > 15 ? st[15] : 0;
          const afOff = 16 + byteCount + 1;
          dbg({k:'msp', gen, rc:rcv,
            af: st.length >= afOff + 4 ? st.readUInt32LE(afOff) : -1,
            mode: st.length >= 10 ? st.readUInt32LE(6) : -1});
        } catch {}
        await sleepMs(500);
      }
      dead = true;
      tcp.destroy();
      if (!w.stop) await sleepMs(500);
    }
  })();
}

// The HTTP host chooses the policy. No option in a client packet can enable MSP.
export async function serve(ws,paths,{hosted=false}={}) {
  const engine = new Engine(paths);
  const armWindow = new ArmWindow();
  let gen = 0, ready = false, paused = true, loss = false, idle = 0;
  let closed = false, lastInput = Date.now(), msp, port, motors = false, requireLow = true;
  let lastCtl = 0, lastStateLog = 0;
  const connected = Date.now();
  let phaseSince = connected, frameWindow = connected, frames = 0, loadWindow = connected, loads = 0, queued = 0;
  let pending = Promise.resolve();
  let resolveClosed;
  const finished = new Promise(resolve => { resolveClosed = resolve; });
  function send(type,value) {
    if (hosted && ws.bufferedAmount > 1024*1024) return ws.terminate();
    if (!closed && ws.readyState === 1) ws.send(JSON.stringify({gen,type,value}));
  }
  function stop(error) {
    if (closed) return;
    if (error) {
      if (hosted) {
        // Native errors may carry filesystem paths, port numbers or input data.
        send('failure','SITL session ended');
      } else {
        console.error('[QUADRO/SITL]',error.message,engine.lastLog || '');
        send('failure', String(error.details || error.message).slice(0,320));
      }
    }
    closed = true;
    stopMspW();
    ws.close();
    resolveClosed();
  }
  function enqueue(fn) {
    if (hosted && queued >= 32) return stop(new Error('Too many queued requests'));
    queued++;
    pending = pending.then(() => {
      queued--;
      return closed ? null : fn();
    }).catch(stop);
  }
  function radio(off) {
    if (loss === off) return;
    loss = off;
    dbg({k:'radio', gen, off});
    armWindow.reset();
    requireLow = true;
    if (!off) engine.sticks(neutral());
    enqueue(() => off ? engine.call('injectFault',{radioLinkLoss:{}}) : engine.call('clearFaults'));
  }
  function receive(type,value) {
    if (!ready || closed) return;
    if (type === 'state') {
      motors = value.motorCmd.some(n => n > .001);
      if (Date.now() - lastStateLog > 1000) {
        lastStateLog = Date.now();
        dbg({k:'st', gen, timeS:+value.timeS.toFixed(3), run:!!value.running, paused, loss,
          mot:value.motorCmd.map(n => Math.round(n * 1000)),
          link:value.radio?.linkUp, lq:Math.round(value.radio?.lqPct ?? 0)});
      }
      // Enforce the original 1.2 s window before browser backpressure can
      // delay delivery. The independent 1.5 s input watchdog remains active.
      if (!paused && !loss && !msp && !requireLow && value.running) {
        const denied = armWindow.observe(value.timeS, motors);
        if (denied !== null) {
          requireLow = true;
          engine.sticks(neutral());
          send('armRejected', denied);
          dbg({k:'armRejected', gen, id:denied, timeS:+value.timeS.toFixed(3)});
        }
      }
      // Damage snapshots are sparse and cumulative. Retain the newest
      // one if this sample is skipped due to backpressure.
      if (value.hangar) pendingDamage = value.hangar;
      if (ws.bufferedAmount > 128*1024 || (paused && !value.running)) return;
      if (pendingDamage) { value.hangar = pendingDamage; pendingDamage = null; }
    }
    if (type === 'event' && value.kind === 2) {
      requireLow = true;
      armWindow.reset();
      engine.sticks(neutral());
    }
    send(type,value);
  }
  // Active frames already prove liveness. A big load or a blocked WebGL
  // renderer must not be mistaken for a disconnected pilot during reset.
  let seen = Date.now(), geometry, activeBuild, pendingDamage;
  ws.on('pong', () => { seen = Date.now(); });
  const heartbeat = setInterval(() => {
    if (!ready || (!msp && !paused) || ws.readyState !== 1) return;
    if (Date.now() - seen > 90000) return ws.terminate();
    if (Date.now() - seen > 10000) ws.ping();
  }, 15000);
  const check = setInterval(() => {
    if (hosted) {
      const now = Date.now();
      // The game sends paused stick samples too. Those must not renew a lease.
      if (now-connected > 30*60000 || (!gen && now-connected > 30000) ||
          (!ready && now-phaseSince > 150000) || (ready && paused && now-phaseSince > 120000)) {
        return stop(new Error('Session expired'));
      }
    }
    if (!gen && Date.now()-lastInput > 120000) return stop(new Error('Map upload timeout'));
    if (!ready || msp || paused) return;
    if (Date.now()-lastInput > 1500 && !loss) {
      dbg({k:'watchdogLost', gen, idle:Date.now()-lastInput});
      radio(true);
      send('lost',true);
    }
    if (Date.now()-lastInput > 30000) stop(new Error('Pilot input timeout'));
  },250);
  ws.on('error', stop);
  ws.on('close', code => {
    if (!closed && code === 1006) console.warn('[QUADRO/SITL] Pilot socket disconnected');
    stop();
  });
  ws.on('message', (raw,binary) => {
    if (closed) return;
    try {
      if (binary) throw new Error('Expected JSON');
      seen = Date.now();
      if (hosted) {
        if (seen-frameWindow >= 1000) { frameWindow = seen; frames = 0; }
        // Only the first map may contain a full mesh. Subsequent loads reuse it.
        if (++frames > 600 || (gen && raw.length > 128*1024)) throw new Error('Flight input limit');
      }
      const p = JSON.parse(raw.toString());
      if (hosted && p.type !== 'load' && (p.type !== 'control' || !gen || raw.length > 1024)) {
        throw new Error('Unsupported flight request');
      }
      if (p.type === 'load') {
        if (hosted) {
          if (seen-loadWindow >= 60000) { loadWindow = seen; loads = 0; }
          if (++loads > 12) throw new Error('Too many resets');
          phaseSince = seen;
        }
        if (p.gen !== gen+1 || (gen && !ready)) throw new Error('Invalid load');
        gen = p.gen; // Route any rejection back to the generation that requested it.
        stopMspW();
        // A bad assembly cannot launch the native process or send a stick
        // sample. Validate again on every reset before scheduling any load.
        if (engine.hangar?.grounded) {
          send('grounded',engine.damage.snapshot(true));
          throw new Error('Вылет закрыт. Вернитесь в ангар для ремонта.');
        }
        pendingDamage = null;
        activeBuild = workshopLoad(p, activeBuild);
        const selected = activeBuild;
        if (gen === 1) geometry = { boxes:p.world.boxes, grid:p.world.grid };
        const world = { ...geometry, spawn:p.world.spawn, groundOffset:p.world.groundOffset };
        ready = false;
        paused = requireLow = true;
        loss = motors = false;
        armWindow.reset();
        msp?.close();
        msp = null;
        enqueue(async () => {
          const loadT0 = Date.now();
          dbg({k:'loadStart', gen});
          if (!engine.client) await engine.connect();
          if (closed) return;
          const boot = selected.build
            ? await engine.loadWorkshop(selected, world)
            : await engine.load(selected.id, world, true);
          if (closed) return;
          port = boot.port;
          engine.listen(receive,stop);
          seen = lastInput = phaseSince = Date.now();
          ready = true;
          dbg({k:'loadDone', gen, ms:Date.now()-loadT0, port:boot.port});
          lastStateLog = 0;
          if (!hosted && process.env.QUADRO_BF_DEBUG) startMspW(gen, boot.port);
          const info = hosted ? {state:boot.state, hz:boot.hz, profile:boot.profile} : boot;
          send('ready',{...info, bridgeConfirmsArm:true, workshopProtocol});
        });
        return;
      }
      if (!ready || p.gen !== gen || raw.length > 1024) return;
      if (p.type === 'control') {
        const sample = controls(p);
        lastInput = Date.now();
        const ctlNow = Date.now();
        dbg({k:'ctl', gen, gap:lastCtl ? ctlNow-lastCtl : -1, th:+(p.throttle ?? 0).toFixed(4),
          arm:p.arm, aid:p.armId, ang:p.angle, loss:p.loss, buf:ws.bufferedAmount, req:requireLow,
          act:loss ? 'skip' : (requireLow ? 'neutral' : 'sample'),
          drain:!!(engine.pilot && !engine.pilot.destroyed && engine.pilot.writableNeedDrain)});
        lastCtl = ctlNow;
        if (msp) return;
        radio(p.loss === true);
        if (!loss) {
          const high = sample.aux[0] > 0;
          // A damaged craft can still be controlled in the air. Once
          // disarmed it must not start another flight on this socket.
          if (engine.hangar?.grounded && (!motors || !high)) requireLow = true;
          else if (!high) requireLow = false;
          if (!requireLow) armWindow.control(high, p.armId);
          else if (high && Number.isSafeInteger(p.armId)) send('armRejected',p.armId);
          engine.sticks(requireLow ? neutral() : sample);
        }
        if (paused !== !!p.paused) {
          paused = !!p.paused;
          phaseSince = seen;
          const op = paused ? 'pause' : 'start';
          const sequence = gen;
          enqueue(async () => {
            await engine.call(op);
            if (op !== 'pause' || !paused || !ready || sequence !== gen || closed) return;
            // Pilot frames can be queued when Escape arrives. End the stream at the
            // actual stopped clock, even when the last 120 Hz sample preceded it.
            const final = await engine.call('getState');
            if (engine.damage) {
              final.hangar = engine.damage.snapshot(true);
              pendingDamage = null;
            }
            if (paused && ready && sequence === gen && !final.running) send('state', final);
          });
        }
      } else if (!hosted && p.type === 'config' && !idle) {
        idle = 1;
        enqueue(async () => {
          if (p.open && !msp && !motors && !loss && !paused) {
            engine.sticks(neutral());
            requireLow = true;
            armWindow.reset();
            msp = await openConfigurator(port);
          } else if (!p.open && msp) {
            // Configuration is disarmed. Hand the clock back to the next
            // real stick sample, even if the compositor is late after MSP.
            await engine.call('pause');
            paused = requireLow = true;
            msp.close();
            msp = null;
            lastInput = Date.now();
          }
          idle = 0;
          send('config',msp ? {url:msp.url, tcp:'tcp://127.0.0.1:'+port} : null);
        });
      }
    } catch (e) { stop(e); }
  });
  await finished;
  clearInterval(check);
  clearInterval(heartbeat);
  engine.cancel();
  await pending;
  msp?.close();
  await engine.close();
}
