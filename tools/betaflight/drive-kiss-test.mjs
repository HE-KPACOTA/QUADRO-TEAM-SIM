// Native, local-only regression. A duplicated first ESC frame would report
// the two dead branches with the same current as M1 (or four zeros).
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { controls, neutral } from './contract.mjs';
import { Engine } from './engine.mjs';
import { assertInstalled } from './paths.mjs';
import { withSitl } from './sitl-client.mjs';

const paths = assertInstalled();
await mkdir(paths.root, { recursive:true, mode:0o700 });
const data = await mkdtemp(join(paths.root, '.test-kiss-'));
const engine = new Engine({ ...paths, data });
const advance = seconds => engine.call('run', {seconds});
const world = { spawn:[0,0,0,0], groundOffset:0, boxes:[], grid:null };
const input = throttle => engine.call('setSticks', controls({ ...neutral(), arm:true, angle:true, throttle }));
const MSP_MOTOR_TELEMETRY = 139;

try {
  await engine.connect();
  const { port } = await engine.load('void', world, false);
  await input(0);
  await advance(.6);
  await input(.65);
  const air = await advance(.35);
  assert.ok(air.motorRpm.every(r => r > 0) && air.batteryCurrentA > 0);
  await withSitl(port, advance, async request => {
    const sample = async () => {
      const row = await request(MSP_MOTOR_TELEMETRY);
      assert.equal(row.length, 1 + 4 * 13);
      assert.equal(row[0], 4);
      return Array.from({length:4}, (_, i) => row.readUInt16LE(1 + i * 13 + 9) / 100);
    };
    const before = await sample();
    assert.ok(before.every(i => i > 0), 'Нет четырёх токов до аварии ' + before);
    // Opposite corners keep the attitude measurable during the poll.
    for (const motor of [1, 2]) await engine.call('injectFault', { motorFailure:{ motor, scale:0 } });
    const trace = [];
    // Four KISS replies can arrive on four different scheduler ticks.
    for (let k = 0; k < 10; k++) {
      await advance(.02);
      const after = await sample();
      trace.push(after);
      const [m1, m2, m3, m4] = after;
      if (m1 > 0 && m2 === 0 && m3 === 0 && m4 > 0) {
        console.log('Virtual Board · Betaflight MSP · KISS, А · VOID', before, '→ M2/M3 OFF', after);
        return;
      }
    }
    assert.fail('Токи четырёх регуляторов перепутаны или недоступны ' + JSON.stringify(trace));
  });
} finally {
  await engine.close();
  await rm(data, {recursive:true, force:true, maxRetries:4});
}
