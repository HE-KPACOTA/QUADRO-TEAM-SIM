import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carPoses, driftLength, driftLap, trackAt } from '../../src/atlas/driftPath.js';
import { driftPads } from '../../src/atlas/driftPads.js';

test('Drift · the closed visual path and both cars wrap continuously at lap zero', () => {
  assert.equal(Math.round(driftLength), 382);
  assert.ok(driftLap > 22 && driftLap < 24);
  assert.deepEqual(trackAt(0), trackAt(1));
  assert.deepEqual(carPoses(0), carPoses(driftLap));
  for (const t of [0, 5, 11, 19, driftLap]) {
    const now = carPoses(t);
    const prev = carPoses(t - 0.001);
    for (const [i, p] of now.entries()) {
      assert.ok(Math.hypot(p.x - prev[i].x, p.z - prev[i].z) < 0.03);
      for (const field of ['yaw', 'frontSpin', 'rearSpin']) {
        const d = p[field] - prev[i][field];
        assert.ok(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < 0.15);
      }
    }
    assert.deepEqual(now, carPoses(t), 'absolute-time sampling is repeatable');
  }
});

test('Drift · braking, linked opposite slides, car and launch clearances over a whole lap', () => {
  assert.deepEqual(
    driftPads.map((p) => p.id),
    ['pit', 'arc', 'esses', 'tire']
  );
  let min = Infinity,
    max = 0,
    left = 0,
    right = 0,
    braking = false;
  const count = 1100;
  let previous = carPoses(0)[0].speed;
  for (let i = 1; i <= count; i++) {
    const pair = carPoses((driftLap * i) / count);
    assert.equal(pair.length, 2);
    const [a, b] = pair;
    const distance = Math.hypot(a.x - b.x, a.z - b.z);
    assert.ok(distance > 8 && distance < 11);
    assert.ok(Math.abs(a.speed - previous) / (driftLap / count) < 6);
    previous = a.speed;
    for (const p of pair) {
      min = Math.min(min, p.speed);
      max = Math.max(max, p.speed);
      left = Math.min(left, p.slip);
      right = Math.max(right, p.slip);
      braking ||= p.brake;
      for (const pad of driftPads) {
        assert.ok(Math.hypot(pad.x - p.x, pad.z - p.z) > 9);
      }
    }
  }
  assert.ok(braking && min > 11 && min < 14 && max > 21 && max < 24);
  assert.ok(left < -0.5 && right > 0.5);
});
