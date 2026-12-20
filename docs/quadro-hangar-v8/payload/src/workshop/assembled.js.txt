import { CircleGeometry, DoubleSide, Group, MathUtils, Mesh, MeshBasicMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getParts } from './parts/parts.js';
import { models, keys, parts } from './data.js';
import { rigFor, frameMesh, motorMesh, propMesh, batteryMesh, cameraMesh } from './catalog-mesh.js';
import { fcMesh } from './fc-mesh.js';
import { auxMesh } from './aux-mesh.js';
import { makeEquipment } from './accessory-view.js';
import { printMesh } from './print.js';
import { circuit } from './net.js';
import { loomFor } from './loom.js';
import { activeCut } from './cut-frame.js';
import { attachCutFrame, builtFrame, seatCamera, cameraOnPrint, attachAntenna } from './cut-mesh.js';

// The editor moves each wire independently. In flight the harness is rigid.
// Preserve the individual jacket colours in one draw call, keeping the
// instanced pads and joints in the original coordinate frame.
function bakeHarness(loom) {
  const wires = loom.visible().filter(mesh => !mesh.isInstancedMesh);
  if (!wires.length) return;
  const geometry = mergeGeometries(wires.map(mesh => mesh.geometry));
  if (!geometry) return;
  const bundle = new Mesh(geometry, wires[0].material);
  bundle.name = 'Wiring';
  bundle.userData.leads = wires.map(({userData}) => userData.groupId + '.' + userData.wireId);
  for (const mesh of wires) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }
  loom.root.add(bundle);
}

function rotors(prop, diameter, textures) {
  const blades = prop.children.filter(node => node.isGroup);
  const circle = new CircleGeometry(diameter / 2000, 40);
  const props = blades.map((blade, index) => {
    const blur = new Mesh(circle, new MeshBasicMaterial({
      color: blade.children[0].material.color, side: DoubleSide, transparent: true,
      map: textures?.propDisc ?? null, opacity: .50, depthWrite: false,
    }));
    blur.name = 'Blur-' + (index + 1);
    blur.visible = false;
    blur.position.copy(blade.position);
    blur.rotation.x = -Math.PI / 2;
    prop.add(blur);
    return blur;
  });
  return { blades, props };
}

// Reuse the same parametric parts as the workbench, never the editor canvas,
// its exploded pose, controls, or selection tint. Y up, forward along -Z.
// Geometry in parts/ is already in metres. Only the offsets below use mm.
export function assembleDrone(build, textures) {
  const model = models[build.id];
  const body = new Group();
  body.name = 'Workshop';
  const selected = {};
  keys.forEach((key, index) => {
    const variant = build.p[index];
    const part = parts(build, key)[variant];
    if (part?.real) selected[key] = part.real;
    else if (variant > 0 && part) {
      selected[key] = {
        ...part, kind: key, brand: 'QUADRO', variant, system: part.hd ? 'HDZero' : 'Analog',
        kv: key === 'motor' ? parseInt(part.name, 10) : undefined,
      };
    }
  });
  const original = getParts(build.id);
  const groups = { ...original };
  const rig = rigFor(build.id, original, selected, model.cap);
  if (activeCut(build)) attachCutFrame(rig, build.cutFrame);
  if (selected.frame) groups.frame = rig.cutBody ? builtFrame(rig) : frameMesh(selected.frame, rig);
  if (selected.motor || selected.frame) {
    groups.motor = motorMesh(selected.motor || {...rig.stockMotor, kv:model.kv}, rig);
  }
  if (selected.prop || selected.motor || selected.frame) {
    groups.prop = propMesh(selected.prop || rig.stockProp, rig);
  }
  if (selected.bat) groups.bat = batteryMesh(selected.bat, rig, model.cells);
  if (rig.fdm?.camera && (!selected.cam?.kind || selected.cam.brand === 'QUADRO')) {
    groups.cam = cameraOnPrint();
  } else if (selected.cam) groups.cam = cameraMesh(selected.cam, rig);
  if (selected.fc) groups.fc = fcMesh(selected.fc, original.fc);
  for (const key of ['esc','vtx','rx']) {
    if (key === 'vtx' && rig.fdm?.antenna) {
      groups.vtx = auxMesh(key, selected.vtx || {}, original.vtx, build.id, true);
      attachAntenna(groups.vtx, rig.fdm.antenna);
    } else if (selected[key]) groups[key] = auxMesh(key, selected[key], original[key], build.id);
  }
  keys.forEach((key, index) => {
    const group = groups[key];
    group.visible = build.p[index] >= 0;
    if (group.visible) body.add(group);
  });
  groups.fc.rotation.y = MathUtils.degToRad(build.layout?.fcYaw || 0);
  groups.fc.position.y = ((build.stackGap ?? 3) - 3) * .001;
  groups.bat.position.z = (build.layout?.batteryZ || 0) * .001;
  const tilt = MathUtils.degToRad(build.layout?.tilt || 0);
  const { cy, cz } = rig.cam;
  if (rig.fdm?.camera) seatCamera(groups.cam, rig.fdm.camera, tilt);
  else {
    groups.cam.rotation.x = tilt;
    groups.cam.position.y = .001 * (cy * (1 - Math.cos(tilt)) + cz * Math.sin(tilt));
    groups.cam.position.z = .001 * (cz * (1 - Math.cos(tilt)) - cy * Math.sin(tilt));
  }

  const equipment = makeEquipment(build.id, original, rig);
  equipment.update(build, 0);
  equipment.positionPack(groups.bat);
  const loom = loomFor(groups, rig, selected);
  loom.update(circuit(build).groups, build, 0, false, null, false);
  bakeHarness(loom);
  body.add(equipment.root, loom.root);
  for (const print of build.prints || []) body.add(printMesh(print));

  // Original decorative LEDs on the frame stay off. Status LEDs on boards
  // follow the same arm/crash state as the stock fleet.
  const lamps = [];
  body.traverse(mesh => {
    const material = mesh.material;
    if (!material?.userData.lamp) return;
    if (mesh.userData.slot === 'frame') {
      material.color.multiplyScalar(.25);
      material.emissiveIntensity = 0;
    } else lamps.push(material);
  });
  return {
    body, lamps, ...rotors(groups.prop, rig.propD, textures),
    updateLights: equipment.animated() ? equipment.tick : null,
  };
}
