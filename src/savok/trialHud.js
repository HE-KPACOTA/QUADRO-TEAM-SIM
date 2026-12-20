import { Vector3 } from 'three';
import { guides } from '../../map-editor/src/race/guides.js';
import { bestTime, stamp } from './trials.js';
import './trialHud.css';

const words = {
  join:['Присоединиться к гонке', 'Далучыцца да гонкі', 'Join time trial'],
  space:['Пробел', 'Прабел', 'Space'],
  launch:['На нуле — газ вниз и P или CH5', 'На нулі — газ уніз і P ці CH5', 'At zero, lower throttle and arm with P or CH5'],
  arm:['Газ вниз, затем P или CH5', 'Газ уніз, затым P ці CH5', 'Throttle down, then P or CH5'],
  mm:['мм','мм','mm'], m:['м','м','m'],
  gates:['КП','КП','checkpoints'],
  best:['Лучшее время','Найлепшы час','Best'],
  personal:['Личный рекорд','Асабісты рэкорд','Personal best'],
  temporary:['Без сохранения','Без захавання','Not saved'],
  free:['свободный полёт','свабодны палёт','free flight'],
  retry:['повторить','паўтарыць','retry'],
  navigate:['следующая трасса','наступная траса','next course'],
  off:['скрыть указатель','схаваць паказальнік','hide pointer'],
  out:['Попытка прервана','Спроба перарвана','Run ended'],
};
const t = key => words[key][{ru:0,be:1,en:2}[document.documentElement.lang] ?? 0];
const flag = 'M3 2h2v1h16v13H5v6H3z M5 4v4h5V4z M15 4v4h5V4z M10 8v3h5V8z M5 11v4h5v-4z M15 11v4h5v-4z';
const pointer = 'M12 1L22 22 12 17 2 22z';

export function cityView(trials) {
  const root = document.createElement('aside');
  root.id = 'savok-trial';
  root.hidden = true;
  root.innerHTML = '<i><svg aria-hidden="true" viewBox="0 0 24 24"><path fill-rule="evenodd"/></svg></i>' +
    '<div><b></b><small></small></div><kbd></kbd>';
  document.body.append(root);
  const line = root.querySelector('b'), detail = root.querySelector('small');
  const key = root.querySelector('kbd'), mark = root.querySelector('path');
  const layer = document.getElementById('guides');
  const hud = document.getElementById('raceHud');
  const counter = document.getElementById('raceCountdown');
  const local = new Vector3();
  let prompted, previous;
  function show(mode, primary, secondary = '') {
    if (root.dataset.mode !== mode) {
      mark.setAttribute('d', mode === 'nav' ? pointer : flag);
      root.dataset.mode = mode;
    }
    if (line.textContent !== primary) line.textContent = primary;
    if (detail.textContent !== secondary) detail.textContent = secondary;
    if (key.textContent !== t('space')) key.textContent = t('space');
    root.hidden = false;
  }
  return function draw(canvas, pilot, pos, quad, paused) {
    const { active, timer, target } = trials;
    if (paused) {
      root.hidden = hud.hidden = counter.hidden = layer.hidden = true;
      return;
    }
    if (active) {
      prompted = null;
      layer.hidden = false;
      guides({ canvas, pilot, dronePosition:pos }, active.doc, null, null, true, timer);
      const controls = 'R · ' + t('retry') + '   /   X · ' + t('free');
      const result = trials.result;
      if (result) {
        const label = !result.saved ? t('temporary') : result.improved ? t('personal') : t('best');
        show('finish', active.name + '  ·  ' + label + ' ' + stamp(result.best), controls);
      } else if (quad.crashed || quad.battery.empty) {
        layer.hidden = true;
        show('run', t('out'), controls);
      } else {
        const heading = timer.counting ? t('launch') : !quad.armed ? t('arm') : active.name + '  ·  ' +
          (timer.index + 1) + '/' + timer.steps.length;
        show('run', heading, controls);
      }
      return;
    }
    layer.hidden = hud.hidden = counter.hidden = true;
    const offer = trials.invitation(quad);
    if (offer !== prompted) {
      prompted = offer;
      previous = offer && bestTime(offer);
    }
    if (offer && (!target || target === offer)) {
      show('join', t('join'), offer.name + ' · ' + offer.mm + ' ' + t('mm') +
        (previous ? ' · ' + stamp(previous) : ' · ' + (offer.steps.length - 2) + ' ' + t('gates')));
    } else if (target && !quad.crashed && !quad.battery.empty) {
      const centre = target.steps[0].center;
      const distance = Math.round(local.fromArray(centre).distanceTo(pos));
      // Bearing measured in the active camera frame, including a target behind us.
      local.applyMatrix4(pilot.matrixWorldInverse);
      root.style.setProperty('--bearing', Math.atan2(local.x, -local.z) + 'rad');
      show('nav', target.name + ' · ' + distance + ' ' + t('m'),
        'G · ' + t(trials.tracks.at(-1) === target ? 'off' : 'navigate'));
    } else root.hidden = true;
  };
}
