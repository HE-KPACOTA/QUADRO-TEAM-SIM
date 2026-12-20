import { language, load } from './settings.js';
import { createOverlay } from './render.js';
import { sample } from './telemetry.js';
import './overlay.css';

// The racing page starts and stops multiple sessions without reloading.
// Keep the layout, observer, clocks and distance history local to each one.
function mount(host, main) {
  const settings = load();
  const profile = settings?.profiles[settings.active];
  if (!host || !profile) return null;
  let frame, overlay;
  let elapsed = 1, lastLang, lastReset;
  const track = {};
  host.classList.add('qosd-replaced');
  if (profile.enabled) {
    frame = document.createElement('div');
    frame.id = 'qosd-flight';
    const layer = document.createElement('div');
    layer.className = 'qosd-layer';
    frame.append(layer);
    if (main) host.after(frame);
    else host.prepend(frame);
    overlay = createOverlay(layer);
    overlay.layout(profile);
  }
  return {
    update(dt, quad, input, camMode) {
      if (!overlay) return;
      const reset = quad.osdReset !== lastReset || quad.flightTime < track.flight;
      lastReset = quad.osdReset;
      const snapshot = sample(quad, input, camMode, track);
      elapsed += dt;
      const lang = language();
      if (!reset && elapsed < 1 / 24 && lang === lastLang) return;
      lastLang = lang;
      elapsed = 0;
      overlay.refresh(snapshot, profile, lang);
    },
    destroy() {
      overlay?.destroy();
      overlay = null;
      frame?.remove();
      host.classList.remove('qosd-replaced');
    },
  };
}

export function mountMapOSD(host) {
  return mount(host, false);
}

let owner, session;
export function updateFlightOSD(dt, quad, input, camMode) {
  if (owner !== quad) {
    session?.destroy();
    owner = quad;
    session = mount(document.getElementById('hud'), true);
  }
  session?.update(dt, quad, input, camMode);
}
