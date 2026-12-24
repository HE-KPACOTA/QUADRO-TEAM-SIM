'use strict';

// The page supplies only the temporary loopback endpoint. Neither the status
// service nor the external application may be selected by the renderer.
function validEndpoint(value) {
  if (typeof value !== 'string') return false;
  const match = /^ws:\/\/127\.0\.0\.1:([1-9]\d{3,4})$/.exec(value);
  return !!match && Number(match[1]) >= 1024 && Number(match[1]) <= 65535;
}

async function benchAction({action, address, origin, source, copy, open, request=fetch}) {
  if (!['copy','open'].includes(action) || !validEndpoint(address)) return false;
  try {
    const local = new URL(origin);
    if (origin !== local.origin || local.protocol !== 'http:' || Number(local.port) < 1024 ||
        !['127.0.0.1','localhost','[::1]'].includes(local.hostname)) return false;
    const hangar = origin + '/quadro-hangar-v8.html';
    if (source() !== hangar) return false;
    // Refuse stale URLs, other services on loopback and old workers without a bench.
    const response = await request(origin + '/__quadro_bf/status', {
      redirect:'error', cache:'no-store', credentials:'omit', signal:AbortSignal.timeout(2500),
    });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('application/json')) return false;
    const state = await response.json();
    if (state?.ready !== true || state.benchProtocol !== 1 || state.benchUrl !== address ||
        source() !== hangar) return false;
    if (action === 'copy') await copy(address);
    else await open('https://app.betaflight.com/?connect=' + encodeURIComponent(address));
    return true;
  } catch { return false; }
}

module.exports = { benchAction };
