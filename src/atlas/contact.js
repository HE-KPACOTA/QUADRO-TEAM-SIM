import { carPoses } from './driftPath.js';

// The bridge only accepts static meshes. Test both moving bodies in the
// pilot client at the same clock as the state samples, never frozen in OFS.
// Bodywork, cabin and spoiler have different clearances for low FPV passes.
function touches(pos, pose, radius, sedan) {
  const x = pos.x - pose.x, z = pos.z - pose.z;
  if (x*x + z*z > (3+radius)**2) return false;
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  const a = x*c-z*s, b = Math.abs(x*s+z*c);
  const box = (xmin,xmax,ymin,ymax,hw) => {
    const dx = Math.max(xmin-a, a-xmax, 0), dy = Math.max(ymin-pos.y, pos.y-ymax, 0);
    const dz = Math.max(0,b-hw);
    return dx*dx + dy*dy + dz*dz <= radius*radius;
  };
  return box(-2.31,2.31,.08,.77,.91) ||
    box(-1.39,.87,.7,1.08,.82) ||
    box(-1.06,.53,1,sedan ? 1.41 : 1.35,.725) ||
    (!sedan && box(-2.3,-1.89,.76,.98,.85));
}

export function hitCar(a, b, t0, t1, radius) {
  if (Math.min(a.y,b.y) > 1.45 + radius) return false;
  // Bound relative travel between samples. Include stationary drones too.
  const length = Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
  const steps = Math.min(256, Math.max(1,Math.ceil((length + 28*(t1-t0))/.09)));
  const p = {};
  for (let i=0; i<=steps; i++) {
    const k=i/steps;
    p.x=a.x+(b.x-a.x)*k;
    p.y=a.y+(b.y-a.y)*k;
    p.z=a.z+(b.z-a.z)*k;
    const poses=carPoses(t0+(t1-t0)*k);
    if (touches(p,poses[0],radius,false) || touches(p,poses[1],radius,true)) return true;
  }
  return false;
}
