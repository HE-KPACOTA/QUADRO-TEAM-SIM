// Centrelines from the QUADRO Drift plan, in 22.5 cm units. Everything that
// moves reads this one periodic clock. No browser path API or render delta.
const sample = [];
const tau = 2 * Math.PI;
const wrap = (a, n) => ((a % n) + n) % n;
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let length = 0;
function add(x, z) {
  x *= 0.225;
  z *= 0.225;
  const prev = sample.at(-1);
  if (prev) length += Math.hypot(x - prev.x, z - prev.z);
  sample.push({ x, z, s: length });
}
add(221, 355);
add(515, 355);
for (const [a, b, c, d, e, f] of [
  [722, 355, 722, 77, 553, 77],
  [451, 77, 459, 229, 343, 229],
  [243, 229, 253, 84, 156, 84],
  [11, 84, 15, 355, 194, 355],
]) {
  const x = sample.at(-1).x / 0.225;
  const z = sample.at(-1).z / 0.225;
  for (let i = 1; i <= 560; i++) {
    const t = i / 560,
      u = 1 - t;
    add(
      u ** 3 * x + 3 * u * u * t * a + 3 * u * t * t * c + t ** 3 * e,
      u ** 3 * z + 3 * u * u * t * b + 3 * u * t * t * d + t ** 3 * f
    );
  }
}
add(221, 355);

const N = 2048,
  dx = length / N;
let index = 0;
const line = Array.from({ length: N }, (_, i) => {
  const s = i * dx;
  while (sample[index + 1].s < s) index++;
  const p = sample[index],
    q = sample[index + 1];
  const k = (s - p.s) / (q.s - p.s);
  return { x: p.x + k * (q.x - p.x), z: p.z + k * (q.z - p.z) };
});
for (const [i, p] of line.entries()) {
  const a = line[wrap(i - 6, N)],
    b = line[(i + 6) % N];
  p.t = Math.atan2(b.z - a.z, b.x - a.x);
}
export function trackAt(f) {
  const s = wrap(f, 1) * N,
    i = Math.floor(s),
    k = s - i;
  const p = line[i],
    q = line[(i + 1) % N];
  return { x: p.x + k * (q.x - p.x), z: p.z + k * (q.z - p.z), t: p.t + angle(q.t - p.t) * k };
}
function filter(a, half) {
  return a.map((_, i) => {
    let v = 0;
    for (let j = -half; j <= half; j++) v += a[wrap(i + j, N)] * (half + 1 - Math.abs(j));
    return v / (half + 1) ** 2;
  });
}
const bends = filter(
  line.map((p, i) => angle(line[(i + 24) % N].t - line[wrap(i - 24, N)].t) / (48 * dx)),
  20
);
// Limit lateral acceleration, then braking and drive. Repeat through lap zero.
const limits = bends.map((k) => Math.min(23.5, Math.sqrt(8.7 / Math.max(0.00001, Math.abs(k)))));
for (const [sign, a] of [
  [-1, 5.5],
  [1, 4.5],
]) {
  for (let i = 0; i < 2 * N; i++) {
    const j = wrap(sign * i, N);
    limits[j] = Math.min(limits[j], Math.sqrt(limits[wrap(j - sign, N)] ** 2 + 2 * a * dx));
  }
}
const speed = filter(limits, 30);
const clock = [0],
  rearWheel = [0];
for (let i = 0; i < N; i++) {
  clock.push(clock[i] + dx / speed[i]);
  rearWheel.push(rearWheel[i] + dx * (1 + 0.42 * Math.tanh(Math.abs(bends[i]) * 26)));
}
export const driftLength = length;
export const driftLap = clock[N];
function progress(seconds) {
  const t = wrap(seconds, driftLap);
  let i = 0,
    j = N;
  while (i + 1 < j) {
    const m = (i + j) >> 1;
    if (clock[m] <= t) i = m;
    else j = m;
  }
  return (i + (t - clock[i]) / (clock[i + 1] - clock[i])) / N;
}
function mix(values, f) {
  const n = wrap(f, 1) * N,
    i = Math.floor(n);
  return values[i] + (values[(i + 1) % N] - values[i]) * (n - i);
}
const turns = tau * Math.round(length / (0.33 * tau));
const rearTurns = tau * Math.round(rearWheel[N] / (0.33 * tau));
export function carPoses(seconds) {
  const phase = progress(Number.isFinite(seconds) ? seconds : 0);
  return [0, 1].map((id) => {
    const f = wrap(phase - (id * (9.5 + 1.05 * Math.cos(2 * tau * phase))) / length, 1);
    const p = trackAt(f),
      k = mix(bends, f + 0.006);
    const slip = (id ? 0.705 : 0.735) * Math.tanh(k * 26);
    const offset = id * 0.65 * Math.sin(2 * tau * f);
    const n = f * N,
      i = Math.floor(n);
    const rearDistance = rearWheel[i] + (n - i) * (rearWheel[i + 1] - rearWheel[i]);
    return {
      x: p.x - offset * Math.sin(p.t),
      z: p.z + offset * Math.cos(p.t),
      yaw: angle(-p.t - slip),
      speed: mix(speed, f),
      slip,
      fraction: f,
      brake: mix(speed, f + 0.005) < mix(speed, f) - 0.18,
      frontSpin: turns * f,
      rearSpin: (rearTurns * rearDistance) / rearWheel[N],
    };
  });
}
