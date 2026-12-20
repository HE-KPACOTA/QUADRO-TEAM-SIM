import { attenuation } from './curves.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const rad = Math.PI / 180;

// Simulation units: angular velocity in rad/s, acceleration in rad/s².
// The gains map UI numbers onto this game's actuator, not firmware constants.
class Channel {
  constructor(yaw) {
    this.yaw = yaw;
    this.reset();
  }

  reset() {
    this.sum = this.dRate = this.dCommand = this.drive = 0;
    this.last = this.command = null;
  }

  advance(dt, goal, measured, stick, g, scale, boost, transition, grounded) {
    const error = goal - measured;
    const derivative = this.last === null ? 0 : (measured - this.last) / dt;
    const change = this.command === null ? 0 : (goal - this.command) / dt;
    this.last = measured;
    this.command = goal;
    this.dRate += dt / (.010 + dt) * (derivative - this.dRate);
    this.dCommand += dt / (.018 + dt) * (change - this.dCommand);
    // Dynamic D rises with both commanded and measured acceleration.
    const action = clamp((Math.abs(this.dRate) + .4 * Math.abs(this.dCommand)) / 230, 0, 1);
    const d = g.dMin + (g.dMax - g.dMin) * action;
    const strength = this.yaw ? .62 : 1;
    const pTerm = .76 * strength * g.p * error;
    const damping = .011 * d * this.dRate;
    const ffWeight = transition > 0 ? Math.min(1, Math.abs(stick) / transition) : 1;
    const ff = .0052 * g.ff * clamp(this.dCommand, -500, 500) * ffWeight;
    const base = (pTerm - damping) * scale + ff;
    const limit = this.yaw ? 260 : 405;
    if (grounded || g.i === 0) {
      this.sum = 0;
    } else {
      const proposed = clamp(this.sum + error * dt * 3.8 * g.i * boost, -72, 72);
      // Don't integrate deeper into saturation. Always allow unwinding.
      if ((base + proposed) * Math.sign(error) <= limit) this.sum = proposed;
    }
    const requested = clamp(base + this.sum, -limit, limit);
    this.drive += dt / (.012 + dt) * (requested - this.drive);
    const accel = this.drive - 1.15 * measured;
    return clamp(measured + dt * accel, -2500 * rad, 2500 * rad);
  }
}

export class RateLoop {
  constructor() {
    this.roll = new Channel(false);
    this.pitch = new Channel(false);
    this.yaw = new Channel(true);
    this.reset();
  }

  reset() {
    this.roll.reset();
    this.pitch.reset();
    this.yaw.reset();
    this.reference = null;
    this.boost = 1;
    this.scale = 1;
  }

  // Anti-gravity threshold is a throttle excursion in 1000..2000 units
  // relative to a short (~100 ms) moving reference.
  begin(dt, throttle, tuning) {
    this.reference ??= throttle;
    const jump = 1000 * Math.abs(throttle - this.reference);
    this.reference += dt / (.1 + dt) * (throttle - this.reference);
    this.boost = jump > tuning.antiThreshold ? tuning.antiGravity :
      1 + (this.boost - 1) * Math.exp(-dt / .085);
    this.scale = attenuation(throttle, tuning);
  }

  axis(name, dt, goal, measured, stick, tuning, grounded) {
    return this[name].advance(dt, goal, measured, stick, tuning.pid[name],
      this.scale, this.boost, tuning.ffTransition, grounded);
  }
}
