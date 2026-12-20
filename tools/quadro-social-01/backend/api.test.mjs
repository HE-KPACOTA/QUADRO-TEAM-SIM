import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { buildApi, startApi } from './api.mjs';

const db = { user: 'quadro_app', database: 'quadro_sim', password: 'unit-test-placeholder' };
const origin = 'http://localhost:5173';
const request = (app, path, headers = {}, remoteAddress = '127.0.0.1') =>
  app.inject({ method: 'GET', url: '/api/social/' + path,
    headers: { host: '127.0.0.1:3001', ...headers }, remoteAddress });

test('liveness and database readiness are independent and recover after errors', async t => {
  let calls = 0;
  const app = buildApi({ db, port: 3001, checkDb: async pool => {
    assert.equal(pool.options.user, db.user);
    if (++calls === 1) throw new Error('Failure: ' + db.password);
    return '001';
  } });
  t.after(() => app.close());
  const health = await request(app, 'health');
  assert.equal(health.statusCode, 200);
  assert.deepEqual(health.json(), { service: 'quadro-social', ok: true });
  assert.equal(calls, 0);
  assert.equal(health.headers['cache-control'], 'no-store');
  assert.equal(health.headers['cross-origin-resource-policy'], 'same-origin');
  assert.equal(health.headers['access-control-allow-origin'], undefined);
  const failure = await request(app, 'ready');
  assert.equal(failure.statusCode, 503);
  assert.deepEqual(failure.json(), { service: 'quadro-social', ok: false });
  const healthy = await request(app, 'ready', { origin });
  assert.equal(healthy.statusCode, 200);
  assert.deepEqual(healthy.json(), { service: 'quadro-social', ok: true, version: '001' });
  assert.equal((await request(app, 'unknown')).statusCode, 404);
});

test('accept the local game and preview, reject foreign Host, Origin and source address', async t => {
  const app = buildApi({ db });
  t.after(() => app.close());
  for (const o of [origin, 'http://127.0.0.1:4173', 'http://127.0.0.1:3001']) {
    assert.equal((await request(app, 'health', { origin: o })).statusCode, 200);
  }
  for (const headers of [{ origin: 'null' }, { origin: 'http://localhost:9999' },
    { origin: 'http://localhost.example:5173' }, { host: 'localhost.example:3001' },
    { host: '127.0.0.1:3002' }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.equal((await request(app, 'health', headers)).statusCode, 403);
  }
  const spoofed = await request(app, 'health', { 'x-forwarded-for': '127.0.0.1' }, '192.0.2.1');
  assert.equal(spoofed.statusCode, 403);
});

test('websocket accepts a single text ping from the game origin', { timeout: 8000 }, async t => {
  const app = await startApi({ db, port: 0 });
  t.after(() => app.close());
  assert.equal(app.server.address().address, '127.0.0.1');
  const url = 'ws://127.0.0.1:' + app.server.address().port + '/api/social/ws';
  for (const options of [{}, { origin: 'https://example.com' }]) {
    const bad = new WebSocket(url, options);
    const [error] = await once(bad, 'error');
    assert.match(error.message, /403/);
  }
  const ws = new WebSocket(url, { origin });
  await once(ws, 'open');
  const closed = once(ws, 'close');
  ws.send('ping');
  const [message, binary] = await once(ws, 'message');
  assert.equal(binary, false);
  assert.equal(message.toString(), 'pong');
  assert.equal((await closed)[0], 1000);
  const wrong = new WebSocket(url, { origin });
  await once(wrong, 'open');
  wrong.send('data');
  assert.equal((await once(wrong, 'close'))[0], 1008);
});
