// A restrained one-axis bench. The gameplay OFS integrator is never touched.
import { boards, clamp, key, supports, volts, sum } from '../energy/model.js';
import { hasD35 } from '../energy/d35.js';
import { defaults, driveKey, record } from '../driveConfig.js';
import { recordings } from '../driveData.js';
import { models } from '../../workshop/data.js';

// R, idle current, combined rotor + stock prop inertia, pole pairs.
// Same estimated values as the OFS provider (tools/betaflight/profiles.mjs).
const racer = [.060, 1.3, 12e-6, 7];
const hardware = {
  void:racer, 'type-r':racer, pyro:[.14, .6, 1.9e-6, 7], moth26:[.105, .27, 6.4e-8, 6],
  vader:[.090, .8, 3.1e-5, 7], solovey:[.085, 1.2, 1.1e-5, 7],
};
const tau = 2 * Math.PI;
const four = make => Array.from({length:4}, (_, i) => make(i));
const finite = (n, fallback, min, max) => Number.isFinite(n) ? clamp(n,min,max) : fallback;

export function rigProfile(ctx, opts) {
  const {s, craft:slot, A:{stats}, mode} = ctx;
  const {b} = s;
  const {id, p} = b;
  const base = models[id], row = boards[id], {o} = stats;
  const motor = o.motor?.real, prop = o.prop?.real, bat = o.bat?.real;
  let pack = null, packError = false, driveError = false, drive = null;
  const personal = mode === 'mine';
  const scale = p[1] === 1 ? 1.1 : p[1] === 2 ? .9 : 1;
  const kv = finite(motor?.kv, scale === 1 ? row[7] : Math.round(row[7]*scale/10)*10, 1, 250000);
  const esc = finite(o.esc?.real?.amps, base.esc + (p[4]===1 ? (base.mm===75?2:10) : 0), .1, 1500);
  const D = finite(prop?.diameter, row[4], 1, 1000) / 1000;
  const blades = finite(prop?.blades ?? ctx.A.blades, 3, 1, 12);
  const [r, idle, J, pairs] = hardware[id];
  const store = () => opts.store === undefined ? globalThis.localStorage : opts.store;
  if (personal && o.bat && supports(slot,b)) {
    try {
      const db = JSON.parse(store()?.getItem(key) || 'null');
      const serial = db?.mount?.[slot];
      const q = db?.packs?.[serial];
      if (!q || !/^QT-\d{3,8}$/.test(serial) || q.k !== slot || serial !== q.id || q.n !== row[1] ||
          !Array.isArray(q.cells) || q.cells.length !== q.n || !(q.cap > 0) || !Number.isFinite(q.offset) ||
          q.cells.some(c => !(c.z >= 0 && c.z <= 1 && c.r > 0 && c.r <= 1000 &&
            c.h > 0 && c.h <= 1 && Number.isFinite(c.rc)))) packError = true;
      else {
        pack = q;
        packError = !!q.lock || q.fault === 'impact' || !!q.diag || !(q.temp >= 5 && q.temp <= 43) ||
          q.cells.some(c => c.z < .145);
      }
    } catch { packError = true; }
  }
  if (personal && Math.abs(D-.127)<.000001 && [2,3,4].includes(blades)) {
    try {
      const v = record(store()?.getItem(driveKey(id,'h8-'+slot.slice(-60))));
      if (v.enabled) drive = v.settings;
    } catch { driveError = true; }
  }
  const cap = finite(pack?.cap ?? bat?.cap ?? o.bat?.cap, row[2], 1, 20000);
  const n = Math.round(finite(bat?.cellsMax, row[1], 1, 14));
  // For catalogue packs without a serial the bench starts at 72% SOC.
  const cells = pack?.cells || Array.from({length:n}, () => ({r:row[9]*row[2]/cap/n, z:.72, h:1, rc:0}));
  const damaged = pack ? hasD35(s, pack.id) : !!s.p?.bat?.defects?.some(d => d.id === 'D35');
  const mass = finite(stats.mass+(pack?.offset||0), row[3], 5, 10000) / 1000;
  const arm = finite(o.frame?.real?.wheelbase, base.mm || 200, 20, 2000) / 2000;
  const y = arm / Math.SQRT2;
  const cad = o.frame?.real?.cutId && o.frame.real.cutId === b.cutFrame?.id ? b.cutFrame.motors : null;
  const axes = four(i => finite(cad?.[i]?.[0], (i<2?y:-y)*1000, -1000, 1000) / 1000);
  const rotor = opts.rotors ?? globalThis.rotorSnapshot?.(ctx) ?? [];
  const optics = opts.optics ?? globalThis.opticsInfo?.(ctx);
  const spectrum = opts.spectrum ?? globalThis.spectrumInfo?.(ctx);
  const defects = new Set(Object.values(s.p || {}).flatMap(item => (item?.defects || []).map(x => x.id)));
  const speed = p[7] === 1 ? (base.hz===250 ? 500 : 250) : base.hz;
  const inertia = .30 * mass * arm * arm;
  return {id, optics, spectrum, defects, r, idle, J, pairs, kv, esc, blades, axes, cells, cap, D, inertia, mass, speed,
    packId:pack?.id, packError, driveError, damaged, drive:!!drive,
    perMotor: drive?.motors ?? defaults().motors, rotor,
    yaw: [0,90,180,270].includes(b.layout?.fcYaw) ? b.layout.fcYaw : 0,
    // These are static (zero advance ratio) coefficients in SI units.
    coeff:drive ? recordings.static[blades-2].k : [
      1.225 * row[5] * D**4 / tau**2 * (o.prop?.pull || 1),
      1.225 * row[6] * D**5 / tau**3 * (o.prop?.cost || 1),
    ]};
}

class Rotor {
  omega = 0;
  current = 0;
  duty = 0;
  usedMah = 0;
  thrust = 0;
  torque = 0;
  constructor(p, i, broken, phaseOpen) {
    this.p = p;
    this.tune = p.perMotor[i];
    this.phaseOpen = phaseOpen;
    const blade = p.rotor[i];
    const remaining = broken ? 1 - 1/p.blades : 1;
    this.kt = p.coeff[0] * finite(blade?.thrust, 1, 0, 3) * remaining;
    this.kq = p.coeff[1] * finite(blade?.torque, 1, 0, 3) * remaining;
    this.shake = finite(blade?.shake, 0, 0, 3) + (broken ? 1/p.blades : 0);
    this.J = p.J * (1 - (1-remaining)*.4);
    this.ke = 60 / (tau*p.kv);
  }

  // Prop torque opposes the rotor. One terminal-equivalent R-L path per ESC,
  // not a switching simulation. The same Ke drives back-EMF and torque.
  step(dt, command, busV) {
    const {p, omega, tune} = this;
    const L = 16e-6;
    this.duty += (command - this.duty) * (1 - Math.exp(-dt/(.002 + .0005/tune.pwm)));
    const phaseLag = Math.min(.524, Math.atan(p.pairs*omega*L/p.r));
    const ke = this.ke * Math.cos(phaseLag - (tune.timing-10)*.9375*Math.PI/180);
    const start = clamp(1 - omega / Math.max(1, .12*busV/this.ke));
    const target = clamp((this.duty*busV - omega*ke)/p.r,
      -p.esc*tune.brake/10, p.esc*(1-start*(1-tune.start/150)));
    this.current += (target - this.current)*(1-Math.exp(-dt*p.r/L));
    if (this.phaseOpen || busV <= 0) this.current = 0;
    const friction = this.ke*p.idle*Math.min(omega/20,1);
    // Semi-implicit drag avoids sign chatter near zero.
    const delta = dt * (ke*this.current - friction) / this.J;
    this.omega = Math.max(0, omega+delta) / (1 + dt*this.kq*omega/this.J);
    this.thrust = this.kt*this.omega**2;
    this.torque = this.kq*this.omega**2;
    this.amps = Math.max(0,this.current*this.duty);
    this.usedMah += this.amps*dt/3.6;
  }
  get rpm() { return this.omega*60/tau; }
}

export function rig(p, fault, phaseOpen, vtxPowered) {
  const motors = four(i => new Rotor(p,i,i===2 && fault==='blade_m3',phaseOpen[i]));
  const dt = 1/8000;
  // Resistive cell losses + transient polarization. Previously recorded D35
  // is carried as in damage.mjs (no second 12 mΩ increment on remount).
  const cells = p.cells.map(c=>({...c}));
  const peripheralW = (cells.length === 1 ? 1.1 : 4.2) * (vtxPowered ? 1 : .5) / .9;
  let rail = sum(volts({cells})), rate = 0, angle = 0, gyro = 0;
  const snapshot = {motors, rate, angle, gyro, rail, usedMah:0};
  function advance(command) {
    let moment = 0, shake = 0;
    motors.forEach((motor,i)=>{
      motor.step(dt, command[i], rail);
      moment -= motor.thrust*p.axes[i];
      motor.phase = ((motor.phase || 0) + dt*motor.omega) % tau;
      shake += motor.shake * .0000001 * motor.omega**2 * Math.sin(motor.phase);
    });
    const escAmps = sum(motors.map(v => v.amps));
    const amps = escAmps + peripheralW/Math.max(1,rail);
    const cellV = volts({cells},amps);
    if (p.damaged) cellV[0] -= .04;
    const used = amps*dt/3.6;
    for (const c of cells) {
      c.z = clamp(c.z - used/(p.cap*c.h));
      c.rc += (.4*c.r*amps/1000 - c.rc)*(1 - Math.exp(-dt/18));
    }
    snapshot.usedMah += used;
    rail = Math.max(0,sum(cellV));
    // Damped single roll axis on a constrained jig, not a 6DoF flight model.
    rate += dt*(moment/p.inertia - 45*rate - 1200*angle);
    angle += dt*rate;
    gyro = rate + shake;
    Object.assign(snapshot,{rail,cellV,amps,escAmps,rate,angle,gyro,moment,
      thrustN:sum(motors.map(v => v.thrust))});
  }
  return {advance, snapshot};
}
