// QTS Energy Lab · one serial pack per flight socket. Assembly validation
// supplies the nominal capacity and mass. Never accept native part tables,
// independent mass deltas, paths, faults or FC settings from this snapshot.
const shape = (x, fields) => !!x && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).length === fields.length && fields.every(k => Object.hasOwn(x,k));
const within = (n,lo,hi) => Number.isFinite(n) && n >= lo && n <= hi;
const sum = xs => xs.reduce((a,b) => a+b, 0);
const amps = state => Number.isFinite(state.batteryCurrentA) ? Math.max(0,state.batteryCurrentA) : 0;

export function parseEnergy(value, build) {
  if (value === undefined) return;
  if (!build?.hangar?.enabled || build.buildKey !== 'h8-' + build.id ||
      !shape(value,['v','id','cells','capacityMah','temp']) || value.v !== 1 ||
      typeof value.id !== 'string' || !/^QT-[0-9]{3,8}$/.test(value.id) ||
      !within(value.temp,5,43) || !Array.isArray(value.cells) ||
      !within(value.cells.length,1,6) || value.cells.length !== build.cells ||
      !Number.isInteger(value.capacityMah) || !within(value.capacityMah,1,20000) ||
      value.capacityMah !== build.capacityMah ||
      !value.cells.every(c => shape(c,['z','h','r']) &&
        within(c.z,.145,1) && within(c.h,.35,1) && within(c.r,.5,250))) {
    throw Error('Energy Lab · проверьте АКБ и совместимость со сборкой');
  }
  return structuredClone(value);
}

export class EnergyAccount {
  constructor(pack) {
    this.pack = pack;
    const {cells,capacityMah} = pack;
    this.capacityMah = capacityMah * Math.min(...cells.map(c => c.h));
    this.availableMah = capacityMah * Math.min(...cells.map(c => c.h*c.z));
    this.usedMah = 0;
    // Estimate the weakest cell under a 10 C load for placement of a new
    // impact fault. Actual per-cell voltages come from the OFS electrical bus.
    const score = cells.map(c => .6*c.z - c.r*capacityMah*1e-5);
    this.weakCell = score.indexOf(Math.min(...score));
  }

  remaining() {
    return this.pack.cells.map(c => Math.max(0,c.z - this.usedMah/(this.pack.capacityMah*c.h)));
  }

  model() {
    const charges = this.remaining();
    const {cells} = this.pack;
    const initialSoc = sum(charges) / cells.length;
    if (charges.some(z => !(z>0)) || this.usedMah >= this.availableMah) {
      throw Error('Energy Lab · заряд исчерпан, замените АКБ в ангаре');
    }
    const resistance = sum(cells.map(c => c.r));
    // OFS v18 has a single starting SoC. Preserve remaining mAh in each
    // series cell using its capacity scale. Resting voltage at boot is thus
    // an approximation for unbalanced packs. Ohmic sag is cell-specific.
    return {
      initialSoc,
      r0:resistance/1000,
      cellR0Scale:cells.map(c => c.r*cells.length / resistance),
      cellCapacityScale:cells.map((c,i) => c.h*charges[i] / initialSoc),
    };
  }

  start(state) {
    // A respawn restarts the FC counters, not the physical pack. Exclude
    // calibration time and all current before the first gameplay sample.
    this.base = this.usedMah;
    this.prevA = amps(state);
    this.draw = 0;
    const first = state.fcTelemetry?.batteryMah;
    this.startFc = Number.isFinite(first) && first >= 0 ? first : 0;
  }

  sample(state,dt) {
    // OFS v18 exposes current but not the native consumed-mAh accumulator.
    // Integrate over simulation time. The FC counter is a second estimate
    // of the same draw, never an increment added to the trapezoidal sum.
    const a = amps(state);
    this.draw += (a + this.prevA)*.5*dt/3.6;
    this.prevA = a;
    const fc = state.fcTelemetry?.batteryMah - this.startFc;
    const estimate = within(fc,0,this.pack.capacityMah) ? Math.max(fc,this.draw) : this.draw;
    this.usedMah = Math.min(this.availableMah, Math.max(this.usedMah,this.base + estimate));
    return this.usedMah;
  }

  snapshot() {
    const {capacityMah,usedMah,weakCell,pack} = this;
    const soc = usedMah >= this.availableMah ? 0 : sum(this.remaining()) / pack.cells.length;
    return {id:pack.id,soc,usedMah,weakCell,capacityMah};
  }
}
