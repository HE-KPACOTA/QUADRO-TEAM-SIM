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
    const failed = ['unavailable','busy','update'].includes(status);
    box.dataset.state = status;
    box.firstChild.setAttribute('aria-label',words.title[lang]+' · Betaflight SITL');
    message.textContent = words[invalid && status==='ready' ? 'desk' : status][lang];
    box.firstChild.title=message.textContent;
    message.classList.toggle('qf-error', failed);
    retry.textContent = words.retry[lang];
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
    let status;
    try {
      if (['localhost','127.0.0.1','[::1]'].includes(location.hostname)) {
        const response = await fetch('/__quadro_bf/status', {
          cache:'no-store', signal:request.signal, redirect:'error',
        });
        if (response.ok) status = await response.json();
      }
    } catch { /* Missing bridge, invalid JSON or timeout all block launch. */ }
    finally { clearTimeout(timer); }
    if (!root.open || active !== request) return false;
    active = null;
    compatible = status?.workshopProtocol === workshopProtocol;
    info = request.signal.aborted || status?.ready !== true || typeof status.busy !== 'boolean'
      ? 'unavailable' : status.busy ? 'busy' : 'ready';
    document.dispatchEvent(new CustomEvent('quadro:picker-health',{detail:info}));
    paint();
    repaint();
    return state() === 'ready';
  }

  retry.onclick = check;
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
