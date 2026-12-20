import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { bindPilot, pilotLogger } from '../../src/pilot/telemetry.js';
import { buildHash, courseHash } from '../../src/pilot/projects-hash.js';

function flight(t, { assembly, race } = {}) {
  const storage = new Map(), sent = [];
  const doc = { name: 'Course', list: [{ id: 1 }, { id: 2 }],
    race: { start: { id: 1 }, points: [], finish: { id: 2 } } };
  const globals = {
    window: new EventTarget(),
    localStorage: {
      getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
    fetch: async (_path, { body }) => {
      const { b } = JSON.parse(body);
      sent.push(b);
      return Response.json({ result: { id: b.id } });
    },
  };
  const saved = new Map();
  for (const [key, value] of Object.entries(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  t.after(() => {
    bindPilot(null);
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const quad = { armed: true, pos: { x: 0, y: 1, z: 0 }, time: 0, speed: 2, spec: { mm: 200 } };
  const logger = pilotLogger({ quad, world: { doc }, assembly, droneId: 'void', timer: () => race });
  const sample = time => {
    quad.time = time;
    quad.pos.x = time;
    logger.sample({ ready: true });
  };
  const waitFor = async predicate => {
    const signal = AbortSignal.timeout(2000);
    while (!predicate()) await setImmediate(null, { signal });
  };
  return { sent, storage, quad, logger, doc, sample, waitFor };
}

test('late login and a replacement assembly use the build at each takeoff', async t => {
  const assembly = { spec: { buildKey: 'one' }, build: { name: 'One' } };
  const { sent, quad, sample, waitFor } = flight(t, { assembly });
  bindPilot('pilot');
  for (const [key, name] of [['one', 'One'], ['two', 'Two']]) {
    assembly.spec.buildKey = key;
    assembly.build = { name };
    Object.assign(quad, { armed: true, onGround: false });
    sample(0);
    sample(1);
    Object.assign(quad, { armed: false, onGround: true });
    sample(2);
  }
  await waitFor(() => sent.length === 2);
  for (const row of sent) {
    assert.equal(row.localId, row.name.toLowerCase());
    assert.equal(row.buildHash, await buildHash({ name: row.name }));
  }
  assert.deepEqual(sent.map(row => row.name).sort(), ['One', 'Two']);
});

test('immediate finish survives timer reset while the course digest is pending', async t => {
  const race = { steps: [{}, {}], index: 0, splits: [], elapsed: 0 };
  const { sent, sample, logger, doc, waitFor } = flight(t, { race });
  bindPilot('pilot');
  sample(0);
  Object.assign(race, { index: 2, splits: [1, 2], elapsed: 2 });
  sample(2);
  logger.reset();
  race.elapsed = race.splits.length = 0;
  await waitFor(() => sent.length === 1);
  assert.equal(sent[0].courseHash, await courseHash(doc));
  assert.equal(sent[0].courseId, sent[0].courseHash);
  assert.equal(sent[0].timeMs, 2000);
  assert.deepEqual(sent[0].splits, [1000, 2000]);
  assert.equal(sent[0].deferred, false);
});

test('logout ends the old attempt and only its owner replays it', async t => {
  const { sent, storage, quad, sample, waitFor } = flight(t);
  bindPilot('first');
  sample(0);
  sample(1);
  bindPilot(null);
  bindPilot('second');
  sample(3);
  Object.assign(quad, { armed: false, onGround: true });
  sample(4);
  assert.equal(sent.length, 0);
  assert.equal(storage.size, 1);
  bindPilot('first');
  await waitFor(() => storage.size === 0);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].pilot, 'first');
  assert.equal(sent[0]._pilot, 'first');
  assert.equal(sent[0].durationMs, 1000);
  assert.equal(sent[0].outcome, 'abort');
  assert.equal(sent[0].deferred, true);
});

test('returning to the same account before a digest resolves cannot restore live eligibility', async t => {
  const race = { steps: [{}, {}], index: 0, splits: [], elapsed: 0 };
  const { sent, sample, waitFor } = flight(t, { race });
  bindPilot('pilot');
  sample(0);
  Object.assign(race, { index: 2, splits: [1, 2], elapsed: 2 });
  sample(2);
  bindPilot(null);
  bindPilot('pilot');
  await waitFor(() => sent.length === 1);
  assert.equal(sent[0].outcome, 'finish');
  assert.equal(sent[0].deferred, true);
});
