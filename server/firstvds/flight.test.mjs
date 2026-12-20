import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { workshopProtocol } from '../../src/betaflight/workshopProfile.js';
import { Engine } from '../../tools/betaflight/engine.mjs';
import { createFlightServer } from './flight.mjs';
import { caddyClientIp } from './proxy.mjs';

const WebSocket = createRequire(new URL('../../tools/betaflight/bridge.mjs', import.meta.url))('ws');
const route = '/api/social/flight';
const host = '192.0.2.18:8443';
const origin = 'https://' + host;
const pilot = randomUUID();
const headers = { host, origin, 'x-quadro-pilot': pilot, 'x-real-ip': '192.0.2.7' };

async function worker(t, proxy = '127.0.0.1') {
  const ofs = mkdtempSync(join(tmpdir(), 'quadro-test-'));
  mkdirSync(join(ofs, 'godot/ui'), { recursive: true });
  writeFileSync(join(ofs, 'godot/ui/osd_font.png'), 'font');
  const controller = new AbortController();
  const clientIp = caddyClientIp(async name => name === 'caddy' ? [{ address: proxy }] : []);
  const server = createFlightServer({ origin, paths: { ofs }, signal: controller.signal, clientIp });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    const stopped = once(server, 'close');
    controller.abort();
    await stopped;
    rmSync(ofs, { recursive: true, force: true });
  });
  const base = '127.0.0.1:' + server.address().port;
  const connect = (extra = {}, path = route) => new WebSocket('ws://' + base + path, { headers: { ...headers, ...extra } });
  const read = (path, extra = {}) => new Promise((resolve, reject) => {
    get('http://' + base + path, { headers: { host, ...extra } }, res => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => resolve({ code: res.statusCode, body }));
    }).on('error', reject);
  });
  const status = async () => JSON.parse((await read(route + '/status')).body);
  const released = async () => {
    for (let i = 0; i < 100; i++) {
      if (!(await status()).busy) return;
      await sleep(10);
    }
    assert.fail('Flight slot not released');
  };
  return { connect, read, status, released };
}

test('hosted health and font use the public Host, never a local bridge or Configurator route', async t => {
  const { read, status } = await worker(t);
  assert.deepEqual(await status(), { ready: true, busy: false, hosted: true, workshopProtocol });
  assert.deepEqual(await read(route + '/font.png', { origin }), { code: 200, body: 'font' });
  assert.equal((await read(route + '/status', { host: 'flight:3010' })).code, 403);
  assert.equal((await read(route + '/font.png', { origin: 'https://other.test' })).code, 403);
  for (const path of ['/__quadro_bf/status', route, route + '/msp', route + '/status?debug=1']) {
    assert.equal((await read(path)).code, 404);
  }
});

test('WebSocket requires same-site HTTPS, Caddy and exactly one authenticated pilot', async t => {
  const { connect } = await worker(t);
  for (const h of [{ host: 'other.test' }, { origin: '' }, { origin: 'http://' + host },
    { origin: origin + '/' }, { 'sec-fetch-site': 'cross-site' }, { 'x-real-ip': 'bad' },
    { 'x-quadro-pilot': '' }, { 'x-quadro-pilot': 'test' }, { 'x-quadro-pilot': [pilot, randomUUID()] }]) {
    assert.match((await once(connect(h), 'error'))[0].message, /403/);
  }
  assert.match((await once(connect({}, route + '?debug'), 'error'))[0].message, /404/);
  const other = await worker(t, '192.0.2.14');
  assert.match((await once(other.connect(), 'error'))[0].message, /403/);
});

const packet = { type: 'load', drone: 'void', gen: 1, world: { spawn: [0,0,0,0], groundOffset: 0, boxes: [], grid: null } };
function mockFirmware(t) {
  const dirs = [];
  t.mock.method(Engine.prototype, 'connect', async function () {
    this.client = { close() {} };
    const { data } = this.paths;
    dirs.push(data);
    assert.deepEqual(readdirSync(data), []);
    writeFileSync(join(data, 'eeprom.bin'), 'private');
  });
  t.mock.method(Engine.prototype, 'load', async () => ({ port: 5760, hz: 120, state: {}, profile: {} }));
  t.mock.method(Engine.prototype, 'listen', () => {});
  return dirs;
}
async function boot(ws) {
  await once(ws, 'open');
  ws.send(JSON.stringify(packet));
  const ready = JSON.parse((await once(ws, 'message'))[0]);
  assert.equal(ready.type, 'ready');
  assert.equal(ready.value.workshopProtocol, workshopProtocol);
  assert.equal('port' in ready.value, false);
}

test('one slot through cleanup, private EEPROM for each pilot and no remote Configurator', async t => {
  const dirs = mockFirmware(t);
  const { status, connect, released } = await worker(t);
  const ws = connect();
  await boot(ws);
  assert.equal((await status()).busy, true);
  const next = { 'x-quadro-pilot': randomUUID() };
  assert.match((await once(connect(next), 'error'))[0].message, /409/);
  ws.send(JSON.stringify({ type: 'config', gen: 1, open: true }));
  const closed = once(ws, 'close');
  const denial = JSON.parse((await once(ws, 'message'))[0]);
  assert.equal(denial.type, 'failure');
  assert.doesNotMatch(denial.value, /127\.0\.0\.1|5760|\.mjs|\/tmp/);
  await closed;
  await released();
  assert.ok(!existsSync(dirs[0]));
  const ws2 = connect(next);
  await boot(ws2);
  assert.notEqual(dirs[0], dirs[1]);
  ws2.terminate();
  await released();
  assert.ok(!existsSync(dirs[1]));
});

test('invalid input cannot start firmware and repeated opens are throttled per pilot', async t => {
  const dirs = mockFirmware(t);
  const { connect, released } = await worker(t);
  for (const message of [Buffer.from('binary'), '{', '{}', 'null', '{"type":"config"}', '{"type":"load","gen":2}']) {
    const ws = connect();
    await once(ws, 'open');
    ws.send(message);
    await once(ws, 'close');
    await released();
  }
  assert.deepEqual(dirs, []);
  assert.match((await once(connect(), 'error'))[0].message, /429/);
  const ws = connect({ 'x-quadro-pilot': randomUUID() });
  await once(ws, 'open');
  ws.close();
  await released();
});

test('paused input does not keep a flight slot forever', { timeout: 5000 }, async t => {
  mockFirmware(t);
  const { connect, released } = await worker(t);
  const ws = connect();
  await boot(ws);
  const later = Date.now() + 121000;
  t.mock.method(Date, 'now', () => later);
  ws.send(JSON.stringify({ type: 'control', gen: 1, paused: true, throttle: 0, pitch: 0, roll: 0, yaw: 0 }));
  await once(ws, 'close');
  await released();
});

test('the first map and the whole session have independent deadlines', { timeout: 5000 }, async t => {
  const dirs = mockFirmware(t);
  const { connect, released } = await worker(t);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const idle = connect();
  await once(idle, 'open');
  now += 31000;
  await once(idle, 'close');
  await released();
  assert.deepEqual(dirs, []);

  // A fresh reset shortly before the deadline does not extend the session.
  const active = connect();
  await boot(active);
  now += 29 * 60000;
  active.send(JSON.stringify({ ...packet, gen: 2 }));
  assert.equal(JSON.parse((await once(active, 'message'))[0]).type, 'ready');
  now += 61000;
  await once(active, 'close');
  await released();
});
