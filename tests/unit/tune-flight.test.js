import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../../src/config.js';
import { Quad } from '../../src/physics/Quad.js';
import { axes, limits, makeProfile } from '../../src/tune/profiles.js';
import { attenuation, levelShare, rateDps, throttleCurve } from '../../src/tune/curves.js';

const dt = config.physics.dt;
const degrees = 180 / Math.PI;
const neutral = { roll: 0, pitch: 0, yaw: 0, throttle: .35 };
const terrain = { getHeight: () => 0, getNormal: () => assert.fail('Unexpected ground contact') };

function close(value, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(value - expected) <= tolerance, `${value} ≠ ${expected} ± ${tolerance}`);
}

function fly(profile, mode = 'acro') {
  const q = new Quad(structuredClone(config), terrain, []);
  q.reset(0, 0, 750, 0);
  q.mode = mode;
  q.setTune(profile);
  assert.ok(q.arm());
  return q;
}

function step(q, count, input = {}) {
  const sticks = { ...neutral, ...input };
  for (let i = 0; i < count; i++) q.step(dt, sticks);
}

// Identical stick step, changing one setting per run. Read actual body
// rotation in degrees per second, not the setpoint or the graph.
function response(profile, input = {}, mode = 'acro') {
  const q = fly(profile, mode);
  step(q, 24);
  step(q, 6, { roll: .45, ...input });
  return -q.omega.z * degrees;
}

test('Betaflight · максимальная скорость из обоих примеров и нелинейный отклик', () => {
  const p = makeProfile();
  close(rateDps(1, p, 'roll'), 538.46, .005);
  close(rateDps(1, p, 'pitch'), 538.46, .005);
  close(rateDps(-1, p, 'yaw'), -466.67, .005);
  close(rateDps(.5, p, 'roll'), 101.3888888889);
  Object.assign(p.rates.roll, { rcRate: 1, superRate: .6, expo: 0 });
  Object.assign(p.rates.yaw, { rcRate: .96, superRate: .6, expo: 0 });
  close(rateDps(1, p, 'roll'), 500);
  close(rateDps(1, p, 'yaw'), 480);
  p.rates.roll.superRate = .99;
  close(rateDps(2, p, 'roll'), 1998);
});

test('Actual · чувствительность у центра, Expo, предельная скорость и симметрия', () => {
  const p = makeProfile(1);
  Object.assign(p.rates.pitch, { center: 100, max: 700, actualExpo: .6 });
  close(rateDps(1e-8, p, 'pitch') / 1e-8, 100, .0001);
  close(rateDps(.5, p, 'pitch'), 115.625);
  close(rateDps(-1, p, 'pitch'), -700);
  p.rates.pitch.actualExpo = 0;
  close(rateDps(.5, p, 'pitch'), 200);
  for (const profile of [p, makeProfile()]) {
    for (const axis of axes) {
      let prev = 0;
      for (let i = 0; i <= 100; i++) {
        const speed = rateDps(i / 100, profile, axis);
        assert.ok(speed >= prev);
        close(rateDps(-i / 100, profile, axis), -speed);
        prev = speed;
      }
    }
  }
});

test('Acro · профиль меняет скорость по выбранной оси с сохранением других осей', () => {
  for (const profile of [makeProfile(), makeProfile(1)]) {
    for (const [axis, component] of [['roll', 'z'], ['pitch', 'x'], ['yaw', 'y']]) {
      const q = fly(profile);
      step(q, 24);
      step(q, 16, { [axis]: .35 });
      assert.ok(q.omega[component] < 0);
      close(q.omega.length(), Math.abs(q.omega[component]));
    }
  }
  assert.ok(response(makeProfile(2)) > response(makeProfile(1)));
});

test('PID · изменения P, I, D Min, D Max и Feedforward по отдельности меняют отклик крена', () => {
  const reference = response(makeProfile());
  for (const [key, value, direction] of [
    ['p', 25, -1], ['i', 0, -1], ['dMin', 0, 1], ['dMax', 100, -1], ['ff', 0, -1],
  ]) {
    const p = makeProfile();
    p.pid.roll[key] = value;
    const actual = response(p);
    assert.ok((actual - reference) * direction > .01, `${key}: ${actual} / ${reference}`);
  }
  const p = makeProfile();
  p.ffTransition = 1;
  assert.ok(response(p) < reference);
  p.pid.roll.ff = 0;
  close(response(p), response({ ...p, ffTransition: 0 }));
});

test('TPA · линейное ослабление выше порога, Anti-gravity реагирует на скачок газа', () => {
  const p = { ...makeProfile(), tpa: .5, tpaBreakpoint: 1500 };
  close(attenuation(.25, p), 1);
  close(attenuation(.5, p), 1);
  close(attenuation(.75, p), .75);
  close(attenuation(1, p), .5);
  const noTpa = { ...p, tpa: 0 };
  close(response(p), response(noTpa));
  const punch = { throttle: 1 };
  assert.ok(response(p, punch) < response(noTpa, punch));
  const noBoost = { ...p, antiGravity: 1 };
  close(response(p), response(noBoost));
  assert.ok(response(p, punch) > response(noBoost, punch));
  close(response({ ...p, antiThreshold: 900 }, punch), response(noBoost, punch));
});

test('Газ · кривая проходит через Mid и обе границы, Expo влияет на тягу вне Hover', () => {
  const linear = makeProfile();
  const shaped = { ...linear, throttleMid: .3, throttleExpo: .8 };
  for (const t of [0, .3, 1]) close(throttleCurve(t, shaped), t);
  close(throttleCurve(.15, shaped), .24);
  close(throttleCurve(.65, shaped), .44);
  for (const mode of ['acro', 'angle', 'horizon', 'hover']) {
    const a = fly(linear, mode), b = fly(shaped, mode);
    step(a, 240, { throttle: .5 });
    step(b, 240, { throttle: .5 });
    if (mode === 'hover') {
      close(a.motor, b.motor);
      close(a.vel.y, b.vel.y);
      close(b.vel.y, 0, .05);
    } else {
      assert.ok(a.motor > b.motor && a.vel.y > b.vel.y);
    }
  }
});

test('Angle и Hover · ограничение наклона и возврат в горизонт при отпускании стика', () => {
  for (const mode of ['angle', 'hover']) {
    const p = { ...makeProfile(), angleLimit: 25 };
    const q = fly(p, mode);
    step(q, 240, { roll: 1, throttle: .5 });
    close(-2 * Math.atan2(q.quat.z, q.quat.w) * degrees, 25, 1);
    step(q, 240, { throttle: .5 });
    close(q.quat.z, 0, .01);
    assert.ok(response(p, {}, mode) > response({ ...p, angleStrength: 20 }, {}, mode));
  }
});

test('Horizon · центр выравнивает дрон, за границей перехода действует Acro', () => {
  const p = { ...makeProfile(), horizonTransition: 80 };
  close(levelShare(neutral, p), 1);
  close(levelShare({ ...neutral, pitch: -.4, roll: .1 }, p), .5);
  close(levelShare({ ...neutral, roll: .9 }, p), 0);
  close(response(p, { roll: .9 }, 'horizon'), response(p, { roll: .9 }, 'acro'));
  const q = fly(p, 'horizon');
  q.quat.setFromAxisAngle({ x: 0, y: 0, z: 1 }, .55);
  step(q, 240);
  close(q.quat.z, 0, .01);
  const weak = { ...p, horizonStrength: 10 };
  assert.ok(response(weak, {}, 'horizon') < response(p, {}, 'horizon'));
});

test('Сброс, разоружение и смена профиля очищают интегратор и фильтры', () => {
  const p = makeProfile();
  const q = fly(p);
  const fresh = fly(p);
  p.pid.roll.p = 5;
  assert.equal(q.tune.pid.roll.p, 60);
  step(q, 24);
  step(q, 12, { roll: .5, pitch: -.2, yaw: .35, throttle: .9 });
  assert.notEqual(q.loop.roll.sum, 0);
  q.disarm();
  assert.deepEqual(q.loop, fresh.loop);
  q.arm();
  step(q, 12, { pitch: -.3 });
  q.setTune(makeProfile(1));
  assert.deepEqual(q.loop, fresh.loop);
  step(q, 18, { roll: .4 });
  q.reset(0, 0, 750, 0);
  assert.deepEqual(q.loop, fresh.loop);
  assert.equal(q.tune.name, 'Smooth');
  assert.equal(q.omega.length(), 0);
  assert.ok(q.arm());
  step(q, 24);
  step(q, 6, { roll: .45 });
  close(-q.omega.z * degrees, response(makeProfile(1)));
});

test('Граничные параметры · четыре режима сохраняют конечные величины при резких манёврах', () => {
  for (const type of ['betaflight', 'actual']) {
    for (const bound of [0, 1]) {
      const profile = { ...makeProfile(), type };
      for (const group of [profile, ...Object.values(profile.pid), ...Object.values(profile.rates)]) {
        for (const field of Object.keys(group)) if (limits[field]) group[field] = limits[field][bound];
      }
      const q = fly(profile);
      for (const mode of ['acro', 'horizon', 'angle', 'hover']) {
        q.mode = mode;
        for (let i = 0; i < 240; i++) {
          q.step(dt, { roll: i % 12 < 6 ? -1 : 1, pitch: Math.sin(i / 8),
            yaw: Math.cos(i / 5), throttle: i % 30 < 15 ? 0 : 1 });
          assert.ok([...q.pos.toArray(), ...q.vel.toArray(), ...q.omega.toArray(), q.motor].every(Number.isFinite));
          assert.ok(q.motor >= 0 && q.motor <= 1);
          close(q.quat.length(), 1);
        }
      }
    }
  }
});
