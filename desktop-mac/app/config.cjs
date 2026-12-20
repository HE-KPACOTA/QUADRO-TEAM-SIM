'use strict';
const fs = require('node:fs');
const path = require('node:path');
const DEFAULT_URL = 'http://localhost:5173/';
const configPath = folder => path.join(folder, 'server.json');

function parseURL(value) {
  if (typeof value !== 'string' || /[\s\\]/u.test(value) || !/^https?:\/\//i.test(value)) {
    throw new Error('Проверьте адрес сервера.');
  }
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((!local && url.protocol !== 'https:') || url.username || url.password ||
      /[?#]/.test(value) || url.port === '0') {
    throw new Error('Разрешены HTTP для локального сервера и HTTPS без паролей или параметров.');
  }
  return url.href;
}

function readServer(folder) {
  const file = configPath(folder);
  fs.mkdirSync(folder, { recursive:true, mode:0o700 });
  try {
    fs.writeFileSync(file, JSON.stringify({ url:DEFAULT_URL }, null, 2) + '\n', { flag:'wx', mode:0o600 });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  const info = fs.lstatSync(file);
  if (!info.isFile() || info.size > 8192) throw new Error('Проверьте server.json.');
  return parseURL(JSON.parse(fs.readFileSync(file, 'utf8')).url);
}

function allowed(address, origin, socket = false) {
  try {
    const url = new URL(address);
    if (url.username || url.password) return false;
    if (socket && ['wss:', 'ws:'].includes(url.protocol)) {
      url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
    }
    return ['https:', 'http:'].includes(url.protocol) && url.origin === origin;
  } catch { return false; }
}

function allowExport(origin, source, address, filename, mime) {
  try {
    const url = new URL(address);
    return allowed(source, origin) && url.protocol === 'blob:' && url.origin === origin &&
      /^[\p{L}\p{N}\s._-]+\.quadro\.json$/u.test(filename) && !/[\r\n]/.test(filename) &&
      mime.split(';')[0] === 'application/json';
  } catch { return false; }
}

function shortcut(input) {
  if (input.type !== 'keyDown' || !input.meta || input.alt || input.shift) return '';
  if (input.control && input.code === 'KeyF') return 'fullscreen';
  if (!input.control && input.code === 'KeyQ') return 'quit';
  return '';
}

module.exports = { DEFAULT_URL, readServer, configPath, parseURL, allowed, allowExport, shortcut };
