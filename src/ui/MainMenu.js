import { installSettings, activateTab } from '../pro/settings.js';
import { prepareHome, installNavigation } from '../pro/home.js';
import { installController, renderQuickRadio, openRadio } from './Controller.js';
import { GamepadInput } from '../input/gamepad.js';
import { saveSettings, storePreferences } from './Menu.js';
import { deviceName, installLanguages, t } from '../i18n/index.js';
import { installPicker, confirmedFlight } from '../flight/picker.js';
import panel from './preflight.html?raw';

const axes = ['roll', 'pitch', 'yaw', 'throttle'];

export function mountMainMenu(cfg, fly) {
  const $ = id => document.getElementById(id);
  const overlay = $('start-overlay');
  const board = $('qm-board');
  const image = $('qm-art');
  const dialog = $('qm-dialog');
  const status = $('qm-status');
  const controls = $('qm-controls-btn');
  const options = $('qm-options-btn');
  const pad = new GamepadInput(cfg);
  let busy = false;
  let timer;
  let source;
  let opener;

  function fallback() {
    board.classList.add('qm-no-art');
    image.hidden = true;
  }
  image.addEventListener('error', fallback, { once: true });
  if (image.complete && !image.naturalWidth) fallback();

  dialog.innerHTML = panel;
  installController(cfg, storePreferences);
  function persist() {
    const msg = $('qm-save');
    msg.dataset.i18n = saveSettings(cfg, cfg.defaultMode || 'angle') ? 'saved' : 'temporary';
    msg.textContent = t(msg.dataset.i18n);
  }

  function bind(id, obj, key, initial = obj[key]) {
    const field = $(id);
    const check = field.type === 'checkbox';
    const range = field.type === 'range';
    if (check) field.checked = initial;
    else field.value = initial;
    const show = () => {
      if (range) field.previousElementSibling.querySelector('output').value = field.value + '°';
    };
    show();
    field.addEventListener(range ? 'input' : 'change', () => {
      obj[key] = check ? field.checked : range ? field.valueAsNumber : field.value;
      show();
      persist();
    });
  }
  bind('qm-mode', cfg, 'defaultMode', cfg.defaultMode || 'angle');
  bind('qm-quality', cfg.graphics, 'quality');
  bind('qm-tilt', cfg.camera, 'fpvTilt');
  bind('qm-fov', cfg.camera, 'fpvFov');
  bind('qm-audio', cfg.audio, 'enabled');

  const rows = axes.map(key => {
    const row = document.createElement('label');
    row.className = 'qm-axis';
    row.innerHTML = '<span></span><span class="qm-scale"><i></i></span>' +
      '<span class="qm-number"></span><input type="checkbox">';
    row.firstChild.dataset.i18n = key;
    const check = row.querySelector('input');
    const bar = row.querySelector('i');
    check.id = 'qm-inv-' + key;
    check.dataset.i18nAria = 'inv' + key[0].toUpperCase() + key.slice(1);
    check.addEventListener('change', () => {
      (pad.current || cfg.input[source])[key + 'Invert'] = check.checked;
      persist();
    });
    $('qm-axes').append(row);
    return { key, check, bar, number: row.querySelector('.qm-number') };
  });

  // Poll a stand-alone reader only while this panel is open. No flight actions.
  function sample() {
    let blocked = false;
    try { pad.poll(); } catch { blocked = true; }
    blocked ||= pad.blocked;
    const online = !blocked && pad.connected;
    renderQuickRadio(online ? pad : null);
    source = online ? pad.presetName : 'gamepadRC';
    const label = blocked ? t('blocked') : deviceName(pad);
    const device = $('qm-device');
    if (device.textContent !== label) {
      device.textContent = label;
      device.classList.toggle('online', online);
    }
    for (const { key, check, bar, number } of rows) {
      const value = online ? pad[key] : 0;
      const base = key === 'throttle' ? 0 : 50;
      const delta = value * (100 - base);
      check.checked = (pad.current || cfg.input[source])[key + 'Invert'];
      bar.style.left = (base + Math.min(delta, 0)) + '%';
      bar.style.width = Math.abs(delta) + '%';
      number.textContent = online ? Math.round(value * 100) + '%' : '—';
    }
  }

  function open(button,tab) {
    if (busy || dialog.open) return;
    clearInterval(timer);
    opener = button;
    const input = button === controls;
    $('qm-heading').dataset.i18n = button.dataset.i18nAria;
    $('qm-heading').textContent = t(button.dataset.i18nAria);
    $('qm-controls').hidden = !input;
    $('qm-options').hidden = input;
    if (input) {
      sample();
      timer = setInterval(sample, 60);
    }
    dialog.showModal();
    dialog.scrollTop = 0;
    if (!input) activateTab(tab);
  }
  installLanguages(cfg, language => storePreferences({ language }));
  installSettings(cfg);
  const paint = prepareHome(board, cfg, confirmedFlight);
  controls.addEventListener('click', () => open(controls));
  options.addEventListener('click', () => open(options));
  dialog.querySelector('.qm-close').addEventListener('click', () => dialog.close());
  $('qm-done').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    clearInterval(timer);
    opener?.focus({ preventScroll: true });
  });

  const reopen = installPicker(cfg, async choice => {
    if (busy || dialog.open) return;
    busy = true;
    board.inert = true;
    status.hidden = false;
    status.textContent = t('loading');
    try {
      await fly(choice);
      overlay.classList.add('hidden');
      $('view').focus({ preventScroll: true });
    } catch (error) {
      if (error?.mapError) {
        busy = board.inert = false;
        status.hidden = true;
        reopen(error.mapError);
        return;
      }
      console.error('Flight startup failed', error);
      status.textContent = t('failure') + ' ';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = t('reload');
      retry.addEventListener('click', () => location.reload());
      status.append(retry);
      retry.focus();
    }
  });
  installNavigation({board, reopen, options, open, radio:openRadio, paint});
  try {
    if(sessionStorage.getItem('quadro.h8.route'))void import('../hangar/host.js')
      .then(m=>m.desktopReturn())
      .then(route=>route&&reopen('',route.tab==='garage'?'garage':'prep',route))
      .catch(e=>console.warn('Hangar return',e));
  }catch{}

}
