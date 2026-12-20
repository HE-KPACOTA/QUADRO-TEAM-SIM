// Diagnose the exact address used by the local client without taking a pilot
// slot, starting a vehicle, writing settings or following external redirects.
import { workshopProtocol } from '../../src/betaflight/workshopProfile.js';

async function main() {
  const url = new URL(process.argv[2] || 'http://localhost:5173/');
  if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname) ||
      !['http:','https:'].includes(url.protocol) || url.username || url.password) {
    throw Error('Укажите локальный адрес клиента QUADRO.');
  }
  const status = new URL('/__quadro_bf/status', url);
  console.log('QUADRO · ' + status.origin);
  const res = await fetch(status, {cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4000)})
    .catch(() => { throw Error('Нет соединения. Запустите локальный сервер игры и проверьте его адрес.'); });
  const result = await res.json().catch(() => null);
  if (!result || typeof result.ready !== 'boolean') throw Error('По этому адресу нет моста QUADRO SITL.');
  if (!res.ok || !result.ready) throw Error('SITL недоступен. Проверьте npm run bf:doctor и журнал Vite.');
  if (result.workshopProtocol !== workshopProtocol) {
    throw Error('Запущена другая версия моста SITL. Остановите старый сервер и запустите обновлённый из этой папки.');
  }
  if (result.busy !== false) throw Error('Мост обновлён. Освободите активную сессию SITL.');
  console.log('SITL · ' + workshopProtocol + ' · мост готов принять сборку.');
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
