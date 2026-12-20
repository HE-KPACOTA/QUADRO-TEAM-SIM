import { findDrone } from '../fleet/catalog.js';
import { loadBank, saveBank, limits } from './profiles.js';
import { openTuning } from './editor.js';
import { words } from './text.js';

export function tuneForFlight(quad, id) {
  const bank = loadBank(id, quad.cfg.rates);
  quad.setTune(bank.profiles[bank.active]);
}

export function linkGarage(garage, cfg) {
  const target = document.getElementById('fleet');
  const btn = document.createElement('button');
  btn.id = 'qt-open';
  btn.innerHTML = '<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h4m4 0h10M3 12h10m4 0h4M3 19h4m4 0h10"/><circle cx="9" cy="5" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="19" r="2"/></svg><strong></strong></span><b></b>';
  target.append(btn);
  const temporary = new Set();
  function refresh() {
    const id = garage.selected();
    const bank = loadBank(id, cfg.rates);
    const t = words();
    btn.querySelector('strong').textContent = t('open');
    const name = (bank.active + 1) + ' · ' + bank.profiles[bank.active].name;
    btn.querySelector('b').textContent = temporary.has(id) ? t('temp') : name;
    btn.title = findDrone(id).name + ' · ' + name;
  }
  btn.onclick = () => {
    const drone = findDrone(garage.selected());
    openTuning(cfg, drone, (_, ok) => {
      if (!ok) temporary.add(drone.id);
      else temporary.delete(drone.id);
      refresh();
    });
  };
  document.getElementById('fleet-list').addEventListener('click', refresh);
  document.addEventListener('quadro:language', refresh);
  refresh();
  return refresh;
}

// Existing pause controls now edit the active profile's roll axis. Avoid
// writing the active drone's parameters into the legacy shared rates.
export function linkPause(cfg, quad, droneId) {
  const drone = findDrone(droneId);
  const btn = document.createElement('button');
  btn.id = 'qt-pause';
  document.querySelector('.pause-flight h4').append(btn);
  const inputs = ['set-rcrate','set-super','set-expo'].map(id=>document.getElementById(id));
  const keys = () => quad.tune.type === 'actual' ? ['center','max','actualExpo'] : ['rcRate','superRate','expo'];
  function paint(field, key) {
    const [min,max,step] = limits[key];
    const value = Number(field.value);
    const output = value.toFixed(step === 1 ? 0 : 2);
    const text = document.documentElement.lang === 'en' ? output : output.replace('.',',');
    field.style.setProperty('--fill', (100 * (value - min) / (max - min)) + '%');
    field.nextElementSibling.value = text;
    field.setAttribute('aria-valuetext',text);
  }
  function refresh() {
    const t = words();
    btn.textContent = t('open');
    btn.title = drone.name + ' · ' + quad.tune.name;
    const labels = {rcRate:'RC Rate',superRate:'Super Rate',expo:'Expo',center:t('center'),max:t('max'),actualExpo:'Expo'};
    inputs.forEach((field, i) => {
      const key = keys()[i];
      const [min,max,step] = limits[key];
      Object.assign(field, { min, max, step, value:quad.tune.rates.roll[key] });
      field.previousElementSibling.textContent = labels[key] + ' · R';
      const label = t('roll') + ' · ' + labels[key];
      field.setAttribute('aria-label', label);
      field.parentElement.title = label;
      paint(field, key);
    });
  }
  function saved(bank, ok) {
    quad.setTune(bank.profiles[bank.active]);
    refresh();
    const note = document.getElementById('pause-save');
    note.dataset.i18n = ok ? 'saved' : 'temporary';
    note.textContent = words()(ok ? 'saved' : 'temp');
    note.hidden = false;
  }
  inputs.forEach((field,i) => {
    field.addEventListener('input', () => {
      const bank = loadBank(drone.id, cfg.rates);
      const r = bank.profiles[bank.active].rates.roll;
      const key = keys()[i];
      r[key] = field.valueAsNumber;
      if (key === 'max') r.max = Math.max(r.center,r.max);
      if (key === 'center') r.center = Math.min(r.center,r.max);
      saved(bank, saveBank(drone.id, bank));
    });
  });
  document.addEventListener('quadro:language',refresh);
  btn.onclick = () => openTuning(cfg, drone, saved);
  refresh();
}
