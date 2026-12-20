import { Group, PCFSoftShadowMap } from 'three';
import { makePropDisc } from '../world/textures.js';
import { Ground } from '../../map-editor/src/ground.js';
import { blocked, lim } from '../../map-editor/src/model.js';
import { stock } from '../../map-editor/src/stock.js';
import { mapLighting, mapNode, placeNode, positionSun } from '../../map-editor/src/viewport.js';
import { parts } from '../../map-editor/src/race/parts.js';
import { prepareModels } from '../../map-editor/src/race/models.js';

const glbTypes = new Set(parts.map(part => part.type));

function rejectPad(code) {
  throw Object.assign(new Error(code), { code });
}

// Build from the validated map in memory. Leave the editor draft, scene and
// WebGL context untouched until all assets and the spawn point are ready.
export async function prepareMap(doc, cfg) {
  const terrain = new Ground(doc.heights, doc.water);
  const items = doc.list.filter(a => !a.hidden);
  const pad = items.find(a => a.type === 'pad');
  const { x, z, yaw } = pad;
  const surface = terrain.getHeight(x, z);
  const ground = surface + pad.y + .14 * pad.k;
  if (ground <= doc.water || ground < surface) rejectPad('submerged');
  if (Math.max(Math.abs(x), Math.abs(z)) > lim - 1) rejectPad('edge');

  if (items.some(a => glbTypes.has(a.type))) await prepareModels();
  const objects = new Group();
  const colliders = [];
  for (const a of items) {
    const node = mapNode(a, stock);
    colliders.push(...placeNode(node, a, terrain));
    objects.add(node);
  }
  const solids = colliders.filter(b => b.id !== pad.id);
  if ([.2, .55, .9, 1.25, 1.5].some(dy => blocked({ x, z, y: ground + dy }, solids, .22))) {
    rejectPad('blocked');
  }

  let sun;
  function applyQuality({ shadowSize, shadows }) {
    sun.castShadow = shadows;
    const shadow = sun.shadow;
    if (shadow.mapSize.x === shadowSize) return;
    shadow.map?.dispose();
    shadow.map = null;
    shadow.mapSize.set(shadowSize, shadowSize);
  }

  return {
    doc, terrain, colliders,
    spawn: { x, z, ground, yaw },
    textures: { propDisc: makePropDisc() },
    attach(scene, renderer) {
      scene.add(terrain.group, objects);
      sun = mapLighting(scene);
      positionSun(sun, doc.sun);
      renderer.shadowMap.type = PCFSoftShadowMap;
      applyQuality(cfg.graphics.presets[cfg.graphics.quality]);
    },
    applyQuality,
    update() {}, // The editor's terrain, water and props are static.
    outside(pos) {
      return Math.max(Math.abs(pos.x), Math.abs(pos.z)) >= lim || pos.y <= doc.water;
    },
  };
}
