'use strict';
const text = {
  connecting:['Подключение', 'Проверяем игру и профиль пилота. Первый запуск может занять до минуты.'],
  localConfig:['Проверьте установку', 'Не найдены Node.js или папка игры. Если папка переместилась, повторите /quadro-pilot-fix в новом каталоге.'],
  localFailed:['Службы не запустились', 'Закройте приложение. Проверьте npm run social:doctor в папке игры и повторите запуск.'],
  localTimeout:['Службы ещё не готовы', 'Дождитесь остановки предыдущего сеанса и нажмите «Повторить».'],
  localDb:['Проверьте базу профилей', 'Проверьте npm run social:doctor и версию 002. Данные профилей сохранены.'],
  localOrigin:['Проверьте адрес', 'Порт в server.json должен совпадать с портом игрового сервера.'],
  localBusy:['Порт уже занят', 'Обнаружен другой сервер или старая версия игры без профиля. Остановите свой прежний сервер через Ctrl+C и нажмите «Повторить».'],
  config:['Проверьте адрес', 'Откройте server.json в текстовом редакторе и проверьте поле url. Для локального запуска подойдёт http://localhost:5173/.'],
  wrong:['Здесь нет игры', 'По этому адресу нет страницы QUADRO.TEAM SIM. Сверьте адрес в server.json со строкой Local в терминале.'],
  offline:['Нет подключения', 'Запустите npm run dev в папке симулятора. Когда в терминале появится адрес игры, нажмите «Повторить».'],
  timeout:['Сервер не ответил', 'Проверьте адрес игры в терминале и повторите подключение.'],
  crash:['Игра остановилась', 'Окно симулятора закрылось с ошибкой. Попробуйте подключиться ещё раз.'],
};
if (navigator.platform.startsWith('Win')) {
  const hints=document.querySelectorAll('footer kbd');
  hints[0].textContent='F11';
  hints[1].textContent='Alt + F4';
}
if(navigator.userAgent.includes('QuadroDesktop/')) Object.assign(text,{
  localConfig:['Проверьте адрес','Сохраните прежний server.json. Для автономного клиента используйте локальный адрес, заданный при установке.'],
  localFailed:['Модуль игры не запустился','Закройте приложение и повторите запуск. Если ошибка повторится, восстановите клиент из установщика этой версии.'],
  localBusy:['Порт уже занят','Закройте предыдущую копию симулятора или локальный сервер, затем нажмите «Повторить».'],
  offline:['Нет подключения','Закройте предыдущую копию игры и нажмите «Повторить».'],
  wrong:['Здесь нет игры','Проверьте адрес в server.json. Выбранный сервер не вернул страницу симулятора.'],
  timeout:['Нет ответа','Повторите подключение или перезапустите клиент.']
});
const el = id => document.getElementById(id);
el('retry').onclick = () => window.quadro.retry();
el('reveal').onclick = () => window.quadro.reveal();
window.quadro.subscribe(({ type, url }) => {
  document.body.dataset.state = type;
  el('url').textContent = url || 'server.json';
  el('heading').textContent = text[type][0];
  el('details').textContent = type === 'offline' && url.startsWith('https://')
    ? 'Убедитесь, что адрес в server.json указан верно и сервер доступен.' : text[type][1];
  el('actions').hidden = type === 'connecting';
  if (!el('actions').hidden) el('retry').focus({ preventScroll:true });
});
