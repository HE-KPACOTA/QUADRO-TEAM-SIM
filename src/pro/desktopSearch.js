import { desktopApp, windowsApp } from '../desktop.js';

// Keep route IDs, destinations and the original search file intact. Adjust
// entries before indexing so Ctrl and Windows also work as search terms.
export function desktopSearch(item, index) {
  if (!desktopApp) return item;
  let { title, options } = item;
  if (index === 25) options = 'Только Betaflight SITL · Проверка исправности сборки · Если занят, закройте второй сеанс · Повторить проверку';
  if (index === 63) options = 'Открыть JSON · Сохранить JSON · Скачать CSV состава или проводки для Excel';
  if (windowsApp) {
    if (index === 1) {
      title = ['Клиент Windows → Команды приложения',
        'Кліент Windows → Ctrl+, — server.json у Правадыру · F11 · Alt+F4',
        'Windows client → Ctrl+, for server.json in Explorer · F11 · Alt+F4'];
      options = 'Ctrl+, — показать server.json в Проводнике · F11 — переключить полный экран · Alt+F4 — выйти';
    } else {
      title = title.map(s => s.replaceAll('macOS', 'Windows'));
      options = options.replaceAll('macOS', 'Windows').replaceAll('⇧⌘/Ctrl', 'Ctrl+Shift').replaceAll('⌘/Ctrl', 'Ctrl');
    }
  }
  return { ...item, title, options };
}
