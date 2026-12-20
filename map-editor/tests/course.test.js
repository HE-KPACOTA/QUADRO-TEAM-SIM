import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, obj, parseMap, sprint } from '../src/model.js';
import { assign, autoRole, dropRefs, issue, reverse, route, transform, worldSteps } from '../src/race/course.js';
import { RaceTimer } from '../src/race/timer.js';

const flat = { getHeight: () => 0 };
const validate = doc => issue(doc, worldSteps(doc, flat), .16);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' ≠ ' + expected);
const vector = (actual, expected) => expected.forEach((v, i) => close(actual[i], v));

function ladderCourse() {
  const doc = generate('flat');
  const gate = obj('03-open-ladder', 3, 5);
  doc.list.push(gate);
  assign(doc, gate, 2, 'start');
  assign(doc, gate, 0, 'cp');
  assign(doc, gate, 1, 'finish');
  return { doc, gate };
}

test('Смена роли не вытесняет занятый старт или финиш и сохраняет сторону входа', () => {
  const { doc, gate } = ladderCourse();
  reverse(doc, doc.race.points[0]);
  const before = route(doc);
  for (const role of ['start', 'finish']) {
    assert.equal(assign(doc, gate, 0, role), false);
    assert.deepEqual(route(doc), before);
  }
  assert.ok(assign(doc, gate, 2, 'cp'));
  assert.ok(assign(doc, gate, 0, 'start'));
  assert.ok(assign(doc, gate, 0, 'start'));
  assert.deepEqual(route(doc).map(p => [p.role, p.slot, p.reverse]), [
    ['start', 0, true], ['cp', 2, false], ['finish', 1, false]
  ]);
  assert.ok(assign(doc, gate, 1, ''));
  assert.equal(doc.race.finish, null);
  assert.equal(autoRole(doc, '07-open-timing'), 'finish');
});

test('Каждый проём одних ворот имеет независимое направление входа', () => {
  const { doc } = ladderCourse();
  reverse(doc, route(doc)[1]);
  reverse(doc, route(doc)[2]);
  reverse(doc, route(doc)[1]);
  const steps = worldSteps(doc, flat);
  assert.deepEqual(steps.map(p => p.reverse), [false, false, true]);
  assert.deepEqual(steps.map(p => p.normal[2]), [-1, -1, 1]);
  assert.ok(steps[0].center[1] > steps[2].center[1] && steps[2].center[1] > steps[1].center[1]);
});

test('Удаление объекта убирает все его роли и перенумеровывает оставшиеся точки', () => {
  const { doc, gate } = ladderCourse();
  const marker = obj('race-marker', 4, 8);
  doc.list.push(marker);
  assign(doc, marker, 0, 'cp');
  dropRefs(doc, new Set([gate.id]));
  assert.deepEqual(route(doc), [{ id: marker.id, slot: 0, reverse: false, role: 'cp', number: 1 }]);
  assert.equal(autoRole(doc, '07-open-timing'), 'start');
});

test('Скрытые и заблокированные объекты, флаги и отсутствующие проёмы нельзя назначить', () => {
  const doc = generate('flat');
  for (const props of [{ locked: true }, { hidden: true }]) {
    assert.equal(assign(doc, obj('gate', 0, 0, props), 0, 'cp'), false);
  }
  assert.equal(assign(doc, obj('24-feather-flag', 0, 0), 0, 'cp'), false);
  assert.equal(assign(doc, obj('race-marker', 0, 0), 1, 'cp'), false);
  assert.deepEqual(route(doc), []);
});

test('Проверка маршрута учитывает роли, видимость, размер проёма и границы карты', () => {
  const doc = generate('flat');
  const gate = obj('29-whoop-gate', 0, 0);
  const start = obj('gate', 0, 12);
  const finish = obj('race-marker', 0, -12);
  doc.list.push(gate, start, finish);
  assert.match(validate(doc), /старт/);
  assign(doc, start, 0, 'start');
  assert.match(validate(doc), /чекпоинт/);
  assign(doc, gate, 0, 'cp');
  assert.match(validate(doc), /финиш/);
  assign(doc, finish, 0, 'finish');
  gate.hidden = true;
  assert.match(validate(doc), /видимость/);
  gate.hidden = false;
  gate.k = .5;
  assert.match(validate(doc), /мал/);
  gate.k = 1;
  gate.x = doc.size / 2;
  assert.match(validate(doc), /границ/);
  gate.x = 0;
  gate.locked = true;
  assert.equal(validate(doc), '');
});

test('Поворот, масштаб и высота над рельефом учитываются у обоих проёмов угловых ворот', () => {
  const gate = obj('16-champ-offset90', 10, -3, { yaw: 90, k: 2, y: 1 });
  const ground = { getHeight: (x, z) => x + z };
  const top = transform(gate, { slot: 0 }, ground);
  vector(top.center, [10, 8 + 2 * 3.3528, -3 - 2 * 1.524]);
  vector(top.normal, [0, 0, 1]);
  vector(top.right, [-1, 0, 0]);
  close(top.w, 2 * 2.1336);
  close(top.h, 2 * 1.8288);
  const low = transform(gate, { slot: 1, reverse: true }, ground);
  vector(low.center, [10 + 2 * 1.524, 8 + 2 * .9144, -3]);
  vector(low.normal, [-1, 0, 0]);
  vector(low.right, [0, 0, 1]);
});

test('Наклонный и вертикальный пролёты сохраняют единичную нормаль при масштабировании', () => {
  const props = { yaw: 90, k: 1.5, y: 3 };
  const dive = transform(obj('13-champ-dive', 0, 0, props), { slot: 0 }, flat);
  vector(dive.normal, [.3, -Math.sqrt(.91), 0]);
  vector(dive.center, [0, 3 + 1.5 * 4.1148, 0]);
  const launch = transform(obj('14-champ-launch', 0, 0, props), { slot: 0, reverse: true }, flat);
  vector(launch.normal, [0, -1, 0]);
  vector(launch.center, [0, 3 + 1.5 * 4.572, 0]);
  const open = transform(obj('12-champ-topless', 0, 0, props), { slot: 2 }, flat);
  assert.equal(open.h, Infinity);
  close(open.bottom, 3 + 1.5 * 2 * (1.8288 + .6096));
});

test('Повторный импорт переносит роли, порядок и стороны на новые ID объектов', () => {
  const { doc, gate } = ladderCourse();
  reverse(doc, doc.race.finish);
  const marker = obj('race-marker', 7, 8);
  doc.list.push(marker);
  assign(doc, marker, 0, 'cp');
  const copy = parseMap(JSON.stringify(parseMap(JSON.stringify(doc))));
  const [, nextGate, nextMarker] = copy.list;
  assert.notEqual(nextGate.id, gate.id);
  assert.notEqual(nextMarker.id, marker.id);
  const ids = new Map([[gate.id, nextGate.id], [marker.id, nextMarker.id]]);
  assert.deepEqual(route(copy), route(doc).map(p => ({ ...p, id: ids.get(p.id) })));
  assert.equal(validate(copy), '');
});

for (const [problem, change] of [
  ['нет такого проёма', p => { p.slot = 3; }],
  ['дробный индекс', p => { p.slot = .5; }],
  ['нет объекта', p => { p.id = 'o999999999'; }],
  ['проём уже занят стартом', p => { p.slot = 2; }],
  ['строка вместо флага инверсии', p => { p.reverse = 'false'; }]
]) {
  test('Импорт отклоняет повреждённую гонку — ' + problem, () => {
    const { doc } = ladderCourse();
    change(doc.race.points[0]);
    assert.throws(() => parseMap(JSON.stringify(doc)), /маршрут/);
  });
}

test('Спринт засчитывает финиш только после двух чекпоинтов и в разрешённую сторону', () => {
  const doc = parseMap(JSON.stringify(sprint()));
  assert.equal(validate(doc), '');
  const steps = worldSteps(doc, flat);
  assert.deepEqual(steps.map(p => p.role), ['start', 'cp', 'cp', 'finish']);
  const timer = new RaceTimer(steps);
  const fly = (z, x = 0) => timer.sample({ x, y: 1.8, z }, 1);
  fly(-18);
  fly(18); // Вся трасса в обратном направлении.
  assert.equal(timer.index, 0);
  fly(-10);
  assert.equal(timer.index, 3);
  fly(-10, 5);
  fly(-18, 5); // Облёт финиша сбоку.
  fly(-18);
  fly(-12);
  assert.equal(timer.message, 'reverse');
  assert.equal(timer.index, 3);
  fly(-18);
  assert.equal(timer.message, 'finish');
  assert.equal(timer.index, 4);
  assert.equal(timer.splits.length, 4);
  assert.ok(timer.elapsed > 0);
});
