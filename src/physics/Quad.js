// The flight model. One rigid body integrated at 240 Hz:
// - acro: Betaflight-style rates -> target body angular velocity
// - angle: tilt controller on top of the same rate loop
// - horizon: self-level at center, Acro at large deflections
// - hover: angle + vertical-velocity throttle assist
// Body frame: +X right, +Y up, -Z forward (camera convention).

import { RateLoop } from '../tune/loop.js';
import { levelShare, rateDps, throttleCurve } from '../tune/curves.js';
import { makeProfile } from '../tune/profiles.js';
import * as THREE from 'three';
import { clamp } from '../world/noise.js';
import { collideSphere } from './collision.js';
import { Battery } from './Battery.js';
import { droneSpec } from '../fleet/specs.js';

const D2R = Math.PI / 180;

export class Quad {
  constructor(cfg, terrain, colliders) {
    this.cfg = cfg;
    this.spec = cfg.physics.spec ?? droneSpec('solovey');
    this.battery = new Battery(this.spec);
    this.loop = new RateLoop();
    this.setTune(makeProfile(0, cfg.rates));
    this.terrain = terrain;
    this.colliders = colliders;

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.omega = new THREE.Vector3();   // body-frame rad/s
    this.motor = 0;                     // 0..1 delivered thrust fraction
    this._demand = 0;
    this.armed = false;
    this.crashed = false;
    this.mode = 'angle';
    this.flightTime = 0;
    this.onGround = true;
    this.justCrashed = false;           // one-shot event flag (audio/HUD)
    this.time = 0;

    this._qi = new THREE.Quaternion();
    this._dq = new THREE.Quaternion();
    this._up = new THREE.Vector3();
    this._f = new THREE.Vector3();
    this._vB = new THREE.Vector3();
    this._force = new THREE.Vector3();
    this._wT = new THREE.Vector3();
    this._upD = new THREE.Vector3();
    this._e = new THREE.Euler();
  }

  setRace(active) { this.battery.racing = !!active; }

  setTune(profile) {
    this.tune = structuredClone(profile);
    this.loop.reset();
  }

  reset(spawnX, spawnZ, groundY, yawDeg) {
    this.loop.reset();
    this.battery.reset();
    this.justCrashed = false;
    this._demand = 0;
    this.pos.set(spawnX, groundY + this.cfg.physics.colliderRadius, spawnZ);
    this.vel.set(0, 0, 0);
    this.quat.setFromEuler(this._e.set(0, yawDeg * D2R, 0));
    this.omega.set(0, 0, 0);
    this.motor = 0;
    this.armed = false;
    this.crashed = false;
    this.flightTime = 0;
    this.onGround = true;
  }

  disarm() { this.armed = false; this.loop.reset(); }
  arm() {
    if (this.crashed || this.battery.empty) return false;
    if (!this.armed) this.loop.reset();
    this.armed = true;
    return true;
  }

  get speed() { return this.vel.length(); }
  get altitude() { return this.pos.y - this.terrain.getHeight(this.pos.x, this.pos.z); }

  // Body integration stays at a fixed dt, even if the frame exhausts the
  // substep budget. Charge and OSD must follow the same clock as the timer.
  advanceBattery(seconds, sticks, target) {
    if (!this.armed || this.crashed || seconds <= 0) return;
    this.flightTime += seconds;
    // Hover assist trying to recover height is not a change of stick demand.
    const demand = this.mode === 'hover' ? Math.max(0, 2 * sticks.throttle - 1)
      : (target ?? throttleCurve(sticks.throttle, this.tune));
    this.battery.draw(seconds, demand);
    if (this.battery.empty) {
      this.disarm();
      this.motor = this._demand = this.battery.load = 0;
    }
  }

  step(dt, sticks, activeSeconds = dt) {
    const P = this.cfg.physics;
    const tuning = this.tune;
    if (this.loopMode !== this.mode) {
      this.loop.reset();
      this.loopMode = this.mode;
    }
    this.time += dt;
    const mg = P.mass * P.gravity;
    const maxThrust = P.thrustToWeight * mg;

    // body up in world
    const up = this._up.set(0, 1, 0).applyQuaternion(this.quat);

    // ---------- throttle -> motor target ----------
    let motorTarget = 0;
    if (this.armed && !this.crashed) {
      if (this.mode === 'hover') {
        const H = this.cfg.hover;
        const st = sticks.throttle - 0.5;
        const vzT = Math.abs(st) < H.deadband
          ? 0
          : ((st - Math.sign(st) * H.deadband) / (0.5 - H.deadband)) * H.maxClimb;
        const hoverFrac = (mg / maxThrust) / clamp(up.y, 0.35, 1);
        motorTarget = clamp(hoverFrac + (vzT - this.vel.y) * H.velP * (mg / maxThrust), 0, 1);
      } else {
        motorTarget = throttleCurve(sticks.throttle, tuning);
        motorTarget = Math.max(motorTarget, 0.04); // idle
      }
    }
    const battery = this.battery;
    this.advanceBattery(activeSeconds, sticks, motorTarget);
    if (battery.empty) motorTarget = 0;
    // Apply derating after all assist modes. Even Hover cannot maintain
    // altitude on an empty pack. Keep integrating the body in free fall.
    this._demand += (motorTarget - this._demand) * (dt / (P.motorTau + dt));
    this.motor = this._demand * battery.power;
    battery.load = this.armed ? this.motor : 0;
    const thrust = this.motor * maxThrust * (this.armed && !this.crashed ? 1 : 0);

    // ---------- target body rates ----------
    const wT = this._wT;
    if (this.armed && !this.crashed) {
      const yawRate = -rateDps(sticks.yaw, tuning, 'yaw') * D2R;
      const pitchRate = -rateDps(sticks.pitch, tuning, 'pitch') * D2R;
      const rollRate = -rateDps(sticks.roll, tuning, 'roll') * D2R;
      if (this.mode === 'acro') {
        wT.set(pitchRate, yawRate, rollRate);
      } else {
        const horizon = this.mode === 'horizon';
        const maxT = tuning.angleLimit * D2R;
        const tp = sticks.pitch * maxT;
        const tr = sticks.roll * maxT;
        const upD = this._upD.set(
          Math.sin(tr),
          Math.cos(tp) * Math.cos(tr),
          -Math.sin(tp) * Math.cos(tr)
        ).normalize();
        // heading yaw
        const f = this._f.set(0, 0, -1).applyQuaternion(this.quat);
        const psi = Math.atan2(-f.x, -f.z);
        const c = Math.cos(psi), s = Math.sin(psi);
        const wx = c * upD.x + s * upD.z;
        const wz = -s * upD.x + c * upD.z;
        upD.set(wx, upD.y, wz);
        // world -> body
        upD.applyQuaternion(this._qi.copy(this.quat).invert());
        // Tilt error about the two body axes. Horizon progressively
        // trades auto-level for direct body rates away from stick center.
        const level = horizon ? levelShare(sticks, tuning) : 1;
        const strength = (horizon ? tuning.horizonStrength : tuning.angleStrength) * .14;
        const radial = Math.hypot(upD.x, upD.z);
        const correction = level * strength * Math.atan2(radial, upD.y);
        const side = radial > 1e-8 ? upD.x / radial : 0;
        const forward = radial > 1e-8 ? upD.z / radial : (upD.y < 0 ? 1 : 0);
        wT.set(
          correction * forward + pitchRate * (1 - level),
          yawRate,
          -correction * side + rollRate * (1 - level)
        );
      }

      // Prop wash disturbs the body independently of the commanded
      // rates. This lets the controller reject it instead of tracking it.
      const vUp = this.vel.dot(up);
      const wash = this.motor * clamp((-vUp - 1.8) / 4.5, 0, 1) * P.propwash;
      if (wash > 0) {
        const t = this.time;
        this.omega.x += wash * dt * 20 * (Math.sin(t * 41.3) + Math.sin(t * 23.7)) * 1.4;
        this.omega.z += wash * dt * 20 * (Math.sin(t * 37.1 + 1.7) + Math.sin(t * 19.3)) * 1.4;
      }

      const loop = this.loop;
      loop.begin(dt, motorTarget, tuning);
      const w = this.omega;
      // Frame response changes the available angular acceleration without
      // replacing the player's target rates or editing the PID profile.
      const response = this.spec.response * battery.power;
      w.x += response * (loop.axis('pitch', dt, wT.x, w.x, sticks.pitch, tuning, this.onGround) - w.x);
      w.y += response * (loop.axis('yaw', dt, wT.y, w.y, sticks.yaw, tuning, this.onGround) - w.y);
      w.z += response * (loop.axis('roll', dt, wT.z, w.z, sticks.roll, tuning, this.onGround) - w.z);
    } else {
      this.omega.multiplyScalar(Math.exp(-1.6 * dt));
    }

    // ---------- integrate orientation ----------
    const h = dt / 2;
    this._dq.set(this.omega.x * h, this.omega.y * h, this.omega.z * h, 1).normalize();
    this.quat.multiply(this._dq).normalize();

    // ---------- forces ----------
    up.set(0, 1, 0).applyQuaternion(this.quat);
    const F = this._force.set(0, -mg, 0).addScaledVector(up, thrust);
    // body-frame aerodynamic drag
    const vB = this._vB.copy(this.vel).applyQuaternion(this._qi.copy(this.quat).invert());
    const D = P.dragQuad;
    vB.set(
      -D.x * vB.x * Math.abs(vB.x) - P.dragLinear * vB.x,
      -D.y * vB.y * Math.abs(vB.y) - P.dragLinear * vB.y,
      -D.z * vB.z * Math.abs(vB.z) - P.dragLinear * vB.z
    );
    F.add(vB.applyQuaternion(this.quat));

    this.vel.addScaledVector(F, dt / P.mass);
    if (P.maxSpeed && this.vel.lengthSq() > P.maxSpeed * P.maxSpeed) this.vel.setLength(P.maxSpeed);
    this.pos.addScaledVector(this.vel, dt);

    // ---------- collision ----------
    this.onGround = false;
    const contacts = collideSphere(this.pos, P.colliderRadius, this.terrain, this.colliders);
    for (let i = 0; i < contacts.length; i++) {
      const ct = contacts[i];
      if (ct.pen <= 0) continue;
      this.pos.x += ct.nx * ct.pen;
      this.pos.y += ct.ny * ct.pen;
      this.pos.z += ct.nz * ct.pen;
      const vn = this.vel.x * ct.nx + this.vel.y * ct.ny + this.vel.z * ct.nz;
      if (vn < 0) {
        const impact = -vn;
        if (impact > P.crashSpeed && this.armed && !this.crashed) {
          this.crashed = true;
          this.disarm();
          this.justCrashed = true;
          this.omega.x += Math.sin(this.time * 999) * 14;
          this.omega.z += Math.cos(this.time * 777) * 14;
        }
        const rest = P.restitution * clamp((impact - 0.6) / 2.5, 0, 1);
        // remove normal velocity (+ bounce), damp tangential (friction)
        this.vel.x -= ct.nx * vn * (1 + rest);
        this.vel.y -= ct.ny * vn * (1 + rest);
        this.vel.z -= ct.nz * vn * (1 + rest);
        const f = Math.exp(-P.friction * 14 * dt);
        const vn2 = this.vel.x * ct.nx + this.vel.y * ct.ny + this.vel.z * ct.nz;
        this.vel.x = (this.vel.x - ct.nx * vn2) * f + ct.nx * vn2;
        this.vel.y = (this.vel.y - ct.ny * vn2) * f + ct.ny * vn2;
        this.vel.z = (this.vel.z - ct.nz * vn2) * f + ct.nz * vn2;
        // scrape torque
        this.omega.multiplyScalar(Math.exp(-4 * dt));
      }
      this.onGround = true;
    }

    // rest / sleep
    if (this.onGround && this.motor < 0.06 &&
        this.vel.lengthSq() < 0.09 && this.omega.lengthSq() < 0.5) {
      this.vel.set(0, 0, 0);
      this.omega.set(0, 0, 0);
    }
  }
}
