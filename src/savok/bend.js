import * as THREE from 'three';
import { roads } from './plan.js';

// The avenue changes its alignment north of the 4th Vyatsky junction.
// The quintic's first two derivatives in X vanish at both ends. This joins
// the straight kerbs with matching tangents and without a jump in curvature.
const [south,north]=roads.filter(r=>r.axis==='z' && r.name==='Башиловская')
  .sort((a,b)=>b.from-a.from);
export function bendPoint(t,offset=0) {
  const delta=north.c-south.c, span=south.from-north.to;
  const dx=delta*30*t*t*(1-t)*(1-t);
  const length=Math.hypot(dx,span);
  const nx=span/length,nz=dx/length;
  const x=south.c+delta*t*t*t*(10+t*(-15+6*t))+nx*offset;
  const z=south.from-span*t+nz*offset;
  return {x,z,nx,nz};
}

// Shared materials and world-space UVs continue the asphalt grain, static
// shadows and paint across the seams. Call after addGround and addPaint.
export function addBend(ctx) {
  const half=south.w*.5,walk=2.9;
  const samples=112,arc=[0];
  for(let i=1;i<=samples;i++) {
    const p=bendPoint((i-1)/samples),q=bendPoint(i/samples);
    arc.push(arc[i-1]+Math.hypot(p.x-q.x,p.z-q.z));
  }
  const total=arc[samples];
  function at(m) {
    if(m<=0)return 0;
    if(m>=total)return 1;
    const i=arc.findIndex(s=>s>=m);
    return (i-1+(m-arc[i-1])/(arc[i]-arc[i-1]))/samples;
  }
  function sheet(name,scale) {
    const source=ctx.group.getObjectByName(name);
    const pos=[],uv=[],colours=[],idx=[];
    function strip(t,u,left,right,y,col) {
      const start=pos.length/3;
      for (const p of [bendPoint(t,left),bendPoint(t,right),bendPoint(u,right),bendPoint(u,left)]) {
        pos.push(p.x,y,p.z);
        if (scale) uv.push(p.x/scale,p.z/scale);
        else {
          colours.push(col.r,col.g,col.b);
          uv.push(p.x*.485+p.z*.073,p.z*.485-p.x*.073);
        }
      }
      idx.push(start,start+1,start+2,start,start+2,start+3);
    }
    function finish() {
      const g=new THREE.BufferGeometry();
      g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      if(colours.length)g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const surface=new THREE.Mesh(g,source.material);
      surface.name=name+' / изгиб Башиловской';
      surface.renderOrder=source.renderOrder;
      surface.receiveShadow=true;
      ctx.group.add(surface);
    }
    return {strip,finish};
  }
  const road=sheet('Савок / асфальт',10);
  const pavements=sheet('Савок / тротуары',8);
  const paint=sheet('Savok / lane paint',0);
  const white=new THREE.Color(0xe5e2d4),chalk=new THREE.Color(0xc9c9bf);
  // Place curved kerb faces and matching narrow boxes on chord midpoints.
  // A small end overlap closes the wedge on the outside of each curve.
  function chord(t,u,offset,width,place) {
    const p=bendPoint(t,offset),q=bendPoint(u,offset);
    const yaw=Math.atan2(p.x-q.x,p.z-q.z);
    const angle=Math.abs(p.nx*q.nz-p.nz*q.nx);
    const depth=Math.hypot(q.x-p.x,q.z-p.z)+angle*width*.55+.012;
    place((p.x+q.x)/2,(p.z+q.z)/2,depth,yaw);
  }
  for (let i=0;i<samples;i++) {
    const t=i/samples,u=(i+1)/samples;
    road.strip(t,u,-half,half,0);
    for (const s of [-1,1]) {
      const b=s*(half+walk*.5);
      pavements.strip(t,u,b-walk*.5,b+walk*.5,.09);
      chord(t,u,b,walk,(x,z,d,yaw)=>ctx.solid(x,.033,z,walk,.114,d,yaw));
      for(const [off,tint] of [[.075,0xbfb9af],[walk-.075,0x959084]]) {
        chord(t,u,s*(half+off),.15,(x,z,d,yaw)=>ctx.box(x,.043,z,.15,.114,d,tint,yaw));
      }
      const median=s*.135,edge=s*(half-.24);
      paint.strip(t,u,median-.0625,median+.0625,.014,white);
      paint.strip(t,u,edge-.055,edge+.055,.014,chalk);
    }
  }
  // Metered dashes remain the same length even where the curve turns.
  for(let i=2;i<total-1;i+=7.1)for(const s of [-1,1]) {
    const b=s*(half-2.28)*.5;
    for(let n=0;n<3;n++) {
      const m=i+n*2.3/3;
      if (m>=total) break;
      paint.strip(at(m),at(m+2.3/3),b-.06,b+.06,.014,chalk);
    }
  }
  for(const s of [-1,1])for(let m=s>0?18:28;m<total-8;m+=32) {
    const t=at(m),pole=bendPoint(t,s*(half+.62));
    const lamp=bendPoint(t,s*(half-1.65));
    const yaw=Math.atan2(-pole.nz,pole.nx);
    ctx.pole(pole.x,0,pole.z,pole.x,10.1,pole.z,.104,0x929da4);
    ctx.pole(pole.x,0,pole.z,pole.x,1.08,pole.z,.16,0x65727a);
    ctx.pole(pole.x,8.68,pole.z,lamp.x,9.41,lamp.z,.055,0x929da4);
    ctx.box(lamp.x,9.4,lamp.z,.91,.15,.39,0x65727a,yaw);
    ctx.box(lamp.x,9.32,lamp.z,.74,.07,.28,0xdbe5dd,yaw);
    ctx.solid(pole.x,5.05,pole.z,.208,10.1,.208,yaw);
    ctx.solid(lamp.x,9.37,lamp.z,.91,.21,.39,yaw);
  }
  road.finish();
  pavements.finish();
  paint.finish();
}
