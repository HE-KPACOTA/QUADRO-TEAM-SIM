// OFS v18, quad schema 6. Only the simulator's named airframes may select
// files. No user-supplied path, executable, or Betaflight CLI input.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { videoProfile } from '../../src/betaflight/videoProfile.js';
import { droneSpec } from '../../src/fleet/specs.js';

// Engineering estimates for simulated parts only. See notes-profiles.md.
// motor = [KV, resistance (ohm), idle (A), rotor inertia (kg m²), pole pairs, ESC limit (A)]
// prop = [inertia (kg m²), Ct, Cp]. tune = [master %, full stick deg/s, ELRS Hz].
const racer = {
  height: .030, motor: [1750, .060, 1.3, 6.5e-6, 7, 60],
  prop: [5.5e-6, .125, .055], r0: .022, tune: [90, 800, 500],
};
const hardware = {
  'type-r': racer,
  void: racer,
  pyro: {
    height: .020, motor: [3300, .14, .6, 1.2e-6, 7, 20],
    prop: [7e-7, .095, .050], r0: .037, tune: [95, 550, 250],
  },
  moth26: {
    height: .014, motor: [20500, .105, .27, 4e-8, 6, 6],
    prop: [2.4e-8, .110, .057], r0: .020, tune: [65, 630, 250],
  },
  vader: {
    height: .040, motor: [600, .090, .8, 1.1e-5, 7, 45],
    prop: [2e-5, .115, .050], r0: .017, tune: [145, 450, 250],
  },
  solovey: {
    height: .030, motor: [2100, .085, 1.2, 6e-6, 7, 40],
    prop: [5e-6, .115, .047], r0: .019, tune: [100, 400, 250],
  },
};

export function profileInfo(id, build) {
  if (typeof id !== 'string' || !Object.hasOwn(hardware, id)) throw Error('Unknown QUADRO airframe');
  const spec = droneSpec(id);
  const mm = build?.wheelbase ?? (spec.mm || 200);
  const cells = build?.cells ?? spec.cells;
  const capacityMah = build?.capacityMah ?? spec.capacityMah ?? 1500;
  const massG = build?.massG ?? spec.massG;
  const height = hardware[id].height;
  if (!build) return { massG, mm, cells, capacityMah, height };
  // Only numeric fields enter the part tables. CLI accepts integer capacity
  // up to 20000, and the pinned OFS schema allows at most fourteen cells.
  if (build.id !== id || typeof build.buildKey !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(build.buildKey) ||
      typeof build.hd !== 'boolean' || (build.hangar?.enabled && build.hangar.hd !== build.hd) ||
      !Number.isInteger(cells) || cells < 1 || cells > 14 ||
      !Number.isInteger(capacityMah) || capacityMah < 1 || capacityMah > 20000 ||
      ![massG, mm, build.kv ?? 1, build.propIn ?? 1, build.esc ?? 1].every(n => Number.isFinite(n) && n > 0)) {
    throw Error('Недопустимый профиль сборки SITL');
  }
  const ack = build.hangar?.enabled ? {hangarVersion:1, hangarSeed:build.hangar.seed} : {};
  const { hd, cols, rows } = videoProfile(id, build.hd);
  return { massG, mm, cells, capacityMah, height, hd, cols, rows, buildKey:build.buildKey, ...ack };
}

function part(name, tables) {
  const values = ['schema_version = 1', 'name = ' + JSON.stringify(name)];
  const provenance = [];
  for (const [section, params] of Object.entries(tables)) {
    values.push('[' + section + ']');
    for (const [key, value] of Object.entries(params)) {
      values.push(key + ' = ' + JSON.stringify(value));
      provenance.push('[provenance."' + section + '.' + key + '"]', 'source = "estimated"',
        'note = "QUADRO simulator preset, see tools/betaflight/notes-profiles.md"');
    }
  }
  return [...values, ...provenance, ''].join('\n');
}

function parts(id, build, energy) {
  const { massG, mm, cells, capacityMah, height } = profileInfo(id, build);
  const base = droneSpec(id);
  const propIn = build?.propIn ?? base.propIn;
  // Keep the reference drag curve. Prop/motor changes are simulated by OFS,
  // so applying UI thrust estimates as a second multiplier would double count.
  const { kmh, thrustToWeight } = base;
  const { motor, prop } = hardware[id];
  const r0 = energy?.r0 ?? hardware[id].r0;
  const [kv, resistance, idle, rotor, pairs, amps] = motor;
  const [inertia, ct, cp] = prop;
  const mass = massG / 1000;
  const diameter = propIn ? propIn * .0254 : id === 'moth26' ? .040 : .120;
  const arm = mm / 2000;
  const xy = arm / Math.SQRT2;
  const roll = .30 * mass * arm ** 2;
  const drag = kmh ? 2 * mass * 9.81 * Math.sqrt(thrustToWeight ** 2 - 1) / (1.225 * (kmh / 3.6) ** 2) : .020;
  // Betaflight Quad X, FRD. The collision spheres fit inside each disk
  // and do not protrude below the four ground contact points.
  const motors = build?.motorAxes ?? [[-xy, xy, 0], [xy, xy, 0], [-xy, -xy, 0], [xy, -xy, 0]];
  const contacts = motors.map(([x, y]) => [x, y, height]);
  const spheres = [[0, 0, 0, height * .95]];
  const radius = Math.min(diameter * .18, height * .8);
  const distance = diameter / 2 - radius;
  for (const [x, y] of motors) {
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      spheres.push([x + Math.cos(a) * distance, y + Math.sin(a) * distance, 0, radius]);
    }
  }
  return {
    frames: {
      frame: {
        mass_kg: mass, inertia_kgm2: [roll, roll, 1.8 * roll],
        cda_m2: [.45 * drag, .5 * drag, drag], angular_damping_nms: .04 * roll,
        motor_positions_frd_m: motors, motor_spin: [1, -1, -1, 1], contact_points_frd_m: contacts,
      },
      ground: { stiffness_npm: 4600 * mass, damping_nspm: 61 * mass, friction_coeff: .6 },
      collision: { spheres_frd_m: spheres, restitution: .22, friction_coeff: .55 },
    },
    motors: { motor: {
      kv_rpm_per_v: build?.kv ?? kv, resistance_ohm: resistance, no_load_current_a: idle,
      rotor_inertia_kgm2: rotor, pole_pairs: pairs,
    } },
    props: { prop: {
      diameter_m: diameter, inertia_kgm2: inertia, windmill_j0: 1,
      ct_table: [[0, ct], [100000, ct]], cp_table: [[0, cp], [100000, cp]],
    } },
    escs: { esc: { response_tau_s: .002, current_limit_a: build?.esc ?? amps } },
    batteries: { battery: {
      cells, capacity_mah: capacityMah, r0_ohm: r0, r1_ohm: .40 * r0, c1_f: 18 / (.40 * r0),
      ...(energy ? {cell_r0_scale:energy.cellR0Scale, cell_capacity_scale:energy.cellCapacityScale} : {}),
      // The final 10% include a virtual low-charge power cut. No second
      // drain or thrust multiplier runs in the renderer.
      ocv_table: [[0, 0], [.05, 2.45], [.1, 3.68], [.2, 3.73], [.5, 3.82], [.8, 3.98], [1, 4.20]],
    } },
  };
}

// Betaflight 2026.6.2 osd_items_e. Also used for the one-time transfer
// of old factory positions. Keep the order and PAL seed byte-compatible.
export function osdLayout(id) {
  function item(name, index, pal, x, y) {
    // Profile 1, high bit of X at bit 10, low five bits of X and Y.
    const hd = 2048 | (x >= 32 ? 1024 : 0) | (y << 5) | (x & 31);
    // osdInit clamps items at column 29 / row 15 on a temporary PAL boot.
    const clamped = 2048 | (Math.min(y, 15) << 5) | Math.min(x, 29);
    return { name, index, pal, hd, clamped };
  }
  return [
    item('craft_name', 8, 2060, Math.floor((53 - id.length) / 2), 1),
    item('flymode', 7, 2081, 2, 1),
    item('vtx_channel', 10, 2102, 44, 1),
    item('disarmed', 29, 2315, 22, 10),
    item('warnings', 21, 2377, 20, 12),
    item('vbat', 1, 2497, 2, 17),
    item('mah_drawn', 12, 2504, 24, 17),
    item('current', 11, 2512, 44, 17),
    item('tim_1', 5, 2529, 23, 18),
    item('link_quality', 46, 2536, 2, 18),
    item('altitude', 15, 2548, 44, 18),
  ];
}

export function firmware(id, hd, build) {
  hd ??= videoProfile(id, build?.hd).hd;
  const { cells, capacityMah } = profileInfo(id, build);
  const { motor, tune } = hardware[id];
  const [master, rate] = tune;
  return [
    'feature -GPS', 'feature RX_SERIAL', 'map AETR1234',
    'serial 1 64 115200 57600 0 115200', 'set serialrx_provider = CRSF',
    'aux 0 0 0 1700 2100 0 0', 'aux 1 1 1 1700 2100 0 0',
    'set failsafe_procedure = DROP', 'set motor_pwm_protocol = PWM', 'set motor_poles = ' + 2 * motor[4],
    'feature ESC_SENSOR', 'serial 2 1024 115200 57600 0 115200',
    'set battery_meter = ESC', 'set current_meter = ESC', 'set bat_capacity = ' + capacityMah,
    'set force_battery_cell_count = ' + cells,
    'feature OSD', 'serial 3 131073 115200 57600 0 115200',
    'set osd_displayport_device = MSP', 'set vcd_video_system = ' + (hd ? 'HD' : 'PAL'),
    'set craft_name = ' + id.toUpperCase(),
    ...osdLayout(id).map(item => 'set osd_' + item.name + '_pos = ' + (hd ? item.hd : item.pal)),
    'serial 4 2048 115200 57600 0 115200', 'set vtx_band = 5', 'set vtx_channel = 1', 'set vtx_power = 1',
    'set blackbox_device = VIRTUAL', 'set rates_type = ACTUAL',
    ...['roll', 'pitch', 'yaw'].flatMap(axis => [
      'set ' + axis + '_rc_rate = ' + Math.round(rate / 80),
      'set ' + axis + '_srate = ' + Math.round(rate / (axis === 'yaw' ? 12 : 10)),
      'set ' + axis + '_expo = 25',
    ]),
    'set simplified_master_multiplier = ' + master, '',
  ].join('\n');
}

// Atomic replacement keeps the last complete file readable on interruption.
// Never regenerate an EEPROM here. OFS applies the diff on first boot only.
async function put(file, content) {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + '.' + randomUUID();
  await writeFile(temp, content, { flag: 'wx', mode: 0o600 });
  try { await rename(temp, file); }
  finally { await rm(temp, { force: true }); }
}

// OFS keeps an EEPROM per canonical quad path and verifies the seed diff on
// every start. Keep wire colour changes on one EEPROM, but isolate forks,
// different seeds and every stock profile. The key is never used as a path.
export function workshopStem(id, build) {
  const seed = firmware(id, build.hd, build);
  const tag = createHash('sha256').update(build.buildKey).update('\0').update(seed).digest('hex').slice(0, 24);
  return 'quadro-' + id + '-ws-' + tag;
}

export async function prepareQuad({ ofs, dir, droneId, groundOffset = 0, palSeed = false, build, energy }) {
  const { height } = profileInfo(droneId, build);
  const video = videoProfile(droneId, build?.hd);
  if (!Number.isFinite(groundOffset) || groundOffset < 0 || groundOffset > 5000) throw Error('Invalid groundOffset');
  const stem = build ? workshopStem(droneId, build) : 'quadro-' + droneId;
  const root = resolve(dir);
  const file = join(root, 'quads', stem + '.toml');
  const vtx = ['pyro', 'moth26'].includes(droneId) ? 'opendrone-smartaudio-400' : 'opendrone-smartaudio-1w';
  const imu = ['type-r', 'void'].includes(droneId) ? 'tdk-icm-42688p' : 'opendrone-imu';
  // The selected bench step is fixed for this run. Keep one valid level
  // in SmartAudio so an older EEPROM index cannot replace the selection.
  const link = build?.hangar?.enabled ? build.hangar : null;
  if (link && (![10,25,50,100,250,500,1000].includes(link.rc) ||
      !([0,.1].includes(link.vtx) || (Number.isInteger(link.vtx) && link.vtx >= 2 && link.vtx <= 2000)))) {
    throw Error('Мощность видеопередатчика или RC вне профиля SITL');
  }
  const partsToRead = ['README.md', 'imus/' + imu + '.toml', 'barometers/opendrone-baro.toml', 'vtx/' + vtx + '.toml'];
  for (const rel of partsToRead) {
    const data = await readFile(join(ofs, 'library', rel));
    if (link && rel.startsWith('vtx/')) {
      // OFS accepts positive integers. A disabled or PIT transmitter is
      // gated/attenuated in the receiver using the effective power.
      const mw = link.vtx >= 2 ? link.vtx : 25;
      const dbm = Math.round(10 * Math.log10(mw));
      const text = data.toString('utf8');
      if (!/^power_levels_mw = .+/m.test(text) || !/^power_levels_dbm = .+/m.test(text)) {
        throw Error('Профиль VTX OFS несовместим с ангаром');
      }
      await put(join(root, 'library', rel), text
        .replace(/^power_levels_mw = .+/m, 'power_levels_mw = [' + mw + ']')
        .replace(/^power_levels_dbm = .+/m, 'power_levels_dbm = [' + dbm + ']'));
    } else await put(join(root, 'library', rel), data);
  }
  for (const [kind, tables] of Object.entries(parts(droneId, build, energy))) {
    await put(join(root, 'library', kind, stem + '.toml'), part(stem + ' ' + kind, tables));
  }
  await put(join(root, 'quads', stem + '.betaflight.diff'), firmware(droneId, video.hd && !palSeed, build));
  await put(file, [
    'schema_version = 6', 'name = "QUADRO ' + droneId.toUpperCase() + '"',
    'frame = "' + stem + '"', ...['motors', 'props', 'escs'].map(key => key + ' = ["' + stem + '"]'),
    'imu = "' + imu + '"', 'baro = "opendrone-baro"',
    '[battery]', 'part = "' + stem + '"', energy ? 'initial_soc = ' + energy.initialSoc : 'initial_soc = 1.0', 'rate_hz = 1000',
    '[sim]', 'base_hz = 8000',
    '[home]', 'lat_deg = 0.0', 'lon_deg = 0.0', 'alt_m = 0.0',
    '[initial]', 'position_ned_m = [0.0, 0.0, -' + (height + groundOffset + .005).toFixed(6) + ']', 'yaw_deg = 0.0',
    '[fc]', 'kind = "sitl"', 'exchange_hz = 1000', 'launch = ["betaflight_SITL.elf"]', 'cleanup = []',
    'betaflight_diff = "' + stem + '.betaflight.diff"',
    'reply_timeout_ms = 500', 'first_reply_timeout_ms = 5000', 'startup_timeout_ms = 15000',
    '[radio]', link?.lossR === false ? 'kind = "fixed"' : 'kind = "elrs"', 'packet_rate_hz = ' + hardware[droneId].tune[2],
    'uart = 2', 'latency_packets = 1', 'link_stats_interval_packets = 25', 'tx_power_mw = ' + (link?.rc ?? 100),
    '[esc_telemetry]', 'uart = 3', 'rate_hz = 100',
    '[osd]', 'uart = 4', 'cols = ' + video.cols, 'rows = ' + video.rows,
    '[vtx]', 'part = "' + vtx + '"', 'uart = 5', 'default_band = "R"',
    'default_channel = 1', 'default_power_index = 0', '',
  ].join('\n'));
  return file;
}
