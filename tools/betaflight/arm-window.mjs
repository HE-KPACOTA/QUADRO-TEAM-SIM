// Judge a stick request against FC samples arriving after it was forwarded.
// A slow renderer may still be displaying telemetry from BEFORE the request.
// This observer can only revoke a request. Betaflight alone starts the motors.
export class ArmWindow {
  constructor() { this.reset(); }

  reset() {
    this.id = null;
    this.first = null;
    this.confirmed = false;
  }

  control(high, id) {
    if (!high) this.reset();
    else if (this.id === null) this.id = Number.isSafeInteger(id) ? id : 0;
  }

  observe(timeS, motors) {
    if (this.id === null || !Number.isFinite(timeS)) return null;
    this.first ??= timeS;
    if (motors) this.confirmed = true;
    if (motors || (!this.confirmed && timeS - this.first <= 1.2)) return null;
    const rejected = this.id;
    this.reset();
    return rejected;
  }
}
