import * as T from 'three';
import { makeCar } from './cars.js';
import { buildTrack } from './driftTrack.js';
import { carPoses } from './driftPath.js';

// The trail is sampled from previous moments on the same closed path.
// A seek, pause or reset therefore has no particle simulation to catch up.
function tireSmoke(group) {
  const capacity = 23 * 4;
  const geometry = new T.PlaneGeometry(1, 1);
  const a = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  a.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('puff', a);
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 puff;
      varying vec3 local;
      void main() {
        vec4 mv = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.);
        mv.xy += position.xy * puff.x;
        local = vec3(mat2(puff.z, -puff.w, puff.w, puff.z) * (uv - .5), puff.y);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 local;
      void main() {
        vec2 p = local.xy;
        float mist = .85 + .15 * sin(dot(p, vec2(12., 17.))) * sin(dot(p, vec2(-19., 11.)));
        float weight = max(0., 1. - 4. * dot(p, p));
        gl_FragColor = vec4(.79, .84, .9, weight * weight * local.z * mist);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.InstancedMesh(geometry, mat, capacity);
  mesh.name = 'Дым задних колёс';
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  group.add(mesh);
  const matrix = new T.Matrix4();
  return (seconds, level) => {
    const count = level === 'low' ? 10 : level === 'medium' ? 16 : 23;
    let n = 0;
    const period = 1.06 / count;
    const tick = Math.floor(seconds / period);
    for (let j = count - 1; j >= 0; j--) {
      const t = (tick - j) * period,
        age = seconds - t;
      const poses = carPoses(t);
      for (let i = 0; i < poses.length; i++) {
        const { yaw, x, z, slip } = poses[i];
        if (Math.abs(slip) < 0.07) continue;
        const c = Math.cos(yaw),
          s = Math.sin(yaw);
        for (let side = -1; side <= 1; side += 2) {
          const phase = 1.7 * t + side + i;
          const lateral = (0.78 + age * 0.28) * side;
          const size = 0.82 + age * (3.3 + 0.44 * Math.sin(phase));
          const fade = Math.max(0, 1 - age / 1.06) * Math.min(1, age / 0.056);
          const strength = (Math.abs(slip) * fade * 7.3) / count;
          matrix.makeTranslation(
            x - 1.32 * c + lateral * s + age * 0.88,
            0.18 + age * (0.93 + 0.22 * Math.cos(phase)),
            z + 1.32 * s + lateral * c - age * 0.56
          );
          mesh.setMatrixAt(n, matrix);
          a.setXYZW(n++, size, strength, Math.cos(phase), Math.sin(phase));
        }
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = a.needsUpdate = true;
  };
}

export function buildDrift(group, box, quality = 'high') {
  const changeTrack = buildTrack(group, box, quality);
  const cars = [makeCar(false, quality), makeCar(true, quality)];
  for (const car of cars) group.add(car.group);
  const smoke = tireSmoke(group);
  let prev;
  function update(seconds = 0) {
    if (seconds === prev || !Number.isFinite(seconds)) return;
    prev = seconds;
    const poses = carPoses(seconds);
    for (let i = 0; i < cars.length; i++) {
      const p = poses[i],
        car = cars[i];
      car.group.position.set(p.x, 0.011, p.z);
      car.group.rotation.y = p.yaw;
      car.update(p.slip * 0.82, p.frontSpin, p.slip * 0.052, p.brake, p.rearSpin);
    }
    smoke(seconds, quality);
  }
  function setQuality(level) {
    quality = level;
    changeTrack(level);
    if (Number.isFinite(prev)) smoke(prev, quality);
  }
  setQuality(quality);
  update(0);
  return { update, setQuality };
}
