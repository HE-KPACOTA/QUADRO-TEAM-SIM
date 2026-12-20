import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../../src/config.js';
import { Quad } from '../../src/physics/Quad.js';

const dt = config.physics.dt;
const sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 1 };

function spawn() {
  const terrain = { getHeight: () => 0, getNormal: () => ({ x: 0, y: 1, z: 0 }) };
  const quad = new Quad(structuredClone(config), terrain, []);
  quad.reset(0, 0, 0, 0);
  return quad;
}

test('За 240 шагов проходит секунда, без запуска дрон остаётся на площадке', () => {
  const quad = spawn();
  for (let i = 0; i < 240; i++) quad.step(dt, sticks);
  assert.ok(Math.abs(quad.time - 1) < 1e-9);
  assert.equal(quad.onGround, true);
  assert.equal(quad.flightTime, 0);
  assert.equal(quad.motor, 0);
});

test('В Angle на ровной площадке дрон взлетает вертикально', () => {
  const quad = spawn();
  quad.mode = 'angle';
  quad.arm();
  for (let i = 0; i < 120; i++) quad.step(dt, sticks);
  assert.ok(Number.isFinite(quad.altitude) && quad.altitude > 1);
  assert.ok(quad.vel.y > 0);
  assert.equal(quad.onGround, false);
  assert.ok(Math.hypot(quad.pos.x, quad.pos.z) < 1e-9);
});

test('Сильный удар о землю блокирует повторный запуск до сброса', () => {
  const quad = spawn();
  quad.arm();
  quad.pos.y = config.physics.colliderRadius + 0.01;
  quad.vel.y = -2 * config.physics.crashSpeed;
  quad.step(dt, { ...sticks, throttle: 0 });
  assert.equal(quad.crashed, true);
  assert.equal(quad.armed, false);
  assert.equal(quad.arm(), false);
  quad.reset(3, 5, 0, 0);
  assert.equal(quad.crashed, false);
  assert.equal(quad.speed, 0);
  assert.deepEqual([quad.pos.x, quad.pos.z], [3, 5]);
  assert.equal(quad.arm(), true);
});
