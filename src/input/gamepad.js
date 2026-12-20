import { controls, findPad, presetName, profile, scanPads, signal } from './controller.js';

const actions = ['arm', 'mode', 'reset', 'camera', 'restart', 'point'];

export class GamepadInput {
  constructor(cfg) {
    this.cfg = cfg.input;
    this.connected = false;
    this.name = '';
    this.presetName = null;
    this.rawAxes = [];
    this.roll = this.pitch = this.yaw = this.throttle = 0;
    this.armLevel = this.modeLevel = null;
    this.edges = {};
    this._held = {};
  }

  poll() {
    const { pads, blocked } = scanPads();
    this.blocked = blocked;
    const gp = findPad(pads, this.cfg.controllers?.selected);
    if (!gp) {
      this.connected = false;
      this.armLevel = this.modeLevel = null;
      this.name = '';
      this.current = null;
      this.rawAxes = [];
      this._held = {};
      this.edges = {};
      return;
    }
    const p = profile(this.cfg, gp);
    this.connected = true;
    this.name = gp.id;
    this.current = p;
    this.presetName = presetName(gp);
    this.rawAxes = Array.from(gp.axes);
    Object.assign(this, controls(gp, p));

    // RC arm/mode use switch levels. All other actions fire only on a rising edge.
    const rc = this.presetName === 'gamepadRC';
    this.armLevel = this.modeLevel = null;
    for (const key of actions) {
      const value = signal(gp, p, key);
      const high = value !== null && value > (p[key + 'Threshold'] ?? .5);
      if (rc && (key === 'arm' || key === 'mode')) {
        this[key + 'Level'] = value === null ? null : high;
      } else if (high && !this._held[key]) {
        this.edges[key] = true;
      }
      this._held[key] = high;
    }
  }

  takeEdges() {
    const edges = this.edges;
    this.edges = {};
    return edges;
  }
}
