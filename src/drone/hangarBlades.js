import { MathUtils } from 'three';

const { clamp, degToRad } = MathUtils;

// The six original models emit their rotors in drawing order. The CAD
// assembly instead already uses the four motor centres in the DXF passport.
export function motorIndex(group, i, custom) {
  if (custom) return i;
  const { x, z } = group.position;
  return (x < 0 ? 2 : 0) + (z < 0 ? 1 : 0);
}

// Bend the foil beyond the contact point. Work from the mould each time,
// never from the previous result. One copy per changed blade is enough.
// Both the millimetre fleet meshes and metre workshop meshes use local +Z.
function warp(foil, blade, hand) {
  const clean = !blade || (blade.extent === 100 && !blade.bend && !blade.drift &&
    !blade.twist && !blade.crack);
  if (!foil.mould && clean) return;
  const source = foil.mould ??= foil.geometry;
  if (clean || !foil.visible) {
    if (foil.geometry !== source) foil.geometry.dispose();
    foil.geometry = source;
    return;
  }
  if (foil.geometry === source) foil.geometry = source.clone();
  const original = source.attributes.position, shape = foil.geometry.attributes.position;
  if (!source.boundingBox) source.computeBoundingBox();
  const root = source.boundingBox.min.z;
  const length = Math.max(1e-8, source.boundingBox.max.z - root);
  const hinge = clamp(blade.hinge ?? .62, .05, .95);
  const limit = clamp((blade.extent ?? 100) / 100, 0, 1);
  const bend = degToRad(blade.bend || 0), drift = degToRad(blade.drift || 0) * hand;
  const twist = degToRad(blade.twist || 0), fracture = !!blade.crack;
  for (let j = 0; j < original.count; j++) {
    const x = original.getX(j), y = original.getY(j);
    const t = (original.getZ(j) - root) / length;
    const radial = Math.min(t, limit === 1 ? 1 : Math.max(0, limit + .012 * Math.sin(j * 3.8)));
    const u = clamp((radial - hinge) / (1 - hinge), 0, 1);
    const pitch = u * twist, turn = drift * u * u;
    const angle = bend * u, span = Math.max(0, radial - hinge) * length;
    const r = root + radial * length + (angle ? span * (Math.sin(angle) / angle - 1) : 0);
    const drop = angle ? span * (1 - Math.cos(angle)) / angle : 0;
    const notch = fracture && Math.abs(t - Math.min(hinge, limit)) < .032 && x * hand > 0 ? .43 : 1;
    const sx = (x * Math.cos(pitch) - y * Math.sin(pitch)) * notch;
    const sy = x * Math.sin(pitch) + y * Math.cos(pitch) - drop;
    shape.setXYZ(j, sx * Math.cos(turn) + r * Math.sin(turn), sy, r * Math.cos(turn) - sx * Math.sin(turn));
  }
  shape.needsUpdate = true;
  foil.geometry.computeVertexNormals();
  foil.geometry.computeBoundingSphere();
  foil.geometry.computeBoundingBox();
}

function rebuild(group, disc, details, hand) {
  let retained = 0, changed = false;
  group.children.forEach((foil, j) => {
    const blade = details?.[j];
    const length = clamp((blade?.extent ?? 100) / 100, 0, 1);
    foil.visible = length > 0;
    warp(foil, blade, hand);
    retained += length;
    if (length < 1 || (foil.mould && foil.geometry !== foil.mould)) changed = true;
  });
  const n = group.children.length;
  group.deformed = changed;
  group.stripped = retained === 0;
  // A damaged rotor keeps the remaining moving blades under a faint blur.
  disc.material.opacity = changed ? .19 * retained / n : .5;
}

export function animateRotor(group, disc, rotor, index, input, dt) {
  const hand = (index === 0 || index === 3) ? 1 : -1;
  if (group.lastFlightShape !== rotor?.geometry) {
    rebuild(group, disc, rotor?.geometry, hand);
    group.lastFlightShape = rotor?.geometry;
  }
  const drive = clamp((rotor?.scale ?? 1) * input, 0, 1);
  const speed = drive > .02 ? hand * (30 + drive * 160) : 0;
  const moving = !!speed && !group.stripped;
  disc.visible = moving;
  group.visible = !group.stripped && (!moving || group.deformed);
  if (moving) {
    disc.rotation.z += speed * dt;
    group.rotation.y += speed * dt;
  }
}

