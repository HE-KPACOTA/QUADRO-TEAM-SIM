// Merges keyboard + gamepad into one stick state and owns the arm/mode
// logic (throttle-low arming safety, RC level-triggered switches, warnings).

import { KeyboardInput } from './keyboard.js';
import { GamepadInput } from './gamepad.js';

export class InputManager {
  constructor(cfg, quad) {
    this.cfg = cfg;
    this.quad = quad;
    this.keyboard = new KeyboardInput(cfg);
    this.gamepad = new GamepadInput(cfg);
    this.sticks = { roll: 0, pitch: 0, yaw: 0, throttle: 0 };
    this.warn = '';
    this.resetRequested = false;
    this.trainingAction = null;
    this.cameraCycle = false;
    this._rcArmPending = false;
    this._armSource = undefined;
    this._prevArmLevel = false;
    this._prevModeLevel = null;
  }

  get activeDevice() {
    return this.gamepad.connected ? this.gamepad.name : 'no gamepad — keyboard';
  }
  get activePresetName() {
    return this.gamepad.connected ? this.gamepad.presetName : 'keyboard';
  }

  _tryArm() {
    if (this.quad.crashed || this.quad.battery?.empty) { this.warn = 'RESET FIRST (R)'; return false; }
    if (this.sticks.throttle > this.cfg.input.armThrottleMax) {
      this.warn = 'THROTTLE HIGH';
      return false;
    }
    this.warn = '';
    return this.quad.arm();
  }

  _cycleMode() {
    const order = this.quad.sitl ? ['acro','angle'] : ['acro', 'angle', 'hover'];
    this.quad.mode = order[(order.indexOf(this.quad.mode) + 1) % order.length];
  }

  _updateArm(toggle, blocked) {
    const gp = this.gamepad;
    const source = gp.connected ? gp.name : null;
    const changed = (this._armSource !== undefined || this.quad.sitl === true) && source !== this._armSource;
    this._armSource = source;
    const on = !!gp.armLevel;
    const rise = on && !this._prevArmLevel;
    const fall = !on && this._prevArmLevel;
    this._prevArmLevel = on;

    // A real OFF edge always wins. A stationary OFF switch must not undo
    // a deliberate keyboard toggle. Hot-plug samples never start the motors.
    if (changed || fall || blocked) {
      if ((changed || fall) && this.quad.armed) this.quad.disarm();
      this._rcArmPending = false;
      this.warn = '';
      return;
    }

    if (toggle) {
      this._rcArmPending = false;
      if (this.quad.armed) this.quad.disarm();
      else this._tryArm();
    } else if (on && !this.quad.armed && (rise || this._rcArmPending)) {
      // Only a held RC switch may wait for low throttle. Never queue a
      // key press, a crash or a reset for automatic arming later.
      this._rcArmPending = !this._tryArm() && !this.quad.crashed && !this.quad.battery?.empty;
    }
    if (this.warn === 'THROTTLE HIGH' && this.sticks.throttle <= this.cfg.input.armThrottleMax) this.warn = '';
    if (this.warn === 'RESET FIRST (R)' && !this.quad.crashed && !this.quad.battery?.empty) this.warn = '';
  }

  update(dt, paused = false, countdown = false) {
    this.keyboard.update(dt);
    this.gamepad.poll();

    const gp = this.gamepad;
    if (gp.connected) {
      this.sticks.roll = gp.roll;
      this.sticks.pitch = gp.pitch;
      this.sticks.yaw = gp.yaw;
      this.sticks.throttle = gp.throttle;
    } else {
      this.sticks.roll = this.keyboard.roll;
      this.sticks.pitch = this.keyboard.pitch;
      this.sticks.yaw = this.keyboard.yaw;
      this.sticks.throttle = this.keyboard.throttle;
    }

    // ---- edge-triggered actions (keyboard + standard pads) ----
    const ke = this.keyboard.takeEdges();
    const ge = gp.takeEdges();
    // Monitoring and calibration must not trigger actions in the simulator.
    // Consume edges during pause, including any switch moved by the wizard.
    if (countdown) {
      // Ignore held keyboard controls and require a fresh arming edge at zero.
      this.keyboard.keys.clear();
      this.keyboard.throttle = this.keyboard.pitch = this.keyboard.roll = this.keyboard.yaw = 0;
      if (!paused && (ke.reset || ge.reset || ge.restart)) this.resetRequested = true;
    }
    this._updateArm(ke.arm || ge.arm, paused || countdown || ke.reset || ge.reset || ge.restart);
    if (paused || countdown) {
      this._prevModeLevel = this.quad.sitl && (!this.quad.ready || countdown) ? null : gp.modeLevel;
      return;
    }
    if (ge.restart) this.trainingAction = 'restart';
    else if (ge.point) this.trainingAction = 'point';
    if (ke.mode || ge.mode) this._cycleMode();
    if (ke.reset || ge.reset) this.resetRequested = true;
    if (ke.camera || ge.camera) this.cameraCycle = true;

    if (gp.connected && gp.modeLevel !== null) {
      // mode follows the switch on every flip; a menu-selected mode (e.g.
      // hover) sticks around only until the next flip
      if (gp.modeLevel !== this._prevModeLevel) {
        this.quad.mode = gp.modeLevel ? 'angle' : 'acro';
        this._prevModeLevel = gp.modeLevel;
      }
    }
  }

  takeTrainingAction() {
    const action = this.trainingAction;
    this.trainingAction = null;
    return action;
  }

  takeReset() { const r = this.resetRequested; this.resetRequested = false; return r; }
  takeCameraCycle() { const c = this.cameraCycle; this.cameraCycle = false; return c; }
}
