// End-to-end, local and headless. Never open a pilot's saved profile here.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { assertInstalled } from './paths.mjs';
import { Engine } from './engine.mjs';
import { controls, mspPort, neutral } from './contract.mjs';
import { videoProfile } from '../../src/betaflight/videoProfile.js';
import { firmwareKey } from './hd-profile.mjs';
import { prepareQuad } from './profiles.mjs';
import { withSitl } from './sitl-client.mjs';
import { verifyPid } from './msp-test.mjs';

const world = {
  spawn: [0, 0, 0, 0], groundOffset: 0, grid: null,
  boxes: [[10, 1, 1, 1, 1, 1, 0]], // also exercise the map's GLB export and load
};
const stopped = state => state.motorCmd.length === 4 && state.motorCmd.every(m => m === 0);
const armed = state => state.motorCmd.length === 4 && state.motorCmd.every(m => m > 0);

async function flight(engine, id) {
  const { port, state, hz, profile } = await engine.load(id, world, false);
  assert.equal(hz, 8000);
  assert.ok(!state.running && stopped(state), 'Ожидался DISARM в lockstep');
  assert.ok(state.radio?.linkUp && state.radio.lqPct > 0, 'Нет связи ELRS');
  assert.equal(state.batteryCellVoltages.length, profile.cells);
  assert.ok(state.fcTelemetry?.frameCount > 0 &&
    Math.abs(state.fcTelemetry.batteryV - state.batteryVoltageV) < .3, 'Нет напряжения ESC в телеметрии FC');
  assert.ok(state.vtx?.present && state.vtx.freqMhz > 0 && state.vtx.powerMw > 0 && state.video?.present,
    'Нет VTX или видеоканала');
  const osd = await engine.call('getOsd');
  const { cols, rows, hd } = videoProfile(id);
  assert.ok(osd.present && osd.cols === cols && osd.rows === rows && osd.cells.length === cols * rows,
    'Не получен кадр MSP DisplayPort');
  assert.ok(String.fromCharCode(...osd.cells.map(c => c & 255)).includes(id.toUpperCase()), 'Нет имени в OSD');
  assert.ok(String.fromCharCode(...osd.cells.map(c => c & 255)).includes(':100'), 'Нет LQ 100 в OSD Betaflight');

  if (hd) {
    assert.equal(osd.cells[cols + 44], 'R'.charCodeAt(0), 'Нет правого поля VTX за краем PAL');
    assert.equal(osd.cells[18 * cols + 23], 155, 'Таймер за нижней границей PAL не получен');
  }

  const frames = [];
  for (const [throttle, seconds] of [[0, .6], [.75, .2], [.75, .25]]) {
    await engine.call('setSticks', controls({ ...neutral(), arm: true, angle: true, throttle }));
    const frame = await engine.call('run', { seconds });
    assert.ok(armed(frame), 'Нет ARM на AUX1');
    frames.push(frame);
  }
  const last = frames.at(-1);
  assert.ok(last.fcTelemetry.flightMode.includes('ANG'), 'Нет Angle на AUX2');
  assert.ok(last.motorRpm.length === 4 && last.motorRpm.every(r => r > 0) &&
    last.batteryCurrentA > 0 && last.fcTelemetry.batteryA > 0, 'Нет оборотов или тока под нагрузкой');
  const rise = state.positionNedM.z - last.positionNedM.z;
  assert.ok(rise > .1 && last.velocityNedMps.z < 0, 'Дрон не взлетел');
  const trace = frames.map(s => [
    s.timeS, s.positionNedM, s.velocityNedMps, s.attitude, s.motorCmd, s.motorRpm, s.batteryVoltageV,
  ]);
  const canvas = await withSitl(port, seconds => engine.call('run', {seconds}), request => request(189));
  assert.deepEqual([...canvas], [cols, rows], 'Размер сетки FC отличается от сетки OFS');
  return { port, trace, rise, cols, rows, cells: profile.cells, voltage: state.fcTelemetry.batteryV };
}

async function checkVoid(engine, first) {
  const advance = seconds => engine.call('run', { seconds });
  const reload = async () => (await engine.load('void', world, false)).port;
  const repeated = await flight(engine, 'void');
  assert.deepEqual(repeated.trace, first.trace, 'Два прохода VOID с одинаковыми входами разошлись');
  console.log('✓ VOID · lockstep совпал по трём отсчётам');

  // Keep the arm switch high. Only Betaflight should disarm after RX loss.
  await engine.call('injectFault', { radioLinkLoss: {} });
  const cut = await advance(.5);
  assert.ok(!cut.radio.linkUp && armed(cut), 'Не обнаружена первая стадия failsafe');
  const drop = await advance(2);
  assert.ok(!drop.radio.linkUp && stopped(drop), 'Betaflight не снял ARM при RX LOSS');
  await engine.call('setSticks', neutral());
  await engine.call('clearFaults');
  const recovered = await advance(2);
  assert.ok(recovered.radio.linkUp && stopped(recovered), 'Нет безопасного восстановления RX');
  console.log('✓ VOID · RX LOSS → failsafe → DISARM → RX');

  const pid = await verifyPid({
    port: repeated.port, advance, reload, rebootCount: recovered.fcRestarts,
  });
  console.log('✓ VOID · MSP Roll P ' + pid.before + ' → ' + pid.saved +
    ' · после reboot ' + pid.afterReboot + ' · новая сессия ' + pid.afterReload);
}

// Before this patch every model used the same PAL layout. Build an actual
// EEPROM with a non-default PID and one moved OSD item in the smoke sandbox.
async function legacyPilot(engine) {
  const id = 'moth26';
  const data = await realpath(engine.paths.data);
  const dir = join(data, 'models', id);
  const quadPath = await prepareQuad({dir, ofs:engine.paths.ofs, droneId:id, palSeed:true});
  const old = (await readFile(quadPath, 'utf8')).replace('cols = 53\nrows = 20', 'cols = 30\nrows = 16');
  await writeFile(quadPath, old);
  const advance = seconds => engine.call('run', {seconds});
  const openPal = async () => {
    const reply = await engine.call('load', {quadPath, mode:1, seed:42, keepAlive:true}, 75000);
    engine.loaded = true;
    await engine.call('setSticks', neutral());
    assert.ok(stopped(await advance(4.5)));
    assert.equal((await engine.call('getOsd')).cols, 30);
    return mspPort(reply.configuratorAddress);
  };
  const port = await openPal();
  const custom = 2062;
  const pid = await withSitl(port, advance, async request => {
    assert.deepEqual([...await request(189)], [30, 16]);
    const values = Buffer.from(await request(112));
    values[0] += 1;
    await request(202, values);
    await request(85, [8, custom & 255, custom >> 8]);
    await request(250);
    return values;
  });
  await engine.call('unload');
  const slot = (port - 5761) / 10;
  const path = join(data, firmwareKey(dir, id) + (slot ? '-s' + slot : ''), 'eeprom.bin');
  const original = await readFile(path);
  const verify = (port, hd) => withSitl(port, advance, async request => {
    assert.deepEqual(await request(112), pid);
    assert.deepEqual([...await request(189)], hd ? [53, 20] : [30, 16]);
    const osd = await request(84);
    assert.equal(osd.readUInt16LE(10 + 2 * 8), custom, 'Изменилась пользовательская позиция');
    assert.equal(osd.readUInt16LE(10 + 2 * 10), hd ? 3116 : 2102);
  });
  for (const restarts of [1, 0]) {
    const boot = await engine.load(id, world, false);
    assert.equal(boot.state.fcRestarts, restarts);
    await verify(boot.port, true);
    assert.deepEqual(await readFile(path), original);
    await engine.call('unload');
  }
  await verify(await openPal(), false);
  await engine.call('unload');
  assert.deepEqual(await readFile(path), original);
  console.log('✓ MOTH26 · PAL → HD · PID и своя позиция сохранены · повтор без записи · откат PAL');
}

async function main() {
  const paths = assertInstalled();
  // paths.root is canonical, app-owned and outside Vite's serving root.
  await mkdir(paths.root, { recursive:true, mode:0o700 });
  const data = await mkdtemp(join(paths.root, '.smoke-'));
  const engine = new Engine({ ...paths, data });
  let stage = 'OFS';
  try {
    const hello = await engine.connect();
    console.log('OFS ' + hello.serverVersion + ' · gRPC v' + hello.protocolVersion + ' · Betaflight SITL');
    stage = 'PAL → HD';
    await legacyPilot(engine);
    for (const id of ['void', 'type-r', 'moth26', 'pyro', 'vader', 'solovey']) {
      stage = id.toUpperCase();
      const f = await flight(engine, id);
      console.log('✓ ' + stage + ' · ' + f.cells + 'S ' + f.voltage.toFixed(1) +
        ' В · OSD ' + f.cols + '×' + f.rows + ', VTX, CRSF, ARM, Angle · подъём ' + f.rise.toFixed(2) + ' м');
      if (id === 'void') await checkVoid(engine, f);
      await engine.call('setSticks', neutral());
      assert.ok(stopped(await engine.call('run', { seconds: .4 })), 'Нет DISARM на AUX1');
    }
  } catch (error) {
    throw new Error(stage + ' · ' + error.message, { cause: error });
  } finally {
    await engine.close();
    if (engine.child?.pid && engine.child.exitCode == null && !engine.child.signalCode) {
      throw new Error('OFS ещё запущен. Временный профиль сохранён в ' + data);
    }
    await rm(data, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error('✗ ' + error.message);
  process.exitCode = 1;
});
