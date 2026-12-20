// OFS already models penetration, ground bounce and stochastic fading. Add
// only one nearby specular facade ray. All lengths are in Three world metres.
const RANGE = 12, CELL = 16;
const NONE = Object.freeze({ fadeDb: 0, echo: 0 });
const cell = x => Math.floor(x / CELL);
const point = p => Number.isFinite(p?.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

// Index the outward strip next to each finite face. Slice long diagonal
// walls so their bounding boxes don't occupy a whole neighbourhood.
function indexFace(grid, box, nx, nz, depth, half) {
  if (half < 3) return;
  const x = box.x + depth * nx, z = box.z + depth * nz;
  const face = { x, z, nx, nz, half, y: box.y, hy: box.hy };
  // The drone can be just past the end while its reflection still hits.
  const reach = half + RANGE;
  const count = Math.ceil(2 * reach / CELL);
  const step = reach / count;
  const rx = Math.abs(nx) * RANGE / 2 + Math.abs(nz) * step;
  const rz = Math.abs(nz) * RANGE / 2 + Math.abs(nx) * step;
  for (let i = 0; i < count; i++) {
    const along = (2 * i + 1) * step - reach;
    const cx = x + nx * RANGE / 2 - nz * along;
    const cz = z + nz * RANGE / 2 + nx * along;
    for (let a = cell(cx - rx); a <= cell(cx + rx); a++) {
      for (let b = cell(cz - rz); b <= cell(cz + rz); b++) {
        const key = a + ',' + b;
        const bucket = grid.get(key);
        if (!bucket) grid.set(key, [face]);
        else if (bucket.at(-1) !== face) bucket.push(face);
      }
    }
  }
}

export class FacadeEcho {
  constructor(colliders = []) {
    this.grid = new Map();
    for (const box of colliders ?? []) {
      if (!point(box) || !(box.hy >= 1.5 && box.hx > 0 && box.hz > 0)) continue;
      // Same coordinate bounds as the world sent to OFS.
      if (Math.max(Math.abs(box.x), Math.abs(box.z), box.hx, box.hy, box.hz) > 5000) continue;
      const yaw = box.yaw ?? 0;
      if (!Number.isFinite(yaw) || Math.max(box.hx, box.hz) < 3) continue;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (const sign of [-1, 1]) {
        indexFace(this.grid, box, sign * c, -sign * s, box.hx, box.hz);
        indexFace(this.grid, box, sign * s, sign * c, box.hz, box.hx);
      }
    }
  }

  reset(spawn) {
    const pilot = { x: spawn?.x, y: (spawn?.ground ?? 0) + 1.7, z: spawn?.z };
    this.pilot = point(pilot) ? pilot : null;
  }

  sample(pos, freqMhz) {
    const pilot = this.pilot;
    if (!pilot || !point(pos) || !Number.isFinite(freqMhz) || freqMhz <= 0) return NONE;
    const faces = this.grid.get(cell(pos.x) + ',' + cell(pos.z));
    if (!faces) return NONE;
    const dx = pilot.x - pos.x, dy = pilot.y - pos.y, dz = pilot.z - pos.z;
    const direct = Math.hypot(dx, dy, dz);
    if (direct < .01) return NONE;
    let echo = 0, extra = 0;
    for (const f of faces) {
      const x = pos.x - f.x, z = pos.z - f.z;
      const a = x * f.nx + z * f.nz;
      if (a <= 0 || a >= RANGE) continue;
      const b = (pilot.x - f.x) * f.nx + (pilot.z - f.z) * f.nz;
      if (b <= 0) continue;
      // Intersect the line from the mirrored drone to the pilot with
      // the wall. Only a hit inside the actual width and height counts.
      const t = a / (a + b);
      const u = (z + t * dz) * f.nx - (x + t * dx) * f.nz;
      const edge = Math.min(f.half - Math.abs(u), f.hy - Math.abs(pos.y + t * dy - f.y));
      if (edge <= 0) continue;
      const reflected = Math.sqrt(direct * direct + 4 * a * b);
      const near = 1 - t * reflected / RANGE;
      if (near <= 0) continue;
      // Estimated envelope, tapered over the last metre at each edge.
      // Take the strongest ray once even where collision strips overlap.
      const weight = near * Math.min(1, edge) * direct / reflected;
      if (weight > echo) {
        echo = weight;
        extra = 4 * a * b / (reflected + direct);
      }
    }
    if (!echo) return NONE;
    // Phase inversion on reflection. PAL ghost strength follows the
    // envelope even at constructive phases. A 0.29 amplitude caps the
    // additional loss below 3 dB and constructive gain is ignored.
    const phase = 2 * Math.PI * extra * freqMhz / 299.792458;
    const r = .29 * echo;
    const fadeDb = Math.max(0, -10 * Math.log10(1 + r * r - 2 * r * Math.cos(phase)));
    return { fadeDb, echo };
  }
}
