import test from 'node:test';
import assert from 'node:assert/strict';
import { restorePilot } from '../../src/pilot/availability.js';
import { connectExisting } from '../../tools/quadro-pilot-fix/standalone.mjs';
import { request } from '../../src/pilot/profile-transport.js';

const local = new URL('http://127.0.0.1:4173/');
const session = { uid: 'pilot', revision: '4' };
const marker = data => async (path, opts) => {
  assert.equal(path, '/__quadro_pilot/bridge');
  assert.equal(opts.credentials, 'omit');
  assert.equal(opts.mode, 'same-origin');
  assert.equal(opts.redirect, 'error');
  return Response.json({ version: '02.1', ...data });
};

test('guest and stopped local services do not trigger a background pilot request', async () => {
  for (const data of [{ service: 'quadro-guest' }, { service: 'quadro-pilot-bridge', available: false }]) {
    assert.equal(await restorePilot(assert.fail, local, marker(data)), null);
  }
});

test('both local routes and public HTTPS restore the current pilot before opening the dialog', async () => {
  const revision = cmd => {
    assert.equal(cmd, 'revision');
    return session;
  };
  for (const service of ['quadro-social-proxy', 'quadro-pilot-bridge']) {
    assert.deepEqual(await restorePilot(revision, local, marker({ service, available: true })), session);
  }
  assert.deepEqual(await restorePilot(revision, new URL('https://game.example/'), assert.fail), session);
});

test('errors from an active API reach the caller', async () => {
  const online = marker({ service: 'quadro-social-proxy', available: true });
  await assert.rejects(restorePilot(() => { throw Error('API error'); }, local, online), /API error/);
});

test('503 preserves the delivery error without repeating an OTP request or rendering markup', async () => {
  let calls = 0;
  const send = error => async () => {
    calls++;
    return Response.json({ error }, { status: 503 });
  };
  await assert.rejects(request('auth.request', {}, send('Ошибка доставки. Проверьте Mailpit.')), /Mailpit/);
  assert.equal(calls, 1);
  await assert.rejects(request('auth.request', {}, send('<html>proxy</html>')), /social:doctor/);
  assert.equal(calls, 2);
});

test('Vite keeps Mac discovery separate from local API availability', async () => {
  const prior = process.env.npm_lifecycle_event;
  try {
    for (const [script, proxy, expected] of [
      ['dev:offline', null, { service: 'quadro-guest', version: '02.1' }],
      ['preview', null, { service: 'quadro-pilot-bridge', version: '02.1', available: false }],
      ['dev', { '^/api/social/': {} }, { service: 'quadro-social-proxy', version: '02.1', available: true }],
    ]) {
      process.env.npm_lifecycle_event = script;
      let handle;
      await connectExisting({
        // Missing installation, never inspect a developer's real Social-01 directory.
        config: { root: '/missing-quadro-test-root', server: { proxy } },
        middlewares: { use: middleware => { handle = middleware; } },
      });
      const req = {
        method: 'GET', url: '/__quadro_pilot/bridge', headers: { host: '127.0.0.1:4173' },
        socket: { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1', localPort: 4173 },
      };
      const res = { setHeader() {}, end(text) { this.marker = JSON.parse(text); } };
      await handle(req, res, assert.fail);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.marker, expected);
      if (proxy) {
        const forwarded = await handle({ url: '/api/social/pilot' }, res, () => true);
        assert.equal(forwarded, true);
      }
    }
  } finally {
    if (prior === undefined) delete process.env.npm_lifecycle_event;
    else process.env.npm_lifecycle_event = prior;
  }
});
