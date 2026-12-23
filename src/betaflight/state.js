import { Euler, Quaternion, Vector3 } from 'three';

// Presentation state only. Positions and motors are sampled from SITL in pilot.js.
// This object has no arm, PID, battery simulation or integration method.
export class FlightState {
  constructor(cfg, terrain) {
    this.cfg = cfg;
    this.spec = cfg.physics.spec;
    this.terrain = terrain;
    this.sitl = true;
    this.mode = cfg.defaultMode === 'acro' ? 'acro' : 'angle';
    this.pos = new Vector3();
    this.vel = new Vector3();
    this.omega = new Vector3();
    this.quat = new Quaternion();
    this.osdReset = 0;
    this.reset(0, 0, 0, 0);
  }

  get altitude() { return this.pos.y - this.terrain.getHeight(this.pos.x, this.pos.z, this.pos.y); }
  get speed() { return this.vel.length(); }
  setRace(active) { this.battery.racing = !!active; }

  reset(x, z, ground, yaw = 0) {
    this.pos.set(x, ground + (this.restHeight ?? this.cfg.physics.colliderRadius), z);
    this.quat.setFromEuler(new Euler(0, yaw * Math.PI / 180, 0));
    this.vel.set(0, 0, 0);
    this.omega.set(0, 0, 0);
    this.armed = this.crashed = this.justCrashed = false;
    this.time = this.flightTime = this.motor = 0;
    this.fc = null;
    this.onGround = true;
    // Block controls until 'ready' supplies this aircraft's actual battery.
    this.battery = { empty:true, fraction:0, usedMah:0, racing:false };
  }
}
