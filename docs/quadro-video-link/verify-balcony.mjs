import assert from 'node:assert/strict';
import { makeStadium } from '../../src/luzhniki/world.js';
import { config } from '../../src/config.js';

// Geometry tests do not need rasterized pixels. Keep the actual Three geometry,
// transforms and collision code, substituting only the Canvas2D paint surface.
function arena(point) {
  const prior = globalThis.document;
  try {
    globalThis.document = {
      createElement(tag) {
        assert.equal(tag,'canvas');
        const canvas = {};
        const gradient = () => ({addColorStop(){}});
        const data = () => ({data:new Uint8ClampedArray(0)});
        const ctx = new Proxy({
          canvas, createLinearGradient:gradient, createRadialGradient:gradient,
          getImageData:data, createImageData:data,
        },{get:(obj,key)=>obj[key] ?? (()=>{})});
        canvas.getContext = () => ctx;
        return canvas;
      },
    };
    return makeStadium(point,config);
  } finally {
    if (prior===undefined) delete globalThis.document;
    else globalThis.document=prior;
  }
}

import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Engine } from '../../tools/betaflight/engine.mjs';
import { controls, neutral } from '../../tools/betaflight/contract.mjs';
import { assertInstalled } from '../../tools/betaflight/paths.mjs';
import { encodeWorld } from '../../src/betaflight/world.js';
const scene=arena('balcony'), world=encodeWorld(scene,scene.spawn);
const paths=assertInstalled(), data=await mkdtemp(join(paths.root,'.test-rise-'));
const engine=new Engine({...paths,data});
console.log('Spawn', world.spawn, 'collision meshes',world.boxes.length);
try{
  await engine.connect();
  const traces=[];
  for(const id of ['void','type-r']){
    const {state:boot}=await engine.load(id,world,false);
    const osd=await engine.call('getOsd');
    const expected = id === 'void' ? [53,20] : [30,16];
    assert.deepEqual([osd.cols,osd.rows],expected);
    const trace=[];
    for (const [throttle,seconds] of [[0,.6],[.75,.2],[.75,.25]]){
      await engine.call('setSticks',controls({...neutral(),arm:true,angle:true,throttle}));
      const s=await engine.call('run',{seconds});
      assert.ok(s.radio.linkUp && s.motorCmd.every(m=>m>0));
      trace.push([s.timeS,s.positionNedM,s.velocityNedMps,s.motorRpm,s.batteryVoltageV]);
    }
    const rise=boot.positionNedM.z-trace[2][1].z;
    console.log(id,osd.cols,osd.rows,'rise(m)',rise,'start',-boot.positionNedM.z);
    assert.ok(rise>.25);
    traces.push(trace);
    await engine.call('setSticks',neutral());
    await engine.call('unload');
  }
  assert.deepEqual(traces[0],traces[1]);
  console.log('PASS matching positions, velocity, RPM and battery for 3 samples');
}finally{
  await engine.close();
  if (engine.child?.pid && engine.child.exitCode == null && !engine.child.signalCode) throw Error('OFS still running. Retained test directory ' + data);
  await rm(data,{recursive:true,force:true});
}
