import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../../src/config.js';
import { GamepadInput } from '../../src/input/gamepad.js';
import { InputManager } from '../../src/input/InputManager.js';
import { Quad } from '../../src/physics/Quad.js';

// Node 22+ может уже иметь свой navigator. Возвращаем исходные дескрипторы.
function mockBrowser(t, pad) {
  const globals = { window: new EventTarget(), navigator: { getGamepads: () => [null, pad] } };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
}

function radio() {
  return { id: 'Mock TX16S', mapping: '', connected: true,
    axes: [0, 0, -1, 0, -1, -1, 0, 0], buttons: [] };
}

function controls(t, pad = radio()) {
  mockBrowser(t, pad);
  const cfg = structuredClone(config);
  const quad = new Quad(cfg, null, []); // Проверяем только ввод, без вызова step().
  const input = new InputManager(cfg, quad);
  return { pad, input, quad, tick: () => input.update(1 / 60) };
}

test('Пресет RC распознаёт AETR, зону покоя и инверсию газа', (t) => {
  const pad = radio();
  mockBrowser(t, pad);
  const cfg = structuredClone(config);
  const gp = new GamepadInput(cfg);
  pad.axes.splice(0, 4, -1, 1, -0.5, 0.01);
  gp.poll();
  assert.equal(gp.presetName, 'gamepadRC');
  assert.deepEqual([gp.roll, gp.pitch, gp.throttle, gp.yaw], [-1, 1, 0.25, 0]);
  cfg.input.gamepadRC.throttleInvert = true;
  pad.axes[3] = 1;
  gp.poll();
  assert.equal(gp.throttle, 0.75);
  assert.equal(gp.yaw, 1);
});

test('CH5 при высоком газе откладывает запуск до снижения газа', (t) => {
  const { pad, input, quad, tick } = controls(t);
  pad.axes[2] = 1;
  pad.axes[4] = 1;
  tick();
  assert.equal(quad.armed, false);
  assert.equal(input.warn, 'THROTTLE HIGH');
  pad.axes[2] = -1;
  tick();
  assert.equal(quad.armed, true);
  assert.equal(input.warn, '');
  pad.axes[4] = -1;
  tick();
  assert.equal(quad.armed, false);
});

test('CH6 меняет Acro и Angle и сохраняет ручной Hover до переключения', (t) => {
  const { pad, quad, tick } = controls(t);
  tick();
  assert.equal(quad.mode, 'acro');
  quad.mode = 'hover';
  tick();
  assert.equal(quad.mode, 'hover');
  pad.axes[5] = 1;
  tick();
  assert.equal(quad.mode, 'angle');
});

test('Стандартный геймпад нормализует газ и реагирует на нажатие A один раз', (t) => {
  const button = { pressed: false };
  const { pad, input, quad, tick } = controls(t, {
    id: 'Mock Xbox', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: [button],
  });
  tick();
  assert.equal(input.activePresetName, 'gamepadStandard');
  assert.equal(input.sticks.throttle, 0.5);
  pad.axes[1] = 1;
  button.pressed = true;
  tick();
  tick();
  assert.equal(quad.armed, true);
  button.pressed = false;
  tick();
  button.pressed = true;
  tick();
  assert.equal(quad.armed, false);
});

test('При отключении пульта клавиатура заменяет прежние значения осей', (t) => {
  const { pad, input, tick } = controls(t);
  pad.axes[0] = -1;
  tick();
  assert.equal(input.sticks.roll, -1);
  pad.connected = false;
  window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowRight' }));
  tick();
  assert.equal(input.activePresetName, 'keyboard');
  assert.ok(input.sticks.roll > 0);
});
