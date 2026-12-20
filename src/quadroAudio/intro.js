import film from './media/intro.mp4?url';

const captions = {
  ru: ['Заставка', 'Пропустить', 'Пробел', 'Включить звук', 'Выключить звук', 'Воспроизвести'],
  be: ['Застаўка', 'Прапусціць', 'Прабел', 'Уключыць гук', 'Выключыць гук', 'Прайграць'],
  en: ['Intro', 'Skip', 'Space', 'Unmute', 'Mute', 'Play'],
};
const speaker = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3Z"/>' +
  '<path class="qa-waves" d="M16 8q3 4 0 8m3-11q5 7 0 14"/><path class="qa-cross" d="m16 9 6 6m0-6-6 6"/></svg>';

// A modal dialog keeps every control underneath out of the focus order.
export function showIntro(onFinish, muted) {
  const [title, skip, space, unmute, mute, play] = captions[document.documentElement.lang] || captions.ru;
  const dialog = document.createElement('dialog');
  dialog.id = 'qa-intro';
  dialog.setAttribute('aria-label', title);
  dialog.innerHTML = `<video id="qa-film" playsinline disablepictureinpicture preload="auto"></video>
    <div class="qa-hud">
      <button id="qa-sound" type="button">${speaker}<span></span></button>
      <button id="qa-skip" type="button" aria-keyshortcuts="Space Escape">
        <kbd>${space}</kbd><kbd>Esc</kbd>${skip}
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 5l10 7-10 7zM19 5v14"/></svg>
      </button>
    </div><div class="qa-progress" aria-hidden="true"><i></i></div>`;
  const video = dialog.querySelector('video');
  const sound = dialog.querySelector('#qa-sound');
  const progress = dialog.querySelector('.qa-progress i');
  const overlay = document.getElementById('start-overlay');
  const previous = overlay.inert;
  const events = new AbortController();
  const listen = (on, type, fn) => on.addEventListener(type, fn, { capture:true, signal:events.signal });
  let active = true;
  let request = 0;
  let away = false;
  let waiting = false;
  let lastTime = -1;
  let watchdog;
  function paint() {
    const label = waiting ? play : video.muted ? unmute : mute;
    sound.querySelector('span').textContent = label;
    sound.setAttribute('aria-label', label);
    sound.classList.toggle('qa-muted', video.muted);
  }
  function finish() {
    if (!active) return;
    active = false;
    events.abort();
    clearInterval(watchdog);
    video.pause();
    video.removeAttribute('src');
    video.load();
    dialog.close();
    dialog.remove();
    overlay.inert = previous;
    onFinish();
  }
  function skipKey(event) {
    return event.code === 'Space' || event.key === ' ' || event.key === 'Escape' || event.code === 'Escape';
  }
  function capture(event) {
    if (!skipKey(event) || event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    // Keep auto-repeat and the matching keyup out of the menu even after closing.
    const held = new AbortController();
    const release = () => held.abort();
    const trap = e => {
      if (e.code !== event.code || e.key !== event.key) return;
      if (e.type === 'keydown' && !e.repeat) return release();
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === 'keyup') release();
    };
    for (const type of ['keydown', 'keyup']) {
      window.addEventListener(type, trap, { capture:true, signal:held.signal });
    }
    window.addEventListener('blur', release, { once:true, signal:held.signal });
    finish();
  }
  let changed = performance.now();
  function visible() { return !away && !document.hidden; }
  async function start() {
    if (!active || !visible()) return;
    const id = ++request;
    changed = performance.now();
    waiting = false;
    paint();
    try {
      await video.play();
    } catch (error) {
      if (id !== request || !active || !visible()) return;
      if (error?.name === 'NotAllowedError') {
        if (!video.muted) {
          video.muted = true;
          return start();
        }
        waiting = true;
        paint();
      } else finish();
    }
  }
  function visibility() {
    if (visible()) void start();
    else { ++request; video.pause(); }
  }
  listen(window, 'keydown', capture);
  listen(dialog, 'cancel', e => { e.preventDefault(); finish(); });
  listen(dialog.querySelector('#qa-skip'), 'click', finish);
  listen(sound, 'click', () => {
    video.muted = waiting ? false : !video.muted;
    paint();
    if (video.paused) void start();
  });
  listen(video, 'volumechange', paint);
  listen(video, 'ended', finish);
  listen(video, 'error', finish);
  listen(video, 'timeupdate', () => {
    if (video.duration > 0) progress.style.transform = 'scaleX(' + video.currentTime / video.duration + ')';
  });
  listen(document, 'visibilitychange', visibility);
  listen(window, 'pagehide', () => { away = true; visibility(); });
  listen(window, 'pageshow', () => { if (away) { away = false; visibility(); } });
  document.body.append(dialog);
  overlay.inert = true;
  try {
    dialog.showModal();
    video.muted = muted;
    try { video.volume = 0.45; } catch {}
    video.src = film;
    paint();
    // Guard against silent failures, stalled range requests and disabled autoplay.
    watchdog = setInterval(() => {
      if (!visible()) return;
      if (video.currentTime !== lastTime) { lastTime = video.currentTime; changed = performance.now(); }
      else if (performance.now() - changed > 8500) finish();
    }, 500);
    void start();
  } catch { finish(); }
}
