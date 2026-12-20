import { mkdtempSync, readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer, STATUS_CODES } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { workshopProtocol } from '../../src/betaflight/workshopProfile.js';
import { flightSockets, serve } from '../../tools/betaflight/bridge.mjs';
import { assertInstalled } from '../../tools/betaflight/paths.mjs';
import { caddyClientIp, publicOrigin } from './proxy.mjs';

const route = '/api/social/flight';
const pilotId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

function reject(socket, code) {
  socket.end('HTTP/1.1 ' + code + ' ' + STATUS_CODES[code] + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
}

// One process owns one slot, including teardown. The immutable installation
// is verified once at boot, never rehashed on a public status request.
export function createFlightServer({ origin, clientIp = caddyClientIp(), signal, paths = assertInstalled() }) {
  const site = publicOrigin(origin);
  const font = readFileSync(join(paths.ofs, 'godot/ui/osd_font.png'));
  const sockets = flightSockets();
  let busy = false;
  const starts = [];

  function allowed(req, upgrade) {
    const { headers } = req;
    return req.method === 'GET' && req.headersDistinct.host?.length === 1 &&
      headers.host === site.host && headers['sec-fetch-site'] !== 'cross-site' &&
      (headers.origin === site.origin || (!upgrade && headers.origin === undefined));
  }

  const server = createServer({ headersTimeout: 10000, requestTimeout: 15000 }, (req, res) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'no-store');
    if (!allowed(req, false)) return res.writeHead(403).end();
    if (req.url === route + '/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ready: true, busy, hosted: true, workshopProtocol }));
    }
    if (req.url === route + '/font.png') return res.writeHead(200, { 'Content-Type': 'image/png' }).end(font);
    res.writeHead(404).end();
  });
  server.maxConnections = 64;

  async function session(ws) {
    // No await before the bridge subscribes: the first packet may be a map.
    // The pilot's ID never enters a path, native command or browser response.
    const data = mkdtempSync(join(tmpdir(), 'quadro-flight-'));
    try {
      await serve(ws, { ...paths, data }, { hosted: true });
    } finally {
      await rm(data, { force: true, recursive: true, maxRetries: 3 });
    }
  }

  server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    if (req.url !== route) return reject(socket, 404);
    // Caddy strips the incoming header and copies the ID from forward_auth.
    const pilot = req.headers['x-quadro-pilot'];
    if (!allowed(req, true) || !pilotId.test(pilot)) return reject(socket, 403);
    socket.setTimeout(5000, () => socket.destroy());
    let trusted;
    try { trusted = await clientIp(req); } catch { return reject(socket, 503); }
    if (!trusted) return reject(socket, 403);
    if (socket.destroyed || !server.listening) return socket.destroy();
    if (busy) return reject(socket, 409);
    const now = Date.now();
    while (starts.length && starts[0].at <= now - 60000) starts.shift();
    if (starts.length >= 30 || starts.filter(s => s.id === pilot).length >= 6) return reject(socket, 429);
    socket.setTimeout(0);
    sockets.handleUpgrade(req, socket, head, ws => {
      busy = true;
      starts.push({ at: now, id: pilot });
      session(ws).catch(() => {
        ws.terminate();
        console.error('SITL · ошибка временного каталога или остановки сеанса.');
      }).finally(() => { busy = false; });
    });
  });
  signal?.addEventListener('abort', () => {
    server.close();
    for (const ws of sockets.clients) ws.terminate();
  }, { once: true });
  server.once('close', () => sockets.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const controller = new AbortController();
  const server = createFlightServer({ origin: process.env.PUBLIC_ORIGIN, signal: controller.signal });
  process.once('SIGINT', () => controller.abort());
  process.once('SIGTERM', () => controller.abort());
  server.listen(3010, '0.0.0.0');
}
