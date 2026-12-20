import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { options, bindPort } from './start.mjs';
import { createRelay, parseOrigin } from './relay.mjs';
import { onlinePort, probe } from '../quadro-pilot-fix/profile-probe.mjs';
import { onlinePort as backendPort } from '../quadro-social-01/backend/profile-probe.mjs';
import { createServer as httpServer } from 'node:http';

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'quadro-online-'));
  t.after(() => rmSync(dir, { recursive:true, force:true }));
  return dir;
}

test('require an HTTPS origin and a dedicated local port', () => {
  assert.deepEqual(options(['https://SIM.example/']), { origin:'https://sim.example', port:5187 });
  assert.equal(options(['https://192.0.2.1:9443', '--port', '5188']).port, 5188);
  assert.equal(parseOrigin('https://[2001:db8::1]'), 'https://[2001:db8::1]');
  for (const address of ['http://sim.example', 'https://u:pass@example.org', 'https://@example.org',
    'https://sim.example/a', 'https://sim.example/..', 'https://sim.example?', 'https://sim.example#',
    'https://sim.example:0', 'https://sim.example\\', 'https://sim.example\n', 'https:sim.example']) {
    assert.throws(() => parseOrigin(address), /HTTPS/);
  }
  for (const args of [['--port','5173'], ['--host','0.0.0.0'], ['--port','5187','--host'], ['--port','5199.1']]) {
    assert.throws(() => options(['https://sim.example', ...args]));
  }
});

test('one origin per browser storage area, recognized by both Mac launch paths', t => {
  const home = temp(t);
  const a = options(['https://sim.example']);
  bindPort(a, home);
  bindPort(a, home);
  assert.throws(() => bindPort({ ...a, origin:'https://other.example' }, home), /другим/);
  bindPort({ origin:'https://other.example', port:5188 }, home);
  for (const check of [onlinePort, backendPort]) {
    assert(check({ host:'127.0.0.1', port:5187 }, home));
    assert(!check({ host:'127.0.0.1', port:5189 }, home));
    assert(!check({ host:'localhost', port:5173 }, home));
  }
});

const ip = '127.0.0.1';
const path = '/api/social/pilot';
const secret = 'a'.repeat(64);
const remoteCookie = '__Secure-quadro_pilot_session=' + secret;
const state = { uid:null, revision:'3', state:{ me:null, serverTime:1, courses:{} } };

function post(url, extras = {}, body = { cmd:'state', b:{} }) {
  return fetch(url + path, { method:'POST', redirect:'manual', headers:{
    'content-type':'application/json', origin:url, 'sec-fetch-site':'same-origin', ...extras,
  }, body:JSON.stringify(body) });
}

// Keep the disposable test CA confined to a child process. No changes to
// machine trust, TLS settings or the repository's dist/ are required.
async function client(t, origin, cert) {
  const source = `
    import {createServer} from 'node:http';
    import {createRelay} from '${new URL('./relay.mjs', import.meta.url).href}';
    const relay=createRelay(process.argv[1],5187);
    const server=createServer((req,res)=>relay(req,res,()=>res.end('static')));
    server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
  `;
  const child = spawn(process.execPath, ['--input-type=module', '-e', source, origin], {
    env:{ ...process.env, NODE_EXTRA_CA_CERTS:cert }, stdio:['ignore', 'pipe', 'inherit'],
  });
  t.after(() => child.kill());
  const [line] = await once(child.stdout, 'data');
  return 'http://' + ip + ':' + Number(line);
}

test('HTTPS relay keeps cookie and request headers private, including on logout and redirects',
  { timeout:20000 }, async t => {
    const dir = temp(t);
    const cert = join(dir, 'server.pem');
    const key = join(dir, 'key.pem');
    const config = join(dir, 'request.cnf');
    writeFileSync(config, '[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=test\n[dn]\nCN=127.0.0.1\n[test]\nsubjectAltName=IP:127.0.0.1\n');
    execFileSync('openssl', ['req','-new','-newkey','rsa:2048','-x509','-days','1','-nodes',
      '-config',config,'-keyout',key,'-out',cert], { stdio:'ignore' });
    const calls = [];
    const site = createServer({ cert:readFileSync(cert), key:readFileSync(key) }, async (req, res) => {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      calls.push({ headers:req.headers, path:req.url, raw });
      res.setHeader('content-type', 'application/json; charset=utf-8');
      if (req.url !== path) return res.end(JSON.stringify({ service:'quadro-social', version:'002', ok:true }));
      const { cmd } = JSON.parse(raw);
      if (cmd === 'redirect') {
        res.writeHead(302, { location:'/api/social/health' });
      } else if (cmd === 'auth.login' || cmd === 'auth.logout' || cmd === 'insecure') {
        const clear = cmd === 'auth.logout';
        const cookie = (clear ? '__Secure-quadro_pilot_session=' : remoteCookie) +
          '; Path=/api/social/; HttpOnly; SameSite=Strict; Max-Age=' + (clear ? '0' : '604800') +
          (cmd === 'insecure' ? '' : '; Secure');
        res.setHeader('Set-Cookie', [cookie, 'other=none']);
      } else if (cmd === 'html') res.setHeader('content-type', 'text/html');
      res.end(JSON.stringify(state));
    });
    site.listen(0, ip);
    t.after(() => site.close());
    await once(site, 'listening');
    const host = ip + ':' + site.address().port;
    const origin = 'https://' + host;
    const blocked = httpServer(createRelay(origin, 5187));
    blocked.listen(0, ip);
    t.after(() => blocked.close());
    await once(blocked, 'listening');
    assert.equal((await post('http://' + ip + ':' + blocked.address().port)).status, 502);
    assert.equal(calls.length, 0);
    const url = await client(t, origin, cert);
    const marker = await fetch(url + '/__quadro_pilot/bridge');
    assert.equal((await marker.json()).service, 'quadro-social-proxy');
    for (const route of ['/api/social/ws', '/api/social/flight-session', path + '?etc', '/api/social/flight']) {
      assert.equal((await fetch(url + route)).status, 404);
    }
    assert.equal((await fetch(url + path)).status, 405);
    assert.equal((await post(url, { 'content-type':'text/plain' })).status, 415);
    assert.equal((await post(url, { origin:'https://other.example' })).status, 403);
    assert.equal((await post(url, { 'sec-fetch-site':'same-site' })).status, 403);
    assert.equal(calls.length, 0);
    await probe(url);
    assert.equal(calls[0].path, '/api/social/ready');
    assert.equal(calls[1].path, path);
    assert.equal(calls[1].headers.cookie, undefined);
    const previous = 'quadro_pilot_session=' + secret + '; ' + remoteCookie;
    const login = await post(url, { cookie:previous, authorization:'Bearer TEST', 'x-real-ip':'8.8.8.8',
      'x-forwarded-for':'10.0.0.2', referer:'https://test.example/' }, { cmd:'auth.login' });
    const set = login.headers.get('set-cookie');
    assert.match(set, /^quadro_online_[0-9a-f]{24}=[0-9a-f]{64}; Path=\/api\/social\/; HttpOnly; SameSite=Strict$/);
    assert(!set.includes(secret));
    const { headers } = calls.at(-1);
    assert.equal(headers.origin, origin);
    assert.equal(headers.host, host);
    assert.equal(headers['sec-fetch-site'], 'same-origin');
    for (const key of ['cookie', 'authorization', 'x-real-ip', 'x-forwarded-for', 'referer']) assert.equal(headers[key], undefined);
    const cookie = set.split(';')[0];
    await post(url, { cookie });
    assert.equal(calls.at(-1).headers.cookie, remoteCookie);
    await fetch(url + '/api/social/health', { headers:{ cookie } });
    assert.equal(calls.at(-1).headers.cookie, undefined);
    const other = await client(t, origin, cert);
    await post(other, { cookie });
    assert.equal(calls.at(-1).headers.cookie, undefined);
    for (const cmd of ['redirect', 'html', 'insecure']) {
      const before = calls.length;
      const response = await post(url, { cookie }, { cmd });
      assert.equal(response.status, 502);
      assert.equal(response.headers.get('set-cookie'), null);
      assert.equal(response.headers.get('location'), null);
      assert.equal(calls.length, before + 1);
    }
    const logout = await post(url, { cookie }, { cmd:'auth.logout' });
    assert.match(logout.headers.get('set-cookie'), /Max-Age=0$/);
    await post(url, { cookie });
    assert.equal(calls.at(-1).headers.cookie, undefined);
  });
