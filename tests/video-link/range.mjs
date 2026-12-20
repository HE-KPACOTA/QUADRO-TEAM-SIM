// Repeatable software-only sampling. Independent 3 m starts in a disposable
// OFS session, not a measured flight path or a real-world range prediction.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Engine } from '../../tools/betaflight/engine.mjs';
import { assertInstalled } from '../../tools/betaflight/paths.mjs';
import { prepareQuad } from '../../tools/betaflight/profiles.mjs';
import { prepareWorld } from '../../tools/betaflight/world.mjs';
import { DigitalReceiver } from '../../src/betaflight/videoReceiver.js';
import { VideoShadow } from '../../src/betaflight/videoShadow.js';

const paths = assertInstalled();
const data = await mkdtemp(join(paths.root, '.video-range-'));
const engine = new Engine({...paths,data});
const dir = join(data,'models','void');
const wall = { x:0,y:5,z:-45,hx:10,hy:5,hz:4,yaw:0 };
const pilot = { x:0,y:1.7,z:0 };
const base = { spawn:[0,0,0,0], groundOffset:0, boxes:[], grid:null };
try {
  await engine.connect();
  await mkdir(dir,{recursive:true});
  const quadPath = await prepareQuad({dir,ofs:paths.ofs,droneId:'void'});
  const model = await readFile(quadPath,'utf8');
  assert.match(model,/^position_ned_m = /m);
  async function measure(metres, cover = false) {
    const boxes = cover ? [Object.values(wall)] : [];
    const worldPath = await prepareWorld({dir,data:{...base,boxes}});
    const shadow = new VideoShadow(cover ? [wall] : []);
    const rx = new DigitalReceiver();
    await writeFile(quadPath,model.replace(/^position_ned_m = .*/m,
      'position_ned_m = '+JSON.stringify([metres,0,-3])));
    await engine.call('load',{quadPath,worldPath,mode:1,seed:42,keepAlive:true},60000);
    engine.loaded = true;
    const trace = [];
    let jump = 0, prev;
    for (let i=0;i<27;i++) {
      const state = await engine.call('run',{seconds:.02});
      const p = state.positionNedM;
      const hidden = shadow.between(pilot,{x:p.y,y:-p.z,z:-p.x});
      assert.equal(hidden,cover);
      const frame = rx.sample(state.video,state.timeS,0,hidden);
      assert.ok(state.video.present && Number.isFinite(state.video.snrDb));
      if (!cover) {
        assert.ok(!frame.lost && state.radio.linkUp);
        if (prev) jump = Math.max(jump,Math.abs(frame.damage-prev.damage));
      }
      trace.push(state.video.snrDb);
      prev = frame;
    }
    await engine.call('unload');
    engine.loaded = false;
    console.log(cover?'За зданием':'Открыто',metres,'м · SNR на 0,10 с',trace[4].toFixed(2),
      'дБ',cover?'':'· макс. шаг '+(jump*100).toFixed(2)+' п.п.');
    if (!cover) assert.ok(jump < .12);
    return trace[4];
  }
  const near = await measure(100);
  const mid = await measure(300);
  const far = await measure(500);
  const behind = await measure(300,true);
  assert.ok(near > mid && mid > far && mid - behind > 10);
} finally {
  await engine.close();
  if (engine.child?.pid && engine.child.exitCode == null && !engine.child.signalCode) {
    throw new Error('Временный профиль занят · '+data);
  }
  await rm(data,{recursive:true,force:true});
}
