// Only automatic session restoration needs a local capability check.
// Opening the profile always uses the normal transport, including its diagnostics.
export async function restorePilot(request, location = globalThis.location, send = globalThis.fetch) {
  if (location.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    const response = await send('/__quadro_pilot/bridge', {
      mode: 'same-origin', credentials: 'omit', redirect: 'error', cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) throw Error('HTTP ' + response.status);
    const marker = await response.json();
    if (marker.service === 'quadro-guest' || marker.available === false) return null;
    if (!['quadro-pilot-bridge', 'quadro-social-proxy'].includes(marker.service)) {
      throw Error('Неизвестный локальный сервер профиля');
    }
  }
  return request('revision');
}
