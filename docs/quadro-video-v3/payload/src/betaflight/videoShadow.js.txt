// OFS already accounts for penetration in snrDb. Its video packet has no
// line-of-sight bit, so only select a response time here. No extra dB loss.
// Keep the structure predicate aligned with tools/betaflight/world.mjs.
// The collision boxes and the two endpoints are in Three world coordinates.
function structure(b) {
  const { x, y, z, hx, hy, hz, yaw = 0 } = b ?? {};
  if (![x, y, z, hx, hy, hz, yaw].every(Number.isFinite)) return false;
  const short = Math.min(hx, hz);
  return hy >= 1 && (short >= 1.5 || (short >= .08 && Math.max(hx, hz) >= 3));
}

function leaf({ x, y, z, hx, hy, hz, yaw = 0 }) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const ax = Math.abs(c) * hx + Math.abs(s) * hz;
  const az = Math.abs(s) * hx + Math.abs(c) * hz;
  return { x, y, z, c, s, hx, hy, hz,
    x0:x-ax, x1:x+ax, y0:y-hy, y1:y+hy, z0:z-az, z1:z+az };
}

// Build once per map. Even an unobstructed ray across the city should not
// have to check every wall at every RF sample.
function tree(nodes) {
  if (!nodes.length) return null;
  if (nodes.length === 1) return nodes[0];
  const box = {x0:Infinity, y0:Infinity, z0:Infinity, x1:-Infinity, y1:-Infinity, z1:-Infinity};
  for (const n of nodes) {
    box.x0 = Math.min(box.x0, n.x0);
    box.y0 = Math.min(box.y0, n.y0);
    box.z0 = Math.min(box.z0, n.z0);
    box.x1 = Math.max(box.x1, n.x1);
    box.y1 = Math.max(box.y1, n.y1);
    box.z1 = Math.max(box.z1, n.z1);
  }
  const key = box.x1 - box.x0 > box.z1 - box.z0 ? 'x' : 'z';
  nodes.sort((a,b) => a[key] - b[key]);
  const mid = nodes.length >> 1;
  box.left = tree(nodes.slice(0,mid));
  box.right = tree(nodes.slice(mid));
  return box;
}

// Slab clipping on the finite pilot-to-aircraft segment, excluding tangents.
function crosses(x,y,z, dx,dy,dz, x0,x1,y0,y1,z0,z1) {
  let lo = 0, hi = 1;
  if (Math.abs(dx) < 1e-10) {
    if (x <= x0 || x >= x1) return false;
  } else {
    const a = (x0-x)/dx, b = (x1-x)/dx;
    lo = Math.max(lo, Math.min(a,b));
    hi = Math.min(hi, Math.max(a,b));
    if (lo >= hi) return false;
  }
  if (Math.abs(dy) < 1e-10) {
    if (y <= y0 || y >= y1) return false;
  } else {
    const a = (y0-y)/dy, b = (y1-y)/dy;
    lo = Math.max(lo, Math.min(a,b));
    hi = Math.min(hi, Math.max(a,b));
    if (lo >= hi) return false;
  }
  if (Math.abs(dz) < 1e-10) {
    if (z <= z0 || z >= z1) return false;
  } else {
    const a = (z0-z)/dz, b = (z1-z)/dz;
    lo = Math.max(lo, Math.min(a,b));
    hi = Math.min(hi, Math.max(a,b));
  }
  return hi - lo > 1e-8;
}

function blocked(n,p,dx,dy,dz) {
  if (!crosses(p.x,p.y,p.z, dx,dy,dz, n.x0,n.x1,n.y0,n.y1,n.z0,n.z1)) return false;
  if (n.left) return blocked(n.left,p,dx,dy,dz) || blocked(n.right,p,dx,dy,dz);
  const { c,s,hx,hy,hz } = n;
  const x = p.x-n.x, z = p.z-n.z;
  return crosses(c*x-s*z, p.y-n.y, s*x+c*z, c*dx-s*dz, dy, s*dx+c*dz,
    -hx,hx, -hy,hy, -hz,hz);
}

export class VideoShadow {
  constructor(colliders) {
    this.root = tree((colliders ?? []).filter(structure).map(leaf));
  }

  between(pilot, pos) {
    if (!this.root || !pilot || !pos) return false;
    const dx = pos.x-pilot.x, dy = pos.y-pilot.y, dz = pos.z-pilot.z;
    if (!Number.isFinite(dx+dy+dz) || dx*dx+dy*dy+dz*dz < .0001) return false;
    return blocked(this.root,pilot,dx,dy,dz);
  }
}
