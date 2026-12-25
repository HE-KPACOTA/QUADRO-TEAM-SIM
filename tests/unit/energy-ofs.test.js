import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { init, stats } from '../../src/workshop/data.js';
import { factory } from '../../src/workshop/net.js';
import { transfer } from '../../src/hangar/benchBuild.js';
import { bindD35, changedD35, hasD35 } from '../../src/hangar/energy/d35.js';
import { energyBuild } from '../../src/hangar/energyFlight.js';
import { createState } from '../../src/hangar/energy/model.js';
import { EnergyAccount, parseEnergy } from '../../tools/betaflight/energy.mjs';
import { FlightDamage } from '../../tools/betaflight/damage.mjs';
import { prepareQuad, profileInfo, workshopStem } from '../../tools/betaflight/profiles.mjs';
import { workshopLoad } from '../../tools/betaflight/workshop-load.mjs';

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);

function fixture(serial='QT-042',defects=[]) {
  const db = createState();
  const pack = db.packs[serial], drone = pack.k;
  db.mount[drone] = serial;
  const stock = {...init(drone),layout:{fcYaw:0}};
  stock.harness = factory(stock);
  const {build,energy} = energyBuild(stock,{slot:drone,energy:{id:serial}},{getItem:()=>JSON.stringify(db)});
  const hd = stats(build).o.vtx.hd;
  const drives = ['motor','prop','esc'].flatMap(k=>[1,2,3,4].map(i=>k+i));
  const parts = ['bat','frame','fc','wire','cam','lens','vtx','rx','imu',...drives];
  const setup = {
    enabled:true, v:8, seed:42, hd, guard:false, age:0, blades:3, pitch:2, propMass:1,
    optics:{id:'qa',angles:[115,80,138],shape:0,hfov:115,tilt:20,strength:50,edge:0,fall:0,video:0},
    rc:100, vtx:25, lossR:true, lossV:true, protection:[1,1,1,1],
    issues:defects.map(({id})=>({id,k:'bat'})),
    wear:Object.fromEntries(parts.map(k=>[k,{secs:0,hits:0,stress:0,rev:0}])),
    rotors:Array.from({length:4},()=>({thrust:1,torque:1,shake:0,
      geometry:Array.from({length:3},()=>({extent:100,bend:0,twist:0,hinge:0,drift:0,crack:0}))}))
  };
  const {workshop} = transfer(build,{slot:drone,setup});
  return {drone,workshop,energy:energy.wire};
}

test('Energy Lab · all six H8 slots and three catalogue packs use the workshop mass exactly once', ()=>{
  const db = createState();
  const tested = new Set();
  for (const p of Object.values(db.packs)) {
    if(p.temp>43||p.fault) continue;
    const packet=fixture(p.id);
    const checked=workshopLoad(packet);
    const nominal=workshopLoad(fixture(db.mount[p.k]));
    near(checked.build.massG,nominal.build.massG + p.offset);
    assert.equal(checked.build.capacityMah,p.cap);
    assert.equal(checked.build.cells,p.n);
    assert.deepEqual(checked.energy,packet.energy);
    assert.deepEqual(workshopLoad(structuredClone(packet),checked),checked);
    tested.add(p.k+'/'+p.i);
  }
  assert.equal(tested.size,18);
});

test('Energy Lab · reject unsupported, changed or malformed packs before launching a native process', ()=>{
  const packet = fixture(), {build,energy} = workshopLoad(packet);
  assert.throws(()=>workshopLoad({drone:packet.drone,energy}),/Energy Lab/);
  const standard = {...packet}; delete standard.energy;
  assert.equal(workshopLoad(standard).energy,undefined);
  assert.throws(()=>workshopLoad(standard,workshopLoad(packet)),/Energy Lab/);
  assert.throws(()=>workshopLoad(packet,workshopLoad(standard)),/Energy Lab/);
  const changed = structuredClone(packet);
  changed.energy.cells[2].z=.95;
  assert.throws(()=>workshopLoad(changed,workshopLoad(packet)),/Energy Lab/);
  for(const delta of [{v:2},{id:'../test'},{massG:1},{capacityMah:549},{temp:45},{cells:energy.cells.slice(1)}]) {
    assert.throws(()=>parseEnergy({...energy,...delta},build),/Energy Lab/);
  }
  for(const delta of [{r:0},{r:NaN},{z:1.02},{z:.01},{h:'1'},{h:0},{fault:'D41'}]){
    const cells=structuredClone(energy.cells);
    Object.assign(cells[2],delta);
    assert.throws(()=>parseEnergy({...energy,cells},build),/Energy Lab/);
  }
  assert.throws(()=>parseEnergy(energy,{...build,buildKey:'not-h8'}),/Energy Lab/);
});

test('Energy Lab · QT-042 reaches the native cell tables without changing firmware or a stock pack',async t=>{
  const root=await mkdtemp(join(tmpdir(),'quadro-energy-'));
  t.after(()=>rm(root,{recursive:true,force:true,maxRetries:3}));
  const ofs=join(root,'ofs'),dir=join(root,'profile');
  for(const file of ['README.md','imus/opendrone-imu.toml','barometers/opendrone-baro.toml','vtx/opendrone-smartaudio-400.toml']){
    const path=join(ofs,'library',file);
    await mkdir(dirname(path),{recursive:true});
    await writeFile(path,'power_levels_mw = [25]\npower_levels_dbm = [14]\n');
  }
  const {id:droneId,build,energy}=workshopLoad(fixture());
  const stem=workshopStem(droneId,build),account=new EnergyAccount(energy);
  const profile=profileInfo(droneId,build);
  const emit=async model=>readFile(await prepareQuad({dir,ofs,build,droneId,energy:model}),'utf8');
  const battery=()=>readFile(join(dir,'library','batteries',stem+'.toml'),'utf8');
  const firmware=()=>readFile(join(dir,'quads',stem+'.betaflight.diff'),'utf8');
  const stock=await emit(), original=await battery(), seed=await firmware();
  const parse=(s,key)=>JSON.parse(s.split('\n').find(line=>line.startsWith(key+' = ')).split(' = ')[1]);
  const z=parse(await emit(account.model()),'initial_soc'), part=await battery();
  assert.ok(z>.7&&z<.72);
  assert.equal(profile.capacityMah,550);
  assert.equal(parse(part,'capacity_mah'),profile.capacityMah);
  assert.equal(await firmware(),seed);
  assert.equal(account.snapshot().weakCell,2);
  near(account.capacityMah,429);
  for(const [i,c] of energy.cells.entries()){
    near(parse(part,'r0_ohm')/3*parse(part,'cell_r0_scale')[i],c.r/1000);
    near(z*parse(part,'cell_capacity_scale')[i],c.z*c.h);
  }
  assert.equal(await emit(),stock);
  assert.equal(await battery(),original);
});

test('Energy Lab · one consumption account survives spawn, sparse frames, counter delay and battery failures',()=>{
  const {build,energy}=workshopLoad(fixture());
  const pack=new EnergyAccount(energy),damage=new FlightDamage(build,pack);
  const frame=(timeS,batteryCurrentA,batteryMah=0)=>({timeS,batteryCurrentA,fcTelemetry:{batteryMah},motorCmd:[.1,.1,.1,.1]});
  damage.start(frame(4.5,0));
  damage.tick(frame(5.5,7.2));
  near(pack.usedMah,1);
  damage.tick(frame(6.5,7.2,4));
  near(pack.usedMah,4);
  damage.tick(frame(6.5,99,29));
  near(pack.usedMah,4);
  damage.tick(frame(7.5,7.2,3));
  near(pack.usedMah,5);
  damage.start(frame(4.5,7.2,1));
  near(damage.used,5);
  damage.tick(frame(5.5,7.2,3));
  near(pack.usedMah,7);
  const model=pack.model();
  for(const [i,c] of energy.cells.entries()){
    near(model.initialSoc*model.cellCapacityScale[i]*energy.capacityMah,c.z*c.h*energy.capacityMah-7);
  }
  damage.add('bat','D35','impact');
  assert.equal(damage.faults().pack.weakCell.cell,2);
  damage.tick(frame(6.5,7.2,Math.floor(pack.availableMah)-8));
  assert.ok(damage.hangar.rotors.every(r=>r.scale===1));
  damage.tick(frame(7.5,7.2,Math.ceil(pack.availableMah)));
  near(pack.snapshot().usedMah,pack.availableMah);
  assert.equal(pack.snapshot().soc,0);
  assert.ok(damage.hangar.powerOff&&damage.hangar.grounded);
  assert.ok(damage.hangar.rotors.every(r=>r.scale===0));
  assert.throws(()=>pack.model(),/исчерпан/);
});

test('Energy Lab · D35 follows the serial through workshop validation and into flight damage', ()=>{
  const db=createState();
  for (const [slot,id] of Object.entries(db.mount)){
    const state={b:{id:slot},p:{bat:{defects:[]}}};
    const spare=Object.values(db.packs).find(p=>p.k===slot&&p.i===2).id;
    const load=serial=>{
      bindD35(state,serial,db.packs);
      const {build,energy}=workshopLoad(fixture(serial,state.p.bat.defects));
      assert.equal(energy.id,serial);
      const engine=new FlightDamage(build,new EnergyAccount(energy));
      assert.equal(engine.hangar.grounded,false);
      return engine.faults().pack?.weakCell;
    };
    assert.equal(load(id),undefined);
    state.p.bat.defects.push({id:'D35',found:true});
    const weak=load(id);
    assert.equal(weak.vOffsetV,.04);
    assert.equal(load(spare),undefined);
    assert.equal(hasD35(state,id),true);
    assert.equal(hasD35(state,spare),false);
    assert.deepEqual(load(id),weak);
    assert.deepEqual(state.p.bat.defects,[{id:'D35',found:true}]);
  }
});

test('Energy Lab · legacy D35 migrates from a known dispatch without altering any other incident', ()=>{
  const issue={id:'D35',found:true};
  const keep=['D36','D39','D41'].map(id=>({id,found:false}));
  const dispatch={energy:{id:'QT-031'},setup:{issues:[{id:'D35',k:'bat'}]}};
  const db=createState();
  const state={b:{id:'pyro'},p:{bat:{test:true,defects:[issue,...keep]}},dispatch:structuredClone(dispatch)};
  assert.ok(bindD35(state,'QT-033',db.packs));
  assert.deepEqual(state.p.bat.defects,keep);
  assert.ok(hasD35(state,'QT-031'));
  assert.equal(bindD35(state,'QT-033',db.packs),false);
  assert.equal(bindD35(state,'__proto__',db.packs),false);
  assert.ok(bindD35(state,null,db.packs));
  assert.deepEqual(state.p.bat.defects,keep);
  assert.ok(bindD35(state,'QT-031',db.packs));
  assert.deepEqual(state.p.bat.defects,[...keep,issue]);
  assert.equal(state.p.bat.test,true);
  assert.deepEqual(state.dispatch,dispatch);
});

test('Energy Lab · legacy D35 with no flight record uses the known mount and is never assigned to a random spare', ()=>{
  const issue={id:'D35',found:false};
  const state={p:{bat:{defects:[issue]}}};
  const detached=structuredClone(state);
  bindD35(state,'QT-031');
  bindD35(state,null);
  bindD35(state,'QT-033');
  assert.ok(hasD35(state,'QT-031'));
  assert.deepEqual(state.p.bat.defects,[]);
  bindD35(detached,null);
  bindD35(detached,'QT-033');
  assert.deepEqual(detached.p.bat.defects,[]);
  assert.deepEqual(detached.energyD35ByPack.unassigned,issue);
});

test('Energy Lab · a stale second hangar cannot overwrite a diagnosis or restore a repaired D35', ()=>{
  const state={p:{bat:{defects:[]}}};
  bindD35(state,'QT-031');
  const raw=()=>JSON.stringify({pyro:state});
  const clean=raw();
  state.n=7;
  assert.equal(changedD35(clean,raw()),false);
  state.p.bat.defects.push({id:'D35',found:false});
  const previous=raw();
  assert.ok(changedD35(clean,previous));
  bindD35(state,'QT-033');
  assert.ok(changedD35(previous,raw()));
  bindD35(state,'QT-031');
  state.p.bat.defects=[];
  assert.ok(changedD35(previous,raw()));
  assert.equal(changedD35(clean,raw()),false);
});
