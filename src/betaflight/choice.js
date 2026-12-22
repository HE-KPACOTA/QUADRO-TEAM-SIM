import { desktopApp } from '../desktop.js';
import { availability, hosted } from './endpoint.js';
import { workshopProtocol } from './workshopProfile.js';
import './only.css';
import { ic } from '../pro/icons.js';

const words = {
  title:['Полётный контроллер','Палётны кантролер','Flight controller'],
  wait:['Проверка локального сервера…','Праверка лакальнага сервера…','Checking the local server…'],
  unavailable:['SITL недоступен. В корне игры выполните npm run bf:setup, перезапустите локальный сервер и повторите проверку.',
    'SITL недаступны. У корані гульні выканайце npm run bf:setup, перазапусціце лакальны сервер і паўтарыце праверку.',
    'SITL is unavailable. Run npm run bf:setup in the project root, restart the local server and try again.'],
  busy:['SITL занят. Закройте другой сеанс полёта и повторите проверку.',
    'SITL заняты. Закрыйце іншы сеанс палёту і паўтарыце праверку.',
    'SITL is busy. Close the other flight session and try again.'],
  update:['Устаревший мост SITL. Перезапустите обновлённый сервер игры и повторите проверку.',
    'Састарэлы мост SITL. Перазапусціце абноўлены сервер гульні і паўтарыце праверку.',
    'Outdated SITL bridge. Restart the updated game server and check again.'],
  desk:['SITL доступен. Для запуска нужна исправная сборка.', 'SITL даступны. Для запуску патрэбна спраўная зборка.', 'SITL online. A valid build is required to fly.'],
  retry:['Повторить проверку','Паўтарыць праверку','Check again'],
  ready:['Готов к полёту. P или CH5 — ARM · M или CH6 — Acro / Angle · B — настройка PID в Betaflight Configurator.',
    'Гатовы да палёту. P ці CH5 — ARM · M ці CH6 — Acro / Angle · B — налады PID у Betaflight Configurator.',
    'Ready. P or CH5 to arm · M or CH6 for Acro / Angle · B for PID tuning in Betaflight Configurator.'],
};

if (desktopApp && !hosted) Object.assign(words, {
  wait:['Проверка Betaflight SITL…','Праверка Betaflight SITL…','Checking Betaflight SITL…'],
  unavailable:['SITL недоступен. Повторите проверку. Если ошибка повторится, перезапустите приложение.',
    'SITL недаступны. Паўтарыце праверку. Калі памылка паўторыцца, перазапусціце праграму.',
    'SITL is unavailable. Check again. If the problem persists, restart the app.'],
  update:['Версии игры и SITL различаются. Обновите приложение и повторите проверку.',
    'Версіі гульні і SITL адрозніваюцца. Абнавіце праграму і паўтарыце праверку.',
    'The game and SITL versions differ. Update the app and check again.'],
});

if (hosted) Object.assign(words, {
  wait:['Проверка сервера…','Праверка сервера…','Checking server…'],
  unavailable:['Сервер полётов недоступен. Повторите проверку позже.','Сервер палётаў недаступны. Паўтарыце пазней.','Flight server unavailable. Try again later.'],
  busy:['Серверный полёт занят. Можно летать в локальном клиенте.','Сервер заняты. Можна лётаць у лакальным кліенце.','Flight slot in use. Local flight remains available.'],
  login:['Для полёта на сервере войдите в профиль пилота.','Для палёту на серверы ўвайдзіце ў профіль пілота.','Sign in to your pilot profile for server flight.'],
  enter:['Войти в профиль','Увайсці ў профіль','Sign in'],
  ready:['Серверный полёт до 30 минут. P или CH5 — ARM. Настройки FC действуют до выхода.','Палёт на серверы да 30 хвілін. P або CH5 — ARM. Налады FC да выхаду.','Server flight up to 30 minutes. P or CH5 to arm. FC settings last for this session.'],
});

export function addControllerPicker(root, repaint, settings) {
  const box = document.createElement('div');
  box.id = 'qf-controller';
  box.innerHTML = '<button type="button" data-qp-go="prefs-bf">'+ic('sliders')+
    '<span data-qf="controller"></span><span id="qf-fc">Betaflight SITL</span>'+ic('right')+'</button>' +
    '<small role="status" id="qf-status"></small>' +
    '<button type="button" id="qf-retry" aria-describedby="qf-status" hidden></button>';
  root.querySelector('#qf-start').before(box);
  box.firstChild.onclick=settings;
  const retry = box.querySelector('#qf-retry');
  const message = box.querySelector('small');
  let active = null, info = 'wait', invalid = false;

  let custom = false, compatible = false;
  const state = () => info === 'ready' && custom && !compatible ? 'update' : info;

  function paint() {
    const lang = {ru:0,be:1,en:2}[document.documentElement.lang] ?? 0;
    const status = state();
    const failed = ['unavailable','busy','update','login'].includes(status);
    box.dataset.state = status;
    box.firstChild.setAttribute('aria-label',words.title[lang]+' · Betaflight SITL');
    message.textContent = words[invalid && status==='ready' ? 'desk' : status][lang];
    box.firstChild.title=message.textContent;
    message.classList.toggle('qf-error', failed);
    retry.textContent = (status === 'login' ? words.enter : words.retry)[lang];
    retry.disabled = retry.hidden = !failed;
  }

  function cancel() {
    active?.abort();
    active = null;
    info = 'wait';
  }

  async function check() {
    if (!root.open) return false;
    cancel();
    const request = new AbortController();
    active = request;
    paint();
    repaint();
    const timer = setTimeout(() => request.abort(), 4000);
    let result;
    try {
      result = await availability(request.signal, true);
    } catch { /* The controller stays locked when the status cannot be verified. */ }
    finally { clearTimeout(timer); }
    if (!root.open || active !== request) return false;
    active = null;
    compatible = result?.protocol === workshopProtocol;
    info = request.signal.aborted ? 'unavailable' : result?.state || 'unavailable';
    document.dispatchEvent(new CustomEvent('quadro:picker-health',{detail:info}));
    paint();
    repaint();
    return state() === 'ready';
  }

  retry.onclick = () => {
    const pilot = document.getElementById('quadro-pilot-button');
    if (state() !== 'login' || !pilot) return check();
    root.close();
    pilot.click();
  };
  document.addEventListener('quadro:language',paint);
  paint();
  return { check, cancel, blocked:() => state() !== 'ready',
    workshopBlocked(value, hasBuild) {
      if (invalid !== value || custom !== hasBuild) {
        invalid = value;
        custom = hasBuild;
        paint();
      }
    },
  };
}
