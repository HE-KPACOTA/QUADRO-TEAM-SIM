import soundtrack from './Slipstream.wav?url';
import './music.css';

const key = 'quadro.menu.music.v1';
const initial = 18;
const labels = {
  ru: ['Музыка меню', 'Громкость музыки', 'Не удалось воспроизвести музыку. Нажмите ещё раз.', 'Громкость меняется на устройстве'],
  be: ['Музыка меню', 'Гучнасць музыкі', 'Не ўдалося прайграць музыку. Націсніце яшчэ раз.', 'Гучнасць змяняецца на прыладзе'],
  en: ['Menu music', 'Music volume', 'Music could not play. Tap again to retry.', 'Adjust volume on your device'],
};

export function installMusic() {
  const byId = id => document.getElementById(id);
  const overlay = byId('start-overlay');
  const pause = byId('menu');
  if (!overlay || !pause || byId('qm-music-track')) return;

  // Both menus share a single looping player independent of the motors.
  const player = document.createElement('audio');
  player.id = 'qm-music-track';
  player.loop = true;
  player.preload = 'none';
  player.hidden = true;
  document.body.append(player);

  // Some devices only allow hardware volume control. Require explicit opt-in there.
  try { player.volume = 0; } catch {}
  const adjustable = player.volume === 0;
  let stored;
  try { stored = JSON.parse(localStorage.getItem(key)); } catch {}
  let on = typeof stored?.on === 'boolean' ? stored.on : adjustable;
  let level = Number.isFinite(stored?.level) ? Math.min(100, Math.max(0, stored.level)) : initial;
  let unlocked = false;
  let unavailable = false;
  let target = 0;
  let raf = 0;
  let token = 0;
  let leaving = false;

  function controls(after, prefix) {
    const row = document.createElement('div');
    row.id = prefix;
    row.innerHTML = '<label><input id="' + prefix + '-enable" type="checkbox"><span></span></label>' +
      '<div><input id="' + prefix + '-volume" type="range" min="0" max="100" step="1">' +
      '<output for="' + prefix + '-volume"></output></div><small role="status" hidden></small>';
    byId(after).closest('label').after(row);
    const toggle = byId(prefix + '-enable');
    const volume = byId(prefix + '-volume');
    const readout = row.querySelector('output');
    const status = row.querySelector('small');
    toggle.addEventListener('change', () => {
      on = toggle.checked;
      if (on && !level) level = initial;
      save();
    });
    volume.addEventListener('input', () => {
      level = volume.valueAsNumber;
      save();
    });
    return { row, toggle, volume, readout, status };
  }
  const panels = [controls('qm-audio', 'qm-music'), controls('set-audio', 'pause-music')];

  function paint() {
    const lang = document.documentElement.lang;
    const words = Object.hasOwn(labels, lang) ? labels[lang] : labels.ru;
    for (const { row, toggle, volume, readout, status } of panels) {
      toggle.checked = on;
      volume.value = level;
      row.querySelector('label span').textContent = words[0];
      volume.setAttribute('aria-label', words[1]);
      volume.setAttribute('aria-valuetext', level + '%');
      readout.value = level + '%';
      volume.disabled = !on;
      readout.parentElement.hidden = !adjustable;
      status.hidden = adjustable && !unavailable;
      status.textContent = unavailable ? words[2] : words[3];
    }
  }

  function stop() {
    ++token;
    cancelAnimationFrame(raf);
    target = 0;
    if (adjustable) player.volume = 0;
    player.pause();
  }

  function fade(to, milliseconds) {
    cancelAnimationFrame(raf);
    target = to;
    if (!adjustable) {
      if (!to) stop();
      return;
    }
    const start = performance.now(), from = player.volume;
    function step(time) {
      const t = Math.min(1, Math.max(0, (time - start) / milliseconds));
      player.volume = from + (to - from) * t * t * (3 - 2 * t);
      if (t < 1) raf = requestAnimationFrame(step);
      else if (!to) stop();
    }
    raf = requestAnimationFrame(step);
  }

  function inMenu() {
    return pause.open || (!overlay.hidden && !overlay.classList.contains('hidden'));
  }

  async function play() {
    const id = ++token;
    try {
      if (!player.getAttribute('src') || player.error) player.src = soundtrack;
      await player.play();
      if (id !== token) return;
      unavailable = false;
    } catch (error) {
      if (id !== token) return;
      unavailable = error?.name !== 'AbortError';
      stop();
    }
    paint();
  }

  function sync() {
    if (document.hidden || leaving) { stop(); return; }
    const to = unlocked && on && inMenu() ? (adjustable ? level / 100 : 1) : 0;
    if (!to) {
      if (target > 0) fade(0, 230);
      return;
    }
    if (target !== to) fade(to, target ? 65 : 450);
    if (player.paused) void play();
  }

  function save() {
    try { localStorage.setItem(key, JSON.stringify({ on, level })); } catch {}
    paint();
    sync();
  }

  function gesture(event) {
    if (!event.isTrusted || event.repeat || event.metaKey || event.altKey || event.ctrlKey) return;
    if (!inMenu() || event.target.closest?.('a[href]')) return;
    if (event.type === 'keydown' && ['Escape', 'Tab', 'Shift'].includes(event.key)) return;
    unlocked = true;
    sync();
  }

  document.addEventListener('click', gesture, true);
  document.addEventListener('keydown', gesture, true);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('quadro:language', paint);
  const watch = new MutationObserver(sync);
  watch.observe(overlay, { attributes: true, attributeFilter: ['hidden', 'class'] });
  watch.observe(pause, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('pagehide', () => { leaving = true; stop(); });
  window.addEventListener('pageshow', () => { leaving = false; sync(); });
  paint();
}
