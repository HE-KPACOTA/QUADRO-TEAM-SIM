export const boards = {
  pyro: ['PYRO', 3, 550, 120, 76.2, 0.095, 0.05, 3300, 20, 37, 'XT30', 450, -8, 750, 16, 24],
  void: ['VOID', 6, 1400, 800, 127, 0.125, 0.055, 1750, 60, 22, 'XT60', 1250, -16, 1800, 32, 35],
  'type-r': ['TYPE-R', 6, 1400, 800, 127, 0.125, 0.055, 1750, 60, 22, 'XT60', 1250, -16, 1800, 32, 35],
  moth26: ['MOTH26', 1, 500, 60, 40, 0.11, 0.057, 20500, 6, 20, 'BT2.0', 400, -4, 600, 8, 25],
  vader: ['VADER', 6, 2300, 900, 177.8, 0.115, 0.05, 600, 45, 17, 'XT60', 2000, -24, 2700, 48, 20],
  solovey: ['Соловей', 4, 1500, 620, 120, 0.115, 0.047, 2100, 40, 19, 'XT60', 1300, -12, 1800, 24, 20],
};
export const key = 'quadro.energy.v1';
export const clamp = (x, l = 0, h = 1) => Math.min(h, Math.max(l, x)),
  rnd = (x, n = 0) => Number(x).toFixed(n).replace('.', ','),
  pc = (x) => rnd(x * 100) + '%',
  sum = (a) => a.reduce((b, c) => b + c, 0),
  min = (a) => Math.min(...a),
  max = (a) => Math.max(...a);
export const copy = (o) => structuredClone(o),
  clock = (t) => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
export const soc = (p) => sum(p.cells.map((c) => c.z)) / p.n,
  health = (p) => min(p.cells.map((c) => c.h)),
  res = (p) => sum(p.cells.map((c) => c.r));
export function supports(slot, build) {
  return Object.hasOwn(boards, slot) && build?.id === slot && build.p?.[8] === 0 && !build.real?.bat;
}
function makePack(k, code, soc, soh, cycles, temp = 23, i = 1, caseId = '') {
  const a = boards[k],
    n = a[1],
    cap = [a[11], a[2], a[13]][i],
    cells = Array.from({ length: n }, (_, j) => {
      const weak = caseId === 'weak' && j === 2;
      return {
        z: soc - (weak ? 0.047 : [0.003, 0, 0.005, 0.001, 0.004, 0.002][j]),
        r: (a[9] / n) * (a[2] / cap) * (1 + (1 - soh) * 1.6) * (1 + 0.02 * ((j % 3) - 1)) + (weak ? 26 : 0),
        rc: 0,
        h: soh - (weak ? 0.09 : 0),
      };
    });
  return {
    n,
    cap,
    id: 'QT-' + code,
    cells,
    i,
    plug: a[10],
    temp,
    cycles,
    soh,
    chem: 'LiPo',
    fault: caseId,
    diag: false,
    lock: false,
    used: 0,
    k,
    offset: [a[12], 0, a[14]][i],
    count: 0,
  };
}
export function createState() {
  let packs = {},
    mount = {},
    picks = {};
  for (let [i, k] of Object.keys(boards).entries()) {
    const ids =
      k === 'pyro'
        ? ['031', '042', '032', '033', '034']
        : Array.from({ length: 5 }, (_, j) => String(i * 100 + j + 1));
    const all = [
      makePack(k, ids[0], 0.72, 0.98, 14),
      makePack(k, ids[1], 0.72, 0.87, 88, 23, 1, k === 'pyro' ? 'weak' : ''),
      makePack(k, ids[2], 0.32, 0.93, 35, 54),
      makePack(k, ids[3], 0.93, 0.99, 4, 22, 2),
      makePack(k, ids[4], 0.9, 0.97, 9, 23, 0),
    ];
    all.forEach((p) => (packs[p.id] = p));
    mount[k] = picks[k] = all[0].id;
  }
  const bad = makePack('pyro', '017', 0.26, 0.68, 151, 23, 1, 'impact');
  packs[bad.id] = bad;

  return {
    rev: 0,
    stamp: Date.now(),
    packs,
    mount,
    picks,
    channels: [initChannel(), initChannel()],
    flights: [],
    events: [],
    serial: 0,
    cam: {},
    speed: 60,
  };
}
export function logEvent(S, p, text) {
  S.events.unshift({ id: p.id, desc: text, z: soc(p), t: p.temp, seq: ++S.serial });
  S.events.length = Math.min(48, S.events.length);
}
function ocv(z) {
  let a = [
    [0, 0],
    [0.05, 2.45],
    [0.1, 3.68],
    [0.2, 3.73],
    [0.5, 3.82],
    [0.8, 3.98],
    [1, 4.2],
  ];
  for (let i = 1; i < a.length; i++) {
    let [x, y] = a[i - 1],
      [x1, y1] = a[i];
    if (z <= x1) return y + (y1 - y) * clamp((z - x) / (x1 - x));
  }
  return 4.2;
}
export function volts(p, I = 0) {
  return p.cells.map((c) => ocv(c.z) - (c.r * I) / 1000 - c.rc);
}
export function relax(p, t) {
  p.cells.forEach((c) => (c.rc *= Math.exp(-t / 18)));
  p.temp = 22 + (p.temp - 22) * Math.exp(-t / 410);
}
export function prop(p, op) {
  const B = boards[p.k];
  const mass = B[3] + p.offset + op.mass,
    D = B[4] / 1000,
    ct = B[5] * (1 + op.ct * 0.01),
    cp = B[6] * (1 + op.cp * 0.01),
    rho = 1.225,
    T = ((mass / 1000) * 9.80665) / 4,
    n = Math.sqrt(T / (ct * rho * D ** 4)),
    P = cp * rho * n ** 3 * D ** 5,
    Q = P / (2 * Math.PI * n),
    rpm = 60 * n;
  return { T, rpm, Q, P, ct, cp, mass, D, W: (P * 4) / 0.76 + (p.n === 1 ? 1.1 : 4.2) };
}
export function run(original, op) {
  const B = boards[original.k];
  const p = copy(original),
    m = prop(p, op),
    data = [],
    dt = 0.25,
    z0 = soc(p);
  let used = 0,
    cut = '',
    tmin = 0,
    jmin = 0,
    wmin = 10,
    peak = 0;
  for (let j = 0; j <= 120; j++) {
    const t = j * dt,
      bursts =
        0.28 * Math.exp(-((t - 4) ** 2) / 3.2) +
        1.55 * Math.exp(-((t - 12.5) ** 2) / 5.5) +
        0.72 * Math.exp(-((t - 22) ** 2) / 2.8);
    const watts =
      m.W *
      op.gain *
      (0.72 + bursts + 0.06 * Math.sin(t * 1.8) + 0.045 * Math.sin(t * 3.1)) *
      Math.min(1, 0.05 + t, Math.max(0.15, 30 - t));
    const u = sum(volts(p)),
      R = res(p) / 1000,
      L = u * u - 4 * R * watts;
    if (!(u > 0)) {
      cut = 'Недостаточное напряжение';
      break;
    }
    const a = (2 * watts) / (u + Math.sqrt(Math.max(0, L))),
      vs = volts(p, a),
      v = sum(vs),
      b = min(vs);
    if (L < 0 || b < 2.98 || min(p.cells.map((c) => c.z)) < 0.1 || m.rpm > B[7] * v * 0.96) {
      cut = 'Достигнут предел модели';
      break;
    }
    if (b < wmin) {
      wmin = b;
      tmin = j;
      jmin = vs.indexOf(b);
    }
    peak = Math.max(peak, a);
    data.push({ t, a, v, b, vs, temp: p.temp, used });
    if (j === 120) break;
    const mah = (a * dt) / 3.6;
    used += mah;
    p.cells.forEach((c) => {
      c.z = clamp(c.z - mah / (p.cap * c.h));
      c.rc += ((0.4 * c.r * a) / 1000 - c.rc) * (1 - Math.exp(-dt / 18));
    });
    p.temp += ((a * a * R) / (p.cap * p.n * 0.027) - (p.temp - 22) / 410) * dt;
  }
  if (data.length === 0) cut = 'Недостаточно напряжения для расчётной тяги';
  return {
    data,
    m,
    used,
    p,
    cut,
    peak,
    tmin,
    jmin,
    wmin,
    z0,
    original,
    op: copy(op),
    lo: min(data.map((x) => x.v)),
    ended: data.at(-1)?.t || 0,
  };
}
export const programs = { charge: 'Заряд CC/CV', balance: 'Балансировка', store: 'Хранение', drain: 'Разряд' };
export function problem(S, c) {
  const p = S.packs[c.id];
  if (!p) return 'Выберите батарею';
  if (p.lock) return 'Идёт полёт';
  if (p.fault === 'impact') return 'D41 · заряд заблокирован';
  if (p.temp > 43) return 'Остудите АКБ';
  if (p.chem !== c.chem || p.n !== c.n) return 'Проверьте химию и число банок';
  if (!c.cable) return 'Подключите силовой провод';
  if (p.n > 1 && !c.bal) return 'Подключите балансир';
  if (p.n === 1 && c.kind === 'balance') return 'Для 1S балансировка недоступна';
  return '';
}
// The charge station wakes up a depleted virtual pack before the CC stage.
const terminal = (p) => Math.max(2.5 * p.n, sum(volts(p)));
function stationRequest(S, c) {
  const p = S.packs[c.id];
  if (!p || c.state !== 'run' || problem(S, c)) return 0;
  let sign = c.kind === 'drain' || (c.kind === 'store' && soc(p) > 0.5) ? -1 : 1;
  let z = max(p.cells.map((x) => x.z));
  let taper = c.kind === 'charge' || c.kind === 'balance' ? clamp((1 - z) / 0.105, 0.075, 1) : 1;
  return sign * Math.min(sign < 0 ? 8 : 28, ((c.rate * p.cap) / 1000) * taper * terminal(p));
}
export function watts(S) {
  const want = S.channels.map((c) => stationRequest(S, c));
  const scale = Math.min(1, 40 / Math.max(0.001, sum(want.map(Math.abs))));
  return want.map((n) => n * scale);
}
export function tick(S, t) {
  let steps = Math.ceil(clamp(t, 0, 36000) / 3);
  if (!(steps > 0)) return;
  const step = Math.min(t, 36000) / steps;
  for (let a = 0; a < steps; a++) {
    if (!S.channels.some((c) => c.state === 'run')) break;
    const w = watts(S);
    S.channels.forEach((c, i) => {
      const p = S.packs[c.id];
      c.w = w[i];
      c.amps = w[i] && p ? w[i] / terminal(p) : 0;
      if (c.state !== 'run' || !p) return;
      if (problem(S, c)) {
        c.state = 'pause';
        return;
      }
      const goal = c.kind === 'store' ? 0.5 : c.kind === 'drain' ? 0.15 : 0.999;
      const delta = (c.amps * step) / 3.6 / p.cap;
      const before = soc(p);
      c.time += step;
      relax(p, step);
      p.temp += (((c.amps ** 2 * res(p)) / 1000) * step) / (p.cap * p.n * 0.027);
      for (const cell of p.cells) {
        let z = cell.z + delta / cell.h;
        if (c.kind === 'balance' && cell.z > min(p.cells.map((x) => x.z)) + 0.004)
          z -= Math.min(Math.max(0, z - min(p.cells.map((x) => x.z))), (0.18 * step) / 3600);
        cell.z = clamp(delta > 0 ? Math.max(cell.z, Math.min(goal, z)) : Math.min(cell.z, Math.max(goal, z)));
      }
      const charges = p.cells.map((x) => x.z);
      const done =
        c.kind === 'balance'
          ? min(charges) >= goal - 0.00001
          : c.kind === 'drain'
            ? min(charges) <= goal + 0.00001
            : c.kind === 'store'
              ? Math.abs(soc(p) - goal) < 0.0003 || (before - goal) * (soc(p) - goal) <= 0
              : max(charges) >= goal - 0.00001;
      if (c.history.length >= 750) c.history = c.history.filter((_, idx) => !(idx % 2));
      if (!c.history.length || c.time - c.history.at(-1).t >= 15 || done)
        c.history.push({ v: sum(volts(p)), t: c.time, temp: p.temp, a: c.amps });
      if (done) {
        c.state = 'done';
        c.amps = c.w = 0;
        logEvent(S, p, programs[c.kind] + ' · канал ' + 'AB'[i] + ' · ' + clock(c.time));
      }
    });
  }
}
export function initChannel() {
  return {
    id: '',
    state: 'empty',
    kind: 'charge',
    rate: 1,
    cable: true,
    bal: true,
    chem: 'LiPo',
    n: 3,
    time: 0,
    w: 0,
    amps: 0,
    history: [],
  };
}
