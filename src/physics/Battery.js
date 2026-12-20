// Charge uses active, armed time. A reset fits a fresh pack, while
// disarming, changing modes and pausing leave the remaining capacity intact.
export class Battery {
  constructor(spec) {
    this.cells = spec.cells;
    this.capacityMah = spec.capacityMah;
    this.raceSeconds = 60 * spec.raceMin;
    this.calmSeconds = 60 * spec.calmMin;
    this.racing = false;
    this.reset();
  }

  reset() {
    this.fraction = 1;
    this.load = 0;
  }

  get remainingMah() { return this.capacityMah == null ? null : this.capacityMah * this.fraction; }
  get empty() { return this.fraction <= 0; }
  get power() { return Math.min(1, this.fraction / .1); }
  get voltage() {
    // Voltage sag affects only the display, never the stored charge.
    return this.cells * Math.max(3.4, 3.4 + .8 * this.fraction - .22 * this.load);
  }

  draw(dt, demand) {
    // Race budget applies even at low throttle. In free flight, blend
    // consumption between the two supplied durations as demand rises.
    const effort = this.racing ? 1 : Math.max(0, Math.min(1, (demand - .44) / .56));
    const rate = (1 - effort) / this.calmSeconds + effort / this.raceSeconds;
    this.fraction -= dt * rate;
    // Remove sub-tick floating-point residue after up to 216,000 steps.
    if (this.fraction < 1e-10) this.fraction = 0;
  }
}
