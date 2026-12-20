// Same angular model as the hangar's calibration chart. All angles here are
// in radians except the profile and the public FOV/tilt controls, in degrees.
const rad = Math.PI / 180;
const profiles = {
  moth: [138,104,179,29,0,-.075], hd: [119,91,144,8,0,.035],
  nano3: [126,94,155,9,0,.023], nano90: [132,101,162,13,0,-.03],
  robin: [120,87,150,17,-3,.022], analog: [126,94,159,22,0,-.012],
  eco: [120,98,150,19,0,-.018], lux: [126,94,155,14,3,-.029],
};
const bound = (x, lo, hi, fallback) =>
  Number.isFinite(x) ? Math.min(hi, Math.max(x, lo)) : fallback;
const F = (a,k) => k > .00001 ? Math.tan(k*a)/k : k < -.00001 ? Math.sin(k*a)/k : a;
const inv = (r,k) => k > .00001 ? Math.atan(k*r)/k :
  k < -.00001 ? Math.asin(Math.min(.999999,-r*k))/-k : r;
function solve([h,v,d]) {
  let lo = -.67, hi = 1;
  for (let i=0; i<30; i++) {
    const k=(lo+hi)/2;
    if (inv(Math.hypot(F(h*rad/2,k), F(v*rad/2,k)), k) > d*rad/2) lo=k;
    else hi=k;
  }
  return (lo+hi)/2;
}

export function radial(m,r) {
  const q=r*r;
  return inv(r,m.k)*(1+m.bias*(1-q*m.ux)*(1-q*m.uy)*(1-q*m.ud));
}

export function lensProfile(spec) {
  const h=spec?.hangar, p=h?.optics;
  if (!h?.enabled || !p || typeof p !== 'object') return null;
  const id = Object.hasOwn(profiles,p.id) ? p.id :
    spec.hd === false ? 'analog' : spec.id === 'moth26' ? 'moth' : 'hd';
  const base=profiles[id];
  const a=p.angles ?? p.opticalAxes;
  const valid=Array.isArray(a) && a.length===3 && a.every(Number.isFinite) &&
    a[0]>=75 && a[0]<=160 && a[1]>=50 && a[1]<a[0] && a[0]<a[2] && a[2]<=190;
  return { id, angles:valid ? a.slice() : base.slice(0,3),
    tilt:bound(p.tilt,-120,180,25), hfov:bound(p.hfov,75,160,base[0]),
    strength:bound(p.strength,0,125,100), edge:bound(p.edge,-30,30,base[4]),
    shape:[0,1,2].includes(p.shape) ? p.shape : 0, fall:bound(p.fall,0,100,base[3]),
    rings:spec.id==='moth26' && !!h.guard, custom:!Object.hasOwn(profiles,p.id) };
}

export function lensProjection(p,screenAspect) {
  const wide=p.shape===2, base=profiles[p.id];
  const a=wide && p.id==='lux' ? [145,82,170] :
    wide && p.id==='nano3' ? [142,83,166] : p.angles;
  const ratio=p.shape ? 16/9 : 4/3, k0=solve(a), f=p.strength/100;
  const k=bound(1+(k0-1)*f+(p.edge-base[4])*.0105*Math.min(1,f),-.61,1,1);
  const sx=F(p.hfov*rad/2,k);
  const sy=sx/ratio*(1+Math.min(f,1)*
    (F(a[1]*rad/2,k0)/F(a[0]*rad/2,k0)*(wide?16/9:4/3)-1));
  const sy0=p.shape===1 ? sy*4/3 : sy;
  const m={ sx,sy,k,bias:p.custom?0:base[5]*f, fade:p.fall/100,
    wide:wide && p.id==='nano3', rings:p.rings,
    ux:1/(sx*sx),uy:1/(sy0*sy0),ud:1/(sx*sx+sy0*sy0),
    fitX:Math.max(screenAspect/ratio,1),fitY:Math.max(ratio/screenAspect,1) };

  // A single perspective buffer would need an almost infinite field of
  // view for the whoop. Use two co-located, yawed frusta in one atlas for
  // wide profiles. Fit the source frusta from the actual distorted edges.
  const halfDiagonal=radial(m,Math.hypot(sx,sy));
  const yaw=halfDiagonal>74*rad && k<.98 ? Math.min(60*rad,
    Math.atan2(sx/Math.hypot(sx,sy)*Math.sin(halfDiagonal),Math.cos(halfDiagonal))*.5) : 0;
  const sn=Math.sin(yaw),cs=Math.cos(yaw);
  let u=0,v=0;
  function fit(x,y) {
    const r=Math.hypot(x,y),theta=radial(m,r),s=Math.sin(theta)/r;
    const z=Math.cos(theta),den=Math.max(z*cs+x*s*sn,.01);
    u=Math.max(u,Math.abs((x*s*cs-z*sn)/den));
    v=Math.max(v,y*s/den);
  }
  for (let i=0;i<=32;i++) { fit(i*sx/32,sy); fit(sx,i*sy/32); }
  // Extreme manual profiles can point behind both frusta. Mask unsupported
  // rays in the shader instead of stretching the final texel across them.
  return Object.assign(m,{yaw,sn,cs,tx:Math.min(7,u*1.004),ty:Math.min(7,v*1.004)});
}

// A race label is projected through the same lens as the live view. A
// conventional Vector3.project() would align it only with the optical axis.
export function projectGuide(vec,camera) {
  const m=camera.lens;
  vec.applyMatrix4(camera.matrixWorldInverse);
  const {x,y,z}=vec,r=Math.hypot(x,y),d=Math.hypot(x,y,z);
  if (d<camera.near || d>camera.far) return vec.set(0,0,2);
  const theta=Math.atan2(r,-z);
  let lo=0,hi=Math.hypot(m.sx,m.sy);
  if (theta>radial(m,hi)+1e-6) return vec.set(0,0,2);
  if (r<1e-9) return vec.set(0,0,0);
  for (let i=0;i<22;i++) {
    const mid=(lo+hi)/2;
    if (radial(m,mid)<theta) lo=mid;
    else hi=mid;
  }
  const scale=(lo+hi)*.5/r;
  return vec.set(x*scale/m.sx/m.fitX,y*scale/m.sy/m.fitY,0);
}

export const hasFault=(state,id)=>!!state?.issues?.some(d=>d.id===id);

