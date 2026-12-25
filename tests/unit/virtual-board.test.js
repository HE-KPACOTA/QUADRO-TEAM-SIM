import { test } from 'node:test';
import assert from 'node:assert/strict';
import { models, stats, init } from '../../src/workshop/data.js';
import { factory } from '../../src/workshop/net.js';
import { key, createState } from '../../src/hangar/energy/model.js';
import { defaults, driveKey } from '../../src/hangar/driveConfig.js';
import { runBoard, faults } from '../../src/hangar/virtual/index.js';
import { capture, crsf, decodeResponse, dshot, dump, kiss, pulses, receiveCrsf, response,
  TelemetryPort, uartNs, displayPacket, Display, analogSpan, readSpan, queryAnalog } from '../../src/hangar/virtual/wire.js';

function context(id='void', setup=()=>{}, alter=()=>{}) {
  const b = init(id);
  setup(b);
  b.harness = factory(b);
  alter(b.harness.lines);
  return {s:{b}, craft:id, A:{stats:stats(b),b}, mode:'sample'};
}
const actual = (ctx, fault, options={}) => runBoard(ctx,{fault,...options}).metrics;

test('Virtual Board · protocol vectors and corruption, independent DShot command and reply', () => {
  const frame = crsf(0,0);
  assert.equal(dump(frame),'C8 18 16 E0 03 1F 30 C0 07 0C 60 00 03 18 E0 03 1F F8 C0 07 3E F0 81 0F 7C AF');
  assert.equal(receiveCrsf(frame).ch[4],192);
  assert.equal(receiveCrsf(crsf(-.5,1)).roll,-.5);
  frame[3] ^= 1;
  assert.equal(receiveCrsf(frame),null);
  assert.equal(uartNs(26,420000),619048);
  assert.equal(dshot(.5),0x8304);
  assert.equal(dshot(.5,true),0x8315);
  assert.equal(capture(pulses(0x8315)).request,true);
  assert.equal(capture(pulses(0x8314)),null);
  assert.equal(capture(pulses(dshot(0))).u,0);
  assert.equal(response(714),0x116cca);
  assert.deepEqual(decodeResponse(0x116cca,7),{bits:0x9daaf,rpm:12000});
  for (let i=0;i<20;i++) assert.equal(decodeResponse(response(714,1<<i),7),null);
  assert.equal(decodeResponse(response(0),7).rpm,0);
});

function permutations(xs) {
  if (!xs.length) return [[]];
  return xs.flatMap(x=>permutations(xs.filter(v=>v!==x)).map(rest=>[x,...rest]));
}
test('Virtual Board · all 24 KISS orders and invalid, late, unsolicited, colliding replies', () => {
  const packet = amps=>kiss({temp:25,volts:24.6,amps,usedMah:10,erpm:85000});
  assert.equal(dump(packet(2)),'19 09 9C 00 C8 00 0A 03 52 37');
  const duration = uartNs(10,115200);
  assert.equal(duration,868056);
  const vectors = permutations([2,4,6,8]);
  assert.equal(vectors.length,24);
  for (const amps of vectors) {
    const port = new TelemetryPort();
    for (let i=0;i<4;i++) {
      const now = i*2000000;
      assert.ok(port.request(i,now));
      assert.ok(!port.request((i+1)%4,now+1));
      assert.equal(port.receive(packet(amps[i]),now+duration).amps,amps[i]);
    }
    assert.equal(port.total(),20);
    assert.deepEqual(port.channels.map(r=>r.amps),amps);
  }
  const port = new TelemetryPort();
  assert.equal(port.receive(packet(2),duration),null);
  port.request(1,0);
  assert.equal(port.receive(packet(8),duration-1),null);
  port.request(2,2000000);
  assert.equal(port.receive(packet(4),4000000),null);
  port.request(3,5000000);
  const bad = packet(6);
  bad[3] ^= 1;
  assert.equal(port.receive(bad,5000000+duration),null);
  port.request(0,8000000);
  assert.equal(port.receive([...packet(6),...packet(8)],8000000+duration),null);
  assert.equal(port.total(),null);
});

test('Virtual Board · nine nodes, fifteen links, stable trace, read-only snapshot for every preset', () => {
  for (const id of Object.keys(models)) {
    const ctx = context(id), saved = structuredClone(ctx);
    const r = runBoard(ctx);
    assert.equal(r.nodes.length,9);
    assert.equal(r.links.length,15);
    assert.equal(r.nodes.every(n=>n.status==='ok'),true,id);
    assert.ok(r.metrics.volts>0 && r.metrics.rpm.every(x=>x>0));
    assert.ok(r.metrics.amps>r.metrics.escAmps);
    assert.ok(r.metrics.reportedAmps>0 && r.metrics.requests===4);
    assert.ok(r.events.every((e,k)=>!k || r.events[k-1].us<=e.us));
    assert.deepEqual(r.events.filter(e=>e.label.startsWith('KISS')).map(e=>e.ch),[1,2,3,4]);
    assert.deepEqual(ctx,saved);
  }
  const ctx = context();
  assert.deepEqual(runBoard(ctx),runBoard(ctx));
  const e = runBoard(ctx).events;
  assert.equal(e.find(x=>x.label.startsWith('CRSF')).us,2619.048);
  const out = e.find(x=>x.label.startsWith('DShot'));
  assert.equal(out.widthNs.length,16);
  assert.equal(out.us,2803.334);
  assert.equal(runBoard(ctx).metrics.videoMs,24.666667);
  assert.equal(actual(ctx,'none',{throttle:0}).thrustN,0);
  assert.throws(()=>runBoard(ctx,{fault:'missing'}));
  assert.throws(()=>runBoard(ctx,{throttle:NaN}));
});

test('Virtual Board · loss of a command, response, KISS sample, blade and IMU are distinct', () => {
  const ctx = context();
  const result = Object.fromEntries(faults.map(f=>[f.id,actual(ctx,f.id)]));
  const {none,dshot_m3:d,gcr_m3:g,kiss_m3:k,blade_m3:blade,rc_crc:rc,imu_miso:imu} = result;
  assert.equal(d.rpm[2],0);
  assert.equal(d.measuredRpm[2],null);
  assert.ok(d.rpm[0]>0);
  assert.deepEqual(g.rpm,none.rpm);
  assert.deepEqual(g.kissAmps,none.kissAmps);
  assert.equal(g.measuredRpm[2],null);
  assert.equal(g.measuredRpm[3],none.measuredRpm[3]);
  assert.deepEqual(k.measuredRpm,none.measuredRpm);
  assert.equal(k.kissAmps[2],null);
  assert.equal(k.reportedAmps,null);
  assert.equal(k.kissAmps[3],none.kissAmps[3]);
  assert.ok(blade.thrustN<none.thrustN && blade.rpm[2]>none.rpm[2]);
  assert.notEqual(blade.gyro,0);
  assert.equal(imu.readings,0);
  assert.equal(imu.shots,0);
  assert.equal(rc.shots,0);
  assert.ok(rc.readings>0);
  assert.equal(rc.videoMs,none.videoMs);
  assert.equal(result.camera.videoMs,null);
  assert.equal(result.power_vtx.videoMs,null);
  assert.equal(result.osd_crc.videoMs,none.videoMs);
  assert.equal(result.osd_crc.osd,'');
  assert.equal(none.osd,'VOID');
  assert.ok(result.power_vtx.amps<none.amps);
});

test('Virtual Board · live workshop wiring, physical phases, ADC and digital/analog video', () => {
  const faulty = k => context('void', undefined, lines=>{lines[k].target='';});
  assert.equal(actual(faulty('stack.m3')).measuredRpm[2],null);
  assert.equal(actual(faulty('m3.a')).measuredRpm[2],0);
  assert.equal(actual(faulty('rx.rx')).shots,actual(context()).shots);
  assert.equal(actual(faulty('rx.tx')).shots,0);
  const open = runBoard(faulty('bat.plus'));
  assert.equal(open.metrics.volts,null);
  assert.deepEqual(open.contact,{group:'bat',id:'plus'});
  const bare = runBoard(context('void',b=>{b.p[3]=-1;}));
  assert.equal(bare.nodes[0].status,'error');
  assert.equal(bare.metrics.shots,0);
  const mismatch = runBoard(context('void',b=>{b.p[5]=1;}));
  assert.equal(mismatch.metrics.videoMs,null);
  assert.ok(mismatch.issues.length);
  const analog = context('vader',b=>{b.p[5]=b.p[6]=1;});
  const q = runBoard(analog);
  assert.equal(q.hd,false);
  assert.equal(q.metrics.osd,'VADER');
  assert.equal(q.metrics.videoMs,28);
  assert.ok(q.events.some(e=>e.label==='SmartAudio' && e.hex==='AA 55 03 00 9F'));
  assert.ok(!q.events.some(e=>e.label.startsWith('MSP')));
  assert.equal(actual(analog,'osd_crc').osd,'');
  assert.equal(actual(context(),'none',{spectrum:{active:false}}).videoMs,null);
  assert.equal(actual(faulty('vtx.rx')).osd,'');
});

test('Virtual Board · MSP requires DRAW, analog glyphs and Tramp use separate encodings', () => {
  const d = new Display();
  const word = displayPacket([3,2,5,0,86,79,73,68]);
  assert.equal(dump(word),'24 4D 3E 08 B6 03 02 05 00 56 4F 49 44 AE');
  assert.ok(d.receive(word));
  assert.equal(d.front,'');
  d.receive(displayPacket([4]));
  assert.equal(d.front,'VOID');
  d.receive(displayPacket([2]));
  word[6] ^= 1;
  assert.equal(d.receive(word),false);
  d.receive(displayPacket([4]));
  assert.equal(d.front,'');
  assert.equal(readSpan(analogSpan('PAL')),'PAL');
  assert.equal(dump(queryAnalog(true).packet),'0F 76 00 00 00 00 00 00 00 00 00 00 00 00 76 00');
});

test('Virtual Board · current pack, D35, Drive Lab and changed components. No writes or fallback on missing pack', () => {
  const ctx = context();
  ctx.mode = 'mine';
  const db = createState();
  const drive = {version:4,settings:defaults(),enabled:false};
  const store = {getItem:k=>k===key ? JSON.stringify(db) :
    k===driveKey('void','h8-void') ? JSON.stringify(drive) : null};
  const read = ()=>runBoard(ctx,{store});
  const before = structuredClone(db);
  const clean = read();
  assert.deepEqual(before,db);
  const serial = db.mount.void;
  assert.ok(clean.nodes[4].detail.includes(serial));
  ctx.s.energyD35ByPack={active:serial,stored:{}};
  ctx.s.p={bat:{defects:[{id:'D35'}]}};
  assert.ok(read().metrics.volts<clean.metrics.volts);
  db.mount.void='QT-104';
  assert.equal(read().nodes[4].status,'ok');
  db.mount.void = serial;
  assert.equal(read().nodes[4].status,'warn');
  drive.enabled=true;
  const powered = read();
  assert.match(powered.nodes[1].detail,/Drive Lab/);
  assert.notEqual(powered.metrics.thrustN,clean.metrics.thrustN);
  drive.settings.motors[2].timing=11;
  assert.notEqual(read().metrics.rpm[2],powered.metrics.rpm[2]);
  db.mount.void=null;
  assert.equal(read().metrics.volts,null);
  const fast = context('void',b=>{b.p[1]=1;});
  assert.ok(actual(fast).rpm[0]>actual(context()).rpm[0]);
  const turn = actual(context(),'none',{roll:80});
  assert.ok(turn.rpm[2]>turn.rpm[0] && turn.gyro>0);
});
