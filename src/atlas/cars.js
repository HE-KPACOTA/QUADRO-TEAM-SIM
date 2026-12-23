import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function makeCar(sedan = false, quality = 'high') {
  const low = quality === 'low';
  const PI = Math.PI,
    TAU = 2 * PI,
    S = [-1, 1],
    V = (...a) => new T.Vector3(...a);
  const group = new T.Group(),
    shell = new T.Group();
  group.add(shell);
  group.name = sedan ? 'Медь · седан' : 'Графит · купе';
  const M = (color, roughness = 0.6, metalness = 0.1, props = {}) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide, ...props });
  const paint = new T.MeshPhysicalMaterial({
      color: sedan ? 0x802633 : 0x202935,
      roughness: 0.295,
      metalness: 0.53,
      side: T.DoubleSide,
      clearcoat: low ? 0 : 0.65,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.55,
    }),
    trim = M(0x15181f, 0.5, 0.18),
    deep = M(0x080c10, 0.82, 0.05),
    rubber = M(0x191a1f, 0.88, 0.01);
  const silver = M(0xdce3ea, 0.215, 0.82),
    alloy = M(0x8c949e, 0.4, 0.7),
    dark = M(0x414852, 0.42, 0.55);
  const red = M(0xb90a1b, 0.285, 0.28),
    gold = M(0xf5c158, 0.32, 0.5),
    orange = M(0xff8410, 0.29, 0.26, { emissive: 0xfd6d09, emissiveIntensity: 0.3 });
  const tail = M(0xc20a1d, 0.2, 0.26, { emissive: 0xff1622, emissiveIntensity: 0.19 }),
    lamp = M(0xffedae, 0.135, 0.18, { emissive: 0xffe6bc, emissiveIntensity: sedan ? 0.48 : 1.75 });
  const glass = M(0x33557c, 0.082, 0.39, { transparent: true, opacity: 0.55, depthWrite: false }),
    mirror = M(0x88afce, 0.17, 0.73);
  const bars = M(sedan ? 0x9951c4 : 0x596574, 0.29, 0.41),
    helmet = M(sedan ? 0xf9fafa : 0xef1823, 0.22, 0.25),
    visor = M(0x15233b, 0.105, 0.63);
  // Material classes share vertex-coloured geometry, including the fine
  // imperfections and wheel spokes. Keep paint, glass and lamps separate.
  const satin = M(0xffffff, 0.49, 0.24, { vertexColors: true });
  const darkMetal = M(0xffffff, 0.29, 0.69, { vertexColors: true });
  const matte = M(0xffffff, 0.87, 0.04, { vertexColors: true });
  const pools = new Map([
    [trim, satin],
    [red, satin],
    [bars, satin],
    [helmet, satin],
    [deep, matte],
    [rubber, matte],
    [alloy, darkMetal],
    [silver, darkMetal],
    [dark, darkMetal],
    [gold, darkMetal],
    [mirror, darkMetal],
    [visor, darkMetal],
  ]);
  const batches = new Map();
  function add(g, m, at, rot, d = shell) {
    if (at) g.translate(...at);
    const pool = pools.get(m);
    if (pool) {
      const rgb = new Float32Array(g.attributes.position.count * 3);
      for (let j = 0; j < rgb.length; j += 3) m.color.toArray(rgb, j);
      g.setAttribute('color', new T.BufferAttribute(rgb, 3));
      m = pool;
    }
    if (rot) g.applyMatrix4(rot);
    if (!batches.has(d)) batches.set(d, new Map());
    const b = batches.get(d);
    if (!b.has(m)) b.set(m, []);
    if (!g.index) {
      let n = g.attributes.position.count;
      g.setIndex(Array.from({ length: n }, (_, i) => i));
    }
    if (!g.attributes.uv)
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(2 * g.attributes.position.count), 2));
    b.get(m).push(g);
  }
  function box(m, x, y, z, a, b, c, rot = [0, 0, 0], d = shell) {
    const radius = Math.min(0.024, 0.27 * Math.min(a, b, c));
    const g =
      radius > (low ? 0.016 : 0.005) ? new RoundedBoxGeometry(a, b, c, 1, radius) : new T.BoxGeometry(a, b, c);
    g.rotateX(rot[0]);
    g.rotateY(rot[1]);
    g.rotateZ(rot[2]);
    add(g, m, [x, y, z], null, d);
  }
  function oval(m, x, y, z, a, b, c, d = shell) {
    const g = new T.SphereGeometry(1, low ? 10 : 18, low ? 8 : 12);
    g.scale(a, b, c);
    add(g, m, [x, y, z], null, d);
  }
  function rod(m, p, q, r, d = shell, n = 8) {
    const v = V(...q).sub(V(...p)),
      l = v.length();
    if (l < 1e-5) return;
    const g = new T.CylinderGeometry(r, r, l, n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), v.normalize()));
    add(
      g,
      m,
      p.map((v, i) => (v + q[i]) / 2),
      null,
      d
    );
  }
  function line(m, path, r, d = shell) {
    for (let i = 1; i < path.length; i++) rod(m, path[i - 1], path[i], r, d);
  }
  function loft(m, rows, d = shell) {
    const cols = rows[0].length,
      ids = [];
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < cols - 1; j++) {
        const n = i * cols + j;
        ids.push(n, n + cols, n + 1, n + 1, n + cols, n + cols + 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3));
    g.setIndex(ids);
    g.computeVertexNormals();
    add(g, m, null, null, d);
  }
  function ring(m, pos, r, t, rot = [0, 0, 0], d = shell, n = 32) {
    let g = new T.TorusGeometry(r, t, low ? 4 : 6, low ? Math.round(n * 0.6) : n);
    g.rotateX(rot[0]);
    g.rotateY(rot[1]);
    g.rotateZ(rot[2]);
    add(g, m, pos, null, d);
  }
  const L = sedan ? 2.3 : 2.25,
    F = L - 0.095,
    B = sedan ? 1.335 : 1.295,
    R = 0.388;
  const w = (x) =>
    (sedan ? 0.877 : 0.883) - (sedan ? 0.042 : 0.108) * Math.max(0, (Math.abs(x) - 1.64) / (F - 1.64)) ** 1.6;
  const belt = (x) =>
    sedan
      ? 0.816 - 0.01 * x - 0.035 * Math.max(0, Math.abs(x) - 1.85)
      : 0.791 - 0.031 * x - 0.12 * Math.max(0, x - 1.64);
  const sw = (x, y) =>
    w(x) - Math.max(0, y - 0.525) * 0.113 - Math.max(0, 0.35 - y) * 0.15 - 0.19 * Math.max(0, y - 0.712) ** 1.4;
  const bodyLine = (x, y, z, offset = 0.003) => [x, y, z * (sw(x, y) + offset)];
  const stations = [];
  function segment(a, b, n, fn = (x) => 0.139) {
    for (let i = 0; i <= n; i++) {
      const x = a + ((b - a) * i) / n;
      stations.push([x, fn(x)]);
    }
  }
  segment(-F, -B - R, 11);
  for (const s of S) {
    for (let i = 0; i <= 28; i++) {
      const ang = (PI * i) / 28;
      stations.push([s * B - R * Math.cos(ang), 0.315 + R * Math.sin(ang)]);
    }
    if (s < 0) segment(-B + R, B - R, 36);
    else segment(B + R, F, 11);
  }
  for (const z of S) {
    loft(
      paint,
      stations.map(([x, h]) => [0, 0.12, 0.44, 0.72, 0.95, 1].map((f) => bodyLine(x, h + (belt(x) - h) * f, z, 0)))
    );
    loft(
      deep,
      stations.map(([x, h]) => [bodyLine(x, h, z, 0), [x, h, z * 0.545]])
    );
    for (const s of S) {
      const arch = [];
      for (let n = -1; n <= 29; n++) {
        const a = (PI * Math.max(0, Math.min(28, n))) / 28;
        arch.push(
          [
            [R, 0.026],
            [R + 0.012, 0.033],
            [R + 0.028, 0.025],
            [R + 0.055, 0],
          ].map(([r, o]) => {
            const x = B * s - r * Math.cos(a),
              y = n < 0 || n > 28 ? 0.151 : 0.315 + r * Math.sin(a);
            return bodyLine(x, y, z, o);
          })
        );
      }
      loft(paint, arch);
      line(
        trim,
        arch.map((a) => a[0]),
        0.008
      );
    }
    box(paint, 0, 0.165, z * 0.846, 2 * (B - R) - 0.029, 0.11, 0.12);
    box(trim, 0, 0.107, z * 0.87, 2 * (B - R) - 0.019, 0.03, 0.105);
    const y = sedan ? 0.69 : 0.437;
    const glint = Array.from({ length: 69 }, (_, i) => {
      const a = -F + (2 * F * i) / 68;
      return bodyLine(a, belt(a) - 0.003, z, 0.001);
    });
    line(paint, glint, 0.012);
    const innerLip = Array.from({ length: 24 }, (_, i) => {
      const a = -0.797 + (1.594 * i) / 23;
      return bodyLine(a, 0.204, z, 0.004);
    });
    line(dark, innerLip, 0.009);
    const seam = (a, b, h, mat, r) =>
      line(
        mat,
        Array.from({ length: 23 }, (_, i) => {
          let x = a + ((b - a) * i) / 22;
          return bodyLine(x, h(x), z, 0.002);
        }),
        r
      );
    if (sedan) {
      seam(-F, F, (x) => belt(x) - 0.05, gold, 0.009);
      seam(-F, F, (x) => belt(x) - 0.064, gold, 0.0035);
      seam(-0.868, 0.868, (x) => 0.358, trim, 0.014);
    } else {
      seam(-0.88, 0.88, (x) => y - 0.014 * x, dark, 0.018);
      seam(-0.88, 0.88, (x) => y - 0.014 * x, silver, 0.003);
    }
    for (const x of sedan ? [-1.055, -0.15, 0.975] : [-0.51, 0.895]) {
      const l = x < -0.7 ? 0.61 : x > 0.9 ? 0.56 : 0.4;
      line(
        deep,
        [
          [x, belt(x)],
          [x, l],
          [Math.max(-0.84, Math.min(0.84, x)), 0.335],
          [Math.max(-0.78, Math.min(0.78, x - 0.028)), 0.188],
        ].map(([a, b]) => bodyLine(a, b, z, 0.004)),
        0.0067
      );
    }
    for (const x of sedan ? [-0.859, 0.02] : [-0.32]) {
      const hh = belt(x) - (sedan ? 0.025 : 0.079);
      box(deep, x, hh, z * (sw(x, hh) + 0.005), 0.17, 0.052, 0.025);
      box(silver, x, hh + 0.01, z * (sw(x, hh) + 0.018), 0.146, 0.025, 0.02);
      rod(alloy, [x + 0.052, hh - 0.059, z * 0.86], [x + 0.052, hh - 0.059, z * 0.9], 0.012);
    }
    const mx = sedan ? 0.907 : 0.752;
    rod(trim, [mx, belt(mx) + 0.055, z * 0.82], [mx - 0.05, belt(mx) + 0.094, z * 0.97], 0.025);
    oval(sedan ? silver : paint, mx - 0.057, belt(mx) + 0.108, z * 1.003, 0.064, 0.057, 0.106);
    oval(mirror, mx - 0.101, belt(mx) + 0.108, z * 1.008, 0.022, 0.042, 0.087);
  }
  box(deep, 0, 0.31, 0, 2 * F, 0.36, 1.08);
  box(trim, 0.045, 0.18, 0, 1.78, 0.084, 1.61);
  for (const s of S) box(trim, s * (F - 0.186), 0.218, 0, 0.37, 0.14, 1.55);
  const cabin = sedan
    ? [
        [-1.535, 0],
        [-1.045, 0.452],
        [-0.972, 0.496],
        [-0.895, 0.514],
        [-0.638, 0.54],
        [-0.171, 0.55],
        [-0.106, 0.55],
        [0.028, 0.55],
        [0.307, 0.541],
        [0.383, 0.519],
        [0.43, 0.485],
        [0.51, 0.425],
        [1.054, 0],
      ]
    : [
        [-1.899, 0],
        [-1.468, 0.16],
        [-1.11, 0.283],
        [-0.757, 0.404],
        [-0.65, 0.432],
        [-0.538, 0.467],
        [-0.465, 0.48],
        [-0.37, 0.491],
        [-0.108, 0.51],
        [0.072, 0.508],
        [0.183, 0.482],
        [0.256, 0.449],
        [0.962, 0],
      ];
  const windA = 11,
    windB = sedan ? 2 : 4,
    k = sedan ? 0.29 : 0.38;
  const edge = (x, h = 0) => sw(x, belt(x)) - k * h;
  const cab = (x, h, z) => [x, belt(x) + h, z * edge(x, h)];
  function section(x, h = 0) {
    return [-1, -0.927, -0.77, 0, 0.77, 0.927, 1].map((z) => {
      let p = cab(x, h, z);
      p[1] += (1 - Math.abs(z) ** 5) * (0.037 + (sedan ? 0.009 : 0.017) * h);
      return p;
    });
  }
  for (const s of S) {
    const end = s < 0 ? cabin[0][0] : cabin.at(-1)[0];
    const part = Array.from({ length: 20 }, (_, i) => end + ((s * F - end) * i) / 19);
    loft(
      paint,
      part.map((x) => section(x))
    );
    for (const z of S) {
      line(
        deep,
        part.map((x) => [x, belt(x) + 0.028, z * (edge(x) * 0.783)]),
        0.0045
      );
      line(
        paint,
        part.map((x) => [x, belt(x) + 0.027, z * (edge(x) * 0.746)]),
        0.01
      );
    }
  }
  const strips = cabin.map(([x, h]) => section(x, h));
  loft(glass, strips.slice(0, windB + 1));
  loft(paint, strips.slice(windB, windA + 1));
  loft(glass, strips.slice(windA));
  for (const idx of [0, windB, windA, cabin.length - 1]) {
    line(trim, strips[idx], 0.018);
    if (sedan)
      line(
        silver,
        strips[idx].map(([x, y, z]) => [x, y + 0.011, z]),
        0.009
      );
  }
  for (const z of S) {
    const hline = (j, f = 1) => {
      const [x, h] = cabin[j];
      return cab(x, f * h, z);
    };
    const span = (a, b, off = 0) =>
      cabin.slice(a, b + 1).map(([x, h]) => {
        let p = cab(x, h, z);
        p[2] += z * off;
        return p;
      });

    const cols = cabin.map(([x, h]) => [cab(x, 0, z), cab(x, h, z)]);
    loft(paint, cols.slice(0, sedan ? 3 : 2));
    loft(glass, cols.slice(sedan ? 2 : 1, 6));
    loft(trim, cols.slice(5, 7));
    line(paint, span(0, 12), sedan ? 0.032 : 0.03);
    line(trim, span(1, 12, 0.022), 0.019);
    if (sedan) line(silver, span(0, 12, 0.037), 0.013);
    for (const p of [sedan ? 2 : 1, 5, 6]) {
      rod(p === 6 ? trim : paint, hline(p, 0), hline(p, 1), p === 6 ? 0.026 : 0.034);
      if (sedan)
        rod(
          silver,
          ...[0, 1].map((f) => {
            let a = hline(p, f);
            a[2] += 0.032 * z;
            return a;
          }),
          0.014
        );
    }
    line(
      sedan ? silver : trim,
      cabin.map(([x]) => cab(x, 0, z)),
      0.014
    );
    line(paint, span(11, 12), 0.04);
    line(trim, span(11, 12, 0.022), 0.021);
    const m = cabin[12][0],
      y = belt(m) + 0.054;
    line(
      trim,
      [
        [m - 0.02, y, 0.6 * z],
        [m - 0.072, y + 0.026, z * 0.315],
        [m - 0.08, y + 0.03, z * 0.08],
      ],
      0.008
    );
  }

  // Facial panels, blade, intake grille and lamps
  for (const s of S) {
    const x = F * s,
      q = w(F);
    const face = section(x);
    loft(paint, [
      face,
      ...[0.68, 0.54, 0.4, 0.35, 0.21, 0.14]
        .filter((h) => h < belt(x))
        .map((h) => face.map(([x, y, z]) => [x, h, (z * sw(x, h)) / sw(x, belt(x))])),
    ]);
    const v = sedan ? 0.355 : 0.341;
    line(paint, face, 0.012);
    for (const z of S) {
      const wl = sw(x, belt(x));
      rod(paint, [x, 0.37, z * (q - 0.006)], [x, belt(x), z * wl], 0.016);
      if (!sedan) {
        const points = [0.3, 0.16, 0.08, 0.04, 0].map((u, i) => [
          s * (F - u),
          0.373,
          z * (sw(F - u, 0.373) + 0.004),
        ]);
        line(paint, points, 0.025);
      }
    }
    box(paint, x + s * 0.005, 0.26, 0, 0.142, 0.25, q * 2 - 0.034);
    box(trim, x + s * 0.028, 0.114, 0, 0.13, 0.057, q * 2 - 0.016);
    box(sedan ? silver : paint, x + s * 0.012, v, 0, 0.165, 0.096, q * 2 + 0.022);
    box(trim, x + s * 0.057, v - 0.018, 0, 0.078, 0.044, q * 2 + 0.027);
    for (const z of S) {
      const p = [s * (F - 0.204), 0.26, z * (q - 0.046)];
      box(paint, ...p, 0.417, 0.235, 0.106, [0, s * z * (sedan ? 0.058 : 0.159), 0]);
      box(sedan ? silver : paint, p[0] + s * 0.035, 0.35, z * (q - 0.01), 0.43, 0.101, 0.092, [
        0,
        s * z * (sedan ? 0.058 : 0.159),
        0,
      ]);
      box(trim, p[0] + s * 0.028, 0.332, z * (q + 0.025), 0.442, 0.034, 0.048, [
        0,
        s * z * (sedan ? 0.058 : 0.159),
        0,
      ]);
    }
  }
  if (sedan) {
    box(silver, F + 0.012, 0.611, 0, 0.078, 0.299, 0.958);
    box(deep, F + 0.037, 0.612, 0, 0.052, 0.273, 0.915);
    for (let i = 0; i < 6; i++) box(alloy, F + 0.07, 0.504 + i * 0.042, 0, 0.02, 0.01, 0.915);
    for (let i = -6; i <= 6; i++) box(trim, F + 0.056, 0.612, i * 0.068, 0.023, 0.266, 0.008);
    box(silver, F + 0.076, 0.617, 0, 0.012, 0.082, 0.052);
    for (const z of S) {
      box(silver, F + 0.016, 0.611, z * 0.634, 0.065, 0.285, 0.34);
      box(lamp, F + 0.05, 0.612, z * 0.634, 0.018, 0.247, 0.305);
      for (let i = 0; i < 10; i++) box(alloy, F + 0.061, 0.612, z * (0.495 + i * 0.0295), 0.004, 0.243, 0.003);
      box(trim, F + 0.016, 0.606, z * 0.812, 0.08, 0.28, 0.064);
      box(orange, F + 0.058, 0.605, z * 0.81, 0.017, 0.247, 0.061);
      loft(
        orange,
        [0.486, 0.527, 0.61, 0.734].map((y) => [0.001, 0.045, 0.089].map((off) => bodyLine(F - off, y, z, 0.005)))
      );
      box(orange, F - 0.304, 0.624, z * (sw(F - 0.304, 0.624) + 0.002), 0.121, 0.036, 0.014);
    }
    box(deep, F + 0.086, 0.22, 0, 0.023, 0.119, 0.829);
  } else {
    // Raised lamp pods with a fairing that lies flush at the rear
    for (const s of S) {
      const z = s * 0.571,
        x = 1.838;
      box(deep, x - 0.061, 0.707, z, 0.394, 0.033, 0.377, [0, 0, -0.076]);
      box(trim, x, 0.772, z, 0.28, 0.16, 0.34, [0, 0, 0.294]);
      box(paint, x, 0.859, z, 0.39, 0.042, 0.376, [0, 0, 0.376]);
      box(trim, x + 0.153, 0.801, z, 0.091, 0.229, 0.35);
      box(alloy, x + 0.199, 0.8, z, 0.021, 0.186, 0.305);
      box(lamp, x + 0.215, 0.8, z, 0.021, 0.155, 0.278);
      for (let i = 0; i < 8; i++) box(silver, x + 0.226, 0.8, z - 0.121 + i * 0.034, 0.003, 0.151, 0.002);
      box(deep, F + 0.009, 0.482, z, 0.036, 0.099, 0.339);
      box(orange, F + 0.028, 0.483, z, 0.025, 0.073, 0.309);
      loft(
        orange,
        [0.468, 0.531].map((y) => [0.002, 0.073, 0.117, 0.157].map((off) => bodyLine(F - off, y, s, 0.004)))
      );
      box(trim, F + 0.086, 0.215, z, 0.026, 0.13, 0.235);
      for (let i = 0; i < 4; i++) box(dark, F + 0.1, 0.162 + i * 0.029, z, 0.003, 0.009, 0.221);
    }
    box(trim, F + 0.02, 0.47, 0, 0.045, 0.099, 0.659);
    box(alloy, F + 0.026, 0.489, 0, 0.052, 0.022, 0.648);
    box(trim, F + 0.097, 0.123, 0, 0.085, 0.044, 1.52);
    for (let n = -5; n <= 5; n++) rod(alloy, [F + 0.115, 0.129, n * 0.135], [F + 0.143, 0.129, n * 0.135], 0.007);
    for (const z of S) {
      const v = 0.765 * z;
      line(
        dark,
        [
          [F + 0.085, 0.12, v],
          [F - 0.022, 0.106, v],
          [F - 0.425, 0.118, z * 0.891],
        ],
        0.023
      );
      line(
        trim,
        [
          [F - 0.425, 0.12, z * 0.891],
          [F - 0.381, 0.282, z * 0.89],
        ],
        0.016
      );
    }
    box(deep, F + 0.091, 0.214, 0, 0.022, 0.159, 0.776);
    for (let j = 0; j < 6; j++) box(dark, F + 0.104, 0.15 + 0.024 * j, 0, 0.006, 0.008, 0.686);
    ring(silver, [F + 0.123, 0.192, 0.409], 0.045, 0.009, [0, PI / 2, 0]);
    rod(dark, [F + 0.075, 0.195, 0.409], [F + 0.124, 0.195, 0.409], 0.012);
  }
  for (const z of S) {
    if (sedan) {
      box(silver, -F - 0.012, 0.61, z * 0.524, 0.042, 0.25, 0.577);
      box(tail, -F - 0.036, 0.63, z * 0.524, 0.037, 0.179, 0.552);
      box(lamp, -F - 0.036, 0.521, z * 0.524, 0.037, 0.048, 0.552);
      for (let i = 0; i < 19; i++) box(red, -F - 0.056, 0.623, z * (0.265 + i * 0.029), 0.006, 0.17, 0.004);
      for (let i = 0; i < 3; i++) box(red, -F - 0.058, 0.562 + i * 0.054, z * 0.524, 0.006, 0.006, 0.549);
    } else {
      box(trim, -F - 0.008, 0.627, z * 0.489, 0.045, 0.21, 0.576);
      box(red, -F - 0.028, 0.626, z * 0.489, 0.044, 0.155, 0.541);
      for (let i = 0; i < 2; i++) {
        const w = z * (0.349 + i * 0.178);
        rod(tail, [-F - 0.036, 0.63, w], [-F - 0.059, 0.63, w], 0.074, shell, 24);
        ring(red, [-F - 0.06, 0.63, w], 0.05, 0.006, [0, PI / 2, 0], shell, 20);
      }
      box(orange, -F - 0.056, 0.637, z * 0.695, 0.016, 0.078, 0.098);
      loft(
        tail,
        [0.56, 0.634, 0.703].map((y) =>
          [0.001, 0.032, 0.066, 0.102, 0.136].map((off) => bodyLine(-F + off, y, z, 0.004))
        )
      );
      box(paint, -2.018, 0.91, z * 0.545, 0.154, 0.16, 0.088, [0, 0, 0.2]);
    }
  }
  if (!sedan) {
    const sections = [];
    for (let i = -10; i <= 10; i++) {
      const t = i / 10,
        x = -2.068 + 0.122 * t * t,
        y = 1.006 - 0.034 * t * t,
        z = t * 0.784;
      sections.push([
        [x - 0.09, y + 0.027, z],
        [x + 0.105, y + 0.003, z],
        [x + 0.101, y - 0.034, z],
        [x - 0.081, y - 0.034, z],
        [x - 0.09, y + 0.027, z],
      ]);
    }
    loft(paint, sections);
    box(tail, -2.156, 1.008, 0, 0.02, 0.026, 0.43);
  }
  const ty = sedan ? 0.617 : 0.273;
  box(trim, -F - (sedan ? 0.024 : 0.071), ty, 0, 0.035, 0.15, 0.389);
  box(deep, -F - (sedan ? 0.044 : 0.09), ty, 0, 0.02, 0.116, 0.344);
  for (const z of S) box(alloy, -F - (sedan ? 0.06 : 0.102), ty + 0.036, z * 0.128, 0.005, 0.009, 0.01);
  rod(alloy, [-F + 0.327, 0.145, 0.565], [-F - 0.125, 0.145, 0.565], 0.077, shell, 24);
  rod(deep, [-F - 0.126, 0.145, 0.565], [-F - 0.128, 0.145, 0.565], 0.065, shell, 24);
  ring(silver, [-F - 0.128, 0.145, 0.565], 0.07, 0.006, [0, PI / 2, 0]);
  line(
    red,
    [
      [-F + 0.002, 0.151, 0.273],
      [-F - 0.129, 0.052, 0.273],
      [-F - 0.171, 0.063, 0.273],
      [-F - 0.179, 0.094, 0.273],
      [-F - 0.162, 0.125, 0.273],
      [-F + 0.01, 0.192, 0.273],
    ],
    0.016
  );
  // Fine chips in the paint of the lower sill and lip
  let seed = sedan ? 3529 : 1977;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (const z of S) {
    for (let j = 0; j < 72; j++) {
      const x = rand() * 1.578 - 0.789,
        y = 0.205 + rand() ** 3 * 0.215,
        d = 0.008 + rand() ** 3 * 0.061;
      const a = bodyLine(x, y, z, 0.008),
        b = bodyLine(x + d, y + 0.16 * d, z, 0.008);
      rod(j % 3 ? alloy : deep, a, b, rand() * 0.00205 + 0.0004, shell, 4);
    }
    for (const s of S)
      for (let j = 0; j < 16; j++) {
        const x = s * (F - 0.274 + 0.229 * rand()),
          y = 0.173 + 0.128 * rand();
        const f = (u) => [u, y, z * (w(F) + 0.012 + (F - 0.204 - Math.abs(u)) * (sedan ? 0.058 : 0.159))];
        rod(alloy, f(x), f(x + s * (0.009 + 0.066 * rand())), 0.001 + rand() * 0.002, shell, 4);
      }
  }

  // Cage, bucket seats, controls and driver
  box(deep, -0.05, 0.421, 0, 2.38, 0.12, 1.401);
  box(trim, 0.814, 0.696, 0, 0.373, 0.192, 1.54);
  box(trim, 0.113, 0.52, 0, 1.253, 0.187, 0.219);
  box(trim, -0.942, 0.753, 0, 0.492, 0.159, 1.639);
  for (const s of S) {
    box(trim, 0, 0.632, s * 0.782, 2.616, 0.342, 0.107);
    box(deep, -0.124, 0.546, 0.376 * s, 0.471, 0.205, 0.425);
    box(trim, -0.334, 0.789, 0.376 * s, 0.126, 0.52, 0.436, [0, 0, 0.188]);
    box(deep, -0.375, 1.037, 0.376 * s, 0.132, 0.215, 0.303, [0, 0, 0.111]);
    for (const k of S) {
      box(trim, -0.223, 0.856, 0.376 * s + k * 0.182, 0.179, 0.33, 0.06, [0, 0, 0.176]);
      rod(gold, [-0.276, 0.994, 0.376 * s + k * 0.118], [-0.177, 0.59, 0.376 * s + k * 0.094], 0.013);
    }
    const barHeight = sedan ? 1.286 : 1.218;
    line(
      bars,
      [
        [-0.633, 0.391, s * 0.662],
        [-0.671, barHeight - 0.06, s * 0.602],
        [-0.625, barHeight, s * 0.568],
        [0.211, barHeight, s * 0.567],
        [0.88, 0.75, 0.683 * s],
        [0.907, 0.366, s * 0.702],
      ],
      0.024
    );
    rod(bars, [-0.643, barHeight - 0.06, 0.579 * s], [-1.28, 0.717, 0.592 * s], 0.023);
    rod(bars, [-0.644, barHeight - 0.043, 0.574 * s], [-1.269, 0.707, -0.58 * s], 0.024);
  }
  rod(bars, [-0.624, sedan ? 1.28 : 1.22, -0.589], [-0.624, sedan ? 1.28 : 1.22, 0.589], 0.026);
  oval(trim, -0.097, 0.795, 0.376, 0.178, 0.255, 0.216);
  for (const s of S) {
    line(
      trim,
      [
        [-0.091, 0.909, 0.376 + s * 0.166],
        [0.065, 0.81, 0.376 + s * 0.232],
        [0.309, 0.896, 0.376 + s * 0.148],
      ],
      0.058
    );
    rod(gold, [-0.013, 0.938, 0.376 + s * 0.138], [0.046, 0.661, 0.376 + s * 0.089], 0.018);
    oval(deep, 0.308, 0.894, 0.376 + s * 0.147, 0.062, 0.047, 0.045);
  }
  oval(helmet, -0.02, 1.083, 0.376, 0.144, 0.146, 0.131);
  // The face shield follows the shell, ending in two dark pivots.
  const contour = (y, x0, r, b, span = 1.64) =>
    Array.from({ length: 23 }, (_, j) => {
      let a = (j / 11 - 1) * span;
      return [x0 + r * Math.cos(a), y + 0.009 * Math.cos(a), 0.376 + b * Math.sin(a)];
    });
  const upper = contour(1.121, -0.015, 0.15, 0.134),
    lower = contour(1.048, -0.019, 0.163, 0.134);
  loft(visor, [upper, contour(1.082, -0.016, 0.163, 0.137), lower]);
  line(deep, upper, 0.005);
  line(deep, lower, 0.005);
  line(helmet, contour(1.132, -0.016, 0.157, 0.13), 0.008);
  loft(helmet, [
    lower,
    contour(1.012, -0.015, 0.174, 0.133),
    contour(0.991, -0.012, 0.17, 0.126),
    contour(0.961, -0.015, 0.142, 0.094),
  ]);
  line(trim, contour(0.964, -0.015, 0.145, 0.096), 0.007);
  line(deep, contour(1.013, -0.012, 0.175, 0.132, 0.48), 0.007);
  for (const s of S) {
    rod(trim, [-0.018, 1.09, 0.376 + 0.114 * s], [-0.018, 1.09, 0.376 + 0.141 * s], 0.022);
    rod(silver, [-0.018, 1.09, 0.376 + 0.141 * s], [-0.018, 1.09, 0.376 + 0.143 * s], 0.011);
    oval(trim, 0.054, 0.815, 0.376 + s * 0.222, 0.059, 0.06, 0.062);
    oval(trim, -0.093, 0.912, 0.376 + s * 0.159, 0.065, 0.067, 0.067);
    rod(gold, [0.215, 0.869, 0.376 + s * 0.176], [0.225, 0.873, 0.376 + s * 0.173], 0.06);
    line(
      gold,
      [
        [-0.128, 0.942, 0.376 + s * 0.148],
        [-0.009, 0.949, 0.376 + s * 0.125],
        [0.062, 0.853, 0.376 + s * 0.091],
        [0.089, 0.719, 0.376 + s * 0.062],
      ],
      0.013
    );
  }
  rod(deep, [-0.005, 1.135, 0.5], [-0.005, 1.148, 0.494], 0.008);
  rod(trim, [0.342, 0.863, 0.376], [0.701, 0.708, 0.376], 0.04);
  const steering = new T.Group();
  steering.position.set(0.344, 0.86, 0.376);
  steering.rotation.z = -0.348;
  shell.add(steering);
  const hub = new T.Group();
  steering.add(hub);
  ring(deep, [0, 0, 0], 0.158, 0.017, [0, PI / 2, 0], hub);
  for (const z of S) rod(alloy, [0, 0, 0], [0, 0.018, z * 0.15], 0.015, hub);
  rod(alloy, [0, 0, 0], [0, -0.146, 0], 0.015, hub);
  rod(trim, [-0.035, 0, 0], [0.03, 0, 0], 0.047, hub, 12);
  box(red, -0.014, 0.158, 0, 0.016, 0.032, 0.02, [0, 0, 0], hub);
  line(
    alloy,
    [
      [0.181, 0.571, 0.093],
      [0.209, 0.722, 0.093],
      [0.183, 0.877, 0.093],
    ],
    0.014
  );
  oval(deep, 0.181, 0.865, 0.093, 0.027, 0.049, 0.028);
  rod(trim, [0.087, 0.58, 0], [0.035, 0.737, 0], 0.009);
  oval(silver, 0.035, 0.74, 0, 0.029, 0.03, 0.029);
  box(trim, 0.531, 1.135, 0, 0.05, 0.067, 0.201);
  rod(trim, [0.528, 1.131, 0], [0.436, 1.226, 0], 0.008);

  // Cast aluminium wheels; spindle and calliper are attached to the upright
  const wheels = [];
  for (const s of S)
    for (const z of S) {
      const steerPivot = new T.Group();
      steerPivot.position.set(s * B, 0.33, 0.78 * z);
      group.add(steerPivot);
      const rotor = new T.Group();
      steerPivot.add(rotor);
      wheels.push({ s, z, steerPivot, rotor });
      const profile = [
        [0.236, -0.116],
        [0.276, -0.116],
        [0.304, -0.11],
        [0.321, -0.097],
        [0.33, -0.079],
        [0.33, 0.079],
        [0.321, 0.097],
        [0.304, 0.11],
        [0.276, 0.116],
        [0.236, 0.116],
      ];
      function lathe(m, points, n = 40) {
        const ps = points.map(([r, a]) => new T.Vector2(r, a));
        const g = new T.LatheGeometry(ps, low ? 24 : n);
        g.rotateX(PI / 2);
        add(g, m, null, null, rotor);
      }
      lathe(rubber, profile);
      lathe(
        silver,
        [
          [0.237, -0.113],
          [0.249, -0.109],
          [0.242, -0.101],
          [0.234, 0.09],
          [0.246, 0.112],
          [0.239, 0.121],
          [0.219, 0.12],
          [0.209, 0.09],
          [0.207, -0.093],
          [0.219, -0.113],
          [0.237, -0.113],
        ].map(([r, v]) => [r, z * v])
      );
      for (let i = -1; i <= 1; i++)
        lathe(deep, [
          [0.3304, 0.049 * i - 0.004],
          [0.3304, 0.049 * i + 0.004],
        ]);
      lathe(trim, [
        [0.284, 0.116 * z],
        [0.29, 0.116 * z],
      ]);
      lathe(dark, [
        [0.192, 0.042 * z],
        [0.052, 0.042 * z],
      ]);
      ring(trim, [0, 0, 0.097 * z], 0.263, 0.007, [0, 0, 0], rotor);
      for (let n = 0; n < 28; n++) {
        const a = (TAU * n) / 28;
        const x = 0.228 * Math.cos(a),
          y = 0.228 * Math.sin(a);
        rod(dark, [x, y, 0.109 * z], [x, y, 0.122 * z], 0.0035, rotor, 4);
      }
      rod(alloy, [0, 0, -0.045 * z], [0, 0, 0.05 * z], 0.069, rotor, 20);
      rod(dark, [0, 0, 0.079 * z], [0, 0, 0.099 * z], 0.035, rotor, 20);
      ring(silver, [0, 0, 0.093 * z], 0.048, 0.011, [0, 0, 0], rotor, 24);
      const n = sedan ? 5 : 7;
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n;
        const section = (r, w, h) =>
          [
            [-w, h - 0.014],
            [-w, h],
            [0, h + 0.006],
            [w, h],
            [w, h - 0.014],
            [-w, h - 0.014],
          ].map(([dd, depth]) => [
            r * Math.cos(a) - dd * Math.sin(a),
            r * Math.sin(a) + dd * Math.cos(a),
            depth * z,
          ]);
        loft(
          silver,
          [
            section(0.029, 0.024, 0.083),
            section(0.074, 0.029, 0.085),
            section(0.166, sedan ? 0.027 : 0.016, 0.069),
            section(0.22, 0.038, 0.071),
          ],
          rotor
        );
        const x = 0.044 * Math.cos(a + PI / n),
          y = 0.044 * Math.sin(a + PI / n);
        rod(dark, [x, y, 0.089 * z], [x, y, 0.104 * z], 0.008, rotor, 6);
      }
      for (let i = 0; i < 18; i++) {
        const x = 0.164 * Math.cos((i * TAU) / 18),
          y = 0.164 * Math.sin((i * TAU) / 18);
        rod(trim, [x, y, 0.042 * z], [x, y, 0.044 * z], 0.005, rotor, 5);
      }
      box(red, -0.145, 0, 0.043 * z, 0.058, 0.157, 0.041, [0, 0, 0], steerPivot);
      box(trim, -0.155, 0.002, 0.062 * z, 0.017, 0.127, 0.006, [0, 0, 0], steerPivot);
      rod(deep, [0, 0, -0.083 * z], [0, 0, -0.207 * z], 0.07, steerPivot);
    }
  for (const [obj, sets] of batches) {
    for (const [mat, data] of sets) {
      const merged = mergeGeometries(data, false);
      const mesh = new T.Mesh(merged, mat);
      mesh.castShadow = mat !== glass;
      mesh.receiveShadow = mat !== glass;
      obj.add(mesh);
      for (const g of data) g.dispose();
    }
  }
  // Diffuse contact underneath, including when a viewer has shadows disabled.
  const data = new Uint8Array(64 * 32 * 4);
  for (let i = 0; i < 64; i++)
    for (let j = 0; j < 32; j++) {
      const dx = Math.abs((i - 31.5) / 32),
        dz = Math.abs((j - 15.5) / 16);
      data[4 * (64 * j + i) + 3] = Math.round(131 * Math.max(0, 1 - Math.pow(dx, 5) - Math.pow(dz, 4)));
    }
  const ao = new T.DataTexture(data, 64, 32);
  ao.magFilter = T.LinearFilter;
  ao.needsUpdate = true;
  const shade = new T.Mesh(
    new T.PlaneGeometry(5.41, 2.4),
    new T.MeshBasicMaterial({
      map: ao,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  shade.rotation.x = -PI / 2;
  shade.position.y = 0.008;
  group.add(shade);
  function update(steer = 0, spin = 0, roll = 0, brake = 0, rear = spin) {
    for (const { s, z, steerPivot, rotor } of wheels) {
      steerPivot.rotation.y = s > 0 ? steer - z * 0.038 * steer * steer : 0;
      rotor.rotation.z = s > 0 ? -spin : -rear;
    }
    shell.position.y = -0.011;
    shell.rotation.x = roll;
    shell.rotation.z = -0.004 * brake;
    hub.rotation.x = -steer * 6.6;
    tail.emissiveIntensity = 0.19 + 1.6 * Number(brake);
  }
  return { group, update };
}
