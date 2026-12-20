import { InstancedMesh } from 'three';
import { prepareModels } from '../../map-editor/src/race/models.js';
import { mapNode, placeNode } from '../../map-editor/src/viewport.js';
import { prepareTracks } from './raceMarks.js';

// Keep one draw batch per GLB and site so distant courses can be culled.
// Use the editor for both transforms and panel colliders. Timing planes and
// active-gate cues remain non-solid, including the empty parts of a ladder.
function installModels(track, terrain, boxes) {
  const batches = new Map();
  for (const item of track.doc.list) {
    if (item.hidden) continue;
    if (!batches.has(item.type)) batches.set(item.type, []);
    batches.get(item.type).push(item);
  }
  for (const [type, items] of batches) {
    const node = mapNode(items[0]);
    const mesh = node.children[0];
    const batch = new InstancedMesh(mesh.geometry, mesh.material, items.length);
    batch.name = type;
    batch.castShadow = batch.receiveShadow = true;
    items.forEach((item, i) => {
      // Selection IDs belong to the editor. City physics consumes numeric
      // boxes only, while the race document keeps each original gate ID.
      for (const { id, ...solid } of placeNode(node,item,terrain)) boxes.push(solid);
      batch.setMatrixAt(i,mesh.matrixWorld);
    });
    batch.computeBoundingSphere();
    track.group.add(batch);
  }
}

export async function addRaceGates(world, mm, radius, sites) {
  const tracks = prepareTracks(world.terrain, mm, radius, sites);
  if (!tracks.length) return [];
  await prepareModels();
  const boxes = [];
  for (const track of tracks) installModels(track,world.terrain,boxes);
  // Commit only after every course and GLB has been built successfully.
  for (const track of tracks) world.scenery.group.add(track.group);
  world.colliders.push(...boxes);
  return tracks;
}
