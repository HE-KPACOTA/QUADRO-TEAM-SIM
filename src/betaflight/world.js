import { Quaternion, Vector3 } from 'three';

const rad = Math.PI / 180;

// OFS flies north from (0,0), on a plane below or at the lowest surface.
// Its FRD and NED axes both map to Three by (x,y,z) -> (y,-z,-x).
// Only WORLD quantities inherit our pad's heading, a rotation about +Y.
export function makeFrame({ x, z, ground = 0, yaw = 0 }, groundOffset = 0) {
  const origin = new Vector3(x, ground - groundOffset, z);
  const heading = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw * rad);
  const rates = (v, out = new Vector3()) => out.set(v.y, -v.z, -v.x);
  const velocity = (v, out) => rates(v, out).applyQuaternion(heading);
  return {
    rates, velocity,
    position: (v, out) => velocity(v, out).add(origin),
    attitude(q, out = new Quaternion()) {
      // Basis change by quaternion conjugation rotates the vector part.
      return out.set(q.y, -q.z, -q.x, q.w).premultiply(heading).normalize();
    },
  };
}

// Send the SAME solids as Classic (including the separate panels of a gate).
// No imported filenames, scene graph, textures, user strings or gate planes.
export function encodeWorld(world, { x, z, ground = 0, yaw = 0 }, reuse = false) {
  const boxes = reuse ? undefined : world.colliders.map(b => [b.x, b.y, b.z, b.hx, b.hy, b.hz, b.yaw ?? 0]);
  const terrain = world.terrain;
  let floor = 0, grid = null;
  if (terrain?.heights?.length) {
    const heights = reuse ? terrain.heights : Array.from(terrain.heights);
    let lo = Infinity, hi = -Infinity;
    for (const h of heights) {
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    floor = lo;
    if (hi !== lo) {
      // The unbounded d=0 plane must not fill in the valleys or duplicate
      // the lowest terrain triangles. Preserve the renderer's two faces/cell.
      floor -= 1;
      const n = terrain.res ?? world.doc?.res ?? Math.sqrt(heights.length);
      const size = terrain.size ?? world.doc?.size ?? terrain.mesh?.geometry?.parameters?.width;
      grid = { n, size, heights };
    }
  } else if (terrain?.getHeight) {
    floor = terrain.physicsFloor ?? terrain.getHeight(x, z);
  }
  const pad = {spawn:[x,ground,z,yaw], groundOffset:Math.max(0,ground-floor)};
  return reuse ? pad : {...pad, boxes, grid};
}
