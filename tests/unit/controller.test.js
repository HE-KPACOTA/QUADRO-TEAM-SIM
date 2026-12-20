import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../../src/config.js';
import { rcText } from '../../src/ui/controllerText.js';
import {
  assign, binding, commitProfile, controls, detect, deviceKey, draftFor,
  findPad, positions, profile, signal,
} from '../../src/input/controller.js';
import { InputManager } from '../../src/input/InputManager.js';

const makePad = (id = 'RadioMaster TX16S', index = 0) => ({
  id, index, connected: true, mapping: '', axes: [0, 0, -1, 0, -1, -1, .6, 0],
  buttons: [{ pressed: false }, { pressed: false }],
});

test('Controller translations use the same keys', () => {
  for (const dict of Object.values(rcText)) {
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(rcText.ru).sort());
    assert.ok(Object.values(dict).every(s => s.trim()));
  }
});

test('One axis per assignment, explicit release of conflicting switch', () => {
  const d = draftFor(config.input, makePad());
  assign(d, 'roll', 'a1');
  assert.equal(d.pitchAxis, 0);
  assert.equal(d.rollAxis, 1);
  assert.deepEqual(assign(d, 'reset', 'a1'), { busy: 'roll' });
  assert.equal(binding(d, 'reset'), '');
  assert.deepEqual(assign(d, 'roll', 'a4'), { changed: 'arm' });
  assert.equal(binding(d, 'arm'), '');
  assign(d, 'arm', 'b1');
  assert.equal(binding(d, 'arm'), 'b1');
  assign(d, 'arm', '');
  assert.equal(binding(d, 'arm'), '');
});

test('Profiles survive a slot change; unrelated controllers never take over', () => {
  const input = structuredClone(config.input);
  const a = makePad(), b = makePad('Xbox', 1);
  const d = draftFor(input, a);
  assign(d, 'roll', 'a6');
  assert.equal(commitProfile(input, a, d, () => false), false);
  assert.equal(input.controllers, undefined);
  assert.equal(commitProfile(input, a, d, () => true), true);
  const restored = JSON.parse(JSON.stringify(input));
  const otherSlot = makePad(a.id, 3);
  assert.equal(findPad([b, otherSlot], restored.controllers.selected), otherSlot);
  assert.equal(findPad([b], restored.controllers.selected), undefined);
  assert.equal(profile(restored, otherSlot).rollAxis, 6);
  assert.equal(profile(restored, b).rollAxis, 0);
  assert.notEqual(deviceKey(a), deviceKey(b));
});

test('Calibration, dead zone, inversion, spring throttle and all four stick layouts', () => {
  const pad = makePad();
  const p = draftFor(config.input, pad);
  p.calibration.a0 = { min: -.7, center: .1, max: .72 };
  p.deadband = .1;
  pad.axes[0] = .15;
  assert.equal(signal(pad, p, 'roll'), 0);
  pad.axes[0] = .72;
  p.rollInvert = true;
  assert.equal(controls(pad, p).roll, -1);
  pad.axes[2] = 0;
  assert.equal(controls(pad, p).throttle, .5);
  p.springThrottle = true;
  assert.equal(controls(pad, p).throttle, 0);
  pad.axes[2] = 1;
  assert.equal(controls(pad, p).throttle, 1);
  const v = { roll: .2, pitch: .4, yaw: .6, throttle: 1 };
  assert.deepEqual(positions(v, 1), [[.6,.4],[.2,1]]);
  assert.deepEqual(positions(v, 2), [[.6,1],[.2,.4]]);
  assert.deepEqual(positions(v, 3), [[.2,.4],[.6,1]]);
  assert.deepEqual(positions(v, 4), [[.2,1],[.6,.4]]);
});

test('Auto selection ignores noise, ambiguous and previously sampled channels', () => {
  const p = makePad();
  const base = { axes: [...p.axes], buttons: [false, false] };
  p.axes[2] = -.92;
  assert.equal(detect(p, base, false), null);
  p.axes[0] = p.axes[1] = .8;
  assert.equal(detect(p, base, false), null);
  assert.equal(detect(p, base, false, ['a0']).code, 'a1');
  p.buttons[1].pressed = true;
  assert.equal(detect(p, base, true).code, 'b1');
});

test('Actions are suppressed in pause and trigger once per switch movement after release', t => {
  const cfg = structuredClone(config);
  const p = makePad();
  for (const [k, v] of Object.entries({ navigator: { getGamepads: () => [p] }, window: new EventTarget() })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { value: v, configurable: true });
    t.after(() => old ? Object.defineProperty(globalThis, k, old) : delete globalThis[k]);
  }
  const d = draftFor(cfg.input, p);
  assign(d, 'arm', '');
  assign(d, 'reset', 'a7');
  assign(d, 'restart', 'b0');
  assign(d, 'point', 'b1');
  commitProfile(cfg.input, p, d, () => true);
  const quad = { mode: 'hover' };
  const input = new InputManager(cfg, quad);
  const tick = paused => input.update(.02, paused);
  p.buttons[0].pressed = true;
  p.axes[7] = 1;
  tick(true);
  tick(false);
  assert.equal(input.takeReset(), false);
  assert.equal(input.takeTrainingAction(), null);
  p.buttons[0].pressed = false;
  p.axes[7] = -1;
  tick(false);
  p.axes[7] = 1;
  p.axes[5] = 1;
  p.buttons[1].pressed = true;
  tick(false);
  assert.equal(input.takeReset(), true);
  assert.equal(input.takeTrainingAction(), 'point');
  assert.equal(quad.mode, 'angle');
  tick(false);
  assert.equal(input.takeReset(), false);
  assert.equal(input.takeTrainingAction(), null);
  p.buttons[0].pressed = true;
  tick(false);
  assert.equal(input.takeTrainingAction(), 'restart');
});
