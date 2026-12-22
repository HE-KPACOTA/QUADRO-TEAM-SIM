// Exercise the packaged files with an isolated EEPROM and no remote requests.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { target } from './worker.mjs';

async function flight(out, origin) {
  const Ws = createRequire(join(out,'tools/betaflight/bridge.mjs'))('ws');
  const ws = new Ws(origin.replace('http:', 'ws:') + '/__quadro_bf/flight', { origin });
  let timer, deadline;
  const control = {
    type:'control', gen:1, roll:0, pitch:0, yaw:0, throttle:0, arm:false, angle:true, paused:false,
  };
  const send = obj => { if (ws.readyState === Ws.OPEN) ws.send(JSON.stringify(obj)); };
  try {
    await new Promise((ok,fail) => {
      let initial, armedAt;
      deadline = setTimeout(() => fail(Error('Timeout waiting for Betaflight flight')), 145000);
      ws.on('error',fail);
      ws.on('close', () => fail(Error('Unexpected SITL disconnect')));
      ws.on('open', () => send({
        type:'load', gen:1, drone:'type-r',
        world:{spawn:[0,0,0,0], groundOffset:0, grid:null, boxes:[[10,1,1,1,1,1,0]]},
      }));
      ws.on('message', raw => {
        try {
          const {type,value} = JSON.parse(raw.toString());
          if (type === 'failure' || type === 'armRejected') throw Error('SITL ' + type + ': ' + value);
          if (type === 'ready') {
            assert.equal(value.hz,8000);
            assert.equal(value.workshopProtocol,'quadro-workshop/2');
            initial = value.state;
            assert.deepEqual(initial.motorCmd,[0,0,0,0]);
            assert(initial.radio?.linkUp && initial.radio.lqPct > 0);
            send(control);
            timer = setInterval(() => send(control),20);
          } else if (type === 'state' && initial && value.running) {
            if (value.timeS - initial.timeS > .35) {
              control.arm = true;
              control.armId = 1;
            }
            if (control.arm && value.motorCmd.length === 4 && value.motorCmd.every(m => m > .001)) {
              armedAt ??= value.timeS;
              if (value.timeS - armedAt > .4) control.throttle = .72;
              if (initial.positionNedM.z - value.positionNedM.z > .1 && value.velocityNedMps.z < 0) {
                send({...control,arm:false,throttle:0});
                ok();
              }
            }
          }
        } catch (error) { fail(error); }
      });
    });
  } finally {
    clearInterval(timer);
    clearTimeout(deadline);
    ws.close();
  }
}

async function main() {
  const out = resolve(process.argv[2]);
  const {origin} = target(process.argv[3] || 'http://127.0.0.1:5187/');
  const tmp = await mkdtemp(join(tmpdir(),'QUADRO проверка '));
  const env = {...process.env, QUADRO_BF_HOME:tmp};
  for (const key of ['QUADRO_CLIENT_DIST','QUADRO_BF_RUNTIME','QUADRO_BF_DEBUG','NODE_PATH']) delete env[key];
  const worker = fork(join(out,'desktop-runtime/worker.mjs'),[origin+'/'], {
    env, cwd:out, stdio:['ignore','inherit','inherit','ipc'], windowsHide:true, execArgv:[],
  });
  const done = once(worker,'exit');
  try {
    const [hello] = await Promise.race([
      once(worker,'message',{signal:AbortSignal.timeout(30000)}),
      done.then(() => { throw Error('Worker exited before startup'); }),
    ]);
    assert.deepEqual(hello,{type:'ready'});
    for (const path of ['/','/map-editor/index.html','/quadro-hangar-v8.html']) {
      const response = await fetch(origin+path);
      assert.equal(response.status,200);
      assert.match(await response.text(),/<html/i);
    }
    const marker = await fetch(origin+'/__quadro_pilot/bridge');
    assert.equal((await marker.json()).service,'quadro-social-proxy');
    const status = await fetch(origin+'/__quadro_bf/status');
    assert.equal((await status.json()).ready,true);
    const font = await fetch(origin+'/__quadro_bf/font.png');
    assert.equal(font.status,200);
    assert.equal(font.headers.get('content-type'),'image/png');
    await font.arrayBuffer();
    await flight(out,origin);
  } finally {
    if (worker.connected) worker.send('stop', () => {});
    const kill = setTimeout(() => worker.kill('SIGKILL'),15000);
    try {
      const [code] = await done;
      if (code !== 0) throw Error('Desktop worker did not stop cleanly (' + code + ')');
    } finally {
      clearTimeout(kill);
      await rm(tmp,{recursive:true,force:true,maxRetries:4});
    }
  }
  console.log('QUADRO desktop · UI, editor, Hangar PRO, proxy, WS, SITL, takeoff and shutdown ✓');
}

if (!process.argv[2] || process.argv.length > 4) throw Error('node desktop-runtime/smoke.mjs <ABS_DIR> [URL]');
await main();
