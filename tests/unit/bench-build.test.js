import { test } from 'node:test';
import assert from 'node:assert/strict';
import { init, models, stats } from '../../src/workshop/data.js';
import { factory, solderWire } from '../../src/workshop/net.js';
import { validateFlightBuild } from '../../src/workshop/contract.js';
import { inspectBench, transfer } from '../../src/hangar/benchBuild.js';
import { workshopStem } from '../../tools/betaflight/profiles.mjs';

function craft(id='pyro', video=0, battery=0) {
  const b = init(id);
  b.layout = {fcYaw:0};
  b.p[5] = b.p[6] = video;
  b.p[8] = battery;
  b.harness = factory(b);
  return b;
}

function passport(hd) {
  const drives = ['motor','prop','esc'].flatMap(k=>[1,2,3,4].map(i=>k+i));
  const parts = ['bat','frame','fc','wire','cam','lens','vtx','rx','imu',...drives];
  return {
    enabled:true, v:8, seed:42, hd, guard:false, age:0, blades:3, pitch:2, propMass:1,
    optics:{id:'qa',angles:[115,80,138],shape:0,hfov:115,tilt:20,strength:50,edge:0,fall:0,video:0},
    rc:100, vtx:25, lossR:true, lossV:true, protection:[1,1,1,1], issues:[],
    wear:Object.fromEntries(parts.map(k=>[k,{secs:0,hits:0,stress:0,rev:0}])),
    rotors:Array.from({length:4},()=>({thrust:1,torque:1,shake:0,
      geometry:Array.from({length:3},()=>({extent:100,bend:0,twist:0,hinge:0,drift:0,crack:0}))}))
  };
}

function inspect(b, slot, overrides={}) {
  const data = stats(b);
  const ctx = {mode:'mine',craft:slot,A:{stats:data},s:{b},storage:true,activeVideo:true,...overrides};
  const session = {
    status:()=>({ok:data.ok}),
    snapshot:()=>({b,slot,setup:passport(data.o.vtx.hd)})
  };
  return inspectBench(ctx, session);
}

test('Ангар PRO · память стенда совпадает с полётом для 6 моделей, 2 видеосистем и 3 АКБ',()=>{
  let combinations = 0;
  for (const id of Object.keys(models)) {
    const slot = 'qa-'+id;
    const keys = new Set();
    for (const video of [0,1]) for (const battery of [0,1,2]) {
      const b = craft(id,video,battery);
      const full = inspect(b,slot);
      const dispatch = {slot,setup:passport(stats(b).o.vtx.hd)};
      const live = transfer(b,dispatch);
      assert.equal(full.partial,false);
      assert.deepEqual(full.request,{op:'start', id, workshop:live.workshop});
      assert.equal(live.buildKey, 'h8-'+slot);
      const stem = workshopStem(id,live);
      keys.add(stem);

      // Remove props and camera. Keep the actual VTX and battery as seed inputs.
      b.p[2] = b.p[5] = -1;
      b.harness = factory(b);
      const original = structuredClone(b);
      const draft = inspect(b,slot);
      assert.equal(draft.partial,true);
      assert.equal(Object.hasOwn(draft.request.workshop,'hangar'),false);
      const reference = validateFlightBuild(id,draft.request.workshop);
      assert.equal(workshopStem(id,reference),stem);
      assert.deepEqual(b,original);
      assert.throws(()=>transfer(b,dispatch));
      combinations++;
    }
    assert.equal(keys.size,6,id+' should isolate video and battery configurations');
  }
  assert.equal(combinations,36);
});

test('Ангар PRO · выделяется именно блокирующая площадка, исправление не требует замены платы',()=>{
  const b = craft();
  solderWire(b,'rx','tx',{target:''});
  solderWire(b,'stack','v',{quality:'bridge'});
  assert.equal(stats(b).circuit.issues[0].group,'rx');
  const short = inspect(b,'board');
  assert.equal(short.fault,'solder');
  assert.deepEqual(short.contact,{group:'stack',id:'v'});
  assert.equal(short.request,undefined);
  solderWire(b,'stack','v',{quality:'good'});
  assert.deepEqual(inspect(b,'board').contact,{group:'rx',id:'tx'});
  b.harness = factory(b);
  assert.equal(inspect(b,'board').partial,false);
});

test('Ангар PRO · стенд без АКБ, блокировка неисправной платы и строгий паспорт полёта',()=>{
  const empty = init('pyro',true);
  empty.layout = {fcYaw:0};
  empty.harness = factory(empty);
  assert.equal(inspect(empty,'blank').fault,'missing');
  empty.p[3] = 0;
  empty.harness = factory(empty);
  assert.equal(inspect(empty,'blank').partial,true);
  assert.equal(inspect(empty,'blank',{mode:'sample'}).fault,'sample');
  assert.equal(inspect(empty,'blank',{fcFailed:true}).fault,'diagnostics');
  assert.equal(inspect(empty,'blank',{storage:false}).fault,'diagnostics');
  const b = craft();
  assert.throws(()=>transfer(b,{slot:'blank'}));
  assert.throws(()=>transfer(b,{slot:'blank',setup:passport(!stats(b).o.vtx.hd)}));
  const memory = slot => workshopStem(b.id,validateFlightBuild(b.id,inspect(b,slot).request.workshop));
  const before = memory('first');
  solderWire(b,'stack','v',{color:'#ffc814'});
  assert.equal(memory('first'),before);
  assert.notEqual(memory('copy'),before);
});
