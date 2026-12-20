// Project build only. Use the same gamepad profiles, rates and Quad as the
// simulator, but keep the test session and map editor controls separate.
import { MathUtils } from 'three';
import { config } from '../../src/config.js';
import { configureDrone, droneSpec } from '../../src/fleet/specs.js';
import { savedDrone } from '../../src/fleet/catalog.js';
import { loadBank } from '../../src/tune/profiles.js';
import { Quad } from '../../src/physics/Quad.js';
import { InputManager } from '../../src/input/InputManager.js';
import { KeyboardInput } from '../../src/input/keyboard.js';
import { GamepadInput } from '../../src/input/gamepad.js';
import { loadSettings } from '../../src/ui/Menu.js';
import { mountMapOSD } from '../../src/osd/flight.js';

// Keep validation and the test flight on the same model for this editor session.
const pilot = savedDrone().id;
export const pilotRadius = droneSpec(pilot).radius;
export const hint = 'P/F моторы · W/S газ · A/D поворот · Стрелки наклон · M режим · R на старт';

const axes = new Set([
  'KeyW', 'KeyS', 'KeyA', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);
const actions = { KeyP: 'arm', KeyF: 'arm', KeyR: 'reset', KeyM: 'mode' };
const neutral = () => ({ throttle: 0, roll: 0, yaw: 0, pitch: 0 });

function sessionInput(cfg, quad, signal) {
  // The game's KeyboardInput constructor installs anonymous window listeners
  // for the lifetime of the page. Bind the same update/edge methods to
  // session-local state, with removable listeners for the editor instead.
  const keyboard = Object.assign(Object.create(KeyboardInput.prototype), neutral(), {
    cfg: cfg.input.keyboard, keys: new Set(), edges: {},
  });
  const input = Object.assign(Object.create(InputManager.prototype), {
    cfg, quad, keyboard, sticks: neutral(), warn: '', trainingAction: null,
    resetRequested: false, cameraCycle: false, _prevModeLevel: null,
    _prevArmLevel: false, _rcArmPending: false,
  });

  function clearInput() {
    quad.disarm();
    keyboard.keys.clear();
    Object.assign(keyboard, neutral(), { edges: {} });
    input.warn = '';
    input.resetRequested = input.cameraCycle = input._rcArmPending = false;
    input.trainingAction = null;
    // Sample the current switch before resuming so an already high channel
    // never counts as a deliberate off-to-on transition.
    input._prevArmLevel = !!input.gamepad.armLevel;
    input._prevModeLevel = null;
    input.gamepad.takeEdges();
  }

  class SessionPad extends GamepadInput {
    poll() {
      const { name, connected } = this;
      try {
        super.poll();
      } catch (error) {
        if (error.name !== 'SecurityError') throw error;
        this.connected = false;
        this.armLevel = this.modeLevel = null;
      }
      if (connected !== this.connected || (this.connected && name !== this.name)) clearInput();
    }
  }
  input.gamepad = new SessionPad(cfg);
  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (!axes.has(e.code) && !Object.hasOwn(actions, e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (axes.has(e.code)) keyboard.keys.add(e.code);
    else keyboard.edges[actions[e.code]] = true;
  }, { signal });
  window.addEventListener('keyup', e => keyboard.keys.delete(e.code), { signal });
  return { input, clearInput };
}

export function startFlight({ camera, ground, boxes, spawn, water, timer }) {
  const cfg = structuredClone(config);
  loadSettings(cfg);
  configureDrone(cfg, pilot);
  const quad = new Quad(cfg, ground, boxes);
  quad.setRace(!!timer);
  const tuning = loadBank(pilot, cfg.rates);
  quad.setTune(tuning.profiles[tuning.active]);
  const tilt = MathUtils.degToRad(cfg.camera.fpvTilt);
  const controller = new AbortController();
  const { signal } = controller;
  const { input, clearInput } = sessionInput(cfg, quad, signal);
  const { dt: tick, maxSubsteps, colliderRadius } = cfg.physics;
  let elapsed = 0, paused = false, boundary = '';
  let blurred = false, discardTime = !!timer?.counting;
  let osd = null;

  function sync() {
    camera.position.copy(quad.pos);
    camera.quaternion.copy(quad.quat);
    camera.rotateX(tilt);
  }

  function reset() {
    input.gamepad.poll();
    clearInput();
    boundary = '';
    quad.osdReset = (quad.osdReset ?? 0) + 1;
    elapsed = 0;
    quad.mode = cfg.defaultMode || 'angle';
    const surface = Math.max(spawn.y, ground.getHeight(spawn.x, spawn.z));
    quad.reset(spawn.x, spawn.z, surface, spawn.yaw);
    quad.pos.y = surface + colliderRadius;
    timer?.reset(quad.pos);
    sync();
  }

  function syncPause() {
    paused = blurred || !!globalThis.document?.hidden;
    // The first RAF after a tab switch can include minutes in the background.
    discardTime = true;
    input.gamepad.poll();
    clearInput();
  }
  window.addEventListener('blur', () => { blurred = true; syncPause(); }, { signal });
  window.addEventListener('focus', () => { blurred = false; syncPause(); }, { signal });
  globalThis.document?.addEventListener?.('visibilitychange', syncPause, { signal });

  function status() {
    if (paused) return 'Пауза';
    if (quad.battery.empty) return 'АКБ 0% · R';
    if (boundary || quad.crashed) return (boundary || 'Авария') + ' · R';
    if (input.warn === 'THROTTLE HIGH') return 'Снизь газ';
    if (quad.armed) return quad.mode.toUpperCase() + ' · ' + Math.round(input.sticks.throttle * 100) + '%';
    if (input.gamepad.armLevel != null) {
      return input.gamepad.armLevel ? 'Выключи тумблер' : 'Включи тумблер или нажми P';
    }
    return quad.mode.toUpperCase() + ' · P/F старт';
  }

  function update(dt) {
    const seconds = discardTime || !Number.isFinite(dt) ? 0 : Math.max(0, dt);
    discardTime = false;
    dt = paused ? 0 : Math.min(seconds, tick * maxSubsteps);
    if (!paused && !signal.aborted && timer?.counting) {
      // Only restart actions are live. Consume arm edges and latched throttle
      // so releasing the countdown lock cannot launch the drone by itself.
      const { reset: key } = input.keyboard.takeEdges();
      input.gamepad.poll();
      const { reset: pad, restart } = input.gamepad.takeEdges();
      clearInput();
      if (key || pad || restart) reset();
      else timer.sample(quad.pos, seconds);
    } else if (!paused && !signal.aborted) {
      input.update(dt);
      // Requiring a fresh switch change after a high-throttle rejection also
      // prevents an unexpected restart after a crash, reset or reconnection.
      input._rcArmPending = false;
      const training = input.takeTrainingAction?.();
      if (input.takeReset() || training === 'restart') {
        reset();
      } else if (!boundary) {
        elapsed += dt;
        const steps = Math.min(maxSubsteps, Math.floor(elapsed / tick));
        // Physics uses bounded substeps. The race clock uses the entire
        // active frame, including on slow GPUs and frames shorter than tick.
        if (!steps) {
          quad.advanceBattery(seconds, input.sticks);
          if (!quad.crashed && !quad.battery.empty) timer?.sample(quad.pos, seconds);
        }
        for (let i = 0; i < steps; i++) {
          quad.step(tick, input.sticks, seconds / steps);
          elapsed -= tick;
          if (Math.max(Math.abs(quad.pos.x), Math.abs(quad.pos.z)) >= 192) boundary = 'Край карты';
          else if (quad.pos.y <= water) boundary = 'Вода';
          if (boundary) {
            quad.crashed = true;
            quad.disarm();
            quad.vel.set(0, 0, 0);
            break;
          }
          if (!quad.crashed && !quad.battery.empty) timer?.sample(quad.pos, seconds / steps);
        }
      }
      sync();
    }
    osd?.update(dt, quad, input, 'fpv');
    return { speed: quad.speed * 3.6, altitude: quad.altitude, status: status() };
  }

  function stop() {
    controller.abort();
    clearInput();
    osd?.destroy();
    osd = null;
  }

  try {
    reset();
    const host = globalThis.document?.getElementById?.('flying');
    if (host) osd = mountMapOSD(host);
    osd?.update(0, quad, input, 'fpv');
  } catch (error) {
    stop();
    throw error;
  }
  return { update, reset, stop };
}
