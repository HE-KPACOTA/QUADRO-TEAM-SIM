import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3, Quaternion } from 'three';
import { config } from '../../src/config.js';
import { CameraRig } from '../../src/cameras/CameraRig.js';
import { DroneModel } from '../../src/drone/DroneModel.js';
import { defaultId, findDrone, fleet, keepDrone, savedDrone, slot } from '../../src/fleet/catalog.js';

test('Каталог · все шесть моделей однозначно связаны с карточками магазина', () => {
  const products = { 'type-r': 212, void: 425, pyro: 426, moth26: 440, solovey: 305, vader: 428 };
  assert.equal(fleet.length, 6);
  assert.deepEqual(Object.fromEntries(fleet.map(d => [d.id, d.product])), products);
  for (const d of fleet) assert.equal(findDrone(d.id), d);
  assert.equal(defaultId, 'type-r');
  assert.equal(new DroneModel({}, '__proto__').id, defaultId);
});

test('Выбор · отсутствующая запись, неизвестный ID и недоступное хранилище', t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
  } });
  assert.equal(savedDrone().id, defaultId);
  values.set(slot, 'unknown');
  assert.equal(savedDrone().id, defaultId);
  keepDrone('pyro');
  assert.deepEqual([...values], [[slot, 'pyro']]);
  assert.equal(savedDrone().id, 'pyro');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('Denied'); } });
  assert.doesNotThrow(() => keepDrone('void'));
  assert.equal(savedDrone().id, defaultId);
});

test('Разметка площадки · маленький корпус виден над буквой H без сдвига камеры', () => {
  const pad = { x: 4, z: 7, k: 1.5 };
  const model = new DroneModel({}, 'moth26', pad);
  const quad = { pos: new Vector3(4, .16, 7), quat: new Quaternion(),
    armed: false, motor: 0, crashed: false, onGround: true, cfg: config };
  model.update(quad, 1 / 60);
  assert.ok(new Box3().setFromObject(model.group).min.y >= .02 * pad.k);
  assert.equal(model.group.position.y, .16);
  quad.pos.z = 20;
  model.update(quad, 1 / 60);
  assert.ok(Math.abs(new Box3().setFromObject(model.group).min.y) < 1e-6);
});

for (const drone of fleet) test(drone.name + ' · геометрия, камера, винты и подсветка', () => {
  const model = new DroneModel({}, drone.id);
  const { group, body, props, blades, lamps } = model;
  assert.equal(model.id, drone.id);
  assert.equal(group.name, drone.name);
  assert.equal(body.parent, group);
  assert.equal(props.length, 4);
  assert.equal(blades.length, 4);
  assert.ok(lamps.length > 0);
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    assert.ok(mesh.geometry.attributes.position.count > 0);
    for (const attr of Object.values(mesh.geometry.attributes)) {
      assert.ok(attr.array.every(Number.isFinite), mesh.name);
    }
  });
  const size = new Box3().setFromObject(body, true).getSize(new Vector3());
  assert.ok(size.x > .07 && size.x < .6 && size.z > .07 && size.z < .6);
  assert.ok(size.y > .01 && size.y < .25);
  const centers = props.map(p => p.getWorldPosition(new Vector3()));
  assert.equal(new Set(centers.map(c => c.toArray().join(','))).size, 4);
  for (const [i, rotor] of blades.entries()) {
    assert.ok(rotor.getWorldPosition(new Vector3()).distanceTo(centers[i]) < 1e-8);
  }
  const rig = new CameraRig(config, group, { getHeight: () => 0 }, model.chaseScale);
  const quad = { pos: new Vector3(3, .16, 1), quat: new Quaternion(),
    armed: false, motor: 0, crashed: false, onGround: true, cfg: config };
  model.update(quad, 1 / 60);
  group.updateMatrixWorld(true);
  assert.ok(Math.abs(new Box3().setFromObject(body).min.y) < 1e-6);
  assert.deepEqual(rig.active.getWorldScale(new Vector3()).toArray(), [1, 1, 1]);
  assert.ok(rig.active.getWorldPosition(new Vector3()).equals(quad.pos));
  assert.ok(model.chaseScale >= .25 && model.chaseScale <= 1);
  rig.cycle();
  quad.vel = new Vector3();
  rig.update(1 / 60, quad);
  const distance = () => rig.ext.position.z - quad.pos.z;
  assert.ok(Math.abs(distance() - config.camera.chaseDistance * model.chaseScale) < 1e-6);
  if (drone.id === 'moth26') assert.ok(distance() < 1);
  rig.setLosPosition(6, 4, 8);
  rig.cycle();
  rig.update(1 / 60, quad);
  assert.deepEqual(rig.ext.position.toArray(), [6, 4, 8]);
  rig.cycle();
  rig.cycle();
  quad.vel.z = -18;
  rig.update(1 / 60, quad);
  assert.ok(Math.abs(distance() - config.camera.chaseDistance) < 1e-6);
  assert.ok(blades.every(b => b.visible) && props.every(p => !p.visible));
  const levels = lamps.map(m => m.emissiveIntensity);
  const angles = props.map(p => p.rotation.z);
  Object.assign(quad, { armed: true, motor: .7, onGround: false });
  quad.pos.y = 5;
  quad.quat.setFromAxisAngle(new Vector3(0, 1, 0), .5);
  model.update(quad, 1 / 60);
  assert.ok(group.quaternion.equals(quad.quat) && group.position.equals(quad.pos));
  assert.ok(props.every((p, i) => p.visible && p.rotation.z !== angles[i] && !blades[i].visible));
  assert.ok(lamps.every((m, i) => m.emissiveIntensity > levels[i]));
  Object.assign(quad, { armed: false, crashed: true, motor: 0 });
  model.update(quad, 1 / 60);
  assert.ok(props.every((p, i) => !p.visible && blades[i].visible));
  assert.ok(lamps.every(m => m.emissive.getHex() === 0xff2020));
  quad.crashed = false;
  model.update(quad, 1 / 60);
  assert.ok(lamps.every((m, i) => m.emissive.getHex() === m.userData.color && m.emissiveIntensity === levels[i]));
});
