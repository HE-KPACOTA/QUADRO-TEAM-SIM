import test from 'node:test';
import assert from 'node:assert/strict';
import { accepts,commit,defaults,driveFor,driveKey,moment,parseDrive,record,trainingOnly } from '../../src/hangar/driveConfig.js';
import { recordings } from '../../src/hangar/driveData.js';
import { aero } from '../../tools/betaflight/drive-aero.mjs';

test('Drive Lab · raw bounds, distinct IDs, invalid flags and packet shape',()=>{
  const data=defaults();
  assert.ok(accepts('type-r'));
  assert.ok(!accepts('moth26')&&!accepts('void',{propIn:3}));
  for(const field of ['brake','timing','pwm','start']){
    for(const invalid of [-1,0,13.4,999,'26',null]){
      const copy=structuredClone(data);
      copy.motors[2][field]=invalid;
      assert.throws(()=>parseDrive(copy));
    }
  }
  for(const invalid of [null,{},[],{...data,command:'x'},{...data,blades:8},{...data,motors:data.motors.slice(1)}]){
    assert.throws(()=>parseDrive(invalid));
  }
  data.motors[1].start=112;
  assert.equal(parseDrive(data).motors[0].start,100);
});
test('Drive Lab · opt-in, per-aircraft, atomic storage, reload, stale edit and rollback',()=>{
  const db=new Map();
  const storage={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
  const id='void', slot='h8-22', key=driveKey(id,slot);
  const a={workshop:{buildKey:slot},propIn:5};
  const v=defaults();v.motors[1].start=112;
  assert.equal(driveFor(id,a,storage),undefined);
  const raw=commit(storage,key,null,v,true);
  assert.deepEqual(driveFor(id,a,storage),v);
  assert.equal(driveFor(id,null,storage),undefined);
  assert.equal(driveFor('type-r',a,storage),undefined);
  assert.equal(driveFor(id,{...a,propIn:3},storage),undefined);
  assert.throws(()=>commit(storage,key,null,defaults(),true));
  const {backup}=record(raw);
  commit(storage,key,raw,backup.settings,backup.enabled);
  assert.equal(driveFor(id,a,storage),undefined);
  assert.throws(()=>record('{'));
});
test('Drive Lab · H8 dispatch owns blades, rejects mismatches, keeps bench and training policy separate',()=>{
  const db=new Map();
  const store={getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)};
  const id='void',buildKey='h8-void',key=driveKey(id,buildKey);
  const bench={...defaults(),blades:4};
  bench.motors[1].start=113;
  const hangar={enabled:true,blades:2,lossR:true,lossV:true};
  const spec={workshop:{buildKey},propIn:5,hangar};
  commit(store,key,null,bench,true);
  const flight=driveFor(id,spec,store);
  assert.deepEqual(flight,{...bench,blades:2});
  assert.equal(accepts(id,spec,bench.blades),false);
  assert.ok(accepts(id,spec,flight.blades));
  assert.equal(driveFor(id,{...spec,hangar:{...hangar,blades:5}},store),undefined);
  assert.deepEqual(driveFor(id,null,store),bench);
  assert.deepEqual(record(store.getItem(key)).settings,bench);
  assert.ok(trainingOnly(hangar,flight) && trainingOnly(null,flight));
  assert.ok(trainingOnly({...hangar,lossR:false},null));
  assert.ok(!trainingOnly(hangar,null) && !trainingOnly(null,null));
});
test('CCBlade DA4022 · 2/3/4B, 5400 rpm, 86 samples, UIUC reference, M2 FRD sign',()=>{
  assert.equal(aero.length,3);
  const w2=(5400*Math.PI/30)**2;
  for (const [j,{advance,kT,kQ}] of aero.entries()){
    const s=recordings.static[j];
    assert.equal(advance.length,86);
    assert.deepEqual(advance[0],[1,1]);
    assert.ok(advance.flat().every(x=>Number.isFinite(x)&&x>=0&&x<=3));
    assert.ok(Math.abs(kT*w2-s.ref[29][0])<1e-8 && Math.abs(kQ*w2-s.ref[29][1])<1e-8);
    assert.ok(moment(s.ref,29).slice(1).every(x=>x===0));
    const [F,x,y,z]=moment(s.ref,12);
    assert.ok(F>0&&x>0&&y<0&&z<0);
  }
  assert.ok(Math.abs(aero[1].kT*w2-.53027)<.001);
  assert.ok(Math.abs(recordings.static[1].k[0]*w2-.74416)<.001);
});
