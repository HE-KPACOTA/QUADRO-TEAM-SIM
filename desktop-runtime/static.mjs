// Expose only the output of the production Vite build. Never look up a client
// supplied disk path, expose the runtime, or serve a catch-all SPA fallback.
import { createReadStream, lstatSync, readdirSync } from 'node:fs';
import { extname, isAbsolute, join } from 'node:path';
import { pipeline } from 'node:stream';

const types = Object.freeze({
  html:'text/html; charset=utf-8', js:'text/javascript; charset=utf-8',
  css:'text/css; charset=utf-8', json:'application/json', wasm:'application/wasm',
  mp4:'video/mp4', webm:'video/webm', mp3:'audio/mpeg', m4a:'audio/mp4',
  wav:'audio/wav', ogg:'audio/ogg', opus:'audio/ogg', glb:'model/gltf-binary',
  gltf:'model/gltf+json', bin:'application/octet-stream', mcm:'application/octet-stream',
  jpeg:'image/jpeg', jpg:'image/jpeg', png:'image/png', bmp:'image/bmp', webp:'image/webp',
  svg:'image/svg+xml', ico:'image/x-icon', avif:'image/avif', hdr:'image/vnd.radiance',
  ktx2:'image/ktx2', woff:'font/woff', woff2:'font/woff2', ttf:'font/ttf', otf:'font/otf',
});

export function assets(root) {
  if (!isAbsolute(root) || !lstatSync(root).isDirectory()) throw Error('Invalid dist directory');
  const files = new Map();
  function walk(dir, prefix) {
    for (const name of readdirSync(dir)) {
      if (name === '.DS_Store') continue;
      if (name.startsWith('.') || /[\\?#\x00-\x1f]/u.test(name)) throw Error('Unexpected public filename');
      const path = join(dir, name);
      const entry = lstatSync(path);
      if (entry.isDirectory()) { walk(path, prefix + name + '/'); continue; }
      const extension = extname(name).slice(1).toLowerCase();
      if (!entry.isFile() || !Object.hasOwn(types, extension)) throw Error('Unexpected public asset ' + name);
      files.set(prefix + name, { path, size:entry.size, type:types[extension] });
    }
  }
  walk(root, '/');
  for (const file of ['/index.html','/map-editor/index.html','/quadro-hangar-v8.html']) {
    if (!files.get(file)?.size) throw Error('Incomplete build ' + file);
  }
  return files;
}

// Chromium requests byte offsets when starting or seeking the intro video.
function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header);
  if (!match || !size || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

export function serveAssets(root) {
  const index = assets(root);
  return (req, res) => {
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, {Allow:'GET, HEAD'}).end();
    let path;
    try { path = decodeURIComponent(req.url.split('?', 1)[0]); }
    catch { return res.writeHead(400).end(); }
    if (path === '/' || path === '/map-editor/') path += 'index.html';
    const file = index.get(path);
    if (!file) return res.writeHead(404).end();
    const {size,type} = file;
    const headers = {'Content-Type':type, 'Accept-Ranges':'bytes', 'Content-Length':size};
    let range;
    if (req.headers.range && req.method === 'GET') {
      range = byteRange(req.headers.range, size);
      if (!range) return res.writeHead(416, {'Content-Range':'bytes */' + size}).end();
      headers['Content-Length'] = range.end - range.start + 1;
      headers['Content-Range'] = 'bytes ' + range.start + '-' + range.end + '/' + size;
    }
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === 'HEAD') return res.end();
    pipeline(createReadStream(file.path, range), res, () => {});
  };
}
