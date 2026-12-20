// Standalone map inspection. This is a damped camera, not the Quad flight model.
import { MathUtils, Vector3 } from 'three';

export const hint = 'W/S высота · A/D поворот · Стрелки движение · R на старт';

const radius = 0.22;
const limit = 192 - radius;
const controls = new Set([
  'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyR',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);

export function startFlight({ camera, ground, boxes, spawn, water, timer }) {
  const keys = new Set();
  const controller = new AbortController();
  const opts = { signal: controller.signal };
  const velocity = new Vector3();
  const p = camera.position;
  const floor = (x, z) => Math.max(water, ground.getHeight(x, z));
  const axis = (plus, minus) => Number(keys.has(plus)) - Number(keys.has(minus));
  let heading, turn, bank, pitch, status;

  function reset() {
    keys.clear();
    p.set(spawn.x, Math.max(spawn.y, floor(spawn.x, spawn.z)) + 1.4, spawn.z);
    timer?.reset(p);
    heading = MathUtils.degToRad(spawn.yaw);
    turn = bank = pitch = 0;
    velocity.set(0, 0, 0);
    camera.rotation.set(0, heading, 0, 'YXZ');
    status = 'Обзор FPV';
  }

  window.addEventListener('keydown', e => {
    if (!controls.has(e.code) || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyR') reset();
    else keys.add(e.code);
  }, opts);
  window.addEventListener('keyup', e => keys.delete(e.code), opts);
  window.addEventListener('blur', () => {
    keys.clear();
    velocity.set(0, 0, 0);
    turn = 0;
  }, opts);

  // Resolve the shallowest penetration in each box's frame. Cancel just
  // the inward speed, so a glancing hit lets the camera slide along a wall.
  function contact(b) {
    const dy = p.y - b.y;
    const vertical = b.hy + radius - Math.abs(dy);
    if (vertical <= 0) return;
    const dx = p.x - b.x, dz = p.z - b.z;
    const u = dx * b.c - dz * b.s;
    const du = b.hx + radius - Math.abs(u);
    if (du <= 0) return;
    const v = dx * b.s + dz * b.c;
    const dv = b.hz + radius - Math.abs(v);
    if (dv <= 0) return;
    if (vertical <= du && vertical <= dv) {
      p.y += (dy >= 0 ? vertical : -vertical);
      if (dy * velocity.y < 0) velocity.y = 0;
    } else {
      const direction = (du < dv ? u : v) >= 0 ? 1 : -1;
      const nx = direction * (du < dv ? b.c : b.s);
      const nz = direction * (du < dv ? -b.s : b.c);
      const depth = Math.min(du, dv);
      p.x += depth * nx;
      p.z += depth * nz;
      const inward = Math.min(0, velocity.x * nx + velocity.z * nz);
      velocity.x -= inward * nx;
      velocity.z -= inward * nz;
    }
    status = 'Препятствие';
  }

  function update(dt) {
    dt = MathUtils.clamp(dt, 0, 0.1);
    const forward = axis('ArrowUp', 'ArrowDown');
    const right = axis('ArrowRight', 'ArrowLeft');
    const speed = 13 / Math.max(1, Math.hypot(forward, right));
    turn = MathUtils.damp(turn, axis('KeyA', 'KeyD') * 1.9, 12, dt);
    heading += turn * dt;
    const c = Math.cos(heading), s = Math.sin(heading);
    velocity.x = MathUtils.damp(velocity.x, (right * c - forward * s) * speed, 6, dt);
    velocity.z = MathUtils.damp(velocity.z, (-forward * c - right * s) * speed, 6, dt);
    velocity.y = MathUtils.damp(velocity.y, axis('KeyW', 'KeyS') * 7, 9, dt);
    bank = MathUtils.damp(bank, -0.13 * right + 0.055 * turn, 7, dt);
    pitch = MathUtils.damp(pitch, -0.065 * forward + 0.018 * velocity.y, 7, dt);
    camera.rotation.set(pitch, heading, bank, 'YXZ');
    status = 'Обзор FPV';

    // Keep every segment shorter than a camera radius, even on a slow GPU.
    const steps = Math.max(1, Math.ceil(velocity.length() * dt / (radius * 0.7)));
    const stepSeconds = dt / steps;
    for (let i = 0; i < steps; i++) {
      p.addScaledVector(velocity, stepSeconds);
      for (const b of boxes) contact(b);
      for (const key of ['x', 'z']) {
        if (Math.abs(p[key]) <= limit) continue;
        p[key] = Math.sign(p[key]) * limit;
        velocity[key] = 0;
        status = 'Край карты';
      }
      const bottom = floor(p.x, p.z) + radius;
      if (p.y < bottom) {
        p.y = bottom;
        velocity.y = Math.max(0, velocity.y);
      } else if (p.y > 160) {
        p.y = 160;
        velocity.y = Math.min(0, velocity.y);
      }
      timer?.sample(p, stepSeconds);
    }
    return { speed: velocity.length() * 3.6, altitude: p.y - floor(p.x, p.z), status };
  }

  reset();
  return { update, reset, stop: () => controller.abort() };
}
