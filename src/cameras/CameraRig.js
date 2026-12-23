// FPV (rigid-mounted, uptilted), chase (smoothed follow) and LOS (fixed
// pilot position) cameras. C cycles through them.

import { lensProfile, lensProjection, projectGuide, hasFault } from './TrueLens.js';
import * as THREE from 'three';
import { clamp, lerp } from '../world/noise.js';

export class CameraRig {
  constructor(cfg, droneGroup, terrain, chaseScale = 1, mountOffset = 0) {
    this.mountOffset = mountOffset;
    this.cfg = cfg;
    this.terrain = terrain;
    this.chaseScale = chaseScale;
    this.modes = ['fpv', 'chase', 'los'];
    this.mode = 'fpv';

    this.fpv = new THREE.PerspectiveCamera(cfg.camera.fpvFov, 1, 0.05, 6000);
    this.lensProfile = lensProfile(cfg.physics?.spec);
    if (this.lensProfile) {
      this.fpv.projectLens = v => projectGuide(v,this.fpv);
      this.setLens();
    } else this.applySettings();
    droneGroup.add(this.fpv);

    this.ext = new THREE.PerspectiveCamera(70, 1, 0.05, 6000);
    this.losPos = new THREE.Vector3();
    this._chasePos = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._chaseInit = false;
  }

  get active() { return this.mode === 'fpv' ? this.fpv : this.ext; }

  setLosPosition(x, y, z) { this.losPos.set(x, y, z); }

  setLens(key,value) {
    const p = this.lensProfile;
    if (!p) return;
    if (key === 'hfov') p.hfov = clamp(value,75,160);
    if (key === 'tilt') p.tilt = clamp(value,-120,180);
    const m = this.fpv.lens = lensProjection(p,this.displayAspect || 1);
    this.fpv.aspect = m.tx / m.ty;
    this.fpv.fov = 2 * Math.atan(m.ty) * 180 / Math.PI;
    this.fpv.updateProjectionMatrix();
    this.fpv.rotation.x = THREE.MathUtils.degToRad(p.tilt);
  }

  applySettings() {
    if (this.lensProfile) return this.setLens();
    this.fpv.rotation.x = THREE.MathUtils.degToRad(Math.min(89,this.cfg.camera.fpvTilt + this.mountOffset));
  }

  cycle() {
    this.mode = this.modes[(this.modes.indexOf(this.mode) + 1) % this.modes.length];
    this._chaseInit = false;
  }

  resize(aspect) {
    this.displayAspect = aspect;
    if (this.lensProfile) this.setLens();
    else { this.fpv.aspect = aspect; this.fpv.updateProjectionMatrix(); }
    this.ext.aspect = aspect; this.ext.updateProjectionMatrix();
  }

  update(dt, quad) {
    const C = this.cfg.camera;
    if (this.mode === 'fpv') {
      if (this.lensProfile) {
        const h = quad.hangar || this.cfg.physics.spec.hangar;
        const jitter = hasFault(h,'V06') ? Math.sin((quad.time || 0)*25)*1.7 : 0;
        const shift = hasFault(h,'V05') ? -13 : 0;
        this.fpv.rotation.x = THREE.MathUtils.degToRad(this.lensProfile.tilt + shift + jitter);
        return;
      }
      const targetFov = C.fpvFov + C.speedFov * clamp(quad.speed / 38, 0, 1);
      this.fpv.fov = lerp(this.fpv.fov, targetFov, 1 - Math.exp(-6 * dt));
      this.fpv.updateProjectionMatrix();
      return;
    }
    if (this.mode === 'chase') {
      // follow behind the drone's horizontal velocity (or heading when slow)
      const v = quad.vel;
      const hSpeed = Math.hypot(v.x, v.z);
      let bx, bz;
      if (hSpeed > 2) { bx = -v.x / hSpeed; bz = -v.z / hSpeed; }
      else {
        const f = this._target.set(0, 0, -1).applyQuaternion(quad.quat);
        const fl = Math.hypot(f.x, f.z) || 1;
        bx = -f.x / fl; bz = -f.z / fl;
      }
      // Frame small quads closer on the pad and gradually recover the
      // original field of view around the course as speed increases.
      const follow = lerp(this.chaseScale, 1, clamp(hSpeed / 15, 0, 1));
      const want = this._target.set(
        quad.pos.x + bx * C.chaseDistance * follow,
        quad.pos.y + C.chaseHeight * follow,
        quad.pos.z + bz * C.chaseDistance * follow
      );
      if (!this._chaseInit) { this._chasePos.copy(want); this._chaseInit = true; }
      this._chasePos.lerp(want, 1 - Math.exp(-5 * dt));
      const minY = this.terrain.getHeight(this._chasePos.x, this._chasePos.z, quad.pos.y) + 0.35;
      if (this._chasePos.y < minY) this._chasePos.y = minY;
      this.ext.position.copy(this._chasePos);
      this.ext.lookAt(quad.pos);
      return;
    }
    // LOS: stand at the pad and watch it fly
    this.ext.position.copy(this.losPos);
    this.ext.lookAt(quad.pos);
  }
}
