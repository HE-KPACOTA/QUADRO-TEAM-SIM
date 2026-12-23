import * as T from 'three';

import { driftFoliage } from './driftFoliage.js';
import { trackAt } from './driftPath.js';

/* Club drift circuit. Coordinates in metres, the common datum is the asphalt. */
export function buildTrack(scene, solid, quality) {
  const group = new T.Group();
  group.name = 'Дрифт · закрытый автодром';
  scene.add(group);
  const TAU = Math.PI * 2,
    V = T.Vector3,
    cos = Math.cos,
    sin = Math.sin;
  let seed = 381795;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
    r = (a, b) => a + (b - a) * rnd(),
    pick = (a) => a[Math.floor(rnd() * a.length)];
  const white = '#e1e4dc',
    blue = '#2578be',
    steel = '#8e9699',
    gun = '#343d46',
    ink = '#1b222a',
    orange = '#f3782e',
    yellow = '#f8b51c',
    red = '#d64339',
    tyre = '#22262b';
  const low = quality === 'low';
  const { foliage, finish } = driftFoliage(group, quality);
  const sample = Array.from({ length: 1024 }, (_, i) => trackAt(i / 1024));
  const on = (f, d = 0) => {
    const a = sample[(Math.round(f * 1024) + 102400) % 1024];
    return { x: a.x - d * sin(a.t), z: a.z + d * cos(a.t), t: a.t };
  };
  const canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d', { willReadFrequently: true });
  };
  function tex(c) {
    let m = new T.CanvasTexture(c.canvas);
    m.colorSpace = T.SRGBColorSpace;
    m.anisotropy = low ? 1 : 8;
    return m;
  }
  // A hand-set route on an older airfield apron. Paint and contact marks share a single surface.
  const s = low ? 10 : quality === 'medium' ? 16 : 20,
    W = 200,
    H = 140;
  const c = canvas(s * W, s * H),
    cx = -16,
    cz = -13;
  c.scale(s, s);
  c.translate(-cx, -cz);
  function poly(pts, col, w = 0) {
    c.beginPath();
    for (let i = 0; i < pts.length; i++) c[i ? 'lineTo' : 'moveTo'](...pts[i]);
    if (w) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.stroke();
    } else {
      c.closePath();
      c.fillStyle = col;
      c.fill();
    }
  }
  function rect(x, z, w, h, col) {
    c.fillStyle = col;
    c.fillRect(x, z, w, h);
  }
  function ellipse(x, z, a, b, col) {
    c.beginPath();
    c.ellipse(x, z, a, b, 0, 0, TAU);
    c.fillStyle = col;
    c.fill();
  }
  function ao(x, z, a, b, d = 0.58) {
    c.save();
    c.translate(x, z);
    c.scale(a, b);
    const g = c.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    g.addColorStop(0, 'rgba(9,8,7,' + d + ')');
    g.addColorStop(0.55, 'rgba(11,10,9,' + d * 0.54 + ')');
    g.addColorStop(1, 'rgba(9,8,7,0)');
    rect(-1, -1, 2, 2, g);
    c.restore();
  }
  const trace = (start, end, d, col, w, step = 1) => {
    const pts = [];
    for (let n = start * 1024; n <= end * 1024; n += step) {
      const { x, z } = on(n / 1024, typeof d === 'number' ? d : d(n / 1024));
      pts.push([x, z]);
    }
    poly(pts, col, w);
  };
  rect(cx, cz, W, H, '#898455');
  for (let i = 0; i < 8500; i++) {
    ellipse(
      r(cx, cx + W),
      r(cz, cz + H),
      r(0.3, 5),
      r(0.3, 4),
      pick(['#282e170f', '#dda8680f', '#fff2c312', '#41552225'])
    );
  }
  // Warm apron with grassy islands and access roads. No gap at the lap join.
  rect(33, 88, 121, 22, '#938879');
  poly(
    [
      [11, 63],
      [31, 81],
      [55, 95],
      [117, 95],
      [141, 87],
      [145, 73],
    ],
    '#867e73',
    12
  );
  rect(38, 89.8, 113, 18, '#79756f');
  rect(129, 90, 54, 10, '#746f68');
  poly(
    [
      [80, 35],
      [80, 12],
      [44, 12],
    ],
    '#8b8679',
    8
  );
  c.lineJoin = 'round';
  trace(0, 1, 0, '#a69b83', 27.5);
  trace(0, 1, 0, '#776e62', 24);
  trace(0, 1, 0, '#777470', 21.5);
  trace(0, 1, 0, '#706e6b', 16.6);
  // Surface construction joints and old sealant.
  for (let i = 0; i < 150; i++) {
    let f = rnd(),
      d = r(-9.8, 9.8);
    const a = on(f, d);
    let x = a.x,
      z = a.z;
    const pts = [];
    for (let j = 0; j < 20; j++) {
      pts.push([x, z]);
      x += r(-0.35, 0.35) + 0.12 * sin(a.t);
      z += r(-0.35, 0.35) + 0.12 * cos(a.t);
    }
    poly(pts, '#29292980', r(0.035, 0.12));
    poly(pts, '#322c2580', 0.032);
  }
  for (let i = 0; i < 32; i++) {
    let f = i / 32;
    const a = on(f, -10.9),
      b = on(f, 10.9);
    poly(
      [
        [a.x, a.z],
        [b.x, b.z],
      ],
      '#211a1944',
      0.05
    );
  }
  for (let i = 0; i < 150; i++) {
    const p = on(rnd(), r(-10, 10));
    ellipse(p.x, p.z, r(0.2, 2.4), r(0.2, 1.3), pick(['#55595c25', '#d6bd9415', '#fff8dc14']));
  }
  // Layered tyre traces: both rear wheels, slightly different lines and wheelbase projections.
  {
    for (let i = 0; i < 72; i++) {
      const f = r(0.08, 0.99),
        l = r(0.04, 0.31),
        a = r(1, 5),
        b = r(0.8, 2.7),
        d = r(-1.3, 1.3),
        u = r(-3, 3),
        v = r(-5, 5);
      for (const k of [-1, 1]) {
        const fOffset = (t) =>
          d +
          sin(t * TAU * 3 + u) * a * 0.6 +
          cos(t * TAU * 6 + v) * b * 0.63 +
          k * 0.75 +
          sin(t * TAU * 11 + u) * 0.23;
        trace(f, f + l, fOffset, 'rgba(20,19,23,' + r(0.028, 0.12) + ')', r(0.18, 0.32));
        trace(f + 0.006, f + l - 0.004, (t) => fOffset(t) + 0.055, '#12121512', 0.074);
      }
    }
    for (const [x, z, r0] of [
      [37, 75, 4.2],
      [132, 74, 6],
      [24, 22, 6.5],
      [129, 21, 5.5],
      [150, 48, 5],
      [79, 50, 5.2],
      [14, 57, 3.8],
    ]) {
      for (let j = 0; j < 11; j++) {
        c.beginPath();
        c.arc(x + r(-1.6, 1.6), z + r(-1.6, 1.6), r0 + r(-1.5, 1.5), r(0, 3.5), r(4.4, 6.29));
        c.strokeStyle = '#1b1b211b';
        c.lineWidth = r(0.1, 0.27);
        c.stroke();
      }
    }
  }
  seed = 893793;
  // Replace the gravel shoulder by continuous pavement in front of the bays.
  rect(39, 89.86, 91, 5.64, '#777470');
  poly(
    [
      [118, 89.9],
      [132, 85],
      [138, 91.6],
      [119, 95],
    ],
    '#777470'
  );
  for (const d of [-8, 8]) {
    trace(0, 1, d, '#eee8d8bc', 0.145);
    trace(0, 1, d * 1.03, '#cfbca060', 0.075);
  }
  for (const [a, b, d] of [
    [0.267, 0.373, 1],
    [0.5, 0.544, 1],
    [0.56, 0.632, -1],
    [0.735, 0.815, -1],
    [0.86, 0.94, 1],
  ]) {
    for (let f = a, j = 0; f < b; f += 0.00390625, j++) {
      trace(f, f + 0.00390625, d * 8.48, j % 2 ? '#e7e2d4' : '#286cb2', 0.76);
    }
  }
  // Paint of starting grid, pit markings and paddock stalls.
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 2; j++) rect(63.5 + j, 71.875 + i, 1, 1, (i + j) % 2 ? '#222931b8' : '#f1ede5d0');
  for (let i = 0; i < 4; i++) {
    const x = 40 + i * 5.8;
    for (let k = 0; k < 2; k++) {
      const z = 75 + 6.6 * k;
      poly(
        [
          [x - 1.6, z],
          [x, z],
          [x, z + 2.6],
          [x - 1.6, z + 2.6],
        ],
        '#f7eeda9a',
        0.14
      );
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = 49 + i * 21;
    poly(
      [
        [x, 94],
        [x + 2.5, 94],
        [x + 1.5, 93.25],
        [x + 2, 93.25],
        [x + 3.45, 94.18],
        [x + 2, 95.1],
        [x + 1.5, 95.1],
        [x + 2.5, 94.36],
        [x, 94.36],
      ],
      '#f7fcfad0'
    );
  }
  rect(41, 97, 77, 0.14, '#f5cb5a');
  rect(50, 90.2, 68, 0.124, '#fffae1');
  for (let i = 0; i < 16; i++) rect(44 + i * 4.8, 97, 0.087, 9.7, '#e1e1dcab');
  for (let i = 0; i < 4; i++) rect(126 + 6.8 * i, 97, 0.087, 11.3, '#e8e8d591');
  for (let i = 0; i < 2100; i++) {
    const p = on(rnd(), r(7, 12.7) * pick([1, -1]));
    rect(p.x, p.z, r(0.02, 0.13), r(0.03, 0.16), '#2521275a');
  }
  const buckets = new Map(),
    tmp = new T.Object3D(),
    col = new T.Color(),
    up = new V(0, 1, 0);
  const boxG = new T.BoxGeometry(1, 1, 1),
    cylG = new T.CylinderGeometry(1, 1, 1, low ? 7 : 12),
    pipeG = new T.CylinderGeometry(1, 1, 1, low ? 4 : 7, 1, low),
    coneG = new T.CylinderGeometry(0.18, 1, 1, 8),
    wheelG = new T.LatheGeometry(
      [
        [0.54, -0.27],
        [0.74, -0.29],
        [0.85, -0.285],
        [0.95, -0.23],
        [0.99, -0.17],
        [0.995, -0.07],
        [0.98, -0.056],
        [0.995, -0.04],
        [0.995, 0.09],
        [0.98, 0.102],
        [0.99, 0.125],
        [0.99, 0.17],
        [0.95, 0.23],
        [0.85, 0.285],
        [0.74, 0.29],
        [0.54, 0.27],
        [0.54, -0.27],
      ]
        .filter((_, i) => !low || [0, 3, 4, 11, 12, 15, 16].includes(i))
        .map(([x, y]) => new T.Vector2(x, y)),
      low ? 10 : 20
    );
  const material = low
    ? new T.MeshLambertMaterial()
    : new T.MeshStandardMaterial({ roughness: 0.88, metalness: 0.035 });
  function add(geom, color, x, y, z, w, h, d, yaw = 0, rx = 0, rz = 0) {
    if (!buckets.has(geom)) buckets.set(geom, []);
    tmp.position.set(x, y, z);
    tmp.rotation.set(rx, -yaw, rz, 'YXZ');
    tmp.scale.set(w, h, d);
    tmp.updateMatrix();
    buckets.get(geom).push([tmp.matrix.clone(), col.set(color).clone()]);
  }
  const box = (x, y, z, w, h, d, color, t = 0) => {
    add(boxG, color, x, y, z, w, h, d, t);
    // Yaw for the sampled 2D tangent is opposite to +Y in THREE.
    if (w * h * d > 0.004 || Math.max(w, h, d) > 0.79) solid(x, y, z, w, h, d, -t);
  };
  const tube = (x, y, z, a, h, color) => {
    add(cylG, color, x, y, z, a, h, a);
    if (h > 0.1) solid(x, y, z, 1.8 * a, h, 1.8 * a);
  };
  function rod(x, y, z, u, v, w, a, color) {
    const run = Math.hypot(u - x, w - z);
    if (Math.abs(y - v) < 0.01) {
      solid((x + u) / 2, (y + v) / 2, (z + w) / 2, run, a * 2, a * 2, -Math.atan2(w - z, u - x));
    } else if (a >= 0.03) {
      // Stepped inclined frame supports. Preserve the open space below.
      const n = Math.max(1, Math.ceil(run / 0.31));
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        solid(
          x + k * (u - x),
          y + k * (v - y),
          z + k * (w - z),
          run / n + 2 * a,
          Math.abs(y - v) / n + 2 * a,
          a * 2,
          -Math.atan2(w - z, u - x)
        );
      }
    }
    const vec = new V(u - x, v - y, w - z);
    tmp.position.set((x + u) / 2, (y + v) / 2, (z + w) / 2);
    tmp.scale.set(a, vec.length(), a);
    tmp.quaternion.setFromUnitVectors(up, vec.normalize());
    tmp.updateMatrix();
    if (!buckets.has(pipeG)) buckets.set(pipeG, []);
    buckets.get(pipeG).push([tmp.matrix.clone(), col.set(color).clone()]);
  }
  function tire(x, y, z, rad, color = tyre, n = 1) {
    for (let i = 0; i < n; i++) {
      const v = y + rad * (0.31 + i * 0.6);
      add(wheelG, color, x, v, z, rad, rad, rad);
      solid(x, v, z, rad * 1.78, rad * 0.58, rad * 1.78);
      tube(x, v - 0.155 * rad, z, rad * 0.535, 0.015, '#101116');
    }
    ao(x, z, rad * 1.5, rad * 1.5, 0.75);
  }
  function cone(x, z) {
    solid(x, 0.32, z, 0.21, 0.6, 0.21);
    solid(x, 0.035, z, 0.4, 0.06, 0.4);
    ao(x, z, 0.35, 0.33);
    box(x, 0.035, z, 0.4, 0.06, 0.4, tyre, r(0, 1));
    add(coneG, orange, x, 0.333, z, 0.17, 0.57, 0.17);
    add(cylG, white, x, 0.402, z, 0.09, 0.095, 0.09);
    tube(x, 0.582, z, 0.052, 0.04, orange);
  }
  // Precisely referenced yellow tyre and clipping points.
  tire(32.4, 0, 30.15, 0.85, yellow, 2);
  cone(33.9, 30.55);
  cone(31, 30.42);
  for (const x of [325, 343, 361]) cone(x * 0.225, 302 * 0.225);
  for (const [f, d] of [
    [0.2, -8.4],
    [0.245, -8.7],
    [0.39, -8.45],
    [0.52, 8.7],
    [0.65, 8.2],
    [0.86, -8.4],
    [0.89, -8.4],
    [0.93, -8.6],
  ]) {
    const p = on(f, d);
    cone(p.x, p.z);
  }

  function block(x, z, t, color, len = 2.3) {
    const u = cos(t),
      v = sin(t),
      shift = (w, h, d, y, k, c) => box(x + u * k, y, z + v * k, w, h, d, c, t);
    shift(len, 0.235, 0.77, 0.13, 0, color);
    shift(len - 0.13, 0.56, 0.47, 0.47, 0, color);
    shift(len - 0.09, 0.06, 0.5, 0.75, 0, color);
    for (const k of [-0.24, 0, 0.24])
      shift(0.12, 0.28, 0.478, 0.48, len * k, color === blue ? '#185081' : '#9a9d97');
    shift(0.11, 0.055, 0.12, 0.805, len * 0.34, '#c7cace');
    ao(x, z, len * 0.8, 0.92, 0.4);
  }
  for (const [a, b, d, step] of [
    [0.248, 0.402, 8.8, 0.0068],
    [0.44, 0.5, 9.7, 0.015],
    [0.545, 0.633, 9.7, 0.014],
    [0.73, 0.828, 9.6, 0.01],
    [0.862, 0.976, 9.4, 0.0156],
    [0.26, 0.36, -9.6, 0.016],
    [0.595, 0.664, -9.65, 0.016],
    [0.745, 0.806, -10, 0.025],
    [0.01, 0.176, -9.3, 0.018],
  ]) {
    for (let j = 0, f = a; f < b; f += step, j++) {
      const p = on(f, d);
      if (Math.hypot(p.x - 32.4, p.z - 30.15) < 2.57) continue;
      block(p.x, p.z, p.t, j % 2 ? white : blue, step < 0.01 ? 2.75 : 2.1);
    }
  }
  // Outer tapered concrete wall, upper spectator net and access gate.
  function wall(a, b, d, fence = false) {
    const n = Math.ceil(((b - a) * 382) / 3.2);
    const pts = Array.from({ length: n + 1 }, (_, i) => on(a + ((b - a) * i) / n, d));
    pts.forEach((p, i) => {
      if (i === n) return;
      const q = pts[i + 1],
        len = Math.hypot(q.x - p.x, q.z - p.z),
        t = Math.atan2(q.z - p.z, q.x - p.x);
      const x = (p.x + q.x) / 2,
        z = (p.z + q.z) / 2;
      box(x, 0.42, z, len - 0.018, 0.84, 0.36, '#c9c6bf', t);
      box(x, 0.13, z, len, 0.26, 0.65, '#b3b0a7', t);
      box(x, 0.85, z, len, 0.07, 0.39, i % 3 ? '#ece7d9' : blue, t);
      ao(x, z, len * 0.65, 1.2, 0.37);
      if (fence) {
        tube(p.x, 1.78, p.z, 0.042, 2.1, gun);
        for (let j = 0; j < 6; j++) rod(p.x, 1 + j * 0.35, p.z, q.x, 1 + j * 0.35, q.z, 0.013, gun);
        rod(p.x, 0.92, p.z, q.x, 2.74, q.z, 0.017, gun);
      }
    });
  }
  wall(0.246, 0.428, 10.9, true);
  wall(0.72, 0.884, 11.1, true);
  wall(0.012, 0.172, 9.18);
  for (const [x, z] of [
    [51, 88.82],
    [117.4, 88.82],
  ]) {
    for (let i = 0; i < 4; i++) tire(x + i * 0.7, 0, z, 0.34, i % 2 ? tyre : '#323638', 3);
  }
  // Race furniture. Signs only occupy the edges of the composition.
  function sign(x, y, z, w, h, ang, line, bg, fg) {
    solid(x, y, z, w, h, 0.032, ang);
    const cc = canvas(1024, 144);
    cc.fillStyle = bg;
    cc.fillRect(0, 0, 1024, 144);
    cc.fillStyle = fg;
    cc.font = 'italic 900 85px sans-serif';
    cc.textAlign = 'center';
    cc.textBaseline = 'middle';
    cc.fillText(line, 512, 76, 955);
    const plate = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshStandardMaterial({ map: tex(cc), side: T.DoubleSide })
    );
    plate.position.set(x, y, z);
    plate.rotation.y = ang;
    group.add(plate);
  }
  // Eight-row tubular bleachers north of the central S. Gangways remain visible in plan.
  for (let i = 0; i < 8; i++) {
    const z = 11.2 - i * 0.835,
      y = 0.45 + i * 0.397;
    box(80, y - 0.13, z, 35, 0.12, 0.87, '#a4a8a6');
    box(80, y + 0.09, z - 0.1, 35, 0.115, 0.39, steel);
    box(80, y - 0.24, z + 0.4, 35, 0.18, 0.07, '#6e787f');
    for (let j = 0; j < 57; j++) {
      if (j % 19 === 0 || j % 19 === 18) continue;
      const x = 63.5 + j * 0.59;
      const tone = i === 3 || i === 4 ? white : j < 18 || j > 37 ? '#2a5e8a' : '#397eb5';
      box(x, y + 0.195, z - 0.1, 0.536, 0.106, 0.42, tone);
      box(x, y + 0.37, z - 0.293, 0.534, 0.3, 0.077, tone);
    }
    for (const x of [63.52, 74.55, 85.8, 96.59]) {
      box(x, y - 0.05, z + 0.23, 0.93, 0.12, 0.4, white);
      box(x, y - 0.05, z + 0.444, 0.9, 0.085, 0.04, yellow);
    }
  }
  for (let i = 0; i < 15; i++) {
    const x = 62.65 + i * 2.479;
    rod(x, 0, 5, x, 4.76, 5, 0.052, gun);
    rod(x, 0.1, 11.4, x, 3.35, 5, 0.068, gun);
    rod(x, 0, 8.35, x, 1.88, 8.35, 0.052, gun);
    if (i < 14) {
      rod(x, 0, 5, x + 2.479, 3.34, 5, 0.034, gun);
      rod(x, 3.34, 5, x + 2.479, 0, 5, 0.034, gun);
    }
  }
  for (const x of [62.9, 74.55, 85.8, 97]) {
    rod(x, 1.38, 11.55, x, 4.22, 5.55, 0.042, gun);
    for (let i = 0; i < 5; i++)
      rod(x, 0.27 + 0.684 * i, 11.45 - i * 1.43, x, 1.35 + 0.684 * i, 11.45 - i * 1.43, 0.04, gun);
  }
  for (let i = 0; i < 4; i++) rod(62.5, 3.58 + i * 0.36, 5, 97.5, 3.58 + i * 0.36, 5, 0.03, gun);
  for (let i = 0; i < 5; i++) {
    box(66 + i * 7, 0.53, 12.7, 6.95, 1.06, 0.22, gun);
    ao(66 + i * 7, 9, 6.5, 5.7, 0.67);
  }
  sign(66, 0.57, 12.84, 6.66, 0.86, 0, 'QUADRO.TEAM', '#e53044', '#fff');
  sign(80, 0.57, 12.84, 6.66, 0.86, 0, 'FPV   /   DRIFT', '#191f25', '#fff');
  sign(94, 0.57, 12.84, 6.66, 0.86, 0, 'QUADRO.TEAM', '#e53044', '#fff');
  // Pit lane and individual service sheds, rear doors, numbers, runner boards, tool chests.
  const slate = '#424d5a',
    cream = '#d4cebd';
  box(80, 1.75, 107.3, 48, 3.5, 0.3, slate);
  for (let n = 0; n < 8; n++) {
    const x = 59 + n * 6;
    box(x, 0.04, 102.8, 5.9, 0.08, 9.3, '#999a94');
    box(x, 0.1, 100.28, 5.7, 0.017, 4.05, '#666967');
    box(x, 3.7, 102.55, 6, 0.22, 10.05, '#8f999f');
    for (let i = 0; i < 11; i++) box(x - 2.78 + i * 0.55, 3.83, 102.55, 0.056, 0.076, 10, steel);
    for (const z of [98.07, 102.55, 106.98]) box(x - 2.91, 1.83, z, 0.2, 3.6, 0.2, gun);
    box(x - 2.91, 1.83, 105, 0.085, 3.55, 4, slate);
    box(x, 3.42, 97.6, 5.96, 0.6, 0.18, n % 2 ? red : gun);
    box(x, 2.88, 97.84, 5.58, 0.42, 0.09, slate);
    for (let i = 0; i < 4; i++) box(x, 2.68 + i * 0.11, 97.78, 5.55, 0.02, 0.02, steel);
    sign(x, 3.4, 97.49, 4.1, 0.53, Math.PI, 'PIT   /   0' + (n + 1), n % 2 ? '#c73b3a' : '#242c37', '#f5f6ef');
    box(x, 0.61, 106.4, 4.7, 1.21, 0.68, '#595d62');
    box(x, 1.24, 106.4, 4.8, 0.07, 0.8, cream);
    box(x, 2.68, 107.09, 4.8, 0.66, 0.05, '#597b92');
    for (const dx of [-1.6, 0, 1.6]) box(x + dx, 2.68, 107.05, 0.05, 0.68, 0.08, gun);
    if (n % 2) {
      for (let i = 0; i < 3; i++) tire(x - 2.05 + i * 0.73, 0.1, 99.25, 0.354, tyre, 3);
    } else {
      const xx = x + 1.78;
      box(xx, 0.59, 99.15, 1.08, 0.87, 0.61, red);
      box(xx, 1.062, 99.15, 1.14, 0.097, 0.69, ink);
      for (let k = 0; k < 4; k++) box(xx, 0.34 + k * 0.18, 98.84, 0.85, 0.042, 0.032, steel);
      for (const dx of [-0.4, 0.4]) box(xx + dx, 0.16, 99.15, 0.095, 0.16, 0.52, ink);
    }
    ao(x, 102.8, 5.1, 7.3, 0.7);
  }
  for (const z of [98.07, 102.55, 106.98]) box(103.92, 1.83, z, 0.2, 3.6, 0.2, gun);
  for (let i = 0; i < 7; i++) cone(52 + i * 9.1, 96.94);
  // Paddock with tents, tyre stacks, barrels, transporter and drop ramp.
  function tent(x, z, color) {
    for (let i = 0; i < 8; i++) solid(x, 2.8 + 0.125 * i, z, 5.1 - 0.58 * i, 0.125, 5.1 - 0.58 * i);
    for (const a of [-2.4, 2.4]) for (const b of [-2.4, 2.4]) box(x + a, 1.34, z + b, 0.069, 2.68, 0.069, steel);
    for (const a of [-2.46, 2.46]) {
      box(x + a, 2.6, z, 0.11, 0.37, 5.05, color);
      box(x, 2.6, z + a, 5.05, 0.37, 0.11, color);
    }
    add(new T.CylinderGeometry(0.13, 1, 1, 4, 1, false, Math.PI / 4), color, x, 3.24, z, 3.65, 1, 3.65);
    ao(x, z, 4.4, 4.4, 0.62);
    box(x + 1.5, 0.82, z, 0.7, 0.08, 2.3, cream);
    for (const h of [-0.78, 0.78]) box(x + 1.5, 0.4, z + h, 0.53, 0.8, 0.065, steel);
    for (let i = 0; i < 3; i++) tire(x - 1.6, 0, z - 1 + i * 0.7, 0.338, tyre, i + 1);
  }
  tent(113, 102, blue);
  tent(119, 102, white);
  tent(133, 102, red);
  box(142, 1.83, 102, 3, 2.65, 7.3, white);
  box(142, 0.59, 102, 3.08, 0.22, 7.48, slate);
  box(142, 1.74, 98.32, 2.68, 2.19, 0.1, '#32383a');
  box(142, 3.23, 102, 3.12, 0.16, 7.49, '#bfc4c1');
  for (let i = 0; i < 16; i++) solid(142, 0.056 + i * 0.0336, 95.55 + i * 0.185, 2.68, 0.105, 0.19);
  add(boxG, steel, 142, 0.31, 96.94, 2.68, 0.1, 3, 0, -0.18);
  for (const d of [-1.5, 1.5]) {
    box(142 + d, 1.9, 102, 0.05, 0.32, 7.33, red);
    for (const z of [101.75, 102.7]) {
      add(cylG, tyre, 142 + d, 0.435, z, 0.435, 0.28, 0.435, 0, 0, Math.PI / 2);
      add(cylG, steel, 142 + d, 0.435, z, 0.25, 0.3, 0.25, 0, 0, Math.PI / 2);
    }
  }
  ao(142, 102, 2.7, 6.8, 0.74);
  for (const x of [124, 125, 126.5, 127.5])
    for (let i = 0; i < 2; i++) {
      const z = 100 + i;
      tube(x, 0.47, z, 0.34, 0.92, x < 126 ? blue : red);
      for (let j = 0; j < 3; j++) tube(x, 0.11 + j * 0.37, z, 0.35, 0.038, steel);
      ao(x, z, 0.63, 0.63);
    }
  for (let i = 0; i < 7; i++) tire(123.4 + i * 0.72, 0, 104.7, 0.348, tyre, 3);
  // Floodlight masts, square reflectors and perimeter guard rails.
  for (const [x, z, a] of [
    [4, 15, 0.55],
    [4, 84, -0.63],
    [54, 4, 1.1],
    [107, 4, 2],
    [162, 8, 2.4],
    [168, 62, 3.4],
    [151, 88, 3.8],
    [36, 92, -0.9],
    [116, 108, -1.62],
    [103, 14, 2.3],
  ]) {
    tube(x, 0.41, z, 0.39, 0.82, '#a5a096');
    tube(x, 5.9, z, 0.12, 11.8, steel);
    tube(x, 3, z, 0.154, 5.6, steel);
    ao(x, z, 1.3, 1.3);
    box(x, 11.6, z, 0.19, 0.15, 3.55, gun, a);
    for (let i = -1; i <= 1; i++) {
      const xx = x - i * sin(a) * 1.13,
        zz = z + i * cos(a) * 1.13;
      box(xx, 11.87, zz, 0.42, 0.63, 1.04, gun, a);
      box(xx + 0.23 * cos(a), 11.87, zz + 0.23 * sin(a), 0.04, 0.55, 0.98, '#fffae5', a);
    }
  }
  for (const [x, z, u, v] of [
    [-2, 0, 169, 0],
    [-2, 0, -2, 111],
    [171, 0, 171, 89],
    [-2, 112, 171, 112],
    [171, 101, 171, 112],
  ]) {
    const gap = Math.ceil(Math.hypot(u - x, v - z) / 4.3);
    for (let i = 0; i <= gap; i++) tube(x + ((u - x) * i) / gap, 1, z + ((v - z) * i) / gap, 0.049, 2.03, gun);
    for (const h of [0.3, 1, 1.88]) rod(x, h, z, u, h, v, 0.035, steel);
  }
  // Toe boards at the start of each pit and small equipment on the canopy tables.
  for (let i = 0; i < 8; i++) {
    const x = 59 + i * 6;
    for (let n = 0; n < 5; n++) {
      box(x - 1 + n * 0.48, 1.464, 106.34, 0.32, 0.383, 0.27, [red, blue, cream, ink, red][n]);
      tube(x - 1 + n * 0.48, 1.68, 106.34, 0.061, 0.079, gun);
    }
    box(x - 2.67, 0.63, 98, 0.19, 1.25, 0.25, red);
    box(x - 2.67, 1.14, 97.867, 0.13, 0.09, 0.028, white);
    if (i % 2 === 0) {
      box(x - 0.8, 0.17, 99.43, 0.38, 0.16, 1.05, red);
      tube(x - 0.8, 0.31, 99.68, 0.125, 0.23, gun);
      rod(x - 0.8, 0.23, 98.97, x - 0.8, 1.06, 98.53, 0.031, gun);
      for (const a of [-0.23, 0.23])
        for (const b of [-0.37, 0.37])
          add(cylG, tyre, x - 0.8 + a, 0.19, 99.43 + b, 0.096, 0.078, 0.096, 0, 0, Math.PI / 2);
    }
  }
  for (const x of [113, 119, 133]) {
    for (let i = 0; i < 4; i++) {
      tube(x + 1.5, 1.046, 101.24 + i * 0.23, 0.078, 0.34, i % 2 ? red : blue);
      tube(x + 1.5, 1.24, 101.24 + i * 0.23, 0.048, 0.045, white);
    }
    box(x + 1.5, 0.964, 102.61, 0.44, 0.22, 0.59, gun);
    box(x + 1.27, 0.962, 102.61, 0.032, 0.18, 0.52, orange);
    for (const z of [99.66, 104.34]) {
      rod(x - 2.38, 1.96, z, x - 0.83, 2.7, z, 0.029, steel);
      rod(x + 2.38, 1.96, z, x + 0.83, 2.7, z, 0.029, steel);
    }
  }
  for (const x of [140.64, 143.36]) {
    box(x, 1.78, 98.233, 0.064, 2.27, 0.063, steel);
    box(x, 0.73, 98.16, 0.19, 0.12, 0.064, red);
  }
  for (let i = 0; i < 10; i++) box(142, 0.1 + i * 0.05, 95.73 + i * 0.274, 2.6, 0.019, 0.036, gun);
  seed = 792823;
  // Autumn fringe: varied canopy clusters, dark trunks, gravel margins.
  const leaves = [
    '#8c9951',
    '#6a9d57',
    '#d0b845',
    '#95b561',
    '#cd8029',
    '#90b051',
    '#678f4b',
    '#bd6e34',
    '#a9b355',
    '#88a84b',
    '#92a649',
  ];
  function tree(x, z, h, far = false) {
    const k = h * 0.34,
      tone = pick(leaves);
    add(pipeG, '#645143', x, h * 0.26, z, h * 0.027, h * 0.58, h * 0.027);
    solid(x, h * 0.26, z, h * 0.05, h * 0.58, h * 0.05);
    if (!far) ao(x, z, k * 1.6, k * 1.67, 0.66);
    foliage(x, h * 0.64, z, k * 2.65, h * 0.88, tone);
    // Only the woody centre is solid; gaps in the foliage are flyable.
    solid(x, h * 0.55, z, k * 0.95, h * 0.53, k * 0.95);
    for (let n = 0; n < (far ? 1 : 5); n++) {
      const a = n * 1.257 + x,
        t = n !== 3 ? tone : pick(leaves);
      foliage(
        x + cos(a) * k * 0.86,
        h * r(0.41, 0.89),
        z + sin(a) * k * 0.86,
        k * r(1.34, 2.04),
        h * r(0.34, 0.7),
        t,
        false,
        far || n >= 2
      );
    }
  }
  for (let n = 0; n < 170; n++) {
    tree(r(-12, 178), r(-12, -2.5), r(2.4, 8.5));
    if (n % 2) tree(r(-13, 179), r(115.8, 124), r(2.3, 8.1));
  }
  for (let n = 0; n < 95; n++) {
    tree(r(-13, -5), r(-5, 114), r(3.2, 9));
    const z = r(-7, 115);
    if (z < 86 || z > 104) tree(r(175, 186), z, r(2.4, 8.1));
  }
  for (let i = 0; i < 1540; i++) {
    const a = r(0, TAU),
      s = r(0.8, 1.33);
    const x = 83 + 131 * cos(a) * s,
      z = 51 + 110 * sin(a) * s;
    if (x < -5 || x > 176 || z < -5 || z > 119) tree(x, z, r(3.5, 14.4), true);
  }
  for (let n = 0; n < 145; n++) {
    const f = rnd(),
      p = on(f, r(-15.9, -13.9));
    if ((f > 0.23 && f < 0.45) || (f > 0.71 && f < 0.91)) {
      foliage(p.x, 0.18, p.z, r(0.57, 2.1), r(0.42, 1.04), pick(leaves));
    }
  }
  // Grass and blown leaves just beyond the camber, never crossing the race line.
  for (let i = 0; i < 4900; i++) {
    const p = on(rnd(), pick([-1, 1]) * r(13.45, 17.4));
    if (p.z > 88 || (p.x > 58 && p.x < 102 && p.z < 16)) continue;
    const h = r(0.08, 0.27);
    foliage(p.x, h * 0.38, p.z, r(0.35, 0.79), h, pick(['#bec187', '#b5b879', '#c6b16b']), true);
  }
  const changeFoliage = finish();
  // Fractal ridgelines beyond the circuit. Back surfaces are never seen from the arena.
  const gx = new T.PlaneGeometry(1350, 1250, 92, 87);
  gx.rotateX(-Math.PI / 2);
  const gp = gx.attributes.position,
    colors = [],
    pc = new T.Color();
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i),
      z = gp.getZ(i),
      dis = Math.hypot(x * 0.93, z * 1.13),
      mix = T.MathUtils.smoothstep(dis, 332, 537);
    const v = (34 + sin(x * 0.037) * 8 + cos(z * 0.026) * 11 + cos((x + z) * 0.072) * 6 + r(-3, 3)) * mix;
    gp.setY(i, v - 1.6);
    pc.set(pick(['#697a55', '#64764c', '#566544', '#6f7250'])).lerp(
      col.set('#6c8290'),
      T.MathUtils.smoothstep(dis, 245, 518)
    );
    colors.push(pc.r, pc.g, pc.b);
  }
  gx.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  gx.computeVertexNormals();
  const ridge = new T.Mesh(gx, new T.MeshLambertMaterial({ vertexColors: true }));
  ridge.position.set(83, 0, 50);
  group.add(ridge);
  // Multi-scale noise and short scratches prevent flat swatches at pilot height.
  for (const [width, alpha] of [
    [86, 0.046],
    [281, 0.045],
    [974, 0.063],
  ]) {
    const g = canvas(width, Math.round((width * H) / W)),
      p = g.createImageData(g.canvas.width, g.canvas.height);
    for (let i = 0; i < p.data.length; i += 4) {
      const n = rnd() * 255;
      p.data[i] = p.data[i + 1] = p.data[i + 2] = n;
      p.data[i + 3] = 255;
    }
    g.putImageData(p, 0, 0);
    c.globalAlpha = alpha;
    c.drawImage(g.canvas, cx, cz, W, H);
    c.globalAlpha = 1;
  }
  const raw = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
  let state = 731;
  for (let i = 0; i < raw.data.length; i += 4) {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    let m = (state >> 24) * 0.103;
    raw.data[i] += m;
    raw.data[i + 1] += m;
    raw.data[i + 2] += m;
  }
  c.putImageData(raw, 0, 0);
  // Aggregate detail is on a different repeat period from the rubber and repaired cracks.
  const grit = canvas(256, 256),
    grain = grit.createImageData(256, 256);
  for (let i = 0; i < grain.data.length; i += 4) {
    const n = Math.floor(79 + rnd() * 104 + (rnd() > 0.98 ? 48 : 0));
    grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = n;
    grain.data[i + 3] = 255;
  }
  grit.putImageData(grain, 0, 0);
  const bump = new T.CanvasTexture(grit.canvas);
  bump.wrapS = bump.wrapT = T.RepeatWrapping;
  bump.repeat.set(W / 1.74, H / 1.74);
  const asphalt = new T.MeshStandardMaterial({ map: tex(c), roughness: 0.94 });
  asphalt.bumpScale = 0.011;
  const apron = new T.Mesh(new T.PlaneGeometry(W, H, 40, 28), asphalt);
  apron.rotation.x = -Math.PI * 0.5;
  apron.position.set(cx + W / 2, 0, cz + H / 2);
  apron.receiveShadow = true;
  group.add(apron);
  // The terrain is level across the entire compound, including the dirt beyond it.
  // OFS already supplies the unbounded flat plane at y=0.
  // The central 200×140 m cutout prevents overlap on narrow FPV depth buffers.
  const dirt = new T.MeshStandardMaterial({ color: '#858356', roughness: 1 });
  for (const [x, z, u, v] of [
    [-627, -609, 793, cz],
    [-627, cz + H, 793, 711],
    [-627, cz, cx, cz + H],
    [cx + W, cz, 793, cz + H],
  ]) {
    const ground = new T.Mesh(new T.PlaneGeometry(u - x, v - z, 14, 14), dirt);
    ground.rotation.x = -Math.PI * 0.5;
    ground.position.set((x + u) / 2, 0, (z + v) / 2);
    ground.receiveShadow = true;
    group.add(ground);
  }
  for (const [geo, list] of buckets) {
    // A single bounds sphere for the entire lot would send every tree trunk
    // and every garage to each FPV lens pass, even from the far hairpin.
    const cells = new Map();
    for (const pair of list) {
      const m = pair[0].elements;
      const key = low && list.length > 70 ? Math.floor((m[12] + 8) / 58) + 32 * Math.floor((m[14] + 8) / 58) : 0;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(pair);
    }
    for (const batch of cells.values()) {
      const inst = new T.InstancedMesh(geo, material, batch.length);
      for (let i = 0; i < batch.length; i++) {
        inst.setMatrixAt(i, batch[i][0]);
        inst.setColorAt(i, batch[i][1]);
      }
      inst.castShadow = !low || geo === boxG;
      inst.receiveShadow = !low;
      inst.computeBoundingSphere();
      group.add(inst);
    }
  }
  return (level) => {
    changeFoliage(level);
    const detail = level === 'low' ? null : bump;
    if (asphalt.bumpMap !== detail) {
      asphalt.bumpMap = detail;
      asphalt.needsUpdate = true;
    }
  };
}
