import contour from './media/Contour-Lines.mp3?url';
import parallax from './media/Parallax-Bloom.mp3?url';
import apex from './media/Apex-Run.mp3?url';
import slipstream, { hasFlightScore } from './legacy.js';
import { showIntro } from './intro.js';
import { installCues } from './cues.js';
import './style.css';

const tracks = [
  ['contour', 'Contour Lines', contour],
  ['parallax', 'Parallax Bloom', parallax],
  ['apex', 'Apex Run', apex],
];
if (slipstream) tracks.push(['slipstream', 'Slipstream', slipstream]);

const musicKey = 'quadro.menu.music.v1';
const fxKey = 'quadro.ui.sounds.v1';
const introKey = 'quadro.intro.enabled.v1';
const returnKey = 'quadro.return.menu.v1';
const byId = id => document.getElementById(id);
const words = {
  ru: ['Музыка меню', 'Звуки интерфейса', 'Композиция', 'По очереди', 'Интро при запуске',
    'Смотреть интро', 'Громкость', 'Трек недоступен. Выберите другой.', 'Громкость меняется на устройстве'],
  be: ['Музыка меню', 'Гукі інтэрфейсу', 'Кампазіцыя', 'Па чарзе', 'Інтра пры запуску',
    'Глядзець інтра', 'Гучнасць', 'Трэк недаступны. Выберыце іншы.', 'Гучнасць змяняецца на прыладзе'],
  en: ['Menu music', 'Interface sounds', 'Track', 'Play in order', 'Intro at startup',
    'Play intro', 'Volume', 'Track unavailable. Choose another.', 'Use device volume'],
};

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private session. */ }
}
function load(key, initial, adjustable) {
  const prior = read(key);
  return {
    on: typeof prior?.on === 'boolean' ? prior.on : adjustable,
    level: Number.isFinite(prior?.level) ? Math.min(100, Math.max(0, Math.round(prior.level))) : initial,
  };
}

// A flight returns with reload(). The desktop hangar uses location.replace()
// and a one-use ticket. Leave the ticket for desktopReturn() to consume.
function returning() {
  let home = false, hangar = false;
  try {
    const when = Number(sessionStorage.getItem(returnKey));
    sessionStorage.removeItem(returnKey);
    home = Math.abs(Date.now() - when) < 30000;
    if (home) {
      const route = JSON.parse(sessionStorage.getItem('quadro.h8.route'));
      hangar = !!route?.ticket && route.ticket === sessionStorage.getItem('quadro.h8.ticket')
        && Math.abs(when - route.t) < 30000;
    }
  } catch {}
  document.addEventListener('click', e => {
    if (e.target.closest?.('#qf-home')) {
      try { sessionStorage.setItem(returnKey, String(Date.now())); } catch {}
    }
  }, true);
  const navigation = performance.getEntriesByType('navigation')[0]?.type;
  if (navigation === 'back_forward' || (home && navigation === 'reload') ||
      (hangar && navigation === 'navigate')) return true;
  try {
    const from = new URL(document.referrer);
    return navigation !== 'reload' && from.origin === location.origin &&
      from.pathname.startsWith(new URL('./map-editor/', location.href).pathname);
  } catch { return false; }
}

export function installMusic() {
  try { mount(); }
  finally { byId('qa-boot')?.remove(); }
}

function mount() {
  const overlay = byId('start-overlay');
  const pause = byId('menu');
  if (!overlay || byId('qm-music-track')) return;
  const player = document.createElement('audio');
  player.id = 'qm-music-track';
  player.preload = 'none';
  player.hidden = true;
  document.body.append(player);
  try { player.volume = 0; } catch {}
  const adjustable = player.volume === 0;
  const music = load(musicKey, 18, adjustable);
  const saved = read(musicKey);
  music.track = tracks.find(t => t[0] === saved?.track)?.[0] || tracks[0][0];
  music.cycle = saved?.cycle === true;
  const effects = load(fxKey, 35, adjustable);
  let withIntro = read(introKey) !== 0;
  let intro = false;
  let leaving = false;
  let unlocked = false;
  let unavailable = false;
  let target = 0;
  let raf = 0;
  let token = 0;
  const cues = installCues(effects, () => intro);
  const strips = [];
  function strip(parent, id, state, text) {
    const row = document.createElement('div');
    row.id = id;
    row.className = 'qa-strip';
    row.innerHTML = `<label><input id="${id}-enable" type="checkbox"><span></span></label>
      <div><input id="${id}-volume" type="range" min="0" max="100" step="1">
      <output for="${id}-volume"></output></div>`;
    parent.append(row);
    const [toggle, slider] = row.querySelectorAll('input');
    const which = state === music ? musicKey : fxKey;
    function save() {
      write(which, state);
      paint();
      if (state === music) sync();
      else if (!state.on || state.level === 0) cues.stop();
    }
    toggle.addEventListener('change', () => {
      state.on = toggle.checked;
      if (state.on && !state.level) state.level = state === music ? 18 : 35;
      save();
    });
    slider.addEventListener('input', () => {
      state.level = slider.valueAsNumber;
      save();
    });
    strips.push(labels => {
      toggle.checked = state.on;
      slider.value = state.level;
      row.querySelector('span').textContent = labels[text];
      slider.setAttribute('aria-label', labels[text] + ' · ' + labels[6]);
      slider.setAttribute('aria-valuetext', state.level + '%');
      row.querySelector('output').value = state.level + '%';
      slider.disabled = !state.on;
      slider.parentElement.hidden = !adjustable;
    });
    return row;
  }

  const panel = document.createElement('div');
  panel.id = 'qa-mix';
  byId('qm-audio').closest('label').after(panel);
  strip(panel, 'qm-music', music, 0);
  panel.insertAdjacentHTML('beforeend', `<div class="qa-row">
    <select id="qa-track"></select>
    <label><input id="qa-cycle" type="checkbox"><span></span></label></div>`);
  const track = byId('qa-track');
  for (const [value, title] of tracks) track.add(new Option(title, value));
  const cycle = byId('qa-cycle');
  strip(panel, 'qa-ui', effects, 1);
  panel.insertAdjacentHTML('beforeend', `<div class="qa-row qa-show">
    <label><input id="qa-intro-enable" type="checkbox"><span></span></label>
    <button id="qa-replay" type="button"><svg aria-hidden="true" viewBox="0 0 16 16"><path d="M3 1l11 7L3 15z"/></svg><span></span></button></div>
    <small role="status" hidden></small>`);
  const auto = byId('qa-intro-enable');
  if (pause && byId('set-audio') && !hasFlightScore) {
    const row = strip(pause, 'pause-music', music, 0);
    byId('set-audio').closest('label').after(row);
  }
  function paint() {
    const w = words[document.documentElement.lang] || words.ru;
    for (const draw of strips) draw(w);
    track.setAttribute('aria-label', w[2]);
    track.value = music.track;
    cycle.checked = music.cycle;
    cycle.nextElementSibling.textContent = w[3];
    player.loop = !music.cycle;
    auto.checked = withIntro;
    auto.nextElementSibling.textContent = w[4];
    byId('qa-replay').querySelector('span').textContent = w[5];
    const warning = panel.querySelector('small');
    warning.hidden = adjustable && !unavailable;
    warning.textContent = w[unavailable ? 7 : 8];
    document.dispatchEvent(new Event("quadro:mix"));
  }
  function stop() {
    token++;
    cancelAnimationFrame(raf);
    target = 0;
    if (adjustable) player.volume = 0;
    player.pause();
  }
  function fade(to, ms) {
    cancelAnimationFrame(raf);
    target = to;
    if (!adjustable) { if (!to) stop(); return; }
    const start = performance.now(), from = player.volume;
    function step(time) {
      const t = Math.min(1, Math.max(0, (time - start) / ms));
      player.volume = from + (to - from) * t * t * (3 - 2 * t);
      if (t < 1) raf = requestAnimationFrame(step);
      else if (!to) stop();
    }
    raf = requestAnimationFrame(step);
  }
  function inMenu() {
    return (!hasFlightScore && pause?.open) || (!overlay.hidden && !overlay.classList.contains('hidden'));
  }
  async function play() {
    const id = ++token;
    try {
      if (!player.getAttribute('src') || player.error) {
        player.src = tracks.find(t => t[0] === music.track)[2];
      }
      await player.play();
      if (id !== token) return;
      unavailable = false;
    } catch (error) {
      if (id !== token) return;
      // Autoplay may be denied until the first click. Retry on that gesture.
      unavailable = !['NotAllowedError', 'AbortError'].includes(error?.name);
      stop();
    }
    paint();
  }
  function sync() {
    if (intro || document.hidden || leaving) { stop(); return; }
    const to = unlocked && music.on && inMenu() ? (adjustable ? music.level / 100 : 1) : 0;
    if (!to) {
      if (hasFlightScore && !inMenu()) stop();
      else if (target > 0) fade(0, 230);
      return;
    }
    if (target !== to) fade(to, target ? 65 : 450);
    if (player.paused) void play();
  }
  function changeTrack(id) {
    stop();
    music.track = id;
    unavailable = false;
    player.removeAttribute('src');
    player.load();
    write(musicKey, music);
    paint();
    sync();
  }
  track.addEventListener('change', () => changeTrack(track.value));
  cycle.addEventListener('change', () => {
    music.cycle = cycle.checked;
    write(musicKey, music);
    paint();
  });
  player.addEventListener('ended', () => {
    if (music.cycle) changeTrack(tracks[(track.selectedIndex + 1) % tracks.length][0]);
  });
  auto.addEventListener('change', () => {
    withIntro = auto.checked;
    write(introKey, withIntro ? 1 : 0);
  });
  function screen() {
    if (intro) return;
    intro = true;
    cues.stop();
    stop();
    showIntro(() => {
      intro = false;
      unlocked = true;
      sync();
    }, !music.on || !music.level);
  }
  byId('qa-replay').addEventListener('click', () => {
    byId('qm-dialog').close();
    screen();
  });
  function gesture(e) {
    if (intro || !inMenu() || !e.isTrusted || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('a[href]')) return;
    if (e.type === 'keydown' && ['Escape', 'Tab', 'Shift'].includes(e.key)) return;
    unlocked = true;
    sync();
  }
  document.addEventListener('click', gesture, true);
  document.addEventListener('keydown', gesture, true);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('quadro:language', paint);
  const watch = new MutationObserver(sync);
  watch.observe(overlay, { attributes:true, attributeFilter:['class', 'hidden'] });
  if (pause) watch.observe(pause, { attributes:true, attributeFilter:['open'] });
  window.addEventListener('pagehide', () => { leaving = true; stop(); });
  window.addEventListener('pageshow', () => { leaving = false; sync(); });
  paint();
  if (!returning() && withIntro) screen();
}
