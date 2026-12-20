import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { prepareQuad, profileInfo } from '../../tools/betaflight/profiles.mjs';
import { fleet } from '../../src/fleet/catalog.js';
import { droneSpec } from '../../src/fleet/specs.js';

async function workspace(t) {
  const temp = await mkdtemp(join(tmpdir(), 'quadro parts '));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const ofs = join(temp, 'source');
  // Unit fixture for the unmodified files copied from an installed OFS tree.
  // This test checks wiring only. The native smoke must load real parts.
  for (const rel of ['README.md', 'imus/tdk-icm-42688p.toml', 'imus/opendrone-imu.toml',
    'barometers/opendrone-baro.toml', 'vtx/opendrone-smartaudio-1w.toml', 'vtx/opendrone-smartaudio-400.toml']) {
    const path = join(ofs, 'library', rel);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, rel);
  }
  return { dir: join(temp, 'runtime'), ofs };
}

const value = (text, key) => JSON.parse(text.split('\n').find(s => s.startsWith(key + ' = ')).slice(key.length + 3));

test('Betaflight fleet uses all-up masses, X geometry, matching ESC telemetry, AETR and separate EEPROM keys', async t => {
  const { dir, ofs } = await workspace(t);
  const files = new Set();
  for (const { id } of fleet) {
    const file = await prepareQuad({ dir, ofs, droneId: id });
    files.add(file);
    const quad = await readFile(file, 'utf8');
    const spec = droneSpec(id);
    const profile = profileInfo(id);
    const diff = await readFile(join(dirname(file), value(quad, 'betaflight_diff')), 'utf8');
    const part = kind => readFile(join(dir, 'library', kind, value(quad, 'frame') + '.toml'), 'utf8');
    const battery = await part('batteries');
    const frame = await part('frames');
    const motor = await part('motors');
    const [x, y] = value(frame, 'motor_positions_frd_m')[0];
    assert.equal(value(frame, 'mass_kg'), spec.massG / 1000);
    assert.ok(Math.abs(2000 * Math.hypot(x, y) - (spec.mm || 200)) < 1e-8);
    assert.equal(value(battery, 'cells'), spec.cells);
    assert.equal(value(battery, 'capacity_mah'), spec.capacityMah ?? 1500);
    assert.equal(value(battery, 'ocv_table')[0][1], 0);
    assert.equal(value(diff, 'set motor_poles'), 2 * value(motor, 'pole_pairs'));
    assert.equal(value(diff, 'set force_battery_cell_count'), spec.cells);
    assert.equal(value(diff, 'set bat_capacity'), profile.capacityMah);
    assert.match(diff, /map AETR1234\n/);
    assert.match(diff, /aux 0 0 0 1700 2100 0 0\naux 1 1 1 1700 2100 0 0/);
    assert.match(diff, /set serialrx_provider = CRSF/);
    assert.match(diff, /set osd_displayport_device = MSP/);
    assert.match(diff, /set failsafe_procedure = DROP/);
    assert.match(quad, /\[fc\]\nkind = "sitl"/);
    assert.match(quad, /\[radio\]\nkind = "elrs"/);
    assert.equal(value(quad, 'yaw_deg'), 0);
    const above = await prepareQuad({ dir, ofs, droneId: id, groundOffset: 12.5 });
    assert.equal(above, file);
    const position = value(await readFile(above, 'utf8'), 'position_ned_m');
    assert.deepEqual(position.slice(0, 2), [0, 0]);
    assert.ok(Math.abs(position[2] + 12.505 + profile.height) < 1e-6);
    assert.equal(await readFile(join(dirname(file), value(quad, 'betaflight_diff')), 'utf8'), diff);
  }
  assert.equal(files.size, fleet.length);
});

test('Betaflight profile selection rejects paths, coercion and invalid ground height', async () => {
  for (const bad of [null, '../void', 'constructor', ['void'], '__proto__', '', undefined]) {
    assert.throws(() => profileInfo(bad), /Unknown/);
  }
  for (const bad of [NaN, Infinity, -1, 5001, '12']) {
    await assert.rejects(prepareQuad({ droneId: 'void', groundOffset: bad }), /groundOffset/);
  }
});
