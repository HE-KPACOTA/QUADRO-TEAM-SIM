// Always use the current origin. A remote page must never reach into a local bridge.
export function endpoint(url) {
  const local = url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  const hosted = url.protocol === 'https:';
  if (!local && !hosted) return null;
  const base = hosted ? '/api/social/flight' : '/__quadro_bf';
  return Object.freeze({hosted, status:base+'/status', font:base+'/font.png',
    socket:hosted ? base : base+'/flight'});
}
export const transport = endpoint(globalThis.location || { protocol:'http:', hostname:'localhost' });
export const hosted = transport?.hosted === true;

export async function availability(signal, session = false, channel = transport, send = fetch) {
  if (!channel) return {state:'unavailable'};
  const options = {signal, cache:'no-store', credentials:'same-origin', redirect:'error'};
  const read = async (path, extra) => {
    const res = await send(path, {...options,...extra});
    if (res.ok && res.headers.get('content-type')?.includes('application/json')) return res.json();
    return null;
  };
  const status = await read(channel.status);
  if (!status || status.ready !== true || typeof status.busy !== 'boolean' ||
    (channel.hosted && status.hosted !== true)) return {state:'unavailable'};
  if (channel.hosted && session) {
    const identity = await read('/api/social/pilot', {method:'POST',
      headers:{'Content-Type':'application/json'}, body:JSON.stringify({cmd:'revision',b:{}})});
    if (!identity || typeof identity.revision !== 'string') return {state:'unavailable'};
    if (!identity.uid) return {state:'login'};
  }
  return {state:status.busy?'busy':'ready', protocol:status.workshopProtocol};
}
