import { createHash, randomBytes } from 'node:crypto';
import { request } from 'node:https';

const pilot = '/api/social/pilot';
const marker = '/__quadro_pilot/bridge';
const reads = new Set(['/api/social/health', '/api/social/ready', marker]);
const json = 'application/json';
const jsonType = /^application\/json(?:\s*;\s*charset=utf-8)?$/i;
const unavailable = { service:'quadro-social', ok:false };
const tokenName = '__Secure-quadro_pilot_session';
const maxBody = 8 * 1024 * 1024;
const maxReply = 64 * 1024 * 1024;

export function parseOrigin(value) {
  let u;
  // Check raw input too. URL would silently normalize paths like /../.
  if (typeof value === 'string' && /^https:\/\/[^/\\@?#%\s]+\/?$/i.test(value)) {
    try { u = new URL(value); } catch { /* Do not echo credentials. */ }
  }
  if (!u || u.port === '0' || u.username || u.password ||
      ![u.origin, u.origin + '/'].includes(value.toLowerCase())) {
    throw Error('Укажите HTTPS-адрес без логина, пароля, пути и параметров. Например, https://sim.example.org');
  }
  return u.origin;
}

export function local(req, write = false, clientHost = '127.0.0.1') {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(clientHost)) return false;
  const { localPort, localAddress, remoteAddress } = req.socket;
  const { host, origin, 'sec-fetch-site':site } = req.headers;
  const loopback = (clientHost !== '[::1]' && localAddress === '127.0.0.1') ||
    (clientHost !== '127.0.0.1' && localAddress === '::1');
  return loopback && remoteAddress === localAddress &&
    host === clientHost + ':' + localPort &&
    (origin === 'http://' + host || (!write && origin === undefined)) &&
    (site === 'same-origin' || (!write && (site === undefined || site === 'none')));
}

// HTTP cookies are shared across ports. Only a random, process-local handle
// travels over loopback. The server secret never leaves this closure except
// for HTTPS requests to the configured pilot route.
function sessions(origin, port) {
  const name = 'quadro_online_' + createHash('sha256').update(origin + ':' + port).digest('hex').slice(0, 24);
  const jar = new Map();
  function find(req) {
    const cookies = (req.headers.cookie || '').split(/;\s*/).filter(v => v.startsWith(name + '='));
    if (cookies.length !== 1) return;
    const id = cookies[0].slice(name.length + 1);
    const session = jar.get(id);
    if (session?.until > Date.now()) return { id, cookie:tokenName + '=' + session.token };
    jar.delete(id);
  }
  function update(res, previous, values) {
    const lines = values?.filter(v => v.startsWith(tokenName + '=')) || [];
    if (!lines.length) return;
    const [pair, ...flags] = lines[0].split(/;\s*/);
    const token = pair.slice(tokenName.length + 1);
    const age = flags.find(x => /^Max-Age=\d+$/.test(x))?.slice(8);
    if (lines.length !== 1 || flags.length !== 5 ||
        !['Path=/api/social/', 'HttpOnly', 'SameSite=Strict', 'Secure'].every(f => flags.includes(f)) ||
        !(token === '' && age === '0' || /^[0-9a-f]{64}$/.test(token) && age > 0 && age <= 604800)) {
      throw Error('Invalid session');
    }
    if (previous) jar.delete(previous.id);
    const id = token ? randomBytes(32).toString('hex') : '';
    if (token) {
      if (jar.size >= 64) jar.delete(jar.keys().next().value);
      jar.set(id, { token, until:Date.now() + Number(age) * 1000 });
    }
    res.setHeader('Set-Cookie', name + '=' + id + '; Path=/api/social/; HttpOnly; SameSite=Strict' +
      (token ? '' : '; Max-Age=0'));
  }
  return { find, update };
}

async function collect(stream, limit) {
  let size = 0;
  const chunks = [];
  for await (const chunk of stream.iterator({ destroyOnReturn:false })) {
    size += chunk.length;
    if (size > limit) return;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

function send(origin, path, body, session, signal) {
  const headers = { origin, 'sec-fetch-site':'same-origin', accept:json };
  if (body) {
    headers['content-type'] = json;
    headers['content-length'] = body.length;
    if (session) headers.cookie = session.cookie;
  }
  // No redirect following, client-controlled headers, custom CA bypass or retries.
  return new Promise((resolve, reject) => {
    const upstream = request(new URL(path, origin), {
      method:body ? 'POST' : 'GET', headers, agent:false, rejectUnauthorized:true, signal,
    }, resolve);
    upstream.on('error', reject);
    upstream.end(body);
  });
}

export function createRelay(remote, port, clientHost = '127.0.0.1') {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(clientHost)) throw Error('Invalid loopback host');
  const origin = parseOrigin(remote);
  const jar = sessions(origin, port);
  return async (req, res, next) => {
    const path = req.url;
    const post = path === pilot;
    const end = (status, data = unavailable) => {
      if (res.destroyed || res.writableEnded) return;
      res.writeHead(status, { 'Content-Type':json + '; charset=utf-8', 'Cache-Control':'no-store',
        'Cross-Origin-Resource-Policy':'same-origin', 'X-Content-Type-Options':'nosniff' });
      res.end(JSON.stringify(data));
    };
    if (!local(req, post && req.method === 'POST', clientHost)) return end(403);
    if (!post && !reads.has(path)) {
      if (path.startsWith('/api/') || path.startsWith('/__quadro_pilot/')) return end(404);
      return next();
    }
    if (req.method !== (post ? 'POST' : 'GET')) return end(405);
    if (path === marker) return end(200, {
      service:'quadro-social-proxy', version:'02.1', available:true, mode:'online',
    });
    if (post && (!jsonType.test(req.headers['content-type']) || req.headers['content-encoding'])) return end(415);
    if (Number(req.headers['content-length']) > maxBody) return end(413);
    const cancel = new AbortController();
    res.once('close', () => cancel.abort());
    let reply;
    try {
      const body = post ? await collect(req, maxBody) : undefined;
      if (post && !body) return end(413);
      const session = post && jar.find(req);
      reply = await send(origin, path, body, session, AbortSignal.any([cancel.signal, AbortSignal.timeout(14500)]));
      if ((reply.statusCode >= 300 && reply.statusCode < 400) || !jsonType.test(reply.headers['content-type'])) {
        return end(502);
      }
      const payload = await collect(reply, maxReply);
      if (!payload || !reply.complete) return end(502);
      const data = JSON.parse(payload.toString('utf8'));
      if (!data || typeof data !== 'object' || Array.isArray(data)) return end(502);
      if (post && reply.statusCode === 200) jar.update(res, session, reply.headers['set-cookie']);
      end(reply.statusCode, data);
    } catch { end(502); }
    finally { reply?.destroy(); }
  };
}
