import test from 'node:test';
import assert from 'node:assert/strict';
import {flightRecorder} from '../../src/hangar/record.js';

function setup(t){
  const blade={extent:100,hinge:.62,crack:0,bend:0,drift:0,twist:0};
  const rotor=()=>({thrust:1,torque:1,shake:0,geometry:Array.from({length:3},()=>({...blade}))});
  const p={},wear={};
  for(const k of ['bat','prop1','prop2','prop3','prop4']){
    wear[k]={secs:5,hits:1,stress:5,rev:0};
    p[k]={...wear[k],sn:'SN-'+k,defects:[],cycles:2};
  }
  const dispatch={slot:'test',revision:4,token:'aaa',dirty:false,name:'MOTH26',
    setup:{wear,rotors:Array.from({length:4},rotor),propMass:1,issues:[]},
    card:{'Винты':'Tiny · 3 лоп. ','Масса':'60,00 г','M1':'SN-prop1 · 100,0%'}};
  const s={dispatch,p,log:Array(240).fill({n:1}),flights:Array(80).fill({n:1}),
    total:100,n:7,service:70,hits:3,seed:1234};
  let db=JSON.stringify({test:s,other:'kept'}),writes=0;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:()=>db,setItem:(key,v)=>{assert.equal(key,'quadro.hangar.8.history');writes++;db=v;}
  }});
  t.after(()=>delete globalThis.localStorage);
  const h={...structuredClone(dispatch.setup),events:[],seconds:0,hits:0,seq:1};
  const quad={armed:true,hangar:h};
  return {h,quad,dispatch,rec:flightRecorder({dispatch},quad),read:()=>JSON.parse(db).test,
    writes:()=>writes,replace:state=>db=JSON.stringify({test:state})};
}

test('one sortie across resets, rounded cumulative wear, idempotent final flush',t=>{
  const {h,quad,rec,read,writes}=setup(t);
  rec.sample();
  flightRecorder(null,quad).flush();
  assert.equal(writes(),0);
  h.seconds=1.6;
  rec.sample();
  h.seconds=2.7;
  h.seq++;
  rec.sample();
  assert.equal(writes(),1);
  rec.flush();
  rec.flush();
  h.seq++;
  rec.flush();
  assert.equal(writes(),2);
  h.seconds=9.7;
  h.wear.bat.stress=35;
  h.seq++;
  rec.sample();
  const s=read();
  assert.equal(s.n,8);
  assert.equal(s.total,110);
  assert.equal(s.dispatch.setup.age,40);
  assert.equal(s.dispatch.setup.wear.bat.secs,15);
  assert.equal(s.p.bat.stress,35);
  assert.equal(s.p.bat.cycles,3);
  assert.equal(s.dispatch.dirty,false);
  assert.equal(s.dispatch.revision,5);
  assert.equal(s.flights.length,80);
  assert.equal(s.flights[0].dt,10);
  assert.equal(s.log.length,240);
});

test('precise blades, wear and de-duplicated incident log, warning then lock',t=>{
  const {h,rec,read}=setup(t);
  h.seconds=.8;
  h.issues.push({k:'prop1',id:'D19'});
  h.rotors[0].geometry[0].bend=14;
  h.hits=1;
  h.wear.prop1.hits++;
  h.events.push({n:1,at:.7,text:'Загиб',id:'D19',k:'prop1'});
  rec.sample();
  assert.equal(read().dispatch.dirty,false);
  h.issues.push({k:'prop1',id:'D22'});
  h.rotors[0].geometry[1].extent=0;
  h.rotors[0].thrust=.6;
  h.seq++;
  rec.sample();
  const s=read();
  assert.equal(s.hits,4);
  assert.equal(s.dispatch.dirty,true);
  assert.equal(s.p.prop1.defects.length,2);
  assert.equal(s.p.prop1.defects[0].found,false);
  assert.deepEqual(s.p.prop1.bladeState.blades,h.rotors[0].geometry);
  assert.deepEqual(s.dispatch.setup.rotors,h.rotors);
  assert.equal(s.log.filter(x=>x.txt==='Загиб').length,1);
  assert.equal(s.flights[0].before.M1,'SN-prop1 · 100,0%');
  assert.equal(s.flights[0].after.M1,'SN-prop1 · 60,0%');
  assert.equal(s.dispatch.card['Масса'],'59,74 г');
});

test('failed write can retry, stale token cannot touch new assembly',t=>{
  const {h,rec,read,replace,writes}=setup(t);
  const write=localStorage.setItem;
  localStorage.setItem=()=>{throw Error('quota');};
  h.seconds=4;
  rec.sample();
  localStorage.setItem=write;
  rec.flush();
  assert.equal(read().n,8);
  const state=read();
  state.dispatch.token='different';
  replace(state);
  h.seq++;
  h.seconds=12;
  rec.flush();
  assert.equal(writes(),1);
  assert.equal(read().total,104);
});

test('bridge → flight book → second launch preserves non-blocking damage and wear',async t=>{
  const {FlightDamage}=await import('../../tools/betaflight/damage.mjs');
  const {dispatch,quad,rec,read}=setup(t);
  const build=d=>({id:'type-r',propIn:5,capacityMah:1200,hangar:{blades:3,...d.setup}});
  const damage=new FlightDamage(build(dispatch));
  damage.start({timeS:0});
  damage.tick({timeS:1.75,motorCmd:[.4,.4,.4,.4],velocityNedMps:{x:1,y:2,z:0}});
  damage.collision({kind:13,timeS:1.75,message:'HIT gate 3 m/s'});
  quad.hangar=damage.snapshot(true);
  rec.sample();
  const next=read().dispatch;
  assert.equal(next.dirty,false);
  const resumed=new FlightDamage(build(next));
  assert.deepEqual(resumed.faults(),damage.faults());
  assert.equal(resumed.hangar.wear.prop2.hits,2);
  assert.equal(resumed.age,32);
  resumed.start({timeS:0});
  resumed.tick({timeS:2.9,motorCmd:[.3,.3,.3,.3]});
  quad.hangar=resumed.snapshot(true);
  flightRecorder({dispatch:next},quad).flush();
  assert.equal(read().total,105);
  assert.equal(read().flights[1].dt,2);
  assert.equal(read().flights[0].dt,3);
  assert.equal(read().p.prop2.cycles,4);
  assert.equal(read().p.prop2.defects.length,1);
});

test('Energy Lab · exhaustion closes dispatch, without a permanent D40 after a pack swap', t=>{
  const {h,dispatch,rec,read,replace}=setup(t);
  dispatch.energy={id:'QT-042'};
  replace({...read(),dispatch});
  h.seconds=21;
  h.grounded=h.powerOff=true;
  h.issues=[{id:'D40',k:'bat'},{id:'D41',k:'bat'}];
  rec.flush();
  const after=read();
  assert.equal(after.dispatch.dirty,true);
  assert.deepEqual(after.p.bat.defects.map(x=>x.id),['D41']);
  assert.deepEqual(after.dispatch.setup.issues.map(x=>x.id),['D41']);
});

test('Energy Lab · repeated flight samples bind a single D35 to the dispatch serial and reject stale writes',t=>{
  const {h,dispatch,rec,read,replace,writes}=setup(t);
  dispatch.energy={id:'QT-031'};
  replace({...read(),dispatch});
  h.seconds=2;
  h.issues=[{id:'D35',k:'bat'}];
  rec.sample();
  h.seconds=7;
  h.seq++;
  rec.flush();
  const s=read();
  assert.equal(s.energyD35ByPack.active,'QT-031');
  assert.deepEqual(s.p.bat.defects,[{id:'D35',found:false}]);
  assert.equal(s.flights[0].count,1);
  assert.equal(s.dispatch.dirty,false);
  assert.deepEqual(s.dispatch.setup.issues,h.issues);
  s.energyD35ByPack.active='QT-033';
  replace(s);
  h.seconds=11;
  h.seq++;
  rec.flush();
  assert.equal(writes(),2);
  assert.equal(read().total,107);
});
