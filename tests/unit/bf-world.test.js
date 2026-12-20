import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { transform } from '../../map-editor/src/race/course.js';
import { boxes } from '../../map-editor/src/race/shapes.js';
import { worldBoxes } from '../../map-editor/src/model.js';
import { encodeWorld, makeFrame } from '../../src/betaflight/world.js';
import { prepareWorld } from '../../tools/betaflight/world.mjs';

const close = (u, v) => assert.ok(u.distanceTo(v) < 1e-5, u.toArray() + ' vs ' + v.toArray());
const flat = { getHeight: () => 0 };
const spawn = { x: 8, ground: 3, z: -13, yaw: 90 };

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'quadro-world-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

async function readScene(t, data) {
  const dir = await temp(t);
  const toml = await readFile(await prepareWorld({ dir, data }), 'utf8');
  assert.match(toml, /file = "quadro\.glb"/);
  const bytes = await readFile(join(dir, 'quadro.glb'));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  // Undo the file's OFS mesh placement, using its clockwise NED angle.
  const heading = Number(toml.match(/heading_deg = (.+)/)[1]) * Math.PI / 180;
  scene.rotation.y = Math.PI / 2 - heading;
  scene.position.set(spawn.x, spawn.ground - data.groundOffset, spawn.z);
  scene.updateMatrixWorld(true);
  return { scene, toml };
}

test('SITL · NED world, FRD body, quaternion and rotated elevated launch pad', () => {
  const frame = makeFrame(spawn, 7);
  const v = new Vector3(1, 2, -3);
  close(frame.position(v), new Vector3(7, -1, -15));
  close(frame.velocity(v), new Vector3(-1, 3, -2));
  close(frame.rates(v), new Vector3(2, 3, -1));
  const front = new Vector3(0, 0, -1);
  const s = Math.SQRT1_2;
  const pitchUp = frame.attitude({ x: 0, y: s, z: 0, w: s });
  close(front.clone().applyQuaternion(pitchUp), new Vector3(0, 1, 0));
  const yawRight = frame.attitude({ x: 0, y: 0, z: s, w: s });
  close(front.clone().applyQuaternion(yawRight), front);
  const rollRight = frame.attitude({ x: s, y: 0, z: 0, w: s });
  close(new Vector3(1, 0, 0).applyQuaternion(rollRight), new Vector3(0, -1, 0));
});

test('SITL · rotated stadium ladder retains all openings and side panels in the RF mesh', async t => {
  const gate = { type: '11-champ-ladder', x: -18, y: .03, z: 23, yaw: -71, k: 1.15 };
  const colliders = worldBoxes(gate, gate.y, boxes(gate.type));
  const data = encodeWorld({ colliders, terrain: flat }, spawn);
  const { scene, toml } = await readScene(t, JSON.parse(JSON.stringify(data)));
  assert.match(toml, /name = "light"/);
  assert.match(toml, /position_ned_m = \[0.0, 0.0, -4.7\]/);
  for (const slot of [0, 1, 2]) {
    const g = transform(gate, { slot }, flat);
    const normal = new Vector3(...g.normal);
    const origin = new Vector3(...g.center).addScaledVector(normal, -1);
    const hit = new Raycaster(origin, normal, 0, 2);
    assert.equal(hit.intersectObject(scene).length, 0);
    hit.ray.origin.addScaledVector(new Vector3(...g.right), g.w / 2 + .08);
    assert.ok(hit.intersectObject(scene).length > 0);
  }
});

test('SITL · terrain preserves cell diagonal and the valley below the launch pad', async t => {
  const terrain = { size: 2, res: 2, heights: new Float32Array([-6, 2, 0, 3]) };
  const data = encodeWorld({ colliders: [], terrain }, spawn);
  assert.ok(spawn.ground - data.groundOffset < -6);
  const { scene, toml } = await readScene(t, data);
  assert.match(toml, /name = "terrain"/);
  const ray = new Raycaster(new Vector3(-.5, 6, -.5), new Vector3(0, -1, 0));
  close(ray.intersectObject(scene)[0].point, new Vector3(-.5, -2.5, -.5));
});

test('SITL · invalid or oversized geometry is rejected before any files are written', async t => {
  const dir = await temp(t);
  const valid = encodeWorld({ colliders: [], terrain: flat }, spawn);
  for (const bad of [
    { spawn: [0, 0, 0, '0\nfile = "/unexpected"'] },
    { groundOffset: NaN }, { boxes: [[0, 0, 0, 1, -1, 1, 0]] },
    { grid: { n: 448, size: 1, heights: [] } }, { boxes: Array(33334).fill(null) },
  ]) await assert.rejects(prepareWorld({ dir, data: { ...valid, ...bad } }), RangeError);
  assert.deepEqual(await readdir(dir), []);
  const path = await prepareWorld({ dir, data: valid });
  assert.doesNotMatch(await readFile(path, 'utf8'), /meshes/);
});

test('SITL · only the new pad is sent when reusing the city or a height field', () => {
  const world = {colliders:[], terrain:{heights:[2,4,0,1],res:2,size:8}};
  const spawn = {x:3,ground:4,z:2,yaw:25};
  const full = encodeWorld(world,spawn);
  assert.deepEqual(encodeWorld(world,spawn,true), {spawn:full.spawn,groundOffset:full.groundOffset});
  assert.equal(encodeWorld(world,{...spawn,ground:1},true).groundOffset,2);
});
