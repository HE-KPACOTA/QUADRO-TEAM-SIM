import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { buildApi, startApi } from '../../tools/quadro-social-01/backend/api.mjs';
import { hostedOptions } from './api.mjs';
import { caddyClientIp } from './proxy.mjs';

const backend = createRequire(new URL('../../tools/quadro-social-01/backend/api.mjs', import.meta.url));
const { Pool } = backend('pg');
const WebSocket = backend('ws');
const env = {
  PUBLIC_ORIGIN: 'https://game.example.test', OTP_SECRET: 'a7'.repeat(32),
  DB_APP_PASSWORD: 'placeholder-database', SMTP_HOST: 'mail.example.test', SMTP_PORT: '587',
  SMTP_USER: 'placeholder-user', SMTP_PASSWORD: 'placeholder-password', SMTP_FROM: 'pilot@example.test'
};
const origin = env.PUBLIC_ORIGIN;
const host = new URL(origin).host;
const proxy = '172.20.1.3';
const ip = '192.0.2.1';

function api(t, send) {
  const options = hostedOptions(env);
  // Nodemailer's in-memory transport avoids DNS and delivery in this suite.
  if (send) options.smtp.transport.send = send;
  options.hosted.clientIp = caddyClientIp(async name => name === 'caddy' ? [{ address: proxy }] : []);
  const app = buildApi(options);
  t.after(() => app.close());
  const post = (cmd, b = {}, headers = {}, remoteAddress = proxy) =>
    app.inject({ method: 'POST', url: '/api/social/pilot', payload: { cmd, b }, remoteAddress,
      headers: { host, origin, 'x-real-ip': ip, ...headers } });
  const session = headers => app.inject({ url: '/api/social/flight-session', headers: { host, ...headers } });
  return { app, post, session };
}

test('hosted environment requires canonical HTTPS, a fixed database and verified SMTP TLS', () => {
  const { db, smtp, port } = hostedOptions(env);
  assert.deepEqual(db, { host: 'db', port: 5432, database: 'quadro_sim', user: 'quadro_app',
    password: env.DB_APP_PASSWORD });
  assert.equal(port, 3001);
  assert.equal(smtp.transport.secure, false);
  assert.equal(smtp.transport.requireTLS, true);
  assert.equal(smtp.transport.tls.rejectUnauthorized, true);
  const implicit = hostedOptions({ ...env, SMTP_PORT: '465', PUBLIC_ORIGIN: 'https://192.0.2.50' });
  assert.equal(implicit.smtp.transport.secure, true);
  assert.equal(implicit.hosted.allowed({ headers: { host: '192.0.2.50', origin: 'https://192.0.2.50' } }, true), true);
  for (const key of Object.keys(env)) assert.throws(() => hostedOptions({ ...env, [key]: '' }));
  for (const bad of [{ PUBLIC_ORIGIN: 'http://' + host }, { PUBLIC_ORIGIN: origin + '/game' },
    { PUBLIC_ORIGIN: 'https://u:password@' + host }, { OTP_SECRET: 'g'.repeat(64) }, { OTP_SECRET: 'ab' },
    { SMTP_HOST: 'smtp://mail.example.test' }, { SMTP_PORT: '25' }, { SMTP_FROM: 'User <a@b.test>' },
    { SMTP_FROM: 'a@b.test\r\nBcc: other@c.test' }]) {
    assert.throws(() => hostedOptions({ ...env, ...bad }), e => !e.message.includes(Object.values(bad)[0]));
  }
});

test('public Host and exact Origin are enforced for POST and WebSocket', { timeout: 8000 }, async t => {
  const { app, post } = api(t);
  for (const headers of [{ host: 'db' }, { origin: 'null' }, { origin: origin + '.evil' },
    { origin: 'http://' + host }, { 'sec-fetch-site': 'cross-site' }]) {
    assert.equal((await post('state', {}, headers)).statusCode, 403);
  }
  assert.equal((await app.inject({ url: '/api/social/pilot', method: 'POST', headers: { host } })).statusCode, 403);
  assert.equal((await app.inject({ url: '/api/social/health', headers: { host } })).statusCode, 200);
  const server = await startApi({ ...hostedOptions(env), port: 0 });
  t.after(() => server.close());
  assert.equal(server.server.address().address, '0.0.0.0');
  const url = 'ws://127.0.0.1:' + server.server.address().port + '/api/social/ws';
  for (const headers of [{ host }, { host, origin: 'https://other.example.test' }, { host: 'bad', origin }]) {
    const bad = new WebSocket(url, { headers });
    assert.match((await once(bad, 'error'))[0].message, /403/);
  }
  const ws = new WebSocket(url, { headers: { host, origin } });
  await once(ws, 'open');
  ws.send('ping');
  assert.equal((await once(ws, 'message'))[0].toString(), 'pong');
});

test('auth limits only use Caddy client IP and normalized email, with a separate OTP budget', async t => {
  const { post } = api(t);
  const request = (email, addr) => post('auth.request', { email }, { 'x-real-ip': addr });
  assert.equal((await post('auth.request', {}, {}, '172.20.1.7')).statusCode, 403);
  assert.equal((await request('user@example.test', ip + ', 127.0.0.1')).statusCode, 403);
  // Missing purpose/credentials return validation errors without any DB or SMTP I/O.
  for (let i = 1; i <= 4; i++) assert.equal((await request('user@example.test', '192.0.2.' + i)).statusCode, 400);
  assert.equal((await request(' User@Example.Test ', '192.0.2.6')).statusCode, 429);
  for (let i = 1; i <= 11; i++) assert.equal((await request('a' + i + '@b.test', ip)).statusCode, 400);
  assert.equal((await post('auth.request', { email: 'b@b.test' }, { 'x-forwarded-for': '192.0.2.20' })).statusCode, 429);
  assert.equal((await request('b@b.test', '192.0.2.20')).statusCode, 400);
  const login = addr => post('auth.login', {}, { 'x-real-ip': addr });
  for (let i = 0; i < 60; i++) assert.equal((await login('192.0.2.80')).statusCode, 400);
  assert.equal((await login('192.0.2.80')).statusCode, 429);
  assert.equal((await login('192.0.2.81')).statusCode, 400);
});

test('OTP survives a restart and only a live secure session authorizes flight', async t => {
  const graph = Object.fromEntries('users teams projects events flights friends blocks chats news notices kits invites entries'
    .split(' ').map(key => [key, {}]));
  let mail, transport, challenge, sessionHash, pilot;
  const query = async (sql, params = []) => {
    if (sql.startsWith('INSERT INTO social.pilot_challenges')) challenge = params[2];
    if (sql.startsWith('UPDATE social.pilot_challenges')) return { rows: [{ tag: challenge }] };
    if (sql.startsWith('INSERT INTO social.pilot_accounts')) return { rowCount: 1 };
    if (sql.startsWith('SELECT g.revision') || sql.startsWith('SELECT revision,body')) {
      return { rows: [{ revision: 1, body: graph, id: null }] };
    }
    if (sql.startsWith('UPDATE social.pilot_graph')) return { rows: [{ revision: 2 }] };
    if (sql.startsWith('INSERT INTO social.pilot_sessions')) [sessionHash, pilot] = params;
    if (sql.startsWith('DELETE FROM social.pilot_sessions')) sessionHash = null;
    if (sql.startsWith('SELECT a.id')) {
      assert.match(sql, /expires_at>clock_timestamp/);
      return { rows: sessionHash?.equals(params[0]) ? [{ id: pilot, email: 'private@example.test' }] : [] };
    }
    return { rows: [] };
  };
  t.mock.method(Pool.prototype, 'query', query);
  t.mock.method(Pool.prototype, 'connect', async () => ({ query, release() {} }));
  const email = 'pilot01@example.test';
  const sent = await api(t, function(message, done) {
    transport = this;
    mail = message.data;
    done(null, {});
  }).post('auth.request', { email, purpose: 'register' });
  assert.equal(sent.statusCode, 200, sent.body);
  assert.equal(transport.requireTLS, true);
  assert.equal(mail.from, env.SMTP_FROM);
  assert.equal(mail.to, email);
  assert.doesNotMatch(mail.text, /Mailpit/);
  const code = mail.text.match(/\d{6}/)[0];
  assert.equal(sent.json().state.hosted, true);
  assert.ok(!sent.body.includes(JSON.stringify(code)));
  assert.doesNotMatch(sent.body, /mailpit|placeholder/i);
  const { post, session } = api(t);
  const registered = await post('auth.register', { email, code, handle: 'pilot01',
    terms: true, lang: 'ru', password: 'placeholder-client-pw' });
  assert.equal(registered.statusCode, 200);
  assert.equal(registered.json().state.hosted, true);
  assert.doesNotMatch(registered.body, /mailpit|placeholder/i);
  const setCookie = registered.headers['set-cookie'];
  assert.match(setCookie, /^__Secure-quadro_pilot_session=[a-f0-9]{64}; Path=\/api\/social\/; HttpOnly; SameSite=Strict; Max-Age=604800; Secure$/);
  const [cookie] = setCookie.split(';');
  assert.equal((await session({ 'x-quadro-pilot': pilot })).statusCode, 401);
  assert.equal((await session({ cookie: cookie.replace('__Secure-', '') })).statusCode, 401);
  assert.equal((await session({ cookie, origin: 'https://other.example.test' })).statusCode, 403);
  for (const headers of [{ cookie }, { cookie, origin }]) {
    const allowed = await session(headers);
    assert.equal(allowed.statusCode, 204);
    assert.equal(allowed.headers['x-quadro-pilot'], registered.json().uid);
    assert.equal(allowed.body, '');
    assert.equal(allowed.headers['set-cookie'], undefined);
  }
  const logout = await post('auth.logout', {}, { cookie });
  assert.match(logout.headers['set-cookie'], /^__Secure-quadro_pilot_session=; .*Max-Age=0; Secure$/);
  assert.equal((await session({ cookie })).statusCode, 401);
});

test('delivery failures remove the OTP and never expose SMTP or local diagnostics', async t => {
  let deleted = false;
  t.mock.method(Pool.prototype, 'query', async sql => {
    if (sql.includes('DELETE FROM social.pilot_challenges WHERE email=')) deleted = true;
    return { rows: [] };
  });
  const sender = api(t, (_mail, done) => done(Error('SMTP: ' + env.SMTP_PASSWORD)));
  const r = await sender.post('auth.request', { email: 'pilot@example.test', purpose: 'recover' });
  assert.equal(r.statusCode, 503);
  assert.doesNotMatch(r.body, /placeholder|smtp|mailpit|social:doctor/i);
  assert.equal(deleted, true);
});
