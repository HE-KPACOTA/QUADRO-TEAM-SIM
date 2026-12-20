import * as T from 'three';
import {placement} from './fc-mesh.js';

// Local mock-up terminal rows in millimetres. They describe the shape and
// orientation of the display meshes; labels and connections come from net.js.
const V=(...xyz)=>new T.Vector3(...xyz);
const bodies={
 // VTX and RX PCB centres and dimensions, battery-plug top centre and contact spacing
 'type-r':[[0,10,2,32,32],[0,1.3,18.3,15,8.5],[0,.1,65,6]],
 void:[[0,10,2,32,32],[0,1.3,18.3,15,8.5],[0,.1,51,6]],
 pyro:[[0,5.1,19,14,10],[0,-2.5,19,12,10],[13,-3.5,19,3.8]],
 vader:[[0,8,34,32,28],[0,-5,40,25,20],[0,-16,79,6]],
 moth26:[[0,5,7,13,9],[0,-3.5,7,11,9],[6,-6.3,27,1.9]],
 solovey:[[0,2,24,17,18],[0,-3,-23,14,13],[0,51.8,38,5]]
};
const mounts={
 // antenna Y/Z/radius, module scale, airframe half-width, LED strip height, boot radius
 'type-r':[15,33,8,1,17,-.4,16],void:[23.8,32,8.5,1,17,-.4,16],
 pyro:[2,35.6,5.25,.736,10,3.8,14.4],vader:[2,65,8.3,1.24,21,10.2,25],
 moth26:[6.2,15.2,3.55,.48,9,-2.4,5.7],solovey:[14,57,4,.73,13,-8.8,10]
};
const signs={m1:[1,1],m2:[1,-1],m3:[-1,1],m4:[-1,-1]};
const Y=V(0,1,0),X=V(1,0,0),zero=V(0,0,0);
const spin=(v,a)=>v.applyAxisAngle(X,a);
const tilt=(v,a)=>v.applyAxisAngle(Y,a);
const clamp=T.MathUtils.clamp;
const rad=T.MathUtils.degToRad;
export function terminals(groups,rig,parts){
 const {id,nodes,cam,pack,span}=rig,[v,r,plug]=bodies[id];
 const [ay,az,ar,k,half,ly,sr]=mounts[id],unit=Math.max(sr,rig.motorD*.58)/16;
 const s=clamp(span/200,.48,1.38);
 const board=(key,ref)=>{
  if(ref){
   const [x,y,z,w,l]=ref,d=parts[key];
   return {x,y:d&&key==='vtx'&&(id==='void'||id==='type-r')?11:y,z,w:+d?.width||w,l:+d?.length||l,top:d?.height*.14||.58}
  }
  const {center:c,size:d}=placement(groups[key]),p=parts[key];
  const top=p?(key==='fc'?-.02:.084)*d.y:id==='solovey'&&key==='esc'?3.95:id==='pyro'?1.42: .5;
  return {x:c.x,y:c.y,z:c.z,w:d.x,l:d.z,top}
 };
 const boards={fc:board('fc'),esc:board('esc'),vtx:board('vtx',v),rx:board('rx',r)};
 // A compact row on a particular board edge. u and range are fractions of
 // that edge; near the corners leave clearance for mounting screws.
 function row(key,edge,center,range,n,i){
  const q=boards[key],side=Math.abs(edge)===1;
  const length=side?q.l:q.w,width=side?q.w:q.l;
  const spacing=Math.min(length*range/n,(key==='esc'?4.9:3.75)*s);
  const a=length*center+spacing*(i-(n-1)*.5),b=Math.sign(edge)*width*.453;
  const p=V(side?b:a,q.top,side?a:b);
  if(id==='pyro'&&!parts[key]&&(key==='esc'||key==='fc'))tilt(p.multiplyScalar(.705),Math.PI*.25);
  p.add(V(q.x,q.y,q.z));
  const normal=side?V(Math.sign(edge),0,0):V(0,0,Math.sign(edge));
  if(id==='pyro'&&!parts[key]&&(key==='esc'||key==='fc'))tilt(normal,Math.PI*.25);
  return {key,p,normal,along:side?V(0,0,1):V(1,0,0),pitch:spacing}
 }
 function src(g,i,b){
  const n=g.wires.length,offset=i-(n-1)*.5;
  const t=(key,p,normal,along=V(1,0,0),pitch=2.7*s)=>({p:p.addScaledVector(along,pitch*offset),key,normal,along,pitch});
  const m=signs[g.id];
  if(m){
   const [x,py,z]=rig.cutBody?nodes[+g.id.slice(1)-1]:nodes.find(([x,,z])=>Math.sign(x)===m[0]&&Math.sign(z)===m[1]);
   const unit=V(-x,0,-z).normalize(),side=V(unit.z,0,-unit.x).multiplyScalar(Math.sign(x));
   return t('motor',V(x,py-(rig.propY-rig.footY)*.885,z).addScaledVector(unit,.469*rig.motorD),unit,side,Math.min(3.2*s,rig.motorD*.143))
  }
  if(g.id==='stack')return row('esc',-2,0,.79,n,i);
  if(g.id==='rx'||g.id==='vtx')return row(g.id,-2,0,.76,n,i);
  if(g.id==='bat'){
   const [x,y,z,d]=plug;
   const f=Math.max(.38,Math.min(pack.w,pack.h*1.5)/35);
   const p=parts.bat?V(0,pack.y+24.7*f,pack.l*.5+14*f):V(x,y,z);
   return t('bat',p,V(0,.15,1),V(1,0,0),parts.bat?6*f:d)
  }
  if(g.id==='cam'){
   const depth=parts.cam?(parts.cam.length||cam.cw)*.286:cam.cw*.34;
   const a=rad(cam.tilt);
   const p=spin(V(0,cam.ch*.153,depth),a).add(V(0,cam.cy,cam.cz));
   return t('cam',p,spin(V(0,0,1),a),V(1,0,0),Math.min(cam.cw*.725/n,3.3*s))
  }
  if(g.id==='gps')return t('',V(0,ay+ar*1.6+k*9.62,az+ar+2.6*k),V(0,0,-1),V(1,0,0),3.12*k);
  if(g.id==='buzzer')return t('',V(-half+.34*k,cam.cy-4*k,0),V(1,0,0),V(0,0,1),4.4*k);
  if(g.id==='cap')return t('',V(half*.77,cam.cy-3*k,-4*k),V(-1,0,0),V(0,1,0),4*k);
  if(g.id==='led'){
   const type=b.led?.type;
   if(type==='rear'&&rig.fdm?.led){
    const {at,q}=rig.fdm.led;
    return t('',V(-8,0,.9).applyQuaternion(q).add(at),V(-1,0,0).applyQuaternion(q),V(0,1,0).applyQuaternion(q),1.6)
   }
   if(type==='rear'){
    const a=id==='moth26'?.52:id==='solovey'?.84:unit;
    return t('',V(0,ay+1.49*ar+2.8*a,az+ar*.28-5.3*a),V(0,0,-1),V(1,0,0),4*a)
   }
   const [x,y,z]=nodes.find(([x,,z])=>x<0&&z>0)||nodes[2];
   const toward=V(-x,0,-z).normalize(),cross=V(toward.z,0,-toward.x);
   const tiny=id==='moth26',boxed=id==='solovey';
   if(type==='arm'){
    const start=tiny?.44:boxed?.26:.232;
    return t('',V(x*start,ly+unit,z*start).addScaledVector(cross,tiny||boxed?0:3*unit),toward,cross,2.4*unit)
   }
   const r=rig.propD*.5,hoop=tiny?22.6:boxed?34.5:Math.max(r*.62,Math.min(r*1.04+1,Math.min(-x,z)-r*.044));
   return t('',V(x,(tiny?4.65:boxed?13.45:y-.02*r)+.074*r,z).addScaledVector(toward,hoop),toward,cross,2.4*unit)
  }
  return null
 }
 function dst(g,i){
  const n=g.pads.length,m=signs[g.id];
  if(m)return row('esc',m[0],.243*m[1],.346,n,i);
  if(g.id==='bat')return row('esc',2,0,.52,n,i);
  if(g.id==='cap')return row('esc',2,.319,.209,n,i);
  if(g.id==='cam'&&g.dst==='vtx')return row('vtx',1,0,.68,n,i);
  const side={stack:[-2,0,.811],rx:[2,-.223,.387],vtx:[-1,-.211,.396],cam:[1,-.224,.366],led:[-1,.24,.341],gps:[2,.219,.386],buzzer:[1,.242,.337]}[g.id];
  return side?row('fc',...side,n,i):null
 }
 // Object transforms are relative to the model root, so camera motion and
 // zoom don't invalidate or rebuild any of the cable geometry.
 function at(contact){
  if(!contact)return null;
  let {p,normal,along,pitch,key}=contact;
  if(key){
   const mesh=groups[key];
   if(!mesh?.visible)return null;
   p.applyQuaternion(mesh.quaternion).addScaledVector(mesh.position,1000);
   normal.applyQuaternion(mesh.quaternion);along.applyQuaternion(mesh.quaternion)
  }
  return {p,normal,along,pitch,key}
 }
 return {s,start:(g,i,b)=>at(src(g,i,b)),end:(g,i)=>at(dst(g,i))}
}
