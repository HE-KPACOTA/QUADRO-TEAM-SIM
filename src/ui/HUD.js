import { updateFlightOSD } from '../osd/flight.js'; // QUADRO-OSD
// Betaflight-OSD-style overlay. Text fields update at ~12 Hz to avoid layout
// thrash; the input bars update every frame (they're transform-only).

import { percentage, powerAlert } from '../osd/telemetry.js';
import { decimal, t, warningText } from '../i18n/index.js';

export class HUD {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = {
      hud: $('hud'),
      arm: $('osd-arm'), mode: $('osd-mode'), warn: $('osd-warn'),
      speed: $('osd-speed'), alt: $('osd-alt'),
      batt: $('osd-batt'), timer: $('osd-timer'), cam: $('osd-cam'),
      device: $('input-device'), raw: $('input-raw'),
      barRoll: $('bar-roll'), barPitch: $('bar-pitch'),
      barYaw: $('bar-yaw'), barThr: $('bar-thr'),
    };
    this._acc = 1;
    document.addEventListener('quadro:language', () => {
      if (this.quad) this.refresh(this.quad, this.input, this.camMode);
    });
  }

  show() { this.el.hud.classList.remove('hidden'); }

  update(dt, quad, input, camMode) {
    updateFlightOSD(dt, quad, input, camMode); // QUADRO-OSD
    // every-frame: stick bars
    const s = input.sticks;
    this.el.barRoll.style.transform = `scaleX(${s.roll.toFixed(3)})`;
    this.el.barPitch.style.transform = `scaleX(${s.pitch.toFixed(3)})`;
    this.el.barYaw.style.transform = `scaleX(${s.yaw.toFixed(3)})`;
    this.el.barThr.style.transform = `scaleX(${s.throttle.toFixed(3)})`;

    this.quad = quad;
    this.input = input;
    this.camMode = camMode;
    this._acc += dt;
    if (this._acc < 0.083) return;
    this._acc = 0;

    this.refresh(quad, input, camMode);
  }

  refresh(quad, input, camMode) {
    const e = this.el;
    if (quad.crashed) {
      e.arm.textContent = t('crashed');
      e.arm.className = 'crashed';
    } else if (quad.armed) {
      e.arm.textContent = t('armed');
      e.arm.className = 'armed';
    } else {
      e.arm.textContent = t('disarmed');
      e.arm.className = '';
    }
    e.mode.textContent = t(quad.mode).toUpperCase();
    const pack = quad.battery;
    const power = powerAlert(pack, document.documentElement.lang);
    e.warn.textContent = pack.empty ? power : warningText(input.warn) || power;

    e.speed.textContent = Math.round(quad.speed * 3.6);
    e.alt.textContent = decimal(Math.max(0, quad.altitude), 1);

    e.batt.textContent = percentage(pack.fraction) + ' · ' + decimal(pack.voltage, 1) + ' ' + t('volt');

    const seconds = Math.floor(quad.flightTime);
    e.timer.textContent =
      String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
    e.cam.textContent = t(camMode).toUpperCase();

    const gp = input.gamepad;
    e.device.textContent = gp.connected ? gp.name : t('keyboard');
    e.raw.textContent = gp.connected
      ? t('raw') + ' · ' + gp.rawAxes.map(a => decimal(a, 2)).join(' ')
      : t('keysShort');
  }
}
