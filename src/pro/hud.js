import { ic } from './icons.js';
import './hud.css';

const strings = {
  zabroshka: ['Заброшка','Закінуты завод','Abandoned Mill'],
  drift: ['Дрифт','Дрыфт','Drift'],
  imported: ['Моя карта','Мая карта','Custom map'],
  luzhniki: ['Лужники', 'Лужнікі', 'Luzhniki'],
  free: ['Свободный полёт', 'Свабодны палёт', 'Free flight'],
  trial: ['На время', 'На час', 'Time trial'],
  mm: ['мм', 'мм', 'mm'],
  hz: ['Гц', 'Гц', 'Hz'],
  radio: ['Пульт', 'Пульт', 'Controller'],
  pause: ['Пауза', 'Паўза', 'Pause'],
  hints: ['Показать подсказки', 'Паказаць падказкі', 'Show hints'],
  hide: ['Скрыть подсказки', 'Схаваць падказкі', 'Hide hints'],
  arm: ['Включить ARM', 'Уключыць ARM', 'Arm'],
  disarm: ['Снять ARM', 'Зняць ARM', 'Disarm'],
  reset: ['Сброс', 'Скід', 'Reset'],
  retry: ['Повторить', 'Паўтарыць', 'Retry'],
  navigate: ['К трассе', 'Да трасы', 'Find course'],
  leave: ['В полёт', 'У палёт', 'Free flight'],
};

const preference = 'quadro.pro.flightHints.v1';
function readHints() {
  try { return localStorage.getItem(preference) !== 'off'; }
  catch { return true; }
}
function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

// Only decorate the surrounding UI. FirmwareOsd, FlightLink and the race
// guides remain the sole producers of pixels, warnings, scores and events.
export function mountFlightHud({ link, menu, rig, session, canvas }) {
  const { quad, osd } = link;
  const { trials, world } = session ?? {};
  const root = document.createElement('div');
  root.id = 'qp-hud';
  root.hidden = true;
  root.innerHTML = `
    <div class="qph-map"><b></b><span></span></div>
    <div class="qph-actions">
      <span class="qph-video"><b></b><span></span></span>
      <button type="button" class="qph-radio" aria-haspopup="dialog">${ic('radio')}<span></span></button>
      <button type="button" class="qph-pause" aria-haspopup="dialog" aria-keyshortcuts="Escape">
        <kbd>Esc</kbd>${ic('pause')}<span></span></button>
    </div>
    <div class="qph-keys">
      <span class="qph-arm"><kbd>P</kbd><b></b></span>
      <span class="qph-mode"><kbd>M</kbd><b></b></span>
      <span class="qph-view"><kbd>C</kbd><b></b></span>
      <span class="qph-reset"><kbd>R</kbd><b></b></span>
      <span class="qph-routes"><kbd>G</kbd><b></b></span>
      <span class="qph-leave"><kbd>X</kbd><b></b></span>
    </div>
    <button type="button" class="qph-toggle" aria-keyshortcuts="H"><kbd>H</kbd><span></span></button>`;
  document.body.append(root);
  document.body.classList.add('qp-flight');
  const get = selector => root.querySelector('.qph-' + selector);
  const title = get('map b'), mode = get('map span');
  const radio = get('radio'), pause = get('pause'), toggle = get('toggle');
  const arm = get('arm'), routes = get('routes'), leave = get('leave');
  const camera = get('view b'), flightMode = get('mode b'), reset = get('reset b');
  const radioButton = document.getElementById('open-controller');
  radio.hidden = !radioButton;
  const mapName = world?.doc?.name;
  const score = document.getElementById('raceHud');
  const strip = document.createElement('span');
  strip.className = 'qph-course';
  strip.innerHTML = ic('flag') + '<b></b><small></small>';
  const track = strip.querySelector('b'), droneClass = strip.querySelector('small');
  const meter = document.createElement('span');
  meter.className = 'qph-progress';
  meter.setAttribute('aria-hidden', 'true');
  score.prepend(strip);
  score.querySelector('div').after(meter);

  let hints = readHints();
  let locale, previousTimer, previousIndex, previousArmed;
  const t = key => strings[key][locale];
  function updateHints() {
    root.classList.toggle('qph-clean', !hints);
    const label = t(hints ? 'hide' : 'hints');
    toggle.setAttribute('aria-label', label);
    toggle.title = label + ' (H)';
    setText(toggle.querySelector('span'), label);
  }
  function changeHints() {
    hints = !hints;
    try { localStorage.setItem(preference, hints ? 'on' : 'off'); } catch { /* private window */ }
    updateHints();
    canvas.focus({ preventScroll: true });
  }
  function available() {
    return !root.hidden && !menu.open && !document.hidden && link.ready && !link.config && !link.error &&
      !document.querySelector('dialog[open], #start-overlay:not(.hidden)');
  }
  document.addEventListener('keydown', event => {
    if (event.code !== 'KeyH' || event.defaultPrevented || event.isComposing || event.repeat ||
        event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
        event.target?.isContentEditable || event.target?.closest?.('input,textarea,select,[role="textbox"]') ||
        !available()) return;
    event.preventDefault();
    changeHints();
  });
  toggle.addEventListener('click', () => { if (available()) changeHints(); });
  pause.addEventListener('click', () => { if (available()) menu.show(); });
  radio.addEventListener('click', () => {
    if (!available()) return;
    menu.show();
    radioButton?.click();
  });

  return function showFlightHud() {
    const hidden = menu.open || !link.ready || !!link.config || !!link.error;
    if (root.hidden !== hidden) root.hidden = hidden;
    if (hidden) return;
    const language = { ru: 0, be: 1, en: 2 }[document.documentElement.lang] ?? 0;
    const changed = locale !== language;
    const timer = link.timer();
    if (changed) {
      locale = language;
      const place = !mapName ? t('imported') : mapName === 'Лужники' ? t('luzhniki') :
        mapName === 'Заброшка' ? t('zabroshka') : mapName === 'Дрифт' ? t('drift') : mapName;
      setText(title, place);
      title.title = place;
      for (const [node, key] of [[radio, 'radio'], [pause, 'pause']]) {
        setText(node.querySelector('span'), t(key));
        node.setAttribute('aria-label', t(key));
        node.title = t(key);
      }
      const { hd, hz } = osd.profile;
      setText(get('video b'), hd ? 'HDZero' : 'PAL');
      setText(get('video span'), hd ? '720p' + hz : hz + ' ' + t('hz'));
      setText(routes.querySelector('b'), t('navigate'));
      setText(leave.querySelector('b'), t('leave'));
      updateHints();
    }
    if (changed || timer !== previousTimer) {
      setText(mode, t(timer ? 'trial' : 'free'));
      setText(reset, t(timer ? 'retry' : 'reset'));
      routes.hidden = !trials?.tracks?.length || !!timer;
      leave.hidden = !trials?.active;
      setText(track, trials?.active?.name || title.textContent);
      setText(droneClass, quad.spec?.mm ? quad.spec.mm + ' ' + t('mm') : '');
      previousTimer = timer;
      previousIndex = -1;
    }
    if (timer && previousIndex !== timer.index) {
      const total = Math.max(1, timer.steps.length);
      meter.style.setProperty('--qph-passed', Math.min(1, timer.index / total));
      meter.style.setProperty('--qph-step', 100 / total + '%');
      previousIndex = timer.index;
    }
    if (changed || previousArmed !== quad.armed) {
      previousArmed = quad.armed;
      setText(arm.querySelector('b'), t(quad.armed ? 'disarm' : 'arm'));
      arm.classList.toggle('qph-primary', !quad.armed);
    }
    const blocked = !!(quad.crashed || quad.battery.empty || timer?.counting || link.radio.lost);
    if (arm.hidden !== blocked) arm.hidden = blocked;
    setText(flightMode, quad.mode.toUpperCase());
    setText(camera, rig.mode.toUpperCase());
  };
}
