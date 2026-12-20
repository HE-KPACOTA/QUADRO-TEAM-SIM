import test from 'node:test';
import assert from 'node:assert/strict';
import { FacadeEcho } from '../../src/betaflight/echo.js';

const wall = { x: -1, y: 4, z: 0, hx: 1, hy: 4, hz: 8, yaw: 0 };
const spawn = { x: 21, ground: 0, z: 0 };
const pos = { x: 1, y: 1.7, z: 0 };
const none = { fadeDb: 0, echo: 0 };
const freq = 5658;

function model(boxes = [wall], pad = spawn) {
  const link = new FacadeEcho(boxes);
  link.reset(pad);
  return link;
}

test('no echo without a pilot, usable geometry, position or frequency', () => {
  const link = new FacadeEcho([wall]);
  assert.deepEqual(link.sample(pos, freq), none);
  link.reset(spawn);
  for (const f of [undefined, 0, -1, NaN, Infinity]) assert.deepEqual(link.sample(pos, f), none);
  for (const p of [null, {}, { ...pos, z: NaN }]) assert.deepEqual(link.sample(p, freq), none);
  for (const boxes of [[], [null, {}, { ...wall, hx: Infinity }], [{ ...wall, hy: .5 }], [{ ...wall, hz: 1 }]]) {
    assert.deepEqual(model(boxes).sample(pos, freq), none);
  }
  link.reset();
  assert.deepEqual(link.sample(pos, freq), none);
});

test('one specular path, separate PAL envelope and phase-dependent bounded loss', () => {
  const link = model();
  // Two extra metres. A whole number of wavelengths cancels part of
  // the direct signal. Another half wavelength reinforces it instead.
  const destructive = link.sample(pos, 38 * 299.792458 / 2);
  const constructive = link.sample(pos, 38.5 * 299.792458 / 2);
  assert.ok(destructive.fadeDb > 2 && destructive.fadeDb < 3);
  assert.equal(constructive.fadeDb, 0);
  assert.equal(destructive.echo, constructive.echo);
  assert.ok(Math.abs(destructive.echo - (11 / 12) * (20 / 22)) < 1e-10);
  assert.deepEqual(model([wall, wall]).sample(pos, freq), link.sample(pos, freq));
  assert.ok(link.sample({ ...pos, x: 9 }, freq).echo < destructive.echo);
});

test('a finite face must see both endpoints, including after a new start', () => {
  const link = model();
  assert.ok(link.sample(pos, freq).echo > 0);
  assert.deepEqual(link.sample({ ...pos, x: -5 }, freq), none);
  assert.deepEqual(link.sample({ ...pos, y: 9 }, freq), none);
  assert.deepEqual(link.sample({ ...pos, z: 11 }, freq), none);
  link.reset({ ...spawn, x: -15 });
  assert.deepEqual(link.sample(pos, freq), none);
  assert.ok(link.sample({ ...pos, x: -3 }, freq).echo > 0);
  link.reset({ ...spawn, ground: 7 });
  assert.deepEqual(link.sample({ ...pos, y: 8.7 }, freq), none);
});

test('rotated long walls work across negative and positive index cells', () => {
  const yaw = .74, c = Math.cos(yaw), s = Math.sin(yaw);
  const rotate = (x, z) => ({ x: c * x + s * z, z: c * z - s * x });
  for (const offset of [-120, -16, 0, 16, 120]) {
    const box = { ...wall, ...rotate(-1, 0), hz: 130, yaw };
    const link = model([box], { ...spawn, ...rotate(21, offset) });
    const result = link.sample({ ...pos, ...rotate(1, offset) }, freq);
    const baseline = model().sample(pos, freq);
    assert.ok(Math.abs(result.fadeDb - baseline.fadeDb) < 1e-9);
    assert.ok(Math.abs(result.echo - baseline.echo) < 1e-9);
  }
  // Just past a corner, the actual hit is still inside the wall.
  const end = { ...wall, hz: 15 };
  assert.ok(model([end], { x: 4, z: 0 }).sample({ ...pos, x: 3, z: 16.1 }, freq).echo > 0);
});

test('distant stadium stands and short pitch boards leave the field centre clear', () => {
  const boxes = [];
  for (const side of [-1, 1]) {
    boxes.push({ x: 0, y: 12, z: side * 65, hx: 80, hy: 12, hz: 8 });
    boxes.push({ x: side * 86, y: 12, z: 0, hx: 8, hy: 12, hz: 60 });
    boxes.push({ x: 0, y: .53, z: side * 35, hx: 50, hy: .53, hz: .1 });
  }
  const link = model(boxes, { x: -40, ground: 0, z: 0 });
  for (let x = -52; x <= 52; x += 2) {
    for (let z = -34; z <= 34; z += 2) assert.deepEqual(link.sample({ x, y: 2, z }, freq), none);
  }
  assert.ok(link.sample({ x: 0, y: 2, z: 56 }, freq).echo > 0);
});
