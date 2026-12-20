import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../../src/config.js';
import { InputManager } from '../../src/input/InputManager.js';
import { Quad } from '../../src/physics/Quad.js';

function flight(t, connected = true) {
  const pad = { id: 'Mock TX16S', index: 0, connected, mapping: '',
    axes: [0, 0, -1, 0, -1, -1, 0, 0], buttons: [] };
  const globals = { window: new EventTarget(), navigator: { getGamepads: () => [pad] } };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
  }
  const cfg = structuredClone(config);
  const terrain = { getHeight: () => 0, getNormal: () => ({ x: 0, y: 1, z: 0 }) };
  const quad = new Quad(cfg, terrain, []);
  quad.reset(0, 0, 0, 0);
  const input = new InputManager(cfg, quad);
  const tick = (paused = false, countdown = false) => input.update(1 / 60, paused, countdown);
  const press = (code = 'KeyP', extra = {}) => {
    for (const type of ['keydown', 'keyup']) {
      window.dispatchEvent(Object.assign(new Event(type), { code, ...extra }));
    }
  };
  tick();
  return { pad, input, quad, tick, press };
}

test('P и F работают без пульта, включая русскую раскладку и удержание P', t => {
  const { quad, tick, press } = flight(t, false);
  press('KeyP', { key: 'з' });
  tick();
  assert.ok(quad.armed);
  press('KeyP', { repeat: true });
  tick();
  assert.ok(quad.armed);
  press('KeyF');
  tick();
  assert.equal(quad.armed, false);
});

test('TX16S с CH5 в OFF позволяет включить моторы с P и взлететь стиком газа', t => {
  const { input, pad, quad, tick, press } = flight(t);
  press();
  tick();
  assert.ok(quad.armed);
  pad.axes[2] = 1;
  for (let frame = 0; frame < 30; frame++) {
    tick();
    for (let i = 0; i < 4; i++) quad.step(config.physics.dt, input.sticks);
  }
  assert.ok(quad.armed && !quad.onGround && quad.altitude > 1);
  press();
  tick();
  assert.equal(quad.armed, false);
});

test('Переключение CH5 в OFF важнее нажатия P, выключение через P сохраняется при CH5 в ON', t => {
  const { pad, quad, tick, press } = flight(t);
  press('KeyF');
  tick();
  assert.ok(quad.armed);
  pad.axes[4] = 1;
  tick();
  assert.ok(quad.armed);
  press();
  tick();
  tick();
  assert.equal(quad.armed, false);
  pad.axes[4] = -1;
  press();
  tick();
  assert.equal(quad.armed, false);
  pad.axes[4] = 1;
  tick();
  assert.ok(quad.armed);
  pad.axes[4] = -1;
  tick(true);
  tick();
  assert.equal(quad.armed, false);
});

test('Высокий газ блокирует P до нового нажатия, сброс отменяет ожидание CH5', t => {
  const { input, pad, quad, tick, press } = flight(t);
  pad.axes[2] = 0;
  press();
  tick();
  assert.equal(input.warn, 'THROTTLE HIGH');
  assert.equal(quad.armed, false);
  pad.axes[2] = -1;
  tick();
  assert.equal(input.warn, '');
  assert.equal(quad.armed, false);
  pad.axes[2] = pad.axes[4] = 1;
  tick();
  assert.equal(input.warn, 'THROTTLE HIGH');
  press('KeyR');
  tick();
  assert.ok(input.takeReset());
  quad.reset(0, 0, 0, 0);
  pad.axes[2] = -1;
  tick();
  assert.equal(quad.armed, false);
});

test('После аварии, отключения и возврата пульта нужен новый сигнал запуска', t => {
  const { input, pad, quad, tick, press } = flight(t);
  quad.crashed = true;
  press();
  tick();
  assert.equal(input.warn, 'RESET FIRST (R)');
  assert.equal(quad.armed, false);
  pad.axes[4] = 1;
  tick();
  quad.reset(0, 0, 0, 0);
  tick();
  assert.equal(quad.armed, false);
  press();
  tick();
  assert.ok(quad.armed);
  pad.connected = false;
  tick();
  assert.equal(quad.armed, false);
  pad.connected = true;
  tick();
  tick();
  assert.equal(quad.armed, false);
  press();
  tick();
  assert.ok(quad.armed);
});

test('Сочетания, ввод текста, потеря фокуса, пауза и отсчёт не откладывают запуск', t => {
  const { quad, tick, press } = flight(t);
  for (const modifier of ['metaKey', 'ctrlKey', 'altKey', 'isComposing']) {
    press('KeyP', { [modifier]: true });
    tick();
    assert.equal(quad.armed, false);
  }
  window.isContentEditable = true;
  press();
  window.isContentEditable = false;
  window.document = { querySelector: () => ({ open: true }) };
  press();
  tick();
  assert.equal(quad.armed, false);
  delete window.document;
  press();
  window.dispatchEvent(new Event('blur'));
  tick();
  assert.equal(quad.armed, false);
  press();
  tick(true);
  tick();
  assert.equal(quad.armed, false);
  press();
  tick(false, true);
  tick();
  assert.equal(quad.armed, false);
});
