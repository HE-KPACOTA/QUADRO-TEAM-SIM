// Project-only adapter. The editor can run without this file using makeAsset.
// Read Bando once, without touching the active scene or the game's config.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Bando } from '../../src/world/bando.js';
import { makeTextures } from '../../src/world/textures.js';
import { config } from '../../src/config.js';
import { catalog } from './assets.js';

const supported = new Set(['warehouse','frame','tank','pipe','mast','container','barrel','slab']);
const entries = new Map(catalog.map(d => [d.type, d]));
const near = (a, b) => Math.abs(a - b) < 1e-5;
const at = (mesh, x, z, dx = 0, dz = 0) =>
  Math.abs(mesh.position.x - x) <= dx + 1e-5 && Math.abs(mesh.position.z - z) <= dz + 1e-5;
function check(ok) {
  if (!ok) throw new Error('Геометрия промзоны отличается от ожидаемой.');
}
const box = (m, w, h, d) => {
  const p = m.geometry.parameters;
  return m.geometry.type === 'BoxGeometry' && near(p.width,w) && near(p.height,h) && near(p.depth,d);
};
const cylinder = (m, r, h) => {
  const p = m.geometry.parameters;
  return m.geometry.type === 'CylinderGeometry' && near(p.radiusTop,r) && near(p.radiusBottom,r) && near(p.height,h);
};

// Bando uses a single box for the whole tower. All other primitives used here
// must match a collider at their centre, including the horizontal pipe pair.
function colliderOf(mesh, colliders) {
  const p = mesh.position, g = mesh.geometry.parameters;
  const found = colliders.filter(b => near(b.x,p.x) && near(b.y,p.y) && near(b.z,p.z));
  check(found.length === 1);
  const b = found[0];
  const horizontal = near(mesh.rotation.z, Math.PI / 2);
  const dims = mesh.geometry.type === 'BoxGeometry'
    ? [g.width / 2, g.height / 2, g.depth / 2]
    : horizontal ? [g.height / 2, g.radiusTop, g.radiusTop] : [g.radiusTop, g.height / 2, g.radiusTop];
  check(near(b.hx,dims[0]) && near(b.hy,dims[1]) && near(b.hz,dims[2]) && near(b.yaw,mesh.rotation.y));
  return b;
}

function assemble(source, colliders, x, y, z, base, angle = 0, slab = false) {
  // Undo the placed pose, including the first shipping container's yaw.
  const inverse = new T.Matrix4().makeRotationY(-angle)
    .multiply(new T.Matrix4().makeTranslation(-x, -y, -z));
  // The original foundation goes 1.14 m below the plateau. Keep its 6 cm
  // exposed portion above the editor's ground pivot, including its collider.
  if (slab) inverse.premultiply(new T.Matrix4().makeScale(1, .06 / 1.2, 1));
  const parts = new Map();
  for (const mesh of source) {
    check(mesh.isMesh && mesh.material?.isMeshStandardMaterial && !mesh.children.length);
    mesh.updateMatrix();
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrix).applyMatrix4(inverse);
    if (!parts.has(mesh.material)) parts.set(mesh.material, []);
    parts.get(mesh.material).push(geometry);
  }
  const batches = [...parts.values()].map(items => mergeGeometries(items, false));
  const geometry = mergeGeometries(batches, true);
  check(geometry);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  check(near(geometry.boundingBox.min.y, 0));
  const boxes = colliders.map(b => {
    const pos = new T.Vector3(b.x, b.y, b.z).applyMatrix4(inverse);
    return { x:pos.x, y:pos.y, z:pos.z, hx:b.hx, hy:slab ? .03 : b.hy, hz:b.hz, yaw:b.yaw - angle };
  });
  return { geometry, boxes, materials:[...parts.keys()], base, tints:new Map() };
}

function extract() {
  const seed = 1337, textures = makeTextures(seed), colliders = [];
  const cfg = { ...config, world:{ ...config.world, seed } };
  const bando = new Bando(new T.Group(), cfg, textures, colliders);
  const mat = bando.mats, all = bando.group.children, y = cfg.world.plateauHeight;
  // Validate by shapes, coordinates, materials and counts, never child indices.
  check(all.length === 117 && colliders.length === 91 && Number.isFinite(y));
  check(mat.floor.map === textures.concreteFloor && mat.corrugated.map === textures.corrugated &&
    mat.rust.map === textures.rust && mat.roof.map === textures.metalRoof && mat.concrete.map === textures.concrete);
  const warehouse = all.filter(m => at(m,35,-55,21,12));
  const frame = all.filter(m => at(m,95,-75,10.5,7.5));
  const pipe = all.filter(m => at(m,34,-8,7,.81));
  const mast = all.filter(m => at(m,12,-70,1.1,1.1));
  const slab = all.filter(m => at(m,60,-40) && box(m,130,1.2,100) && m.material === mat.floor);
  const tank = all.filter(m => at(m,14,-12) && cylinder(m,3,9) && m.material === mat.rust);
  const containers = all.filter(m => m.material.map === textures.container && box(m,12.2,2.6,2.44));
  const container = containers.filter(m => at(m,78,-16) && near(m.position.y,y + 1.3));
  const barrels = all.filter(m => cylinder(m,.4,1.1) && m.material === mat.rust);
  const towerBox = colliders.filter(b => near(b.x,12) && near(b.z,-70) && near(b.y,y + 13) &&
    near(b.hx,1.25) && near(b.hy,13) && near(b.hz,1.25) && near(b.yaw,0));
  const count = (list,pred) => list.filter(pred).length;
  check(warehouse.length === 51 &&
    count(warehouse, m => m.material === mat.corrugated) === 18 &&
    count(warehouse, m => m.material === mat.roof && box(m,6,.25,24)) === 5 &&
    count(warehouse, m => m.material === mat.concrete && box(m,.45,10.9,.45)) === 8 &&
    count(warehouse, m => m.material === mat.rust && box(m,...Array(3).fill(m.geometry.parameters.width))) === 7);
  check(frame.length === 13 && count(frame,m => box(m,.55,9,.55)) === 9 &&
    count(frame,m => box(m,21,.4,15)) === 2 && count(frame,m => box(m,21,.9,.3)) === 2);
  check(pipe.length === 8 && count(pipe,m => cylinder(m,.35,20)) === 2 &&
    count(pipe,m => box(m,.22,3.5,.22)) === 4 && count(pipe,m => box(m,1.8,.22,.22)) === 2);
  check(mast.length === 26 && mast.includes(bando.beacon) && towerBox.length === 1 &&
    count(mast,m => box(m,.18,26,.18)) === 4 && count(mast,m => box(m,1.8,.15,1.8)) === 1);
  check(slab.length === 1 && near(slab[0].position.y,y-.54) && tank.length === 1 &&
    containers.length === 7 && container.length === 1 && near(container[0].rotation.y,.15) && barrels.length === 4);
  const boxes = shapes => shapes.map(m => colliderOf(m,colliders));
  const barrel = barrels[0].position;
  return {
    warehouse: assemble(warehouse,boxes(warehouse),35,y,-55,mat.corrugated),
    frame: assemble(frame,boxes(frame),95,y,-75,mat.concrete),
    tank: assemble(tank,boxes(tank),14,y,-12,mat.rust),
    pipe: assemble(pipe,boxes(pipe),34,y,-8,mat.rust),
    mast: assemble(mast,towerBox,12,y,-70,mat.rust),
    container: assemble(container,boxes(container),78,y,-16,container[0].material,.15),
    barrel: assemble([barrels[0]],boxes([barrels[0]]),barrel.x,y,barrel.z,mat.rust),
    slab: assemble(slab,boxes(slab),60,y-1.14,-40,mat.floor,0,true),
  };
}

let models;

export function stock(type, color) {
  if (!supported.has(type)) return null;
  if (models === undefined) {
    try {
      models = extract();
    } catch (error) {
      models = null;
      console.warn('Используются модели редактора.', error);
    }
  }
  if (!models) return null;
  const item = models[type], spec = entries.get(type);
  let materials = item.materials;
  const tint = typeof color === 'string' ? color.toLowerCase() : '';
  if (/^#[0-9a-f]{6}$/.test(tint) && (tint !== spec.color || type === 'container')) {
    if (!item.tints.has(tint)) {
      const painted = item.base.clone();
      painted.color.set(tint);
      if (type !== 'container') painted.color.lerp(new T.Color(0xffffff),.15);
      if (item.tints.size >= 96) {
        const first = item.tints.keys().next().value;
        item.tints.get(first).dispose();
        item.tints.delete(first);
      }
      item.tints.set(tint,painted);
    }
    materials = materials.map(mat => mat === item.base ? item.tints.get(tint) : mat);
  }
  const mesh = new T.Mesh(item.geometry, materials.length === 1 ? materials[0] : materials);
  mesh.castShadow = type !== 'slab';
  mesh.receiveShadow = true;
  const group = new T.Group();
  group.name = spec.label;
  group.userData.boxes = item.boxes.map(b => ({ ...b }));
  group.add(mesh);
  return group;
}
