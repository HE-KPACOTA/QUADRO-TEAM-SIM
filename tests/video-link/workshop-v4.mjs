// Run actual Betaflight on an isolated local fixture, including a return to
// the same saved profile after a different camera/VTX. Never use pilot data.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { init } from '../../src/workshop/data.js';
import { sync } from '../../src/workshop/net.js';
import { packFlightBuild, validateFlightBuild } from '../../src/workshop/contract.js';
import { profileIssues, workshopProtocol } from '../../src/betaflight/workshopProfile.js';
import { workshopLoad } from '../../tools/betaflight/workshop-load.mjs';
import { Engine } from '../../tools/betaflight/engine.mjs';
import { assertInstalled } from '../../tools/betaflight/paths.mjs';
import { controls, neutral } from '../../tools/betaflight/contract.mjs';

const paths = assertInstalled();
const data = await mkdtemp(join(paths.root, '.qa-video-v4-'));
const engine = new Engine({ ...paths, data });
const world = { spawn:[0,0,0,0], groundOffset:0, boxes:[], grid:null };
const drone = 'vader';
try {
  await engine.connect();
  for (const hd of [false, true, false]) {
    const b = { ...init(drone), layout:{fcYaw:0} };
    b.p[5] = b.p[6] = hd ? 0 : 1;
    sync(b);
    const workshop = packFlightBuild(b,'vader-probe');
    const spec = validateFlightBuild(drone, workshop);
    assert.equal(spec.hd, hd);
    const selected = workshopLoad(JSON.parse(JSON.stringify({drone,workshop,workshopProtocol})));
    const {state:boot,profile} = await engine.loadWorkshop(selected,world,false);
    assert.deepEqual(profileIssues(spec,profile),[]);
    assert.equal(profile.cells,6);
    assert.equal(profile.capacityMah,2300);
    const osd = await engine.call('getOsd');
    assert.equal(osd.present,true);
    assert.deepEqual([osd.cols, osd.rows, osd.cells.length], hd ? [53,20,1060] : [30,16,480]);
    assert.ok(osd.cells.some(n => (n & 255) > 32));
    await engine.call('setSticks', controls({...neutral(),arm:true,angle:true}));
    await engine.call('run',{seconds:.6});
    await engine.call('setSticks', controls({...neutral(),arm:true,angle:true,throttle:.75}));
    const up = await engine.call('run',{seconds:.45});
    const rise = boot.positionNedM.z - up.positionNedM.z;
    assert.ok(up.radio.linkUp && up.motorCmd.every(m=>m>0) && rise > .35);
    await engine.call('setSticks',neutral());
    assert.ok((await engine.call('run',{seconds:.6})).motorCmd.every(m=>m===0));
    console.log('VADER ·', hd ? 'HDZero' : 'PAL', osd.cols+'×'+osd.rows, profile.massG+' g',
      '· ARM / +' + rise.toFixed(2) + ' m / DISARM');
    await engine.call('unload');
  }
} finally {
  try { await engine.close(); } finally { await rm(data,{recursive:true,force:true}); }
}
