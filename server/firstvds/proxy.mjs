import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export function hostname(value) {
  return isIP(value) || (value.length <= 253 && value.split('.').every(
    label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)));
}

export function publicOrigin(raw) {
  let url;
  try { url = new URL(raw); } catch { /* Do not include supplied credentials in diagnostics. */ }
  if (url?.protocol !== 'https:' || url.origin !== raw ||
      !hostname(url.hostname.replace(/^\[|\]$/g, ''))) {
    throw Error('Проверьте PUBLIC_ORIGIN.');
  }
  return url;
}

// Only the Caddy service may supply X-Real-IP. Docker can reassign its IP on
// recreation. Never trust a client-supplied forwarding chain or cache failures.
export function caddyClientIp(resolve = lookup) {
  let addresses = new Set();
  let until = 0;
  return async req => {
    const ip = req.headers['x-real-ip'];
    if (typeof ip !== 'string' || !isIP(ip) || ip.includes('%')) return null;
    const peer = req.socket.remoteAddress;
    if (Date.now() >= until || !addresses.has(peer)) {
      const current = await resolve('caddy', { all: true, family: 4 });
      addresses = new Set(current.map(entry => entry.address));
      until = Date.now() + 5000;
    }
    return addresses.has(peer) ? ip : null;
  };
}
