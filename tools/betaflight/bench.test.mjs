// Run separately: node --test tools/betaflight/bench.test.mjs (requires bf:setup).
// Only disposable data. Never load a pilot's actual EEPROM into the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { init } from '../../src/workshop/data.js';
import { factory } from '../../src/workshop/net.js';
import { packFlightBuild, validateFlightBuild } from '../../src/workshop/contract.js';
import { attach } from './bridge.mjs';
import { assertInstalled } from './paths.mjs';
import { Engine } from './engine.mjs';
import { withSitl } from './sitl-client.mjs';
import { inspectBenchFrame } from './msp.mjs';

const origin = 'https://app.betaflight.com';
function frame(cmd, payload = []) {
  const v2 = cmd > 254;
  const body = v2 ? [0,cmd&255,cmd>>8,payload.length,0,...payload] : [payload.length,cmd,...payload];
  let crc = 0;
  for (const byte of body) {
    crc ^= byte;
    if (v2) for (let i=0; i<8; i++) crc = ((crc<<1) ^ (crc & 128 ? 213 : 0)) & 255;
  }
  return Buffer.from([36,v2?88:77,60,...body,crc]);
}

test('Bench only accepts a complete allowed MSP frame, including a safe disconnect', () => {
  const inspect = bytes => inspectBenchFrame(bytes,{hd:true});
  for (const cmd of [35,37,43,45,65,188,200,208,214,222,230,245,0x3003,0x3010]) {
    assert.ok(inspect(frame(cmd,[1,2,3]))?.rejected, 'Expected rejection of '+cmd);
  }
  assert.ok(inspect(frame(68,[1])).rejected);
  assert.ok(inspect(frame(85,[255,1,0,0,0,0,0,0,0,0])).rejected);
  assert.equal(inspect(Buffer.from('#')),null);
  assert.equal(inspect(Buffer.concat([frame(2),frame(214)])),null);
  const bad = frame(2); bad[5]++;
  assert.equal(inspect(bad),null);
  assert.deepEqual(inspect(frame(99,[0,1])).data,frame(99,[1,0]));
  assert.ok(inspect(frame(0x3007,[3,1,65])).dirty);
  assert.ok(inspect(frame(0x3006,[2])).data);
});

async function client(url, source) {
  const ws = new WebSocket(url,'binary',{origin:source});
  const queue = [];
  ws.on('message',(data,binary) => queue.push(binary ? data : JSON.parse(data)));
  await once(ws,'open',{signal:AbortSignal.timeout(4000)});
  async function next(type, ms = 75000) {
    const start = Date.now();
    while (!queue.length && ws.readyState < 2 && Date.now()-start < ms) await sleep(5);
    const msg = queue.shift();
    assert.equal(msg?.type,type,msg?.message || 'Expected '+type+', got '+msg?.type);
    return msg;
  }
  async function request(cmd,payload,reject = false) {
    ws.send(frame(cmd,payload));
    const reply = await next(undefined,5000);
    const v2 = cmd > 254;
    assert.ok(reply?.length,'MSP timeout '+cmd);
    assert.equal(reply[2],reject ? 33 : 62,'MSP command '+cmd);
    assert.equal(v2 ? reply.readUInt16LE(4) : reply[4],cmd);
    return reply.subarray(v2 ? 8 : reply[3] === 255 ? 7 : 5,-1);
  }
  return { ws, next, request, send:op => ws.send(JSON.stringify(typeof op==='string' ? {op} : op)) };
}

async function setup(t) {
  const installed = assertInstalled(), home = await mkdtemp(join(tmpdir(),'quadro-bench-'));
  const keys = ['QUADRO_BF_HOME','QUADRO_BF_RUNTIME'];
  const values = keys.map(k=>process.env[k]);
  process.env.QUADRO_BF_HOME = home;
  process.env.QUADRO_BF_RUNTIME = installed.runtime;
  const http = createServer();
  attach({httpServer:http,middlewares:{use:handler => http.on('request',handler)}});
  http.listen(0,'127.0.0.1');
  await once(http,'listening');
  t.after(async () => {
    http.emit('close');
    http.close();
    keys.forEach((k,i) => { if (values[i] === undefined) delete process.env[k]; else process.env[k] = values[i]; });
    await rm(home,{recursive:true,force:true,maxRetries:3});
  });
  const site = 'http://127.0.0.1:'+http.address().port;
  const url = site.replace('http:','ws:')+'/__quadro_bf/';
  const status = async () => (await fetch(site+'/__quadro_bf/status')).json();
  return {site,url,status,paths:assertInstalled()};
}

function example() {
  const b = {...init('pyro'),layout:{fcYaw:0}};
  b.harness = factory(b);
  return {b,slot:'pyro'};
}

test('Real PRO board → Betaflight App MSP → reboot → flight → rollback', {timeout:180000}, async t => {
  const {site,url,status,paths} = await setup(t);
  const snap = process.env.QUADRO_BENCH_SNAPSHOT ?
    JSON.parse(await readFile(process.env.QUADRO_BENCH_SNAPSHOT,'utf8')) : example();
  const id = 'pyro', workshop = packFlightBuild(snap.b,'h8-'+snap.slot.slice(-60));
  if (snap.setup) workshop.hangar = snap.setup;
  const build = validateFlightBuild(id,workshop);
  assert.equal((await status()).benchProtocol,1);
  await assert.rejects(client(url+'bench','https://invalid.example'));
  const bench = await client(url+'bench',site);
  bench.send({op:'start',id,workshop});
  await assert.rejects(client(url+'flight',site));
  const ready = await bench.next('ready');
  assert.equal(ready.firmware,'2026.6.2');
  assert.deepEqual(ready.profiles,{pid:1,rates:1,osd:1});
  assert.equal((await status()).benchUrl,ready.url);
  await assert.rejects(client(ready.url,site));
  const app = await client(ready.url,origin);
  await assert.rejects(client(ready.url,origin));
  const req = app.request;
  assert.equal((await req(2)).toString(),'BTFL');
  await bench.next('connected');
  for (const cmd of [1,3,5,4,101,160]) await req(cmd);
  await req(0x3006,[2]);
  await req(99,[1,0]);
  await req(246,[0,0,0,0,0,0]);
  await req(214,Buffer.alloc(16,255),true);
  await bench.next('blocked');
  const pid = Buffer.from(await req(112)), rates = Buffer.from(await req(111)), filters = Buffer.from(await req(92));
  const roll = pid[0];
  pid[0]++; rates[1]++; filters.writeUInt16LE(filters.readUInt16LE(3)+1,3);
  await req(202,Buffer.concat([pid,Buffer.alloc(15)])); // Betaflight App 2026.12
  await bench.next('dirty');
  await req(204,rates);
  await req(93,filters);
  await req(250);
  await req(99,[0,0]);
  app.ws.close();
  await bench.next('disconnected');
  bench.send('verify');
  const verified = await bench.next('verified');
  assert.deepEqual(verified.changes.map(c=>c.name),['Roll P','Roll Expo','Yaw LPF']);
  assert.equal(verified.changes[0].before,roll);
  assert.equal(verified.changes[0].after,roll+1);
  assert.equal((await status()).benchUrl,null);
  await assert.rejects(client(ready.url,origin));
  const world = {spawn:[0,0,0,0], groundOffset:0,grid:null,boxes:[[10,1,1,1,1,1,0]]};
  async function flight(full) {
    const engine = new Engine(paths);
    try {
      await engine.connect();
      const boot = full ? await engine.loadWorkshop({id,build},world,false) : await engine.load(id,world,false);
      assert.deepEqual(boot.state.motorCmd,[0,0,0,0]);
      return await withSitl(boot.port,seconds=>engine.call('run',{seconds}),async request =>
        [await request(112),await request(111),await request(92)]);
    } finally { await engine.close(); }
  }
  assert.deepEqual(await flight(true),[pid,rates,filters]);
  assert.equal((await flight(false))[0][0],roll);
  // Keep the original open for rollback. Simulate a fresh board with a
  // changed battery/video seed after the bench has released its MSP port.
  const next = example().b;
  next.p[8] = build.capacityMah===550 ? 1 : 0;
  next.p[5] = next.p[6] = Number(build.hd);
  next.harness = factory(next);
  const updated = packFlightBuild(next,build.buildKey);
  const nextBuild = validateFlightBuild(id,updated);
  assert.notEqual(build.hd,nextBuild.hd);
  const {BenchController}=await import('./bench-controller.mjs');
  const moved = new BenchController(paths,{id,build:nextBuild});
  try {
    const initial=await moved.start();
    assert.ok(initial.transfer.changed.includes('PID'));
    const res=await moved.transfer();
    assert.equal(res.values.find(item=>item.name==='Roll P').value,roll+1);
    assert.equal(res.video,nextBuild.hd?'HD':'PAL');
    assert.equal(res.values.find(item=>item.name==='Yaw LPF').value,filters.readUInt16LE(3)+' Гц');
  } finally {await moved.close();}
  bench.send('restore');
  const restored = await bench.next('restored');
  assert.equal(restored.values.find(item=>item.name==='Roll P').value,roll);
  bench.send('close');
  await bench.next('closed');
  assert.equal((await flight(true))[0][0],roll);
  assert.equal((await status()).busy,false);
  assert.equal((await readdir(paths.data)).some(key=>key.startsWith('.bench-')),false);

  // The actual profile must remain untouched when leaving before Verify.
  const second = await client(url+'bench',site);
  second.send({op:'start',id,workshop});
  const pending = await client((await second.next('ready')).url,origin);
  await pending.request(2);
  await pending.request(202,pid);
  await pending.request(250);
  await second.next('connected');
  await second.next('dirty');
  second.send('close');
  await second.next('closed');
  assert.equal((await flight(true))[0][0],roll);
});
