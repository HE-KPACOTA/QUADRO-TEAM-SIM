// Run with Node's built-in runner. No browser, canvas or game installation required.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { PerspectiveCamera, Raycaster, Vector3 } from 'three';
import { catalog, makeAsset } from '../src/assets.js';
import { Ground, terrainData, SIZE, RES } from '../src/ground.js';
import { generate, obj, parseMap, worldBoxes, blocked, turn, MAX } from '../src/model.js';
import { startFlight } from '../src/flight.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, [a, b].join(' ≠ '));
const withoutIds = doc => ({ ...doc, list: doc.list.map(({ id, ...o }) => o) });
const obstacles = (type, x = 0, z = 0, yaw = 0) =>
  worldBoxes(obj(type, x, z, { yaw }), 0, makeAsset(type).userData.boxes);

test('Шаблоны создают воспроизводимый рельеф и одну стартовую площадку', () => {
  for (const preset of ['flat', 'hills', 'valley', 'demo']) {
    const doc = generate(preset, 'Пробный полёт', 42);
    assert.equal(doc.size, SIZE);
    assert.equal(doc.heights.length, RES * RES);
    assert.equal(doc.list.filter(o => o.type === 'pad' && !o.hidden).length, 1);
    assert.ok(doc.list.length <= MAX);
    assert.equal(new Set(doc.list.map(o => o.id)).size, doc.list.length);
    if (preset === 'flat') assert.ok(doc.heights.every(v => v === 0));
    if (preset === 'demo') {
      assert.deepEqual(withoutIds(generate(preset, doc.name, doc.seed)), withoutIds(doc));
      assert.ok(doc.heights.some(v => v < doc.water));
      for (const type of ['gate', 'warehouse', 'pine', 'container']) {
        assert.ok(doc.list.some(o => o.type === type), type);
      }
    }
  }
  assert.notDeepEqual(terrainData('hills', 42), terrainData('hills', 43));
});

test('Два экспорта и импорта подряд сохраняют сцену и пользовательские правки', () => {
  const original = generate();
  original.water = -3.1;
  original.heights[RES + 2] = 17.12;
  original.list.push(obj('wall', 10, -5, { k: 1.5, yaw: -30, y: 1, locked: true, hidden: true }));
  const first = parseMap(JSON.stringify(original));
  const second = parseMap(JSON.stringify(first));
  // IDs are local to the editing session. Compare semantic content.
  assert.deepEqual(withoutIds(second), withoutIds(original));
  const ids = new Set(second.list.map(o => o.id));
  assert.equal(ids.size, second.list.length);
  assert.ok(!ids.has(obj('crate', 0, 0).id));
});

test('Импорт отклоняет неверную версию, параметры, объекты, рельеф и повторные ID', () => {
  const base = generate('flat');
  const [pad] = base.list;
  const crate = obj('crate', 1, 2);
  const reject = patch => assert.throws(() => parseMap(JSON.stringify({ ...base, ...patch })));
  assert.throws(() => parseMap('{'));
  for (const patch of [
    { version: 2 }, { size: 12 }, { res: 13 }, { name: ' ' }, { sun: 99 },
    { water: '1' }, { seed: 1.5 }, { preset: 'unknown' }, { heights: [] },
    { heights: [...base.heights.slice(1), null] }, { heights: [...base.heights.slice(1), 81] },
    { list: [] }, { list: [pad, obj('pad', 1, 2)] }, { list: [{ ...pad, hidden: true }] },
    { list: [pad, { ...crate, id: pad.id }] }, { list: [pad, null] },
    { list: [pad, ...Array.from({ length: MAX }, () => obj('pine', 5, 5))] },
  ]) reject(patch);
  for (const patch of [
    { type: 'constructor' }, { type: 'unknown' }, { x: SIZE }, { z: -SIZE }, { k: 0 },
    { yaw: 450 }, { color: 'red' }, { locked: 'true' }, { id: 'foreign' },
  ]) reject({ list: [pad, { ...crate, ...patch }] });
});

test('Все элементы каталога имеют геометрию, экземпляры не делят изменяемые коллайдеры', () => {
  assert.equal(new Set(catalog.map(o => o.type)).size, catalog.length);
  for (const { type, color } of catalog) {
    const a = makeAsset(type, color), b = makeAsset(type, color);
    assert.notEqual(a, b);
    assert.notEqual(a.userData.boxes, b.userData.boxes);
    let vertices = 0;
    a.traverse(o => {
      if (!o.isMesh) return;
      const positions = o.geometry.attributes.position;
      assert.ok(positions.array.every(Number.isFinite), type);
      vertices += positions.count;
    });
    assert.ok(vertices > 0, type);
    assert.equal(a.userData.boxes.length > 0, !['bush', 'grass'].includes(type), type);
    for (const box of a.userData.boxes) {
      assert.ok(box.hx > 0 && box.hy > 0 && box.hz > 0, type);
    }
    if (a.userData.boxes.length) assert.notEqual(a.userData.boxes[0], b.userData.boxes[0]);
  }
});

test('Поворот вокруг Y и масштаб совпадают с локальными осями Three.js', () => {
  const item = obj('gate', 10, -4, { yaw: 90, k: 2 });
  const [box] = worldBoxes(item, 3, [{ x: 2, y: 1, z: 3, hx: 2, hy: 1, hz: .3, yaw: 0 }]);
  near(box.x, 16);
  near(box.y, 5);
  near(box.z, -8);
  near(box.hx, 4);
  near(box.s, 1);
  near(box.c, 0);
  assert.equal(box.id, item.id);
  assert.ok(blocked({ x: 16, y: 5, z: -11 }, [box]));
  assert.ok(!blocked({ x: 19, y: 5, z: -8 }, [box]));
  assert.equal(turn(-450), 270);
});

test('Ворота, проход ангара и два проёма крыши свободны, стены и опоры твёрдые', () => {
  const gate = obstacles('gate', 0, 0, 90);
  assert.ok(blocked({ x: 0, y: 2, z: 2.8 }, gate));
  assert.ok(blocked({ x: 0, y: 4.8, z: 0 }, gate));
  for (let x = -1; x <= 1; x += .1) assert.ok(!blocked({ x, y: 2, z: 0 }, gate));
  const hangar = obstacles('warehouse');
  for (let z = -13; z <= 13; z += .1) assert.ok(!blocked({ x: -7, y: 2, z }, hangar));
  for (const x of [-6, 12]) assert.ok(!blocked({ x, y: 10.9, z: 0 }, hangar));
  assert.ok(blocked({ x: 0, y: 10.9, z: 0 }, hangar));
  assert.ok(blocked({ x: 0, y: 2, z: 11.8 }, hangar));
  assert.ok(blocked({ x: -13, y: 2, z: -4 }, hangar));
});

test('Четыре кисти меняют тот же массив, что и поверхность, границы соблюдаются', () => {
  const heights = terrainData('flat');
  const g = new Ground(heights);
  const center = (RES * RES - 1) / 2;
  assert.ok(g.brush('raise', 0, 0, 6, 1));
  near(heights[center], 1);
  near(g.mesh.geometry.attributes.position.getY(center), 1);
  near(g.getHeight(6, 0), 0);
  assert.ok(g.brush('lower', 0, 0, 6, .5));
  near(g.getHeight(0, 0), .5);
  assert.ok(g.brush('smooth', 0, 0, 6, 1));
  assert.ok(g.getHeight(0, 0) < .5);
  near(g.getHeight(2, 0), g.getHeight(-2, 0));
  assert.ok(g.brush('level', 0, 0, 6, 1, 7.25));
  near(g.getHeight(0, 0), 7.25);
  g.brush('level', -SIZE / 2, -SIZE / 2, 6, 1, -60);
  g.brush('level', SIZE / 2, SIZE / 2, 6, 1, 100);
  near(g.getHeight(-SIZE / 2, -SIZE / 2), -35);
  near(g.getHeight(SIZE / 2, SIZE / 2), 80);
  assert.equal(heights.length, RES * RES);
  g.setWater(4);
  near(g.water.position.y, 4);
  g.reset(terrainData('flat'), -1);
  near(g.getHeight(0, 0), 0);
  assert.throws(() => g.reset([0]));
});

test('Высоты и нормали обеих половин ячейки совпадают с пересечением луча', () => {
  const g = new Ground(terrainData('flat'));
  g.brush('level', 2, 0, 2, 1, 5);
  g.brush('level', 0, 2, 2, 1, 1.5);
  g.brush('level', 2, 2, 2, 1, 9);
  for (const [x, z] of [[.25, .75], [1.5, 1.25]]) {
    const ray = new Raycaster(new Vector3(x, 100, z), new Vector3(0, -1, 0));
    const [hit] = ray.intersectObject(g.mesh);
    near(hit.point.y, g.getHeight(x, z));
    near(hit.face.normal.dot(g.getNormal(x, z)), 1);
  }
});

function flight(t, boxes = [], spawn = { x: 0, z: 0, y: 0, yaw: 0 }, water = -2) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const target = new EventTarget();
  Object.defineProperty(globalThis, 'window', { value: target, configurable: true });
  t.after(() => old ? Object.defineProperty(globalThis, 'window', old) : delete globalThis.window);
  const camera = new PerspectiveCamera(88, 1, .05, 1000);
  const session = startFlight({ camera, ground: { getHeight: () => 0 }, boxes, spawn, water });
  t.after(() => session.stop());
  const press = code => target.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  const run = (n = 1, seconds = 1 / 60) => {
    let hud;
    for (let i = 0; i < n; i++) hud = session.update(seconds);
    return hud;
  };
  return { p: camera.position, camera, target, press, run, stop: session.stop };
}

test('Обзор FPV пролетает через ворота и проём ангара, затем останавливается у стены', t => {
  const f = flight(t, [
    ...obstacles('gate', 0, -4),
    ...obstacles('warehouse', 7, -20),
    ...obstacles('wall', 0, -38),
  ]);
  f.press('ArrowUp');
  const hud = f.run(50, .1);
  assert.ok(f.p.z < -37 && f.p.z > -38);
  near(hud.speed, 0);
  near(hud.altitude, 1.4);
  f.press('KeyW');
  f.run(60);
  assert.ok(f.p.z < -39 && f.p.y > 3.5);
  f.press('KeyR');
  near(f.p.y, 1.4);
  near(f.p.z, 0);
  near(f.run().speed, 0);
});

test('Поворот старта, скольжение, вода, край карты и снятие обработчиков FPV', t => {
  const f = flight(t, [], { x: 0, z: 0, y: 0, yaw: 90 }, 3);
  f.press('ArrowUp');
  f.run(40);
  assert.ok(f.p.x < -5);
  near(f.p.z, 0);
  f.press('ArrowRight');
  f.run(30);
  assert.ok(f.p.z < -2);
  f.press('KeyS');
  f.run(300, .1);
  assert.ok(Math.abs(f.p.x) <= SIZE / 2 && Math.abs(f.p.z) <= SIZE / 2);
  assert.ok(f.p.y > 3 && f.p.y < 3.5);
  f.target.dispatchEvent(new Event('blur'));
  near(f.run().speed, 0);
  near(f.camera.fov, 88);
  f.stop();
  for (const event of ['keyup', 'keydown', 'blur']) {
    assert.equal(getEventListeners(f.target, event).length, 0);
  }
});
