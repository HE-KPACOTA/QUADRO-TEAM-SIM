import { register as pilotRoutes } from './pilot/auth.mjs';
import { invoke as pilotDispatch } from './pilot/dispatcher.mjs';
import Fastify from 'fastify';
import pg from 'pg';
import { WebSocketServer } from 'ws';
import { readiness } from './db.mjs';

const service = 'quadro-social';
const unavailable = { service, ok: false };
const clients = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const hosts = ['localhost', '127.0.0.1', '[::1]'];

// The Vite proxy rewrites Host to the API's loopback address. Origin remains
// the game URL. Browser websockets always need an explicit allowed Origin.
function localRequest(req, port, frontendPorts, socket = false) {
  const { host, origin, 'sec-fetch-site': site } = req.headers;
  if (!clients.has(req.socket.remoteAddress) || site === 'cross-site') return false;
  if (!hosts.some(name => host === name + ':' + port)) return false;
  if (origin === undefined) return !socket;
  return [port, ...frontendPorts].some(p =>
    hosts.some(name => origin === 'http://' + name + ':' + p));
}

function attachProbe(app, allowed) {
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 64 });
  const upgrade = (req, stream, head) => {
    if (req.url !== '/api/social/ws' || !allowed(req, true) || wss.clients.size >= 16) {
      stream.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, stream, head, ws => {
      const idle = setTimeout(() => ws.terminate(), 5000);
      idle.unref();
      ws.on('error', () => ws.terminate());
      ws.once('close', () => clearTimeout(idle));
      ws.once('message', (data, binary) => {
        if (binary || data.toString() !== 'ping') return ws.close(1008, 'ping only');
        ws.send('pong');
        ws.close(1000);
      });
    });
  };
  app.server.on('upgrade', upgrade);
  app.addHook('preClose', async () => {
    app.server.off('upgrade', upgrade);
    for (const ws of wss.clients) ws.terminate();
    wss.close();
  });
}

export function buildApi({ db, smtp, web, hosted, port = 3001, checkDb = readiness, frontendPorts = [5173, 4173] }) {
  const app = Fastify({ logger: false, bodyLimit: 1024, trustProxy: false, requestTimeout: 10000 });
  const allowed = hosted ? hosted.allowed : (req, socket) =>
    localRequest(req, app.server.address()?.port ?? port, frontendPorts, socket);
  const pool = new pg.Pool({
    ...db, max: 3, connectionTimeoutMillis: 2000, idleTimeoutMillis: 10000,
    statement_timeout: 2000, query_timeout: 3000, application_name: 'quadro-social'
  });
  // An idle client may disconnect while PostgreSQL is restarting.
  // pg removes that client. The next readiness probe retries the connection.
  pool.on('error', () => {});
  app.addHook('onClose', async () => pool.end());
  app.addHook('onRequest', async (request, reply) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('Cross-Origin-Resource-Policy', 'same-origin');
    reply.header('X-Content-Type-Options', 'nosniff');
    if (!allowed(request.raw, !!hosted && request.method === 'POST')) return reply.code(403).send(unavailable);
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send(unavailable));
  app.setErrorHandler((_error, _request, reply) => reply.code(500).send(unavailable));
  app.get('/api/social/health', async () => ({ service, ok: true }));
  app.get('/api/social/ready', async (_request, reply) => {
    try {
      const version = await checkDb(pool);
      if (typeof version === 'string' && version.length) return { service, ok: true, version };
    } catch {
      // Keep errors and connection strings out of browser responses.
    }
    return reply.code(503).send(unavailable);
  });
  pilotRoutes(app,{pool,smtp,web,hosted,allowed:raw=>allowed(raw,true),invoke:pilotDispatch});
  attachProbe(app, allowed);
  return app;
}

export async function startApi(options) {
  const app = buildApi(options);
  try {
    await app.listen({ host: options.hosted ? '0.0.0.0' : '127.0.0.1', port: options.port ?? 3001 });
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}
