// Local integration only. Never accept a port, path or motor setting from a
// client. withSitl verifies BTFL and the SITL target on our own temporary FC.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { controls, neutral } from './contract.mjs';
import { Engine } from './engine.mjs';
import { assertInstalled } from './paths.mjs';
import { withSitl } from './sitl-client.mjs';
import { checkMatrix, decodeKiss } from './drive-kiss-check.mjs';

const paths = assertInstalled();
const world = { spawn:[0,0,0,0], groundOffset:0, boxes:[], grid:null };
const MSP_MOTOR_TELEMETRY = 139, MSP_SET_MOTOR = 214;

async function session(run) {
  await mkdir(paths.root, {recursive:true, mode:0o700});
  const data = await mkdtemp(join(paths.root, '.test-kiss-'));
  const engine = new Engine({ ...paths, data });
  const advance = seconds => engine.call('run', {seconds});
  try {
    await engine.connect();
    const { port } = await engine.load('void', world, false);
    await run(engine, port, advance);
  } finally {
    try { await engine.close(); }
    finally { await rm(data, {recursive:true, force:true, maxRetries:4}); }
  }
}

async function read(engine, request) {
  const channels = decodeKiss(await request(MSP_MOTOR_TELEMETRY));
  const f = await engine.call('getState');
  return {time:f.timeS, cmd:f.motorCmd, rpm:f.motorRpm, channels,
    batteryA:f.batteryCurrentA, uartDropped:f.serialDroppedBytes, restarts:f.fcRestarts};
}

async function cut(engine, failed) {
  for (const n of failed) {
    await engine.call('injectFault', {motorFailure:{motor:n-1, scale:0}});
  }
}

// Keep the armed flight scenario. With the two remaining props spinning
// the same way, the controller can brake both. A non-positive signed bus
// current is represented by 0 in KISS even when an ESC is working.
await session(async (engine, port, advance) => {
  const input = throttle => engine.call('setSticks', controls({...neutral(), arm:true, angle:true, throttle}));
  await input(0);
  await advance(.6);
  await input(.65);
  const air = await advance(.35);
  assert.ok(air.motorRpm.length === 4 && air.motorRpm.every(r => r > 0) && air.batteryCurrentA > 0);
  await withSitl(port, advance, async request => {
    const before = await read(engine, request);
    assert.ok(before.channels.every(c => c.amps > 0 && c.volts > 0), JSON.stringify(before));
    await cut(engine, [2,3]);
    await advance(.2);
    const after = await read(engine, request);
    assert.ok([0,3].every(i => after.cmd[i] > 0 && after.rpm[i] > 0 &&
      after.channels[i].volts > 0), JSON.stringify({before,after}));
    assert.ok([1,2].every(i => after.channels[i].amps === 0 && after.channels[i].volts > 0 &&
      after.rpm[i] < before.rpm[i]), JSON.stringify({before,after}));
    console.log('KISS · flight · M2/M3 OFF', JSON.stringify(after));
  });
});

// Check every channel under constant excitation. Betaflight drives its
// disarmed motor-test outputs. No arming, PID mixing or real device here.
await session(async (engine, port, advance) => {
  await advance(.6);
  await withSitl(port, advance, async request => {
    const drive = async value => {
      const row = Buffer.alloc(8);
      for (let i=0; i<4; i++) row.writeUInt16LE(value, 2*i);
      await request(MSP_SET_MOTOR, row);
    };
    async function plateau(failed) {
      // OFS advances by simulated time only. Each of three full polls
      // must pass. Never pick the first convenient transient.
      await advance(.36);
      for (let n=0; n<3; n++) {
        if (n) await advance(.12);
        const sample = await read(engine, request);
        checkMatrix(sample, failed);
        if (!n) console.log('KISS · OFF', failed, 'A', sample.channels.map(c=>c.amps),
          'OFS', sample.batteryA.toFixed(3));
      }
    }
    try {
      await drive(1250);
      await plateau([]);
      for (const failed of [[2,3],[1],[2],[3],[4]]) {
        await cut(engine, failed);
        await plateau(failed);
        await engine.call('clearFaults');
        await plateau([]);
      }
    } finally {
      await drive(1000);
      const stop = await advance(.2);
      assert.ok(stop.motorCmd.length === 4 && stop.motorCmd.every(c=>c===0), 'MSP · stop');
    }
  });
});
console.log('Virtual Board · KISS OK · flight + 33/33');
