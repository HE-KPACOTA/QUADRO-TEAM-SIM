// Explicit opt-in integration test. No actual user FC, RC or server profile.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { defaults } from '../../src/hangar/driveConfig.js';
import { controls, neutral } from './contract.mjs';
import { driveInput, Engine } from './engine.mjs';
import { assertInstalled } from './paths.mjs';
import { runLockstep } from './drive-closed.mjs';

const paths = assertInstalled();
const normal = defaults();
const world = {spawn:[0,0,0,0], groundOffset:0, boxes:[], grid:null};
assert.throws(() => driveInput('moth26', null, normal));
assert.throws(() => driveInput('type-r', {propIn:3}, normal));
assert.throws(() => driveInput('type-r', null, {...normal, motors:[normal.motors[0]]}));
assert.throws(() => driveInput('type-r', null, {...normal, blades:5}));
assert.equal(driveInput('type-r',null,normal).payload.split(' ').length, 18);
assert.equal(driveInput('type-r',null,undefined), null);
await mkdir(paths.root,{recursive:true, mode:0o700});
const data = await mkdtemp(join(paths.root,'.test-drive-'));
const engine = new Engine({...paths, data});

async function flight(driveLab) {
  const boot = await engine.load('type-r',{...world, driveLab}, false);
  assert.deepEqual(boot.profile.driveLab,driveLab);
  const frames = [];
  for (const [throttle,seconds] of [[0,.5],[.5,.4]]) {
    await engine.call('setSticks',controls({...neutral(),arm:true,angle:true,throttle}));
    const frame = await engine.call('run',{seconds});
    assert.ok(frame.motorCmd.every(m=>m>0));
    frames.push(frame);
  }
  const last = frames.at(-1);
  assert.ok(last.motorRpm.every(r=>r>0) && last.batteryCurrentA>0);
  assert.ok(last.positionNedM.z < boot.state.positionNedM.z - .1);
  await engine.call('setSticks',neutral());
  assert.ok((await engine.call('run',{seconds:.35})).motorCmd.every(m=>m===0));
  await engine.call('unload');
  return last.motorRpm.reduce((s,n)=>s+n,0)/4;
}

// Exercise the real OFS part loader, BLDC current and FC telemetry on both
// desktop platforms. The workshop boundary itself has separate packet tests.
async function personalPack() {
  const id = 'type-r';
  const build = {id,buildKey:'h8-'+id,massG:800,cells:6,capacityMah:1400,wheelbase:200,
    kv:1750,esc:60,propIn:5,hd:false,hangar:{
      enabled:true,v:8,hd:false,seed:42,blades:3,issues:[],rc:100,vtx:25,lossR:true,lossV:true,
      rotors:Array.from({length:4},()=>({thrust:1,torque:1,shake:0,geometry:[{},{},{}]})),
    }};
  const energy = {v:1,id:'QT-900',temp:23,capacityMah:1400,
    cells:Array.from({length:6},(_,i)=>({z:.75,h:i===2?.85:1,r:i===2?14:4}))};
  const load = () => engine.loadWorkshop({id,build,energy},{...world,driveLab:normal},false);
  const boot = await load();
  assert.deepEqual(boot.profile.energy,energy);
  assert.deepEqual(boot.profile.driveLab,normal);
  assert.equal(boot.profile.capacityMah,1400);
  assert.equal(boot.state.energy.capacityMah,1190);
  assert.equal(boot.state.energy.soc,.75);
  assert.ok(boot.state.batteryVoltageV<24.5 && boot.state.batteryVoltageV>21);
  let state;
  for (const [throttle,seconds] of [[0,.5],[.45,.4]]) {
    await engine.call('setSticks',controls({...neutral(),arm:true,angle:true,throttle}));
    state = await engine.call('run',{seconds});
    engine.sampleDamage(state,()=>{});
    await engine.updating;
  }
  assert.ok(state.motorRpm.every(r=>r>0) && state.batteryCurrentA>0);
  assert.equal(state.batteryCellVoltages.length,6);
  assert.ok(state.batteryCellVoltages[2] < state.batteryCellVoltages[0]);
  assert.ok(state.energy.soc<.75 && state.energy.usedMah>0);
  await engine.call('setSticks',neutral());
  await engine.call('unload');
  const reset = await load();
  assert.deepEqual(reset.state.energy,state.energy);
  console.log('Energy Lab · 6S + Drive Lab · расход при перезапуске',state.energy.usedMah);
}

try {
  await engine.connect();
  const rpm = [];
  for (const blades of [2,3,4]) rpm.push(await flight({...normal,blades}));
  assert.ok(rpm[0]>rpm[1] && rpm[1]>rpm[2],JSON.stringify(rpm));
  console.log('Drive Lab · полёт 2/3/4 · об/мин',rpm.map(Math.round));
  console.log('Повторная загрузка штатного OFS · об/мин',Math.round(await flight(undefined)));
  await personalPack();
} finally {
  await engine.close();
  await rm(data,{recursive:true,force:true,maxRetries:4});
}

if (process.argv.includes('--firmware')) {
  const trace = await runLockstep({paths,settings:normal,id:'type-r'});
  const sample = trace.telemetry.channels;
  assert.equal(sample.length,4);
  assert.ok(sample.every(m => m.rpm > 0 && m.rpm < 100000 && m.invalid < 10000),
    'Virtual Board · AM32 → Betaflight · нет декодированных оборотов ' + JSON.stringify(sample));
  assert.ok(trace.telemetry.atMs >= 1100 && trace.telemetry.atMs <= 1300);
  assert.ok(trace.points.every((p,i) => Math.abs(p[0]-i/10)<0.00101));
  console.log('Virtual Board · AM32 × 4 · MSP 139', trace.telemetry);
  assert.equal(trace.points.length,17);
  assert.equal(trace.replies.length,4);
  assert.ok(trace.replies.every(v=>v>0));
  assert.ok(trace.commands.at(-1).every(v=>v===0));
  const peak = trace.points.reduce((peak,p)=>Math.max(peak,...p.slice(1)),0);
  assert.ok(peak>100, 'AM32 · нет отклика ротора');
  console.log('AM32 × 4 · Betaflight SITL · OFS · 1 кГц', {
    peakRpm:peak,loss:trace.loss,replies:trace.replies,elapsedMs:trace.elapsedMs,
  });
}
