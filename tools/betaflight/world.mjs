// OFS builds one deterministic BVH from the glTF for both collisions and RF.
// 18k individual [[objects]] would instead be scanned on every physics tick.
// This is an invisible physics mesh. Rendering keeps the original assets.
import { mkdir, mkdtemp, writeFile, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const MAX_TRIANGLES = 400000; // ofs-config/src/mesh.rs, across all meshes
const finite = n => Number.isFinite(n) && Math.abs(n) <= 5000;
function check(ok) {
  if (!ok) throw new RangeError('Betaflight: некорректная геометрия карты');
}
function validate({ spawn, groundOffset, grid, boxes }) {
  check(Array.isArray(spawn) && spawn.length === 4 && spawn.every(finite));
  check(finite(groundOffset) && groundOffset >= 0);
  check(Array.isArray(boxes));
  if (grid !== null) {
    const { n, size, heights } = grid;
    check(Number.isInteger(n) && n >= 2 && n <= 448 && finite(size) && size >= 1);
    check(Array.isArray(heights) && heights.length === n * n && heights.every(finite));
  }
  if (boxes.length * 12 + (grid ? 2 * (grid.n - 1) ** 2 : 0) > MAX_TRIANGLES) {
    throw new RangeError('Betaflight: карта превышает лимит OFS в 400 000 треугольников');
  }
  for (const b of boxes) {
    check(Array.isArray(b) && b.length === 7 && b.every(finite) && Math.min(b[3], b[4], b[5]) >= .0005);
  }
}

// Estimated one-surface loss (dB), NOT measured materials. A ray crossing a
// building normally passes through two surfaces. Thin race fabric stays light.
const losses = { terrain: 25, structure: 9, medium: 3, light: .35 };
function material([, , , hx, hy, hz]) {
  const short = Math.min(hx, hz), long = Math.max(hx, hz);
  if (hy >= 1 && (short >= 1.5 || (short >= .08 && long >= 3))) return 'structure';
  return short >= .35 && hy >= .25 ? 'medium' : 'light';
}

// Box vertex bits 0/1/2 choose +x/+y/+z. Face winding is outward.
const faces = [
  0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5,
  0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3,
  0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6,
];

function geometry({ spawn: [ox, ground, oz], groundOffset, grid, boxes }) {
  const floor = ground - groundOffset;
  const groups = [];
  if (grid) {
    const { n, size, heights } = grid;
    const pos = new Float32Array(heights.length * 3);
    const indices = new Uint32Array(6 * (n - 1) ** 2);
    const step = size / (n - 1);
    let i = 0;
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
      const t = j * n + k;
      pos.set([k * step - size / 2 - ox, heights[t] - floor, j * step - size / 2 - oz], t * 3);
      if (j + 1 < n && k + 1 < n) {
        indices.set([t, t + n, t + 1, t + n, t + n + 1, t + 1], i);
        i += 6;
      }
    }
    groups.push({ name: 'terrain', pos, indices });
  }
  for (const [name, group] of Object.entries(Object.groupBy(boxes, material))) {
    const pos = new Float32Array(group.length * 24);
    const indices = new Uint32Array(group.length * faces.length);
    group.forEach(([x, y, z, hx, hy, hz, yaw], i) => {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (let j = 0; j < 8; j++) {
        const a = j & 1 ? hx : -hx;
        const b = j & 4 ? hz : -hz;
        pos.set([x - ox + c * a + s * b, y - floor + (j & 2 ? hy : -hy), z - oz - s * a + c * b], i * 24 + j * 3);
      }
      for (let j = 0; j < faces.length; j++) indices[i * faces.length + j] = i * 8 + faces[j];
    });
    groups.push({ name, pos, indices });
  }
  return groups;
}

// Minimal glTF 2.0 binary, indexed triangles in metres, native little-endian
// Float32/Uint32 arrays on Apple Silicon and x86. No file or URL references.
function glb(groups) {
  const primitives = [], bufferViews = [], accessors = [], materials = [], chunks = [];
  let length = 0;
  function add(bytes, target, info) {
    const i = accessors.length;
    chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.byteLength, target });
    length += bytes.byteLength;
    accessors.push({ bufferView: i, ...info });
    return i;
  }
  for (const { name, pos, indices } of groups) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i++) {
      const a = i % 3;
      min[a] = Math.min(min[a], pos[i]);
      max[a] = Math.max(max[a], pos[i]);
    }
    primitives.push({
      attributes: { POSITION: add(pos, 34962, { componentType: 5126, count: pos.length / 3, type: 'VEC3', min, max }) },
      indices: add(indices, 34963, { componentType: 5125, count: indices.length, type: 'SCALAR' }),
      material: materials.length,
    });
    materials.push({ name });
  }
  const doc = JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: 'col_quadro', mesh: 0 }], meshes: [{ primitives }],
    materials, buffers: [{ byteLength: length }], bufferViews, accessors,
  });
  const json = Buffer.from(doc.padEnd(Math.ceil(doc.length / 4) * 4));
  const header = Buffer.alloc(20), bin = Buffer.alloc(8);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + json.length + length, 8);
  header.writeUInt32LE(json.length, 12);
  header.write('JSON', 16);
  bin.writeUInt32LE(length, 0);
  bin.write('BIN\0', 4);
  return Buffer.concat([header, json, bin, ...chunks]);
}

export async function prepareWorld({ dir, data }) {
  validate(data);
  const groups = geometry(data);
  // Receiver and transmitter stay at the pad, even as the drone moves.
  // OFS maps +X to East, -Z to North and +Y to Up. With our pad-relative
  // vertices, clockwise heading=pad yaw undoes the rotation used by makeFrame.
  let toml = `schema_version = 1
name = "QUADRO"
[pilot]
position_ned_m = [0.0, 0.0, ${-data.groundOffset - 1.7}]
facing_deg = 0.0
[receiver]
noise_floor_dbm = -93.0
diversity = true
[[receiver.antennas]]
name = "omni"
kind = "omni"
gain_dbi = 2.0
polarization = "rhcp"
[[receiver.antennas]]
name = "patch"
kind = "patch"
gain_dbi = 8.0
polarization = "rhcp"
beamwidth_deg = 60.0
aim_el_deg = 10.0
`;
  if (groups.length) {
    toml += `[[meshes]]
name = "quadro"
file = "quadro.glb"
heading_deg = ${data.spawn[3]}
`;
    for (const { name } of groups) {
      toml += `[[materials]]
name = "${name}"
rf_loss_db = ${losses[name]}
`;
    }
  }

  // dir comes from the launcher. Renderer data never selects a path.
  // Stage under a private directory and replace files without following
  // pre-existing output symlinks. Session loads are serialized by the host.
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const tmp = await mkdtemp(join(dir, '.world-'));
  const world = resolve(dir, 'quadro.toml');
  try {
    if (groups.length) {
      await writeFile(join(tmp, 'quadro.glb'), glb(groups));
      await rename(join(tmp, 'quadro.glb'), resolve(dir, 'quadro.glb'));
    }
    await writeFile(join(tmp, 'quadro.toml'), toml);
    await rename(join(tmp, 'quadro.toml'), world);
    return world;
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
