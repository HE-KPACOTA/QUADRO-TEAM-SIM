import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Individual leaf clusters, with a bright outer edge, a dark core and
// transparent gaps. Drawn once per map. Corner views stay solid thanks to
// tilted cards and a crown that is also visible from above.
export function driftFoliage(group, quality) {
  let seed = 305197;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const reduced = quality === 'low';
  function card(grass = false) {
    const canvas = document.createElement('canvas');
    const size = grass ? 128 : reduced ? 256 : 512;
    canvas.width = canvas.height = size;
    const c = canvas.getContext('2d');
    c.scale(size / 512, size / 512);
    if (grass) {
      for (let i = 0; i < 160; i++) {
        const x = rand() * 420 + 46,
          light = 30 + rand() * 54;
        c.fillStyle = 'hsl(59,12%,' + light + '%)';
        c.beginPath();
        c.moveTo(x, 512);
        c.lineTo(x + rand() * 90 - 45, 37 + rand() * 367);
        c.lineTo(x + 10, 512);
        c.closePath();
        c.fill();
      }
    } else {
      const centres = [];
      for (let i = 0; i < 165; i++) {
        const a = i * 2.4;
        const r = Math.sqrt(i / 165) * (110 + 82 * rand() + 16 * Math.sin(7 * a));
        const x = 256 + r * Math.cos(a),
          y = 256 + r * Math.sin(a);
        centres.push([x, y, rand(), 0.44 + 0.65 * rand()]);
        c.strokeStyle = '#665444';
        c.lineWidth = 1.7;
        c.beginPath();
        c.moveTo(256, 357);
        c.quadraticCurveTo(256 + (x - 256) * 0.75, 314, x, y);
        c.stroke();
      }
      centres.sort((a, b) => a[2] - b[2]);
      for (const [x, y, d, s] of centres) {
        for (let i = 0; i < 175; i++) {
          const a = i * 2.4,
            r = s * Math.sqrt(rand()) * 47;
          const px = x + r * Math.cos(a),
            py = y + r * Math.sin(a);
          const light = 7 + 34 * d + (33 * (512 - py)) / 512 + rand() * 35 - (py - y) * 0.68;
          c.fillStyle = 'hsl(58,14%,' + light + '%)';
          c.beginPath();
          c.ellipse(px, py, 1.8 + rand() * 2.8, 3.1 + rand() * 3.1, a, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
    // Keep an RGB value in transparent texels to prevent dark mip fringes.
    const raw = c.getImageData(0, 0, size, size);
    for (let i = 0; i < raw.data.length; i += 4) {
      if (raw.data[i + 3] < 8) raw.data[i] = raw.data[i + 1] = raw.data[i + 2] = 146;
    }
    const tx = new T.DataTexture(new Uint8Array(raw.data.buffer), size, size);
    tx.flipY = true;
    tx.needsUpdate = tx.generateMipmaps = true;
    tx.magFilter = T.LinearFilter;
    tx.minFilter = T.LinearMipmapLinearFilter;
    tx.anisotropy = reduced ? 1 : 2;
    tx.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicMaterial({
      map: tx,
      alphaTest: grass ? 0.34 : 0.53,
      side: T.DoubleSide,
      toneMapped: false,
    });
    const cards = [];
    const cardCount = grass || reduced ? 2 : 3;
    for (let i = 0; i < cardCount; i++) {
      const quad = new T.PlaneGeometry(1, 1);
      quad.rotateX((grass ? 0.13 : 0.4) * (i % 2 ? 1 : -1));
      quad.rotateY((i * Math.PI) / cardCount);
      cards.push(quad);
    }
    if (!grass && !reduced) {
      const top = new T.PlaneGeometry(1, 0.95);
      top.rotateX(-0.96);
      top.translate(0, 0.145, 0);
      cards.push(top);
    }
    const geo = mergeGeometries(cards);
    cards.forEach((g) => g.dispose());
    return { geo, material, positions: [] };
  }
  const bough = card(),
    grass = card(true);
  function foliage(x, y, z, width, height, tint, blade = false, secondary = false) {
    const list = blade ? grass : bough;
    const rot = rand() * 6.28;
    if (reduced && secondary) return;
    list.positions.push({ x, y, z, width, height, tint, rot });
  }
  function finish() {
    const tmp = new T.Object3D(),
      tint = new T.Color(),
      layers = [];
    for (const list of [bough, grass]) {
      const cells = new Map();
      for (const p of list.positions) {
        const key = reduced && list === bough ? Math.floor((p.x + 8) / 58) + 32 * Math.floor((p.z + 8) / 58) : 0;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(p);
      }
      for (const batch of cells.values()) {
        const mesh = new T.InstancedMesh(list.geo, list.material, batch.length);
        batch.forEach(({ x, y, z, width, height, rot, tint: rgb }, i) => {
          tmp.position.set(x, y, z);
          tmp.scale.set(width, height, width);
          tmp.rotation.set(
            list === grass ? 0 : 0.3 * Math.cos(rot * 7),
            rot,
            list === grass ? 0 : 0.25 * Math.sin(rot * 6),
            'YXZ'
          );
          tmp.updateMatrix();
          mesh.setMatrixAt(i, tmp.matrix);
          mesh.setColorAt(i, tint.set(rgb));
        });
        mesh.castShadow = list === bough && !reduced;
        mesh.receiveShadow = false;
        mesh.computeBoundingSphere();
        group.add(mesh);
        layers.push({ mesh, herb: list === grass, total: mesh.count });
      }
    }

    return (level) => {
      for (const { mesh, herb, total } of layers) {
        mesh.castShadow = !herb && level === 'high';
        if (herb) mesh.count = level === 'low' ? 0 : level === 'medium' ? Math.ceil(total * 0.6) : total;
      }
    };
  }
  return { foliage, finish };
}
