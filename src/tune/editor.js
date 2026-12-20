import { axes, loadBank, saveBank, makeProfile, limits } from './profiles.js';
import { rateDps } from './curves.js';
import { words } from './text.js';
import { mountCharts } from './chart.js';
import { paintBench } from './bench.js';
import { GamepadInput } from '../input/gamepad.js';
import './editor.css';
import './chart.css';

const titles = {
  p:'P', i:'I', dMin:'D Min', dMax:'D Max', ff:'FF', ffTransition:'FF Transition',
  tpa:'TPA', antiGravity:'Anti-Gravity', rcRate:'RC Rate', superRate:'Super Rate',
  expo:'RC Expo', actualExpo:'Expo', throttleExpo:'Throttle Expo', throttleMid:'Throttle Mid',
};
const icon = d => `<svg class="qt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const num = (key, value, label, prefix = '') => {
  const [min, max, step] = limits[key];
  return `<input id="qt-${prefix}${key}" type="number" step="${step}" min="${min}" max="${max}"
    inputmode="${step < 1 ? 'decimal' : 'numeric'}" data-key="${key}" aria-label="${label}"
    value="${value.toFixed(step === 1 ? 0 : 2)}" required>`;
};

function table(p, group, t) {
  const pid = group === 'pid';
  const keys = pid ? ['p','i','dMax','dMin','ff'] :
    p.type === 'actual' ? ['center','max','actualExpo'] : ['rcRate','superRate','expo'];
  const header = key => titles[key] || t(key);
  return `<table class="qt-settings"><thead><tr><th>${t('axis')}</th>
    ${keys.map(k=>`<th>${header(k)}</th>`).join('')}${pid?'':`<th>Max ${t('unit')}</th>`}
    </tr></thead><tbody>${axes.map(axis=>`<tr class="qt-${axis}">
      <th scope="row">${t(axis)}</th>
      ${keys.map(key=>`<td data-h="${header(key)}">${num(key,p[group][axis][key],
        t(axis)+' '+header(key),group+'-'+axis+'-')}</td>`).join('')}
      ${pid?'':`<td data-h="Max ${t('unit')}"><output id="qt-max-${axis}"></output></td>`}
    </tr>`).join('')}</tbody></table>`;
}

function section(p, tab, t) {
  const field = (key, label = titles[key] || t(key)) =>
    `<label><span>${label}</span>${num(key,p[key],label)}</label>`;
  if (tab === 'rates') return `<div class="qt-stack">
      <section class="qt-card"><div class="qt-row"><h3>${t('axes')}</h3>
        <select id="qt-type" aria-label="${t('rateType')}">
          <option value="betaflight">Betaflight</option><option value="actual">Actual</option>
        </select></div>
        ${table(p,tab,t)}<p>${t(p.type==='actual'?'actualHint':'bfHint')}</p>
      </section>
      <section class="qt-card"><h3>${t('throttle')}</h3>
        <div class="qt-pair">${field('throttleMid')}${field('throttleExpo')}</div>
        <p>${t('gasHint')}</p>
      </section>
      <p class="qt-instruction">${t('live')}</p>
    </div><aside id="qt-charts"></aside>`;
  return `<div class="qt-stack">
    <section class="qt-card"><h3>${t('axes')}</h3>${table(p, tab, t)}<p>${t('explain')}</p></section>
    <section class="qt-card"><h3>${t('stab')}</h3>
      <div class="qt-pair">
        ${field('angleStrength','Angle · '+t('strength'))}${field('angleLimit','Angle · '+t('limit'))}
        ${field('horizonStrength','Horizon · '+t('strength'))}${field('horizonTransition','Horizon · '+t('trans'))}
      </div>
    </section>
    <section class="qt-card"><h3>${t('tune')}</h3><div class="qt-pair">
      ${field('tpa')}${field('tpaBreakpoint')}${field('antiGravity')}${field('antiThreshold')}
    </div></section>
  </div>
  <aside class="qt-stack"><section class="qt-card">
    <div class="qt-row"><h3>${t('signals')}</h3><select id="qt-test-axis" aria-label="${t('axis')}">
      ${axes.map(a=>`<option value="${a}">${t(a)}</option>`).join('')}</select></div>
    <div class="qt-key"><span>${t('targetRate')}</span><span>${t('measured')}</span><b>${t('unit')} · ${t('milliseconds')}</b></div>
    <svg id="qt-bench" viewBox="0 0 396 186" role="img"></svg>
    <strong id="qt-peak"></strong>
    <label class="qt-power">${t('testThrottle')}<input id="qt-power" type="range" min="0" max="100" step="1"><output id="qt-percent"></output></label>
    <p>${t('test')}</p>
  </section>
  <section class="qt-card"><div class="qt-pair qt-single">${field('ffTransition')}</div>
    <p>${t('compensation')}</p></section></aside>`;
}
const slotTitle = (p, i) => (i + 1) + ' · ' + p.name;

export function openTuning(cfg, drone, onSave, initialTab = 'pid') {
  if (document.getElementById('qt-dialog')) return;
  const bank = loadBank(drone.id, cfg.rates);
  const lang = document.documentElement.lang;
  const t = words(lang);
  const pad = new GamepadInput(cfg);
  const root = document.createElement('dialog');
  root.id = 'qt-dialog';
  root.setAttribute('aria-labelledby', 'qt-title');
  root.innerHTML = `<form id="qt-form" novalidate>
    <div class="qt-top"><h2 id="qt-title">${t('title')}<em></em></h2>
      <div class="qt-tabs">
        <button type="button" id="qt-pid">${t('pid')}</button>
        <button type="button" id="qt-rates">${t('rates')}</button>
      </div>
    </div>
    <div class="qt-profiles">
      <label>${t('slot')}<select id="qt-slot"></select></label>
      <label>${t('name')}<input id="qt-name" maxlength="24" type="text" autocomplete="off" required></label>
      <button type="button" id="qt-copy">${icon('M8 8h13v13H8z M16 5V3H3v13h2')}${t('copy')}</button>
      <button type="button" id="qt-reset">${icon('M3 9a9 9 0 1 1 1 9 M3 3v6h6')}${t('reset')}</button>
    </div>
    <div id="qt-confirm" hidden></div>
    <div id="qt-content"></div>
    <footer><span id="qt-status" role="status"></span>
      <button type="button" id="qt-cancel">${t('cancel')}<kbd>Esc</kbd></button>
      <button id="qt-save" type="submit">${icon('M3 12l6 6L21 5')}${t('save')}<kbd>Enter</kbd></button>
    </footer>
  </form>`;
  document.body.append(root);
  const $ = id => root.querySelector('#qt-' + id);
  $('title').querySelector('em').textContent = drone.name;
  let tab = initialTab, charts, timer, axis = 'roll', power = 55;
  const profile = () => bank.profiles[bank.active];
  function status(text = t('drafts'), error = false) {
    $('status').textContent = text;
    $('status').classList.toggle('qt-error', error);
  }
  function options(select, omit = -1) {
    select.replaceChildren();
    bank.profiles.forEach((p,i) => {
      if (i !== omit) select.add(new Option(slotTitle(p,i),i));
    });
  }
  function preview() {
    const p = profile();
    if (tab === 'rates') {
      for (const a of axes) $('max-' + a).value = Math.round(rateDps(1, p, a));
      charts.update(p);
    } else {
      $('percent').value = power + '%';
      $('peak').textContent = paintBench($('bench'), p, axis, power / 100, t);
    }
  }
  function stop() {
    clearInterval(timer);
    charts?.destroy();
    charts = null;
  }
  function draw() {
    stop();
    $('confirm').hidden = true;
    const p = profile();
    options($('slot'));
    $('slot').value = bank.active;
    $('name').value = p.name;
    for (const a of ['pid','rates']) $(a).setAttribute('aria-pressed',String(tab===a));
    $('content').innerHTML = section(p, tab, t);
    if (tab === 'rates') {
      $('type').value = p.type;
      $('type').onchange = e => {
        if (!valid()) { e.target.value = p.type; return; }
        p.type = e.target.value;
        draw(); $('type').focus({preventScroll:true});
      };
      charts = mountCharts($('charts'), lang);
      timer = setInterval(() => {
        try { pad.poll(); charts.sample(pad.connected ? pad : null); }
        catch { charts.sample(null); }
      },50);
    } else {
      $('test-axis').value = axis;
      $('test-axis').onchange = e => { axis = e.target.value; preview(); };
      $('power').value = power;
      $('power').oninput = e => { power = e.target.valueAsNumber; preview(); };
    }
    preview();
    status();
  }
  function valid() {
    const p = profile();
    for (const a of axes) {
      const bad = tab === 'pid' ? p.pid[a].dMin > p.pid[a].dMax : p.rates[a].center > p.rates[a].max;
      if (bad) {
        const input = $(tab === 'pid' ? 'pid-' + a + '-dMin' : 'rates-' + a + '-center');
        if (input) {
          status(t(tab === 'pid' ? 'dError' : 'cError'), true);
          input.focus();
          return false;
        }
      }
    }
    $('name').setCustomValidity($('name').value.trim() ? '' : t('name'));
    if (!$('form').reportValidity()) { status(t('error'),true); return false; }
    return true;
  }
  $('content').oninput = e => {
    const field = e.target;
    const key = field.dataset.key;
    if (!key) return;
    if (!field.validity.valid) { status(t('error'),true); return; }
    const p = profile();
    const [,group,a] = field.id.split('-');
    const target = group === 'pid' || group === 'rates' ? p[group][a] : p;
    target[key] = field.valueAsNumber;
    status();
    preview();
  };
  $('name').oninput = e => {
    e.target.setCustomValidity('');
    profile().name = e.target.value;
    $('slot').options[bank.active].text = slotTitle(profile(), bank.active);
    status();
  };
  $('slot').onchange = e => {
    if (!valid()) { e.target.value = bank.active; return; }
    bank.active = Number(e.target.value);
    draw();
  };
  for (const a of ['pid','rates']) $(a).onclick = () => {
    if (tab === a || !valid()) return;
    tab = a; draw();
  };

  function dismiss() {
    if (!$('confirm').hidden) { $('confirm').hidden = true; return; }
    root.close();
  }
  $('reset').onclick = () => {
    const box = $('confirm');
    box.hidden = false;
    box.innerHTML = `<span>${t('resetQ')}</span><button type="button" id="qt-doReset">${t('reset')}</button>
      <button type="button" id="qt-stop">${t('cancel')}</button>`;
    $('stop').onclick = dismiss;
    $('doReset').onclick = () => {
      bank.profiles[bank.active] = makeProfile(bank.active);
      draw(); status(t('resetOk'));
    };
  };
  $('copy').onclick = () => {
    if (!valid()) return;
    const box = $('confirm');
    box.hidden = false;
    box.innerHTML = `<label>${t('target')} <select id="qt-dest"></select></label>
      <button type="button" id="qt-rate-copy">${t('copyRates')}</button>
      <button type="button" id="qt-full-copy">${t('copyAll')}</button>
      <button type="button" id="qt-stop">${t('cancel')}</button>`;
    options($('dest'), bank.active);
    $('stop').onclick = dismiss;
    function copy(full) {
      if (!valid()) return;
      const n = Number($('dest').value);
      const source = structuredClone(profile());
      const target = bank.profiles[n];
      if (full) bank.profiles[n] = { ...source, name:target.name };
      else Object.assign(target, { type:source.type, rates:source.rates });
      box.hidden = true;
      status(t('copied')+' '+(n+1));
    }
    $('rate-copy').onclick = () => copy(false);
    $('full-copy').onclick = () => copy(true);
  };
  $('cancel').onclick = () => root.close();
  $('form').onsubmit = e => {
    e.preventDefault();
    if (!$('confirm').hidden || !valid()) return;
    const ok = saveBank(drone.id, bank);
    const saved = loadBank(drone.id, cfg.rates);
    root.close();
    onSave?.(saved, ok);
  };
  root.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); if (!e.repeat) dismiss(); }
  });
  root.oncancel = e => { e.preventDefault(); dismiss(); };
  root.onclose = () => { stop(); root.remove(); };
  draw();
  root.showModal();
}
