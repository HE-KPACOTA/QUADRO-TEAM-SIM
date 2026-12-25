// The input manager owns switch edges. The FC alone owns actual motor outputs.
// No imperative arm() or Classic integrator runs against the displayed vehicle.
export class Radio {
  constructor(quad) {
    this.quad = quad;
    this.sitl = true;
    this.armId = 0;
    this.reset();
  }
  get crashed() { return this.quad.crashed; }
  get battery() { return this.quad.battery; }
  get mode() { return this.quad.mode; }
  set mode(value) { this.quad.mode = value === 'angle' ? 'angle' : 'acro'; }
  reset() {
    this.disarm();
    this.bridgeConfirmsArm = false;
    this.ready = this.lost = this.held = false;
  }
  disarm() { this.armed = false; }
  arm() {
    if (this.quad.hangar?.grounded || !this.ready || this.lost || this.held || this.crashed || this.battery.empty) return false;
    this.armed = true;
    this.armId++;
    this.requestedAt = this.quad.time;
    return true;
  }
  sample(input, paused) {
    const { connected, name } = input.gamepad;
    const source = connected ? name : null;
    if (this.source !== undefined && this.source !== source) {
      this.disarm();
      this.lost = !connected;
      this.held = !!input.gamepad.armLevel;
    }
    this.source = source;
    if (!input.gamepad.armLevel) this.held = false;
    if (this.quad.battery.empty || this.quad.crashed ||
      (this.quad.hangar?.grounded && !this.quad.armed) ||
      (!this.bridgeConfirmsArm && this.armed && !this.quad.armed && this.quad.time - this.requestedAt > 1.2)) this.disarm();
    return { type:'control', paused, ...input.sticks, arm:this.armed, armId:this.armId, angle:this.mode === 'angle', loss:this.lost };
  }
}

export function applySample(quad, state, basis, dt) {
  basis.position(state.positionNedM,quad.pos);
  basis.velocity(state.velocityNedMps,quad.vel);
  basis.attitude(state.attitude,quad.quat);
  basis.rates(state.rateFrdRadps,quad.omega);
  quad.time = state.timeS;
  quad.motor = state.motorCmd.reduce((sum,n) => sum + n, 0) / 4;
  quad.armed = state.motorCmd.some(n => n > .001);
  quad.onGround = quad.speed < .09 && Math.abs(quad.vel.y) < .045 && quad.motor < .075;
  if (quad.armed) quad.flightTime += dt;
  const pack = quad.battery;
  if (state.energy) {
    // Bridge values include the original partial charge and all resets.
    pack.usedMah = state.energy.usedMah;
    pack.capacityMah = state.energy.capacityMah;
    pack.fraction = state.energy.soc;
  } else {
    pack.usedMah += Math.max(0,state.batteryCurrentA) * dt / 3.6;
    if (Number.isFinite(state.fcTelemetry?.batteryMah)) {
      pack.usedMah = Math.max(pack.usedMah,state.fcTelemetry.batteryMah);
    }
    pack.fraction = Math.max(0,1-pack.usedMah/pack.capacityMah);
  }
  pack.voltage = state.batteryVoltageV;
  pack.current = state.batteryCurrentA;
  quad.fc = state;
}
