import { art } from '../pro/assets.js';
import { quickPanel, keyboardLayout, displayRadio } from '../pro/radio.js';
export { renderQuickRadio } from '../pro/radio.js';
import template from './controller.html?raw';
import './controller.css';
import { rcText } from './controllerText.js';
import {
  scanPads, deviceKey, findPad, draftFor, commitProfile, assign, sticks, channels,
  binding, signal, controls, positions, detect,
} from '../input/controller.js';

let launch;
export function openRadio(tab = 'monitor') {
  launch?.(tab);
}

export function controllerText(cfg, key) {
  return rcText[cfg.language]?.[key] ?? rcText.ru[key];
}

export function installController(cfg, save) {
  if (document.getElementById('rc-dialog')) return;
  document.body.insertAdjacentHTML('beforeend', template);
  const el = id => document.getElementById(id);
  const t = key => controllerText(cfg, key);
  const dialog = el('rc-dialog');
  const helper = el('rc-helper');
  const device = el('rc-device');
  const note = el('rc-note');
  const dead = el('rc-deadband');
  const mode = el('rc-mode');
  const spring = el('rc-spring');
  const next = el('rc-next');
  const radioArt = dialog.querySelector('.rc-radio');
  dialog.querySelector('.rc-brand img').src = art.logo;
  quickPanel(el('qm-controls'));
  keyboardLayout(dialog);
  function fit() {
    dialog.style.setProperty('--rc-scale', Math.min(window.innerWidth / 1600, window.innerHeight / 900));
  }
  window.addEventListener('resize', fit);
  function showTab(tab) {
    const name = ['monitor', 'keys', 'channels'].includes(tab) ? tab : 'monitor';
    dialog.dataset.tab = name;
    for (const button of dialog.querySelectorAll('[data-tab]')) {
      button.setAttribute('aria-pressed', String(button.dataset.tab === name));
    }
    el('rc-heading').textContent = t(name === 'keys' ? 'keysHeading' : 'title');
    dialog.querySelector('.rc-actions p').textContent = t(name === 'keys' ? 'tryKey' : 'armHint');
    dialog.scrollTop = 0;
  }
  for (const button of dialog.querySelectorAll('[data-tab]')) {
    button.onclick = () => showTab(button.dataset.tab);
  }
  el('rc-assign').onclick = () => {
    showTab('channels');
    dialog.querySelector('[data-tab="channels"]').focus({ preventScroll: true });
  };
  const rows = new Map();
  let active, draft, selected, signature, opener, advanced, task, frame, timeout;
  let discarded = false;
  const drafts = new Map();

  function message(value = '', persistent = false) {
    clearTimeout(timeout);
    note.hidden = !value;
    note.textContent = value;
    if (value && !persistent) timeout = setTimeout(() => { note.hidden = true; }, 4000);
  }

  function localize() {
    dialog.lang = cfg.language || 'ru';
    for (const n of document.querySelectorAll('[data-rc]')) n.textContent = t(n.dataset.rc);
    for (const n of dialog.querySelectorAll('[data-rc-aria]')) n.setAttribute('aria-label', t(n.dataset.rcAria));
    el('rc-section').textContent = t(opener?.id === 'open-controller' ? 'pause' : 'control');
    showTab(dialog.dataset.tab);
    mode.title = t('modeHint');
    spring.parentElement.title = t('springHint');
    el('rc-extra').title = t('advanced');
    for (const [key, row] of rows) {
      row.select.setAttribute('aria-label', t(key));
      row.invert.setAttribute('aria-label', t('invert') + ' · ' + t(key));
      row.auto.setAttribute('aria-label', t('auto') + ' · ' + t(key));
    }
  }

  function showExtra(value) {
    advanced = value;
    el('rc-extra').textContent = t(value ? 'main' : 'extra');
    el('rc-extra').setAttribute('aria-expanded', String(value));
    let index = 0;
    for (const row of rows.values()) {
      row.element.hidden = index >= 4 && (value ? index < 8 : index >= 8);
      index++;
    }
  }

  function change(key, code, invert) {
    const result = assign(draft, key, code);
    if (result?.busy) message(t('busy') + ' · ' + t(result.busy));
    else {
      if (invert !== undefined) draft[key + 'Invert'] = invert;
      if (result?.changed) {
        const name = binding(draft, result.changed) ? 'changed' : 'freed';
        message(t(name) + ' · ' + t(result.changed));
      }
    }
    syncFields();
  }

  for (const key of channels) {
    const element = document.createElement('div');
    element.className = 'rc-row rc-line';
    element.innerHTML = '<label></label><div class="rc-select"><select></select></div>' +
      '<div class="rc-value"><span><i></i></span><output></output></div>' +
      '<input type="checkbox"><button class="rc-auto" type="button" data-rc="auto"></button>';
    const get = selector => element.querySelector(selector);
    const select = get('select'), invert = get('input'), auto = get('button'), output = get('output');
    select.id = 'rc-axis-' + key;
    output.id = 'rc-signal-' + key;
    invert.id = 'rc-inv-' + key;
    get('label').htmlFor = select.id;
    get('label').dataset.rc = key;
    if (sticks.includes(key)) get('label').dataset.axis = key.toUpperCase();
    el('rc-rows').append(element);
    rows.set(key, { element, select, invert, auto, output, mark: get('i') });
    select.onchange = () => change(key, select.value);
    invert.onchange = () => { draft[key + 'Invert'] = invert.checked; };
    auto.onclick = () => startTask('detect', key);
  }

  function syncFields() {
    for (const [key, row] of rows) {
      const code = draft ? binding(draft, key) : '';
      row.select.value = code;
      row.invert.checked = !!draft?.[key + 'Invert'];
      row.invert.disabled = !active || !code;
    }
    mode.value = String(draft?.stickMode || 2);
    spring.checked = !!draft?.springThrottle;
    dead.value = Math.round((draft?.deadband || 0) * 100);
    updateDead();
  }

  function updateDead() {
    const value = Number(dead.value);
    dead.nextElementSibling.value = value + '%';
    dead.style.setProperty('--pos', 100 * value / Number(dead.max) + '%');
  }

  function populate() {
    for (const [key, row] of rows) {
      const options = [];
      if (!sticks.includes(key) || !active) options.push(new Option(t('none'), ''));
      if (active) {
        active.axes.forEach((v, i) => options.push(new Option(t('axis') + ' ' + (i + 1), 'a' + i)));
        if (!sticks.includes(key)) {
          active.buttons.forEach((v, i) => options.push(new Option(t('button') + ' ' + (i + 1), 'b' + i)));
        }
      }
      row.select.replaceChildren(...options);
    }
    for (const field of dialog.querySelectorAll('.rc-grid select, .rc-grid input, .rc-auto, #rc-calibrate, #rc-save, #rc-wizard, #rc-defaults')) {
      field.disabled = !active;
    }
    dialog.classList.toggle('rc-offline', !active);
    el('rc-live').textContent = active ? t('connected') : t('missing');
    syncFields();
  }

  function devices() {
    const { pads, blocked } = scanPads();
    const id = JSON.stringify([blocked, ...pads.map(p => [p.index, deviceKey(p)])]);
    if (id !== signature) {
      signature = id;
      const options = pads.map((p, i) => {
        const name = p.id || t('device');
        const suffix = pads.filter(g => g.id === p.id).length > 1 ? ' #' + (p.index + 1) : '';
        return new Option(name + suffix + ' · ' + t('connected'), String(i));
      });
      device.replaceChildren(...options);
      device.disabled = !pads.length;
      const p = findPad(pads, selected);
      if (p) selectDevice(p);
      else {
        cancelTask();
        active = draft = null;
        device.add(new Option(t('missing'), ''), 0);
        device.value = '';
        device.title = t('missing');
        message(t(blocked ? 'blocked' : selected?.key ? 'lost' : 'noPad'), true);
        populate();
      }
    } else active = findPad(pads, selected);
    return pads;
  }

  function selectDevice(p) {
    if (!p) return;
    cancelTask();
    active = p;
    const key = deviceKey(p);
    selected = { key, index: p.index };
    const pads = scanPads().pads;
    const index = pads.indexOf(findPad(pads, selected));
    device.querySelector('option[value=""]')?.remove();
    device.value = String(index);
    device.title = p.id;
    if (!drafts.has(key)) drafts.set(key, draftFor(cfg.input, p));
    draft = drafts.get(key);
    message();
    populate();
  }

  function draw() {
    if (dialog.dataset.tab === 'keys') return;
    const values = active && controls(active, draft);
    for (const [key, row] of rows) {
      if (row.element.hidden) continue;
      const throttle = key === 'throttle' && dialog.dataset.tab === 'monitor';
      const v = !active ? null : throttle ? values.throttle : signal(active, draft, key);
      const n = v === null ? null : Math.round(100 * v);
      const text = n === null ? '—' : String(n);
      if (row.output.value !== text || row.throttle !== throttle) {
        row.throttle = throttle;
        row.output.value = text;
        row.mark.style.left = (throttle ? 0 : 50 + Math.min(n ?? 0, 0) / 2) + '%';
        row.mark.style.width = (Math.abs(n ?? 0) / (throttle ? 1 : 2)) + '%';
        row.mark.classList.toggle('negative', n < 0);
        row.output.classList.toggle('rc-percent', n !== null);
        row.mark.hidden = n === null;
      }
    }
    displayRadio(radioArt, active?.mapping === 'standard', values, draft?.stickMode);
  }

  function snapshot() {
    return { axes: Array.from(active.axes), buttons: active.buttons.map(b => b.pressed) };
  }

  function cancelTask() {
    task = null;
    if (helper.open) helper.close();
  }

  function startTask(kind, key) {
    if (!active) return;
    message();
    task = { kind, key, base: snapshot(), since: performance.now(), step: -1, found: [] };
    const title = kind === 'detect' ? t('auto') + ' · ' + t(key) : t(kind);
    el('rc-helper-title').textContent = title;
    const copy = kind === 'detect' ? (sticks.includes(key) ? 'move' : 'detect')
      : kind === 'wizard' ? 'startWizard' : 'center';
    el('rc-instruction').textContent = t(copy);
    next.hidden = kind === 'detect';
    next.disabled = false;
    next.textContent = t('next');
    helper.showModal();
  }

  function wizardStep() {
    const i = ++task.step;
    if (i === sticks.length) {
      const freed = [];
      for (const { key, code, invert } of task.found) {
        const affected = assign(draft, key, code);
        if (affected?.changed && !sticks.includes(affected.changed)) freed.push(t(affected.changed));
        draft[key + 'Invert'] = invert;
      }
      cancelTask();
      syncFields();
      message(freed.length ? t('freed') + ' · ' + freed.join(', ') : t('complete'));
      return;
    }
    task.key = sticks[i];
    task.base = snapshot();
    task.since = performance.now();
    el('rc-helper-title').textContent = t('wizard') + ' · ' + (i + 1) + '/4';
    el('rc-instruction').textContent = t('step_' + task.key);
    next.hidden = true;
  }

  function advance() {
    if (!active || !task || next.disabled || next.hidden) return;
    if (task.kind === 'wizard') return wizardStep();
    if (task.kind !== 'calibrate') return;
    if (!task.ranges) {
      task.ranges = {};
      for (const key of sticks) {
        const center = active.axes[draft[key + 'Axis']];
        task.ranges[binding(draft, key)] = { min: center, center, max: center };
      }
      next.textContent = t('apply');
      next.disabled = true;
    } else {
      draft.calibration = task.ranges;
      cancelTask();
      message(t('complete'));
    }
  }

  function sampleTask() {
    if (task.kind === 'calibrate') {
      if (!task.ranges) return;
      let done = 0;
      for (const [code, c] of Object.entries(task.ranges)) {
        const v = active.axes[Number(code.slice(1))];
        c.min = Math.min(v, c.min);
        c.max = Math.max(v, c.max);
        if (c.center - c.min >= .25 && c.max - c.center >= .25) done++;
      }
      const text = t('limits') + ' ' + done + '/4';
      const node = el('rc-instruction');
      if (node.textContent !== text) node.textContent = text;
      next.disabled = done !== 4;
      return;
    }
    if (task.kind === 'wizard' && task.step === -1) return;
    const age = performance.now() - task.since;
    if (age > 25000) { cancelTask(); message(t('timeout')); return; }
    if (age < 160) return;
    const key = task.key;
    const match = detect(active, task.base, !sticks.includes(key), task.found.map(f => f.code));
    if (!match) { task.candidate = ''; return; }
    if (task.candidate !== match.code) { task.candidate = match.code; return; }
    if (task.kind === 'detect') {
      cancelTask();
      change(key, match.code);
    } else {
      task.found.push({ key, code: match.code, invert: match.delta < 0 });
      wizardStep();
    }
  }

  function loop() {
    if (!dialog.open) return;
    devices();
    if (active && task) sampleTask();
    draw();
    frame = requestAnimationFrame(loop);
  }

  launch = tab => open(document.activeElement, tab);
  function open(button, tab = 'channels') {
    if (dialog.open) return;
    opener = button;
    signature = null;
    discarded = false;
    selected = cfg.input.controllers?.selected;
    drafts.clear();
    localize();
    showExtra(false);
    showTab(tab);
    fit();
    dialog.showModal();
    dialog.scrollTop = 0;
    loop();
  }

  function close() {
    cancelAnimationFrame(frame);
    cancelTask();
    message();
    dialog.close();
    opener?.focus?.({ preventScroll: true });
    if (!discarded) document.dispatchEvent(new CustomEvent('quadro:controller'));
  }

  function commit() {
    devices();
    if (!active || !draft) return;
    if (new Set(sticks.map(k => binding(draft, k))).size !== 4) return message(t('duplicate'));
    if (!commitProfile(cfg.input, active, draft, save)) return message(t('failed'));
    close();
  }
  function back() {
    if (helper.open) return cancelTask();
    discarded = true;
    close();
  }

  device.onchange = () => selectDevice(scanPads().pads[Number(device.value)]);
  el('rc-extra').onclick = () => showExtra(!advanced);
  mode.onchange = () => { draft.stickMode = Number(mode.value); };
  dead.oninput = () => { draft.deadband = Number(dead.value) / 100; updateDead(); };
  spring.onchange = () => { draft.springThrottle = spring.checked; message(t('springHint')); };
  el('rc-defaults').onclick = () => {
    draft = draftFor(cfg.input, active, true);
    drafts.set(selected.key, draft);
    syncFields();
    message(t('complete'));
  };
  el('rc-wizard').onclick = () => startTask('wizard');
  el('rc-calibrate').onclick = () => startTask('calibrate');
  next.onclick = advance;
  el('rc-cancel').onclick = cancelTask;
  el('rc-save').onclick = commit;
  el('rc-back').onclick = back;
  dialog.oncancel = helper.oncancel = e => { e.preventDefault(); back(); };
  dialog.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) back(); }
    else if (e.key === 'Enter' && dialog.dataset.tab !== 'keys' && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      if (!e.repeat) helper.open ? advance() : commit();
    }
  });
  document.addEventListener('click', e => {
    const button = e.target.closest('[data-controller]');
    if (button) open(button, button.dataset.rcTab);
  });
  document.addEventListener('quadro:language', localize);
  localize();
}
