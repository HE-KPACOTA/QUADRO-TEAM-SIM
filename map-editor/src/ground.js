import * as T from 'three';

export const SIZE = 384, RES = 193;
const HALF = SIZE / 2, LAST = RES - 1, STEP = SIZE / LAST, COUNT = RES * RES;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const mix = (a, b, t) => a + (b - a) * t;
const fade = t => t * t * (3 - 2 * t);
const ramp = (a, b, n) => fade(clamp((n - a) / (b - a), 0, 1));
const bound = h => clamp(h, -35, 80);
const round = h => Math.round(bound(h) * 1000) / 1000;

// Seeded, repeatable value noise. No image downloads or DOM dependencies.
function hash(x, z, seed) {
  let k = Math.imul(x, 0x7feb352d) ^ Math.imul(z, 0x846ca68b) ^ seed;
  k = Math.imul(k ^ (k >>> 16), 0x21f0aaad);
  k = Math.imul(k ^ (k >>> 15), 0x735a2d97);
  return ((k ^ (k >>> 15)) >>> 0) / 2147483648 - 1;
}
function noise(x, z, seed, mask = -1) {
  const i = Math.floor(x), j = Math.floor(z);
  const a = i & mask, b = (i + 1) & mask, c = j & mask, d = (j + 1) & mask;
  const f = fade(x - i);
  return mix(mix(hash(a, c, seed), hash(b, c, seed), f),
    mix(hash(a, d, seed), hash(b, d, seed), f), fade(z - j));
}

export function terrainData(preset = 'valley', seed = 1337) {
  const heights = new Array(COUNT).fill(0);
  if (preset === 'flat') return heights;
  const valley = preset !== 'hills';
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const x = i * STEP - HALF, z = j * STEP - HALF;
    const distance = valley
      ? Math.hypot(Math.max(0, Math.abs(x) - 70), Math.max(0, Math.abs(z) - 56))
      : Math.max(0, Math.hypot(x, z) - 10);
    if (!distance) continue;

    const a = noise((x + z * .33) / 59, (z - x * .33) / 59, seed);
    const b = noise(x / 27, z / 27, seed + 1);
    const c = noise(x / 12, z / 12, seed + 2);
    const d = noise(x / 5, z / 5, seed + 3);
    const roll = 9 + 8.6 * a + 3.8 * b + 1.65 * c + .7 * d;
    const edge = Math.max(Math.abs(x), Math.abs(z));
    const ridge = 1 - Math.abs(noise((x + 9 * c) / 30, (z + b * 14) / 34, seed + 5));
    const mountains = ramp(126, 187, edge + b * 11) * (valley ? 1 : .68);
    let height = (valley ? roll : roll * 1.65 - 2) * ramp(0, valley ? 47 : 40, distance);
    height += mountains * (14 + 31 * ridge * ridge + 8 * a + 4.7 * c + 2.4 * d);
    if (valley) {
      // The long shore runs diagonally across the view from the industrial site.
      const u = (x + 95) * .79 - (z + 78) * .613;
      const v = (z + 78) * .79 + (x + 95) * .613;
      const r = Math.hypot(u / 61, v / 36) + b * .13 + c * .075 + d * .033;
      const basin = -10 + 8 * r * r + .38 * d;
      height = mix(basin, height, ramp(1.05, 1.58, r)) * ramp(0, 13, distance);
    }
    heights[j * RES + i] = round(height);
  }
  return heights;
}

// Fine grass grain and wind ripples. Tiled detail is separate from the
// map-scale colour fields so zooming out never reveals a hard tile boundary.
function grain(water) {
  const n = 256, data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = (j * n + i) * 4;
    const speck = hash(i, j, 173);
    if (water) {
      const field = noise(i / 32, j / 16, 29, 7);
      const wave = noise(i / 8 + field, j / 2, 315, 31) + field * .4;
      data[k] = 128 + wave * 13 + speck * 3;
      data[k + 1] = 128 + wave * 56 + speck * 8;
      data[k + 2] = 248;
    } else {
      const light = 206 + noise(i / 32, j / 32, 357, 7) * 13
        + noise(i / 8, j / 8, 41, 31) * 17 + noise(i / 2, j / 2, 62, 127) * 14 + speck * 54;
      data[k] = clamp(light + 12 * speck, 0, 255);
      data[k + 1] = clamp(light, 0, 255);
      data[k + 2] = clamp(light - 8 * speck, 0, 255);
    }
    data[k + 3] = 255;
  }
  const tex = new T.DataTexture(data, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.repeat.setScalar(water ? 11 : 18);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function meadowColors() {
  const grass = new Float32Array(COUNT * 3);
  const cool = new T.Color(0x628f59), base = new T.Color(0x96b663);
  const warm = new T.Color(0xd1c777), color = new T.Color();
  for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
    const t = noise(i / 18, j / 17, 81) * .6 + noise(i / 7, j / 6, 25) * .38
      + noise(i / 3, j / 2, 124) * .2 + hash(i, j, 544) * .1;
    color.copy(base).lerp(t < 0 ? cool : warm, Math.min(1, Math.abs(t)));
    color.toArray(grass, (j * RES + i) * 3);
  }
  return grass;
}

function makeGrid(positions) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', positions);
  const indices = [];
  for (let p = HALF / STEP % 5; p < RES; p += 5) {
    for (let q = 0; q < LAST; q++) {
      const i = p * RES + q, j = q * RES + p;
      indices.push(i, i + 1, j, j + RES);
    }
  }
  geometry.setIndex(indices);
  const grid = new T.LineSegments(geometry, new T.LineBasicMaterial({
    color: 0xffffff, transparent: true, opacity: .31, depthWrite: false,
  }));
  grid.position.y = .045;
  grid.visible = false;
  grid.frustumCulled = false;
  grid.raycast = () => {};
  return grid;
}

const sand = new T.Color(0xe4cc9d), stone = new T.Color(0xaaa79c);
const shoal = new T.Color(0x67c9bd), deep = new T.Color(0x1e7298);
const tint = new T.Color(), lakeTint = new T.Color();

export class Ground {
  constructor(heights = terrainData(), waterLevel = -2) {
    this.group = new T.Group();
    this.grass = meadowColors();
    this.scratch = new Float32Array(COUNT);
    const geo = new T.PlaneGeometry(SIZE, SIZE, LAST, LAST);
    geo.rotateX(-Math.PI / 2);
    geo.setAttribute('color', new T.BufferAttribute(new Float32Array(COUNT * 3), 3));
    // Fixed conservative bounds remain valid for every permitted brush stroke.
    geo.boundingBox = new T.Box3(new T.Vector3(-HALF, -35, -HALF), new T.Vector3(HALF, 80, HALF));
    geo.boundingSphere = geo.boundingBox.getBoundingSphere(new T.Sphere());
    this.mesh = new T.Mesh(geo, new T.MeshStandardMaterial({
      vertexColors: true, map: grain(false), roughness: .96,
    }));
    this.mesh.receiveShadow = true;
    this.grid = makeGrid(geo.attributes.position);
    this.depthMap = new T.DataTexture(new Uint8Array(COUNT * 4), RES, RES);
    this.depthMap.colorSpace = T.SRGBColorSpace;
    this.depthMap.minFilter = this.depthMap.magFilter = T.LinearFilter;
    // Map vertices to texel centres, including at the four outside edges.
    this.depthMap.repeat.setScalar(LAST / RES);
    this.depthMap.offset.setScalar(.5 / RES);
    this.water = new T.Mesh(new T.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2),
      new T.MeshPhongMaterial({
        map: this.depthMap, normalMap: grain(true), normalScale: new T.Vector2(.45, .45),
        specular: 0x43637a, shininess: 25, polygonOffset: true, polygonOffsetUnits: 2,
      }));
    this.group.add(this.mesh, this.water, this.grid);
    this.reset(heights, waterLevel);
  }

  reset(heights, waterLevel = -2) {
    if (!heights || heights.length !== COUNT) throw new RangeError('Неверный размер карты высот');
    this.heights = heights;
    for (let i = 0; i < COUNT; i++) {
      const h = heights[i];
      if (!Number.isFinite(h) || h < -35 || h > 80) heights[i] = Number.isFinite(h) ? bound(h) : 0;
    }
    this.setWater(waterLevel);
  }

  setWater(level) {
    if (!Number.isFinite(level)) throw new TypeError('Нужен числовой уровень воды');
    this.waterLevel = level;
    this.water.position.y = level;
    this._refresh(0, 0, LAST, LAST);
  }

  // Exact triangle interpolation matches the two faces used by PlaneGeometry.
  getHeight(x, z) {
    const u = clamp((x + HALF) / STEP, 0, LAST), v = clamp((z + HALF) / STEP, 0, LAST);
    const i = Math.min(LAST - 1, Math.floor(u)), j = Math.min(LAST - 1, Math.floor(v));
    const a = u - i, b = v - j, k = j * RES + i, H = this.heights;
    if (a + b <= 1) return H[k] + a * (H[k + 1] - H[k]) + b * (H[k + RES] - H[k]);
    const q = k + RES + 1;
    return H[q] + (1 - a) * (H[q - 1] - H[q]) + (1 - b) * (H[q - RES] - H[q]);
  }

  getNormal(x, z, out = new T.Vector3()) {
    const u = clamp((x + HALF) / STEP, 0, LAST), v = clamp((z + HALF) / STEP, 0, LAST);
    const i = Math.min(LAST - 1, Math.floor(u)), j = Math.min(LAST - 1, Math.floor(v));
    const k = j * RES + i, H = this.heights;
    if (u - i + v - j <= 1) return out.set(H[k] - H[k + 1], STEP, H[k] - H[k + RES]).normalize();
    const q = k + RES + 1;
    return out.set(H[q - 1] - H[q], STEP, H[q - RES] - H[q]).normalize();
  }

  _refresh(x0, z0, x1, z1) {
    const H = this.heights, { position, normal, color } = this.mesh.geometry.attributes;
    const pixels = this.depthMap.image.data;
    const n = new T.Vector3();
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const k = j * RES + i, y = H[k];
      const dx = (H[i ? k - 1 : k] - H[i < LAST ? k + 1 : k]) / (i && i < LAST ? 2 : 1);
      const dz = (H[j ? k - RES : k] - H[j < LAST ? k + RES : k]) / (j && j < LAST ? 2 : 1);
      n.set(dx, STEP, dz).normalize();
      position.setY(k, y);
      normal.setXYZ(k, n.x, n.y, n.z);
      const depth = this.waterLevel - y, speck = hash(i, j, 150);
      const rock = Math.max(ramp(.048, .24, 1 - n.y + speck * .035), ramp(23, 45, y));
      const bank = ramp(-1.63, -.14, depth + speck * .21);
      tint.fromArray(this.grass, k * 3).lerp(sand, bank).lerp(stone, rock);
      tint.multiplyScalar(1 + rock * (.23 * speck + .12 * Math.sin(y * 1.3)));
      color.setXYZ(k, tint.r, tint.g, tint.b);
      const p = ((LAST - j) * RES + i) * 4;
      lakeTint.copy(shoal).lerp(deep, ramp(-.55, 6, depth)).convertLinearToSRGB();
      pixels[p] = lakeTint.r * 255;
      pixels[p + 1] = lakeTint.g * 255;
      pixels[p + 2] = lakeTint.b * 255;
      pixels[p + 3] = 255;
    }
    position.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
    this.depthMap.needsUpdate = true;
  }

  brush(mode, x, z, radius, strength, target = this.getHeight(x, z)) {
    if (![x, z, radius, strength, target].every(Number.isFinite) || radius <= 0 || strength <= 0) return false;
    const r = Math.max(STEP, radius), power = Math.min(1, strength);
    const i0 = Math.max(0, Math.ceil((x - r + HALF) / STEP));
    const j0 = Math.max(0, Math.ceil((z - r + HALF) / STEP));
    const i1 = Math.min(LAST, Math.floor((x + r + HALF) / STEP));
    const j1 = Math.min(LAST, Math.floor((z + r + HALF) / STEP));
    const H = this.heights, S = this.scratch;
    if (mode === 'smooth') S.set(H); // symmetric filtering independent of iteration order
    let changed = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = Math.hypot(i * STEP - HALF - x, j * STEP - HALF - z) / r;
      if (t >= 1) continue;
      const gain = (1 - fade(t)) * power;
      const k = j * RES + i, old = H[k];
      let next = old;
      if (mode === 'raise') next += gain;
      else if (mode === 'lower') next -= gain;
      else if (mode === 'level') next = mix(old, target, gain);
      else if (mode === 'smooth') {
        let sum = 0, count = 0;
        for (let b = Math.max(0, j - 1); b <= Math.min(j + 1, LAST); b++) {
          for (let a = Math.max(0, i - 1); a <= Math.min(i + 1, LAST); a++) {
            sum += S[b * RES + a];
            count++;
          }
        }
        next = mix(old, sum / count, gain);
      }
      if (next !== old && round(next) !== old) {
        H[k] = round(next);
        changed = true;
      }
    }
    if (changed) this._refresh(Math.max(0, i0 - 1), Math.max(0, j0 - 1),
      Math.min(LAST, i1 + 1), Math.min(LAST, j1 + 1));
    return changed;
  }
}
