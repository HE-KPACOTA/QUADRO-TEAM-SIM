import * as T from 'three';

import {equipment} from './cut-equipment.js';
const deg=Math.PI/180;
function attachPrints(rig,f){
 const seats=rig.fdm={};
 for(const p of f.plastics||[]){
  if(!p.attachment||seats[p.attachment])continue;
  const a=p.accessory;
  // Accessory offset is relative to the print centre in the table's axes.
  // Never apply the STL orientation a second time to an independent fitting.
  const at=new T.Vector3(p.x+a.x,rig.cutDatum+p.z+a.z,-p.y-a.y);
  const q=new T.Quaternion().setFromEuler(new T.Euler(-Math.PI*.5,0,0))
    .multiply(new T.Quaternion().setFromEuler(new T.Euler(a.rx*deg,a.ry*deg,a.rz*deg,'ZYX')));
  seats[p.attachment]={at,q}
 }
 if(seats.camera)Object.assign(rig.cam,{tilt:0,cy:0,cz:0,cw:14,ch:14})
}
export function cameraOnPrint(){
 const g=new T.Group();g.name='cam';
 const model=equipment('camera');model.scale.setScalar(.001);model.rotation.x=Math.PI*.5;
 model.traverse(o=>o.userData.slot='cam');g.add(model);return g
}
export function seatCamera(group,seat,a){
 group.position.addScaledVector(seat.at,.001);
 group.quaternion.copy(seat.q);
 group.rotateX(Math.PI*.5+a)
}
export function attachAntenna(group,seat){
 const ant=equipment('antenna');
 ant.scale.setScalar(.001);ant.quaternion.copy(seat.q);ant.position.copy(seat.at).multiplyScalar(.001);
 ant.traverse(o=>o.userData.slot='vtx');
 const start=new T.Box3().setFromObject(group).getCenter(new T.Vector3());
 const end=ant.position.clone();
 if(start.distanceTo(end)>.001){
  const mid=start.clone().lerp(end,.58);mid.y-=.003;
  const cable=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([start,mid,end]),15,.00074,8),new T.MeshStandardMaterial({color:0x242934}));
  cable.userData.slot='vtx';group.add(cable)
 }
 group.add(ant)
}
function inside(it,x,y){
 if(Math.abs(it.tilt)>.01)return false;
 const a=-it.angle*deg,dx=x-it.x,dy=y-it.y;
 const u=(it.flip?-1:1)*(dx*Math.cos(a)-dy*Math.sin(a)),v=dx*Math.sin(a)+dy*Math.cos(a);
 const pts=it.part.outer;
 let hit=false;
 for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const [p,q]=pts[i],[r,s]=pts[j];
  if((q>v)!==(s>v)&&u<(r-p)*(v-q)/(s-q)+p)hit=!hit
 }
 return hit
}
export function attachCutFrame(rig,f){
 // Preserve motor spacing from each assembly, independent of the nominal race class.
 const layers=f.items.filter(t=>Math.abs(t.tilt)<.01).sort((a,b)=>a.z-b.z);
 if(!layers.length)return;
 const floor=layers[0].z;
 const zsites=f.motors.map(([x,y])=>layers.filter(t=>inside(t,x,y))[0]||layers[0]);
 const seat=Math.max(...zsites.map(t=>t.z+t.t));
 const lower=layers.filter(t=>inside(t,0,0)&&t.z<=seat+2);
 const deck=lower.length?Math.max(...lower.map(t=>t.z+t.t)):seat;
 const reference={pyro:-3.35,vader:-9,void:-6.25,'type-r':-6.25,solovey:-10.3,moth26:-6.7};
 const translate=(reference[rig.id]??rig.footY)-deck;
 const height=rig.propY-rig.footY;
 rig.span=f.mm;
 rig.footY=seat+translate;rig.propY=rig.footY+height;
 rig.nodes=f.motors.map(([x,y],j)=>[x,zsites[j].z+zsites[j].t+translate+height,-y]);
 rig.cutDatum=translate;
 rig.cutBody=f;attachPrints(rig,f);
 rig.lowerBase=translate+floor;
}
function makeCarbon(){
 // Repeating weave. Texture coordinates follow the original panel orientation.
 const n=96,raw=new Uint8Array(n*n*4);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const a=(x+y)/24,b=(y-x)/24;
  const cross=((Math.floor(a)-Math.floor(b)+16)%4)<2;
  const u=cross?b:a;
  const c=Math.min(255,Math.round((cross?174:146)+58*Math.sin(Math.PI*(u-Math.floor(u)))+13*Math.cos(8*Math.PI*u)));
  raw.set([c,c,c,255],4*(y*n+x));
 }
 const m=new T.DataTexture(raw,n,n);m.wrapS=m.wrapT=T.RepeatWrapping;m.repeat.set(.152,.152);
 m.minFilter=T.LinearMipmapLinearFilter;m.magFilter=T.LinearFilter;m.generateMipmaps=true;m.anisotropy=4;m.needsUpdate=true;
 return m
}
export function builtFrame(rig){
 const f=rig.cutBody,body=new T.Group();
 body.name='frame';
 const jig=new T.Group();body.add(jig);
 jig.position.y=rig.cutDatum*.001;jig.rotation.x=-Math.PI*.5;jig.scale.setScalar(.001);
 const weave=makeCarbon(),surfaces=new Map();
 function material(key,c,rough=.52,metal=.28){
   if(!surfaces.has(key))surfaces.set(key,new T.MeshStandardMaterial({color:c,roughness:rough,metalness:metal,side:T.DoubleSide}));
   return surfaces.get(key)
 }
 function add(g,m,group,tag){
   const el=new T.Mesh(g,m);el.userData.slot='frame';el.userData.partId=tag;group.add(el);return el
 }
 const pts=a=>a.map(([x,y])=>new T.Vector2(x,y));
 for(const it of f.items){
  const shape=new T.Shape(pts(it.part.outer));
  for(const hole of it.part.holes)shape.holes.push(new T.Path(pts(hole)));
  const geo=new T.ExtrudeGeometry(shape,{depth:it.t,bevelEnabled:false,steps:1,curveSegments:2});
  const m=material('sheet'+it.color,it.color,.48,.27);
  m.map=weave;
  const el=add(geo,m,jig,it.id);el.position.set(it.x,it.y,it.z);
  el.scale.x=it.flip?-1:1;el.rotation.set(0,it.tilt*deg,it.angle*deg,'ZYX');
 }
 const cap=material('bolt','#c0c6d3',.31,.72),socket=material('socket','#10131b');
 function cylinder(root,r,l,z,n,mat,id){
  const el=add(new T.CylinderGeometry(r,r,l,n,1).rotateX(Math.PI*.5),mat,root,id);
  el.position.z=z
 }
 for(const v of f.hardware){
  const g=new T.Group();g.position.set(v.x,v.y,v.z);g.rotation.set(0,v.tilt*deg,v.angle*deg,'ZYX');jig.add(g);
  const post=material('post'+v.color,v.color,.29,.62),r=v.size*.98;
  if(v.len)cylinder(g,r,v.len,v.len*.5,6,post,v.id);
  for(const side of [-1,1]){
   const deck=side>0?v.z+v.len:v.z;
   const panel=f.items.find(p=>Math.abs((side>0?p.z:p.z+p.t)-deck)<.10&&inside(p,v.x,v.y));
   const span=(side>0?v.above:v.below)||panel?.t||0;const anchor=(side>0?v.len:0)+side*span;
   cylinder(g,.87*v.size,.84*v.size,anchor+side*v.size*.42,20,cap,v.id);
   cylinder(g,.35*r,.012*r,anchor+side*v.size*.84,6,socket,v.id)
  }
 }
 const printGeometries=new Map();
 for(const p of f.plastics||[]){
   let g=printGeometries.get(p.model);
   if(!g){
    const vertices=globalThis.printGeometry?.(p.model);
    if(!vertices?.length || vertices.length%9 || vertices.length>9*1000000 ||
       !Array.prototype.every.call(vertices,x=>Number.isFinite(x) && Math.abs(x)<=10000))continue;
    g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(vertices instanceof Float32Array ? vertices : new Float32Array(vertices),3));
    g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
    printGeometries.set(p.model,g)
   }
   const translucent=p.opacity<.995;
   const mat=new T.MeshStandardMaterial({color:p.color,roughness:.6,metalness:.035,side:T.DoubleSide,opacity:p.opacity,transparent:translucent,depthWrite:!translucent});
   const el=add(g,mat,jig,p.id);el.name='FDM · '+p.name;
   el.position.set(p.x,p.y,p.z);el.rotation.set(p.rx*deg,p.ry*deg,p.rz*deg,'ZYX');
 }
 return body
}
