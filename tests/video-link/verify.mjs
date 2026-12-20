// OFS v18 simulation only. Run locally on the installed engine. No real radio,
// no selected player profile, no network endpoint added to the game.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Engine } from '../../tools/betaflight/engine.mjs';
import { controls, neutral } from '../../tools/betaflight/contract.mjs';
import { assertInstalled } from '../../tools/betaflight/paths.mjs';
import { DigitalReceiver } from '../../src/betaflight/videoReceiver.js';
import { videoProfile } from '../../src/betaflight/videoProfile.js';

const paths = assertInstalled();
const data = await mkdtemp(join(paths.root, '.video-test-'));
const engine = new Engine({ ...paths, data });
const world = { spawn:[0,0,0,0], groundOffset:0, boxes:[], grid:null };
const run = seconds => engine.call('run', {seconds});
try {
  await engine.connect();
  for (const id of ['type-r', 'void']) {
    const { state:boot } = await engine.load(id, world, false);
    await engine.call('setSticks', controls({ ...neutral(), arm:true, angle:true }));
    const hd = videoProfile(id).hd;
    const rx = new DigitalReceiver();
    const phase = async label => {
      let state, lost;
      const samples = hd ? 70 : 12; // Includes open-air envelope and lock timers.
      for (let t = 0; t < samples; t++) {
        state = await run(.02);
        assert.ok(state.radio.linkUp && state.motorCmd.every(m => m > 0),
          'Video changed ELRS or caused disarm');
        assert.equal(state.video.present, true);
        lost = hd ? rx.sample(state.video, state.timeS).lost : state.video.sync === 3;
      }
      console.log(id, label, 'video SNR', state.video.snrDb.toFixed(1), 'dB · ELRS', state.radio.lqPct, '% · ARM', lost ? '· no video' : '· video');
      return lost;
    };
    await run(.6);
    assert.equal(await phase('clean'), false);
    // This is a fault object for the in-process virtual world.
    await engine.call('injectFault', { vtxInterference: {
      freqMhz:boot.vtx.freqMhz, powerMw:500, positionNedM:{x:1,y:0,z:-1.7},
    } });
    assert.equal(await phase('loss'), true);
    await engine.call('clearFaults');
    assert.equal(await phase('recovery'), false);
    await engine.call('setSticks', neutral());
    assert.ok((await run(.5)).motorCmd.every(m => m === 0));
    await engine.call('unload');
  }
} finally {
  await engine.close();
  if (engine.child?.pid && engine.child.exitCode == null && !engine.child.signalCode) {
    throw new Error('OFS still running. Test profile kept in ' + data);
  }
  await rm(data, {recursive:true, force:true});
}
