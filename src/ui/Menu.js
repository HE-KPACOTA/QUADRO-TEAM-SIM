// Pause menu: rates, camera, input inversion, graphics quality. Settings are
// deep-merged over config defaults from localStorage at boot and saved on
// every change.

import { decimal, normalizeLanguage, t } from '../i18n/index.js';
import { installController, controllerText } from './Controller.js';
import { bindPauseKeys, paintRange, installPausePanel } from './Pause.js';

const STORE_KEY = 'fpvsim.settings.v1';

export function loadSettings(cfg) {
  const { gamepadStandard, gamepadRC } = cfg.input;
  cfg.input.defaults = structuredClone({ gamepadStandard, gamepadRC });
  cfg.language = 'ru';
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    cfg.language = normalizeLanguage(s?.language);
    if (s?.controllers?.profiles && typeof s.controllers.profiles === 'object') {
      cfg.input.controllers = s.controllers;
    }
    if (s.rates) {
      for (const ax of ['roll', 'pitch', 'yaw']) Object.assign(cfg.rates[ax], s.rates[ax] || {});
    }
    if (s.camera) Object.assign(cfg.camera, s.camera);
    if (s.quality) cfg.graphics.quality = s.quality;
    if (s.audio !== undefined) cfg.audio.enabled = s.audio;
    if (s.mode) cfg.defaultMode = s.mode === 'acro' ? 'acro' : 'angle';
    if (s.gamepadRC) Object.assign(cfg.input.gamepadRC, s.gamepadRC);
    if (s.gamepadStandard) Object.assign(cfg.input.gamepadStandard, s.gamepadStandard);
  } catch (e) {
    console.warn('settings load failed', e);
  }
}

// A language-only change never commits the current flight mode or a preset.
export function storePreferences(changes) {
  try {
    let previous;
    try {
      previous = JSON.parse(localStorage.getItem(STORE_KEY));
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    const next = { ...previous, ...changes };
    for (const key of ['gamepadRC', 'gamepadStandard', 'camera']) {
      if (changes[key]) next[key] = { ...previous?.[key], ...changes[key] };
    }
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
    return true;
  } catch (error) {
    console.warn('settings save failed', error);
    return false;
  }
}

export function saveSettings(cfg, mode) {
  const invFlags = (p) => ({
    rollInvert: p.rollInvert, pitchInvert: p.pitchInvert,
    yawInvert: p.yawInvert, throttleInvert: p.throttleInvert,
  });
  return storePreferences({
    language: cfg.language,
    ...(cfg.input.controllers ? { controllers: cfg.input.controllers } : {}),
    rates: cfg.rates,
    camera: { fpvTilt: cfg.camera.fpvTilt, fpvFov: cfg.camera.fpvFov },
    quality: cfg.graphics.quality,
    audio: cfg.audio.enabled,
    mode,
    gamepadRC: invFlags(cfg.input.gamepadRC),
    gamepadStandard: invFlags(cfg.input.gamepadStandard),
  });
}

export class Menu {
  constructor(cfg, { droneId, quad, input, rig, onQuality, onReset, onRestart, audio }) {
    this.cfg = cfg;
    this.quad = quad;
    this.input = input;
    this.open = false;
    const $ = (id) => document.getElementById(id);
    this.root = $('menu');

    const lensNotice = () => ({
      ru:'TrueLens · только для текущего полёта', be:'TrueLens · толькі для гэтага палёту',
      en:'TrueLens · this flight only',
    })[cfg.language] || 'TrueLens';
    const save = () => {
      const note = $('pause-save');
      delete note.dataset.lens;
      note.dataset.i18n = saveSettings(cfg, cfg.defaultMode || quad.mode) ? 'saved' : 'temporary';
      note.textContent = t(note.dataset.i18n);
      note.hidden = false;
    };
    this.rangeLabels = [];

    const bindRange = (id, get, set, sessionOnly = false) => {
      const el = $(id);
      el.value = get();
      const display = () => paintRange(el, decimal);
      this.rangeLabels.push(display);
      display();
      el.addEventListener('input', () => {
        set(parseFloat(el.value));
        display();
        if (sessionOnly) {
          const note = $('pause-save');
          delete note.dataset.i18n;
          note.dataset.lens = '1';
          note.textContent = lensNotice();
          note.hidden = false;
        } else save();
      });
      return el;
    };

    this.modeSel = $('set-mode');
    this.modeSel.value = quad.mode;
    this.modeSel.addEventListener('change', () => { cfg.defaultMode = quad.mode = this.modeSel.value === 'acro' ? 'acro' : 'angle'; save(); });

    for (const option of [...this.modeSel.options]) {
      if (!['angle','acro'].includes(option.value)) option.remove();
    }
    for (const id of ['set-rcrate','set-super','set-expo']) $(id).closest('label').style.display = 'none';
    this.paintPause = installPausePanel(this, droneId, onRestart);
    if (rig.lensProfile) {
      // Local trim for this flight. Never copy a mounted lens into global settings.
      const tilt = rig.lensProfile.tilt;
      Object.assign($('set-tilt'), { min:Math.min(0,Math.floor(tilt)), max:Math.max(90,Math.ceil(tilt)) });
      Object.assign($('set-fov'), { min:75, max:160 });
      bindRange('set-tilt', () => tilt, v => rig.setLens('tilt',v), true);
      bindRange('set-fov', () => rig.lensProfile.hfov, v => rig.setLens('hfov',v), true);
      // The expanded pause panel borrows the title screen's range inputs.
      // Route those two edits to the live sliders before global persistence.
      for (const id of ['tilt','fov']) {
        const field = $('qm-'+id), quick = $('set-'+id);
        if (!field) continue;
        const limits = {min:field.min, max:field.max};
        document.addEventListener('quadro:pause-settings', () => {
          if (this.open) Object.assign(field,{min:quick.min,max:quick.max});
        }, true);
        $('qm-dialog')?.addEventListener('close', () => Object.assign(field,limits));
        field.addEventListener('input', event => {
          if (!this.open) return;
          event.stopImmediatePropagation();
          quick.value = field.value;
          quick.dispatchEvent(new Event('input',{bubbles:true}));
          document.dispatchEvent(new Event('quadro:pause-settings'));
          const note = $('qm-save');
          if (note) {
            delete note.dataset.i18n;
            note.textContent = lensNotice();
            note.hidden = false;
          }
        }, true);
      }
    } else {
      bindRange('set-tilt', () => cfg.camera.fpvTilt, (v) => { cfg.camera.fpvTilt = v; rig.applySettings(); });
      bindRange('set-fov', () => cfg.camera.fpvFov, (v) => { cfg.camera.fpvFov = v; });
    }

    // invert checkboxes apply to the preset of whatever device is active
    const invIds = { 'inv-roll': 'rollInvert', 'inv-pitch': 'pitchInvert', 'inv-yaw': 'yawInvert', 'inv-thr': 'throttleInvert' };
    this.invEls = {};
    for (const [id, key] of Object.entries(invIds)) {
      const el = $(id);
      this.invEls[key] = el;
      el.addEventListener('change', () => {
        const preset = this._activePreset();
        if (preset) { preset[key] = el.checked; save(); }
      });
    }

    const qSel = $('set-quality');
    qSel.value = cfg.graphics.quality;
    qSel.addEventListener('change', () => {
      cfg.graphics.quality = qSel.value;
      onQuality(cfg.graphics.presets[qSel.value]);
      save();
    });

    const aChk = $('set-audio');
    aChk.checked = cfg.audio.enabled;
    aChk.addEventListener('change', () => {
      cfg.audio.enabled = aChk.checked;
      audio.setEnabled(aChk.checked);
      save();
    });

    document.addEventListener('quadro:language', () => {
      this.sync(true);
      if ($('pause-save').dataset.lens) $('pause-save').textContent = lensNotice();
      else if (!$('pause-save').hidden && !$('pause-save').dataset.i18n) this.controllerSaved();
      for (const display of this.rangeLabels) display();
    });
    installController(cfg, storePreferences);
    this.controller = $('rc-dialog');
    document.addEventListener('quadro:controller', () => {
      input.update(0, true);
      this.sync(true);
      this.controllerSaved();
    });
    bindPauseKeys(this, onReset);
  }

  controllerSaved() {
    const msg = document.getElementById('pause-save');
    delete msg.dataset.i18n;
    delete msg.dataset.lens;
    msg.textContent = controllerText(this.cfg, 'ready');
    msg.hidden = false;
  }

  _activePreset() {
    return this.input.gamepad.current || this.cfg.input.gamepadRC;
  }

  // Read the same sample as the simulator, including hot-plug during pause.
  sync(force = false) {
    if (this.modeSel.value !== this.quad.mode) this.modeSel.value = this.quad.mode;
    const pad = this.input.gamepad;
    const name = pad.connected ? pad.name : '';
    const preset = this.input.activePresetName;
    if (!force && this.lastDevice === name && this.lastPreset === preset && this.previous === pad.current) return;
    this.previous = pad.current;
    this.lastDevice = name;
    this.lastPreset = preset;
    document.getElementById('set-device').classList.toggle('online', pad.connected);
    document.getElementById('pause-device-name').textContent = pad.connected
      ? (name || t('profilePad')) : t('pauseMissing');
    document.getElementById('pause-device-hint').textContent = pad.connected
      ? t(preset === 'gamepadRC' ? 'profileRC' : 'profilePad') : t('pauseHint');
    const p = this._activePreset();
    for (const [key, el] of Object.entries(this.invEls)) el.checked = !!p[key];
  }

  toggle() { this.open ? this.hide() : this.show(); }
  show() {
    if (this.open) return;
    this.open = true;
    document.getElementById('pause-save').hidden = true;
    this.sync(true);
    this.paintPause();
    this.root.classList.remove('hidden');
    this.root.showModal();
    this.root.scrollTop = 0;
  }
  hide() {
    if (!this.open) return;
    this.open = false;
    this.root.close();
    this.root.classList.add('hidden');
    document.getElementById('view').focus({ preventScroll: true });
  }
}
