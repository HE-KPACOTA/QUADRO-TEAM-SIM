import { test } from 'node:test';
import assert from 'node:assert/strict';
import { axes, limits, makeProfile, loadBank, saveBank } from '../../src/tune/profiles.js';

function fakeStorage(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const values = new Map();
  const storage = {
    values, blocked: false,
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (this.blocked) throw new Error('No quota');
      values.set(key, value);
    },
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  return storage;
}

test('Начальные профили · три независимых набора и две кривые на каждой оси', t => {
  const storage = fakeStorage(t);
  const bank = loadBank('type-r');
  assert.equal(bank.active, 0);
  const [classic, smooth, sport] = bank.profiles;
  assert.deepEqual(bank.profiles.map(p => p.type), ['betaflight', 'actual', 'actual']);
  assert.deepEqual(classic.pid.roll, { p: 60, i: 45, dMin: 25, dMax: 35, ff: 90 });
  assert.equal(classic.pid.yaw.p, 100);
  assert.equal(classic.rates.roll.superRate, .74);
  assert.equal(classic.rates.yaw.superRate, .7);
  for (const axis of axes) assert.ok(smooth.rates[axis].max < sport.rates[axis].max);
  classic.pid.roll.p = 5;
  classic.rates.pitch.expo = .9;
  assert.equal(classic.pid.pitch.p, 60);
  assert.equal(sport.pid.roll.p, 60);
  assert.deepEqual(loadBank('type-r').profiles[0], makeProfile());
  assert.equal(storage.values.size, 0);
});

test('Миграция · берём только старые RC Rate, Super Rate и Expo до первого сохранения', t => {
  const storage = fakeStorage(t);
  const legacy = { yaw: { rcRate: 1.04, superRate: .4, expo: .22, max: 1, center: 2 } };
  storage.values.set('fpvsim.settings.v1', JSON.stringify({ rates: legacy }));
  const bank = loadBank('pyro', legacy);
  assert.deepEqual(bank.profiles[0].rates.yaw, {
    ...makeProfile().rates.yaw, rcRate: 1.04, superRate: .4, expo: .22,
  });
  assert.deepEqual(bank.profiles[1], makeProfile(1));
  assert.equal(storage.values.size, 1);
  bank.profiles[0].rates.yaw.rcRate = .97;
  assert.equal(saveBank('pyro', bank), true);
  assert.equal(loadBank('pyro', legacy).profiles[0].rates.yaw.rcRate, .97);
  assert.equal(storage.values.get('fpvsim.settings.v1'), JSON.stringify({ rates: legacy }));
});

test('Сохранение · у каждой модели свои профили, правки черновика не меняют сохранённую версию', t => {
  const storage = fakeStorage(t);
  const bank = loadBank('void');
  bank.active = 2;
  const selected = bank.profiles[2];
  selected.name = 'Крывая №2 · «Лес»!';
  selected.pid.roll.p = 75;
  selected.rates.yaw.max = 975;
  selected.rates.pitch.rcRate = 1.3;
  assert.equal(saveBank('void', bank), true);
  assert.deepEqual([...storage.values.keys()], ['quadro.tune.v1.void']);
  const restored = loadBank('void');
  assert.deepEqual(restored, bank);
  selected.pid.roll.p = 5;
  restored.profiles[2].rates.yaw.max = 200;
  const next = loadBank('void');
  assert.equal(next.profiles[2].pid.roll.p, 75);
  assert.equal(next.profiles[2].rates.yaw.max, 975);
  assert.equal(loadBank('vader').active, 0);
  assert.deepEqual(loadBank('vader').profiles[2], makeProfile(2));
});

test('Валидация · нечитаемый JSON, неверные типы и взаимные ограничения полей', t => {
  const { values } = fakeStorage(t);
  const key = 'quadro.tune.v1.moth26';
  values.set(key, '{');
  assert.deepEqual(loadBank('moth26').profiles[0], makeProfile());
  assert.equal(values.get(key), '{');
  values.set(key, JSON.stringify({ active: -1, profiles: [{
    type: 'invalid', name: '🚁'.repeat(30), pid: { pitch: { p: '32', dMin: 70, dMax: 35 } },
    rates: { yaw: { center: 400, max: 200, superRate: 1.01 } },
    throttleMid: 10, tpaBreakpoint: 5000, antiGravity: null,
  }, null, { name: '  ' }, {}] }));
  const bank = loadBank('moth26');
  const p = bank.profiles[0];
  assert.equal(bank.active, 0);
  assert.equal(bank.profiles.length, 3);
  assert.equal(bank.profiles[2].name, 'Sport');
  assert.equal(p.type, 'betaflight');
  assert.equal(p.name, '🚁'.repeat(24));
  assert.equal(p.pid.pitch.p, 60);
  assert.equal(p.pid.pitch.dMin, 35);
  assert.equal(p.rates.yaw.center, 200);
  assert.equal(p.rates.yaw.superRate, .99);
  assert.equal(p.throttleMid, .95);
  assert.equal(p.tpaBreakpoint, 1990);
  assert.equal(p.antiGravity, 3.5);
  p.pid.yaw.p = NaN;
  p.rates.pitch.max = 6000;
  p.rates.roll.actualExpo = .334;
  p.throttleMid = 0;
  p.tpa = Infinity;
  saveBank('moth26', bank);
  const saved = JSON.parse(values.get(key)).profiles[0];
  assert.equal(saved.pid.yaw.p, 100);
  assert.equal(saved.rates.pitch.max, limits.max[1]);
  assert.equal(saved.rates.roll.actualExpo, .33);
  assert.equal(saved.throttleMid, .05);
  assert.equal(saved.tpa, .2);
});

test('Запрет сохранения · свежий профиль доступен в памяти поверх старого, запись можно повторить', t => {
  const storage = fakeStorage(t);
  const bank = loadBank('solovey');
  assert.equal(saveBank('solovey', bank), true);
  storage.blocked = true;
  bank.active = 1;
  assert.equal(saveBank('solovey', bank), false);
  bank.active = 2;
  assert.equal(loadBank('solovey').active, 1);
  assert.equal(loadBank('type-r').active, 0);
  storage.blocked = false;
  assert.equal(saveBank('solovey', bank), true);
  assert.equal(loadBank('solovey').active, 2);
  storage.values.delete('quadro.tune.v1.solovey');
  assert.equal(loadBank('solovey').active, 0);
});
