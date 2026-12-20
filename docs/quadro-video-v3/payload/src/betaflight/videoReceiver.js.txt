export { hdPatterns, drawDigital } from './digitalSnow.js';

// Visual tuning in the simulator, not hardware thresholds. OFS already models
// path loss, antenna direction, power, penetration and multipath. No second
// application of range attenuation and no input from the control radio.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const DROP = 3, ACQUIRE = 5.5;
const CLEAN = 24, SATURATED = 1;

export function videoDamage(snr) {
  const x = clamp((CLEAN - snr) / (CLEAN - SATURATED), 0, 1);
  return x*x*(3 - 2*x);
}

export class DigitalReceiver {
  reset() {
    this.locked = undefined;
    this.level = undefined;
    this.since = undefined;
    this.last = undefined;
    this.shadow = false;
    this.recoverUntil = -Infinity;
  }

  sample(video, timeS, fadeDb = 0, shadow = false) {
    if (!Number.isFinite(timeS) || !video?.present || !Number.isFinite(video.snrDb)) {
      // No powered source / invalid state is different from weak reception.
      this.reset();
      this.last = Number.isFinite(timeS) ? timeS : undefined;
      this.locked = false;
      return { lost:true, damage:1 };
    }
    if (timeS < this.last) this.reset();
    const dt = timeS - (this.last ?? timeS);
    this.last = timeS;
    const snr = video.snrDb - (Number.isFinite(fadeDb) ? fadeDb : 0);
    // Limits apply only to the filter's input. A lone extreme outlier must
    // neither erase a clean picture nor hold it clean in sustained fading.
    const raw = clamp(snr, -5, CLEAN + 2);
    this.level ??= raw;
    this.locked ??= raw >= ACQUIRE;

    // Filter the quality, never buffer the camera image. Use only simulated
    // seconds. An actual wall selects a faster envelope, not a forced blackout.
    // Leaving cover or regaining sync should also be quick.
    if (this.shadow && !shadow) this.recoverUntil = timeS + .2;
    const recovering = !this.locked || timeS < this.recoverUntil;
    const tau = shadow ? .038 : recovering ? .085 : .46;
    this.level += (raw - this.level) * -Math.expm1(-dt / tau);

    this.shadow = shadow;

    // A single contrary sample can postpone a switch but must not keep
    // resetting the timer on an otherwise sustained loss or recovery.
    const change = this.locked ? this.level < DROP : this.level >= ACQUIRE;
    if (!change) this.since = undefined;
    else {
      this.since ??= timeS;
      const hold = this.locked ? (shadow ? .08 : .4) : .05;
      const confirm = this.locked ? raw < ACQUIRE : raw >= ACQUIRE;
      if (confirm && timeS - this.since + 1e-8 >= hold) {
        this.locked = !this.locked;
        this.since = undefined;
      }
    }

    // Leave a small, bounded fast component in the snow while moving. The
    // slow component determines lock. A single spike cannot swamp the view.
    const flutter = clamp(raw - this.level, -3, 3) * .12;
    return { lost:!this.locked, damage:videoDamage(this.level + flutter) };
  }
}
