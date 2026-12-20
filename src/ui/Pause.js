import { hosted } from '../betaflight/endpoint.js';
// Display and shortcuts for the in-flight dialog. Controls and values remain native HTML.
import './pause.css';
import { settingsText, showPauseSettings } from '../pro/settings.js';
import { ic } from '../pro/icons.js';

export function paintRange(field, decimal) {
  const value = field.valueAsNumber;
  const degrees = field.step === '1';
  const text = degrees ? value + '°' : decimal(value, 2);
  const fraction = (value - Number(field.min)) / (Number(field.max) - Number(field.min));
  field.style.setProperty('--fill', (100 * fraction) + '%');
  field.nextElementSibling.value = text;
  field.setAttribute('aria-valuetext', text);
}

export function bindPauseKeys(menu, reset) {
  const resumeButton = document.getElementById('btn-resume');
  const resetButton = document.getElementById('btn-reset');
  resumeButton.addEventListener('click', () => menu.hide());
  resetButton.addEventListener('click', () => { reset(); menu.hide(); });

  // KeyboardInput listens on window in the bubbling phase. Intercept the two
  // pause shortcuts first so one R means one reset, even on a focused slider.
  window.addEventListener('keydown', event => {
    if (menu.controller.open || document.querySelector('dialog[open]:not(#menu)')) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    if (document.getElementById('start-overlay')?.classList.contains('hidden') === false) return;
    const escape = event.key === 'Escape';
    const restart = menu.open && event.code === 'KeyR';
    if (!escape && !restart) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (restart) resetButton.click();
    else menu.toggle();
  }, true);
  // Preserve native range/select/radio navigation and keep flight keys local.
  menu.root.addEventListener('keydown', event => event.stopPropagation());
  menu.root.addEventListener('cancel', event => {
    event.preventDefault();
    if (menu.open) menu.hide();
  });
}

// Keep quick settings bound to the very same controls and controller profiles.
// The full panel forwards changes to them only for the duration of a pause.
export function installPausePanel(menu, droneId, restart) {
  const $ = id => document.getElementById(id);
  const el = selector => menu.root.querySelector(selector);
  const actions = el('.pause-actions');
  const graphics = el('.pause-graphics');
  const sound = el('.pause-audio');
  const head = el('.pause-header');
  const place = document.createElement('span');
  place.className = 'pause-map';
  $('pause-heading').before(place);
  const drone = document.createElement('div');
  drone.className = 'pause-model';
  head.append(drone);
  el('.pause-brand').innerHTML = 'QUADRO.TEAM <strong>SIM</strong>';
  el('.pause-graphics h4').after(el('.pause-language'));
  el('.pause-title').remove();
  el('.pause-drone').remove();
  actions.prepend(head);

  const items = [];
  function button(id, icon, key, handler) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.innerHTML = ic(icon)+'<span></span>';
    b.onclick = handler;
    if (key) items.push([b.querySelector('span'), key]);
    return b;
  }
  if (restart) $('btn-reset').after(button('btn-restart','plane','restart',() => {
    restart();
    menu.hide();
  }));
  const bf = button('pause-bf','sliders',null,() => $('qe-open')?.click());
  bf.querySelector('span').textContent = 'Configurator · PID / Rates / OSD';
  bf.setAttribute('aria-haspopup','dialog');
  if (!hosted) el('.pause-flight').append(bf);
  const all = button('pause-all','gear','all',() => showPauseSettings('flight'));
  const mix = button('pause-sound','music','sound',() => showPauseSettings('sound'));
  for (const b of [all,mix]) b.setAttribute('aria-haspopup','dialog');
  actions.append(all);
  graphics.append(mix);
  const fullscreen = button('pause-screen','expand',null,async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { fullscreen.querySelector('span').textContent = settingsText('unavailable'); }
  });
  const screenText = () => fullscreen.querySelector('span').textContent =
    settingsText(document.fullscreenElement ? 'exitFullscreen' : 'fullscreen');
  document.addEventListener('fullscreenchange', screenText);
  if (document.fullscreenEnabled) sound.before(fullscreen);
  function paint() {
    for (const [node,key] of items) node.textContent = settingsText(key);
    screenText();
    const venue = document.querySelector('#qp-hud .qph-map b')?.textContent;
    place.textContent = [venue, 'Betaflight SITL'].filter(Boolean).join(' · ');
    const race = document.querySelector('#qp-hud .qph-map span')?.textContent;
    drone.textContent = [droneId?.toUpperCase(),race].filter(Boolean).join(' · ');
  }
  document.addEventListener('quadro:language',paint);
  return paint;
}
