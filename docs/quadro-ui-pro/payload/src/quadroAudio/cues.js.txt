// A finite pool of short UI samples. No motor or flight AudioContext at boot.
const urls = import.meta.glob('./ui/*.wav', { eager:true, query:'?url', import:'default' });
const actions = 'button, a[href], summary, [role="button"]';
const surface = '#start-overlay, dialog[open]';
const button = el => {
  const b = el.closest?.(actions);
  if (!b || b.matches(':disabled,[aria-disabled="true"]') || !b.closest(surface)) return null;
  if (b.closest('#qa-intro')) return null;
  return b;
};
function action(b) {
  if (b.id === 'qf-start') return 'launch';
  if (b.id === 'btn-reset') return 'confirm';
  if (b.matches('#qm-done, [id$="-save"], [id$="-apply"], [id$="-done"]')) return 'confirm';
  if (b.matches('#qf-home,.qm-close,[id$="-back"],[id$="-close"],[id$="-cancel"]')) return 'back';
  if (b.matches('#btn-start,[aria-haspopup="dialog"],[data-controller],#qm-map-editor,summary')) return 'open';
  return 'click';
}

export function installCues(settings, introVisible) {
  const bank = new Map();
  const last = new Map();
  let active = false;
  let previous = -Infinity;
  for (const [path, url] of Object.entries(urls)) {
    const player = new Audio();
    player.preload = 'auto';
    player.src = url;
    bank.set(path.slice(5, -4), player);
  }
  function stop() {
    for (const p of bank.values()) if (!p.paused) p.pause();
  }
  function cue(name) {
    if (!active || !settings.on || !settings.level || document.hidden || introVisible()) return;
    const player = bank.get(name);
    if (!player) return;
    const now = performance.now();
    const delay = name === 'hover' ? 100 : name === 'step' ? 70 : 45;
    if (now - (last.get(name) ?? -Infinity) < delay) return;
    if (name === 'hover' && now - previous < 145) return;
    last.set(name, now);
    previous = now;
    try {
      if (player.currentTime) player.currentTime = 0;
      player.volume = settings.level / 100;
      player.play()?.catch(() => {});
    } catch { /* Missing audio support must not affect navigation. */ }
  }
  const enable = e => { if (e.isTrusted) active = true; };
  window.addEventListener('keydown', enable, true);
  window.addEventListener('pointerdown', enable, true);
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch' || e.buttons) return;
    const b = button(e.target);
    if (b && !b.contains(e.relatedTarget)) cue('hover');
  }, true);
  document.addEventListener('focusin', e => {
    const b = button(e.target);
    if (b?.matches(':focus-visible')) cue('hover');
  }, true);
  document.addEventListener('click', e => {
    enable(e);
    const b = button(e.target);
    if (!b || b.matches('#btn-resume,#qa-replay')) return;
    cue(b.dataset.previewCue || action(b));
  }, true);
  document.addEventListener('change', e => {
    const field = e.target;
    if (!field.closest?.(surface)) return;
    if (field.type === 'checkbox') cue(field.checked ? 'on' : 'off');
    else if (field.matches('select,input[type="radio"]')) cue('click');
  });
  document.addEventListener('input', e => {
    if (e.target.type === 'range' && e.target.closest(surface)) cue('step');
  });
  document.addEventListener('cancel', e => {
    if (e.target.matches?.('dialog:not(#menu):not(#qa-intro)')) cue('back');
  }, true);
  const pause = document.getElementById('menu');
  let open = !!pause?.open;
  let resetAt = -Infinity;
  document.getElementById('btn-reset')?.addEventListener('click', () => { resetAt = performance.now(); }, true);
  if (pause) new MutationObserver(() => {
    if (open === pause.open) return;
    open = pause.open;
    if (open || performance.now() - resetAt > 150) cue(open ? 'pause' : 'resume');
  }).observe(pause, { attributes:true, attributeFilter:['open'] });
  const errors = new MutationObserver(records => {
    if (records.some(({ target }) => target.matches('.qf-error,.qt-error') && target.closest('dialog[open]'))) cue('error');
  });
  for (const node of document.querySelectorAll('#qf-msg,#qt-status')) {
    errors.observe(node, { attributes:true, attributeFilter:['class'], childList:true });
  }
  document.addEventListener('invalid', () => cue('error'), true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.addEventListener('pagehide', stop);
  return { stop, cue };
}
