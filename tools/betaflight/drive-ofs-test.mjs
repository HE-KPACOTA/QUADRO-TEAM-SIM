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

try {
  await engine.connect();
  const rpm = [];
  for (const blades of [2,3,4]) rpm.push(await flight({...normal,blades}));
  assert.ok(rpm[0]>rpm[1] && rpm[1]>rpm[2],JSON.stringify(rpm));
  console.log('Drive Lab · полёт 2/3/4 · об/мин',rpm.map(Math.round));
  console.log('Повторная загрузка штатного OFS · об/мин',Math.round(await flight(undefined)));
} finally {
  await engine.close();
  await rm(data,{recursive:true,force:true,maxRetries:4});
}

if (process.argv.includes('--firmware')) {
  const trace = await runLockstep({paths,settings:normal,id:'type-r'});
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
