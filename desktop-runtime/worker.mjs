// Forked by Electron's main process. No arguments from the game renderer.
import { EventEmitter, once } from 'node:events';
import { createServer } from 'node:http';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRelay, local } from '../tools/firstvds-client/relay.mjs';
import { serveAssets } from './static.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const remote = 'https://sim.quadro.team';
const ipv4 = '127.0.0.1';
const channels = new Set(['/__quadro_bf/flight','/__quadro_bf/bench','/__quadro_bf/drive']);

export function target(url) {
  const parsed = new URL(url);
  if (!['localhost',ipv4,'[::1]'].includes(parsed.hostname) || Number(parsed.port) < 1024 ||
      url !== 'http://' + parsed.host + '/') {
    throw Error('Unsupported desktop origin');
  }
  return parsed;
}

// The two localhost listeners share a single relay and a single flight owner.
// Even if one port is busy, do not accept requests or signal readiness.
export async function listen(url, dir, attach) {
  const { hostname, port, origin } = target(url);
  const headers = [createRelay(remote, Number(port), hostname)];
  const files = serveAssets(dir);
  const accepted = new EventEmitter();
  const watcher = new EventEmitter();
  const sockets = new Set();
  const servers = [];
  let active = false;
  function serve(req,res) {
    if (!active) return res.writeHead(503).end();
    let index = 0;
    const next = () => (headers[index++] || files)(req, res, next);
    const failed = () => res.destroy();
    try { Promise.resolve(next()).catch(failed); }
    catch { failed(); }
  }
  function stop() {
    active = false;
    watcher.emit('close');
    accepted.emit('close');
    for (const server of servers) server.close();
    for (const socket of sockets) socket.destroy();
    // bridge.mjs cancels pending requests, unloads the quad, then waits for
    // owned children to exit. Let Node drain those operations before exiting.
  }
  try {
    attach({httpServer:accepted, watcher, middlewares:{use:handler => headers.push(handler)}});
    const addresses = hostname === 'localhost' ? [ipv4, '::1'] : [hostname === '[::1]' ? '::1' : ipv4];
    for (const host of addresses) {
      const http = createServer({ headersTimeout:10000, requestTimeout:20000 }, serve);
      servers.push(http);
      http.on('connection', socket => {
        sockets.add(socket);
        socket.once('close', () => sockets.delete(socket));
      });
      http.on('upgrade', (req,socket,head) => {
        // A WebSocket upgrade must match the exact Origin. Chromium and
        // standalone clients may omit Fetch Metadata on this handshake.
        const site = req.headers['sec-fetch-site'];
        if (!active || !channels.has(req.url) || req.headers.origin !== origin ||
            (site !== undefined && site !== 'same-origin') || !local(req,false,hostname) ||
            !accepted.emit('upgrade',req,socket,head)) socket.destroy();
      });
      http.listen({ host, port:Number(port), exclusive:true, ipv6Only:host === '::1' });
      try { await once(http,'listening'); }
      catch (error) {
        if (hostname !== 'localhost' || host !== '::1' || !['EAFNOSUPPORT','EADDRNOTAVAIL'].includes(error.code)) throw error;
      }
    }
    active = true;
    return stop;
  } catch (error) {
    stop();
    throw error;
  }
}

async function start(url) {
  let stop, exiting = false;
  function close() {
    exiting = true;
    stop?.();
    stop = undefined;
    if (process.connected) process.disconnect();
  }
  process.once('disconnect',close);
  process.on('message', message => { if (message === 'stop') close(); });
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,close);
  try {
    target(url);
    process.env.QUADRO_BF_RUNTIME = join(root, 'native');
    const dir = process.env.QUADRO_CLIENT_DIST || join(root,'dist');
    if (!isAbsolute(dir)) throw Error('Expected absolute dist path');
    const { attach } = await import('../tools/betaflight/bridge.mjs');
    if (exiting) return;
    stop = await listen(url, dir, attach);
    if (exiting || !process.connected) return close();
    process.send({type:'ready'}, error => { if (error) close(); });
  } catch (error) {
    process.exitCode = 1;
    const code = error.code === 'EADDRINUSE' ? 'localBusy' : 'localFailed';
    if (process.connected) process.send({type:'error',code}, close);
    else close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.send || process.argv.length !== 3) process.exitCode = 1;
  else await start(process.argv[2]);
}
