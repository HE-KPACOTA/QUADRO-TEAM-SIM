import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../../src/config.js';
import { droneSpec, configureDrone } from '../../src/fleet/specs.js';
import { Quad } from '../../src/physics/Quad.js';
import { readings, sample } from '../../src/osd/telemetry.js';

const dt = config.physics.dt;
const terrain = { getHeight: () => 0, getNormal: () => ({ x: 0, y: 1, z: 0 }) };
const sticks = { throttle: .5, roll: 0, pitch: 0, yaw: 0 };
const high = { ...sticks, throttle: 1 };
const near = (a, b, delta = 1e-7) => assert.ok(Math.abs(a - b) < delta, a + ' ≠ ' + b);
const pilots = [
  // id, class, empty, loaded, cells, mAh, km/h, race, calm, props, tilt used in speed test
  ['moth26', 75, 35, 60, 1, 500, 40, 3, 5, null, 57],
  ['pyro', 130, 80, 120, 3, 550, 130, 6, 9, 3, 64],
  ['void', 200, 230, 800, 6, 1400, 190, 5, 8, 5, 69],
  ['type-r', 200, 230, 800, 6, 1400, 190, 5, 8, 5, 69],
  ['vader', 330, 735, 900, 6, 2300, 90, 10, 15, 7, 58],
];

function pilot(id, racing = false) {
  const cfg = structuredClone(config);
  configureDrone(cfg, id);
  const q = new Quad(cfg, terrain, []);
  q.setRace(racing);
  q.reset(0, 0, 2000, 0);
  q.mode = 'hover';
  assert.ok(q.arm());
  return q;
}

function advance(q, ticks, input = sticks) {
  for (let i = 0; i < ticks; ++i) q.step(dt, input);
}

for (const [id, mm, dryG, massG, cells, capacityMah, kmh, race, calm, propIn, pitch] of pilots) {
  test(id + ' · размеры, масса, заряд, разгон и предел скорости', () => {
    const q = pilot(id);
    const s = droneSpec(id);
    assert.deepEqual([s.mm, s.dryG, s.massG, s.cells, s.capacityMah, s.kmh, s.propIn],
      [mm, dryG, massG, cells, capacityMah, kmh, propIn]);
    near(q.cfg.physics.mass, massG / 1000);
    near(q.cfg.physics.colliderRadius, (mm + (propIn ? 25.4 * propIn : 40)) / 2000);
    near(q.battery.voltage, 4.2 * cells);
    near(q.battery.remainingMah, capacityMah);
    q.mode = 'acro';
    q.quat.setFromAxisAngle({ x:1, y:0, z:0 }, -pitch * Math.PI / 180);
    for (let i = 0; i < 8 / dt; ++i) {
      q.step(dt, high);
      assert.ok(q.speed * 3.6 <= kmh + 1e-7);
    }
    near(q.speed * 3.6, kmh);
    assert.ok(-q.vel.z * 3.6 > .995 * kmh);
    const osd = sample(q, { sticks:high }, 'fpv', {});
    near(osd.voltage, q.battery.voltage);
    const r = readings(osd, { limits: {voltage:14} }, 'en');
    assert.equal(r.values.cell, (q.battery.voltage / cells).toFixed(2) + ' V');
    assert.equal(r.values.warning, '');
  });

  test(id + ' · разряд в гонке и в свободном висении, гравитация после отключения, сброс', () => {
    for (const [racing, minutes] of [[true, race], [false, calm]]) {
      const q = pilot(id, racing);
      const ticks = minutes * 60 / dt;
      advance(q, ticks / 2);
      near(q.battery.remainingMah, capacityMah / 2);
      assert.ok(q.armed && q.battery.power === 1);
      q.disarm();
      advance(q, 10);
      near(q.battery.remainingMah, capacityMah / 2);
      assert.ok(q.arm());
      advance(q, ticks / 2 - 1);
      assert.ok(q.armed && q.battery.fraction > 0);
      assert.ok(q.vel.y < 0 && q.pos.y > 1000);
      q.step(dt, sticks);
      near(q.flightTime, minutes * 60);
      assert.ok(!q.armed && q.battery.empty && !q.arm());
      assert.equal(q.motor, 0);
      assert.equal(q.battery.remainingMah, 0);
      const y = q.pos.y;
      advance(q, 240, high);
      assert.ok(q.pos.y < y - 1 && q.motor === 0);
      const live = sample(q, { sticks }, 'fpv', {});
      const r = readings(live, { limits:{voltage:14} }, 'ru');
      assert.equal(r.values.battery, '0%');
      assert.match(r.values.warning, /АКБ.*R/);
      q.reset(0, 0, 0, 0);
      near(q.pos.y, q.spec.radius);
      assert.ok(!q.armed && q.battery.fraction === 1 && q.arm());
      assert.equal(q.battery.racing, racing);
    }
  });
}

test('Тяга снижается только ниже 10%, одинаковый газ не компенсирует разряд', () => {
  const q = pilot('void', true);
  q.mode = 'acro';
  advance(q, 240, high);
  q.battery.draw(q.battery.raceSeconds * .89 - 1, 1);
  assert.equal(q.battery.power, 1);
  near(q.motor, 1);
  q.battery.draw(q.battery.raceSeconds * .06, 1);
  q.step(dt, high);
  near(q.motor, .5, .001);
  assert.match(readings(sample(q, { sticks:high }, 'fpv', {}), {}, 'ru').values.warning, /ТЯГА/);
  const charged = q.battery.fraction;
  q.setRace(false);
  assert.equal(q.battery.fraction, charged);
  q.setRace(true);
  for (let i = 1; i < 15 * 240; ++i) {
    const before = q.motor;
    q.step(dt, high);
    assert.ok(q.motor < before);
  }
  assert.ok(q.battery.empty && !q.armed);
});

test('Классы по-разному реагируют на один стик, конфигурация тренера восстанавливается', () => {
  const rates = new Set(), climbs = new Set();
  for (const id of ['moth26', 'pyro', 'void', 'vader']) {
    const q = pilot(id);
    q.mode = 'acro';
    advance(q, 8, { ...high, roll:.5 });
    rates.add(q.omega.z.toFixed(3));
    climbs.add(q.vel.y.toFixed(3));
  }
  assert.equal(rates.size, 4);
  assert.equal(climbs.size, 4);
  const cfg = structuredClone(config);
  configureDrone(cfg, 'moth26');
  configureDrone(cfg, 'solovey');
  assert.equal(cfg.physics.spec.mm, 0);
  for (const key of ['mass','thrustToWeight','colliderRadius','motorTau','dragQuad','dragLinear']) {
    assert.deepEqual(cfg.physics[key], config.physics[key]);
  }
});

test('При 10 FPS отсечка VOID наступает на пятой минуте, даже если физика ограничена', () => {
  const q = pilot('void', true);
  const limit = config.physics.maxSubsteps;
  assert.ok(limit * dt < .1);
  // A frame shorter than the physics tick must still consume its share.
  q.advanceBattery(.001, sticks);
  near(q.battery.fraction, 1 - .001 / 300);
  q.reset(0, 0, 2000, 0);
  q.arm();
  for (let frame = 0; frame < 3000; ++frame) {
    for (let i = 0; i < limit; ++i) q.step(dt, sticks, .1 / limit);
    if (frame === 2849) near(q.battery.power, .5);
    if (frame < 2999) assert.ok(q.armed);
  }
  near(q.flightTime, 300);
  assert.ok(q.battery.empty && !q.armed && q.motor === 0);
});
