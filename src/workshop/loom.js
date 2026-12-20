import * as T from 'three';
import {terminals} from './loom-contacts.js';

const V=(...xyz)=>new T.Vector3(...xyz);
const TAU=Math.PI*2,Y=V(0,1,0),identity=new T.Quaternion(),tmp=new T.Matrix4(),ink=new T.Color();
const clamp=T.MathUtils.clamp;
const sides=8,rings=30;
const sleeve=new T.Color(0x252a35),copper=new T.Color(0xe6934e),nickel=new T.Color(0xd8dfe8),mutedInk=new T.Color(0x919aa8);
const tint=c=>new T.Color(typeof c==='string'&&/^#[a-f0-9]{6}$/i.test(c)?c:'#53617b');
const jointColor={good:0xd9e4f0,cold:0x878792,bridge:0xbab5b9,burnt:0x5c3022};
const section=Array.from({length:sides},(_,i)=>[Math.cos(TAU*i/sides),Math.sin(TAU*i/sides)]);
const conductor=(g,w)=>({slot:'solder',groupId:g.id,wireId:w?.id||''});
// One reusable mesh per wire. Parallel transport keeps a circular jacket
// continuous even as a module rotates and a lead folds back over itself.
function tube(){
 const geo=new T.BufferGeometry(),faces=[];
 for(const a of ['position','normal','color'])geo.setAttribute(a,new T.BufferAttribute(new Float32Array((rings+1)*sides*3),3).setUsage(T.DynamicDrawUsage));
 for(let j=0;j<rings;j++)for(let i=0;i<sides;i++){
  const n=j*sides+i,next=j*sides+(i+1)%sides;
  faces.push(n,next,n+sides,next,next+sides,n+sides)
 }
 geo.setIndex(faces);return geo
}
function jacket(mesh,points,r,color,dim,preview){
 const geo=mesh.geometry,{position,normal,color:paint}=geo.attributes;
 const spline=new T.CatmullRomCurve3(points,false,'centripetal');
 const centers=[],distances=[0];
 for(let i=0;i<=rings;i++){
  const u=i/rings,point=spline.getPoint(u*u*(3-2*u));
  centers.push(point);
  if(i)distances.push(distances[i-1]+point.distanceTo(centers[i-1]))
 }
 const axis=V(),uAxis=V(),vAxis=V(),N=V(),C=new T.Color();
 const span=distances[rings];
 for(let j=0;j<=rings;j++){
  const center=centers[j],d=Math.min(distances[j],span-distances[j])/Math.max(.05,r);
  axis.subVectors(centers[Math.min(j+1,rings)],centers[Math.max(0,j-1)]).normalize();
  if(j===0||Math.abs(uAxis.dot(axis))>.985)uAxis.set(0,1,0),Math.abs(axis.y)>.96&&uAxis.set(1,0,0);
  vAxis.crossVectors(axis,uAxis).normalize();uAxis.crossVectors(vAxis,axis).normalize();
  let width=r;
  C.copy(color);
  if(d<1.88){C.copy(copper);width*=.69}
  else if(d<2.25){C.copy(nickel);width*=.98}
  else if(d<4.25){C.copy(sleeve).lerp(color,.12);width*=1.17}
  else if(d<4.8){C.lerp(nickel,.34);width*=1.08}
  else if(preview&&j%5===0)C.lerp(nickel,.78);
  if(dim)C.lerp(mutedInk,.64);
  else C.multiplyScalar(mesh.material.depthTest?1.26:1.75);
  for(let i=0;i<sides;i++){
   const k=j*sides+i;
   N.copy(uAxis).multiplyScalar(section[i][0]).addScaledVector(vAxis,section[i][1]);
   normal.setXYZ(k,N.x,N.y,N.z);
   position.setXYZ(k,center.x+width*N.x,center.y+width*N.y,center.z+width*N.z);
   paint.setXYZ(k,C.r,C.g,C.b)
  }
 }
 for(const a of [position,normal,paint])a.needsUpdate=true;
 geo.computeBoundingBox();geo.computeBoundingSphere()
}
function routePath(g,route,from,to,s,shift,spread,radius){
 const a=from.p.clone().addScaledVector(Y,.22*radius),b=to.p.clone().addScaledVector(Y,.58*radius);
 const motor=/^m[1-4]$/.test(g.id),battery=g.id==='bat',stack=g.id==='stack';
 const turn=route==='left'?-1:route==='right'?1:0;
 const d=Math.max(1,a.distanceTo(b)),run=Math.min(.18*d,(motor?11:battery?9:5)*s);
 const head=a.clone().addScaledVector(from.normal,run).addScaledVector(Y,Math.min(run*.39,1.58*s));
 const tail=b.clone().addScaledVector(to.normal,run).addScaledVector(Y,Math.min(run*.64,2.38*s));
 const center=a.clone().lerp(b,.5);
 if(motor){
  const m=motor&&Math.sign(a.x*a.z);
  center.y-=Math.min(2.5*s,spread*6*s);
  center.addScaledVector(from.along,shift*spread*1.04*s+m*turn*(8+9*spread)*s);
  const mid=head.clone().lerp(center,.42);
  mid.y=head.y+(center.y-head.y)*.14;mid.addScaledVector(from.along,turn*2.7*s);
  return [a,head,mid,center,tail,b]
 }
 const side={cam:1,rx:-1,vtx:-1,stack:1,gps:-1,led:-1,buzzer:-1,cap:1,bat:1}[g.id]||1;
 const travel=s*(turn?15+16*spread:5+6*spread);
 if(stack){
  center.x+=turn*(16+14*spread)*s+shift*1.48*s*spread;
  center.z=Math.min(a.z,b.z)-(7.1+spread*10+shift*.29)*s;
  center.y+=shift*.43*s
 }else if(battery){
  center.x+=(turn||side)*(turn?1.42:1)*travel+shift*spread*3*s;
  center.z=Math.max(a.z,b.z)+(6+shift*2.1)*s;
  center.y+=(a.y>b.y?-1:1)*shift*spread*3.1*s
 }else{
  center.x+=(turn||side)*travel+(shift*1.65*s*spread);
  center.z+=(g.id==='cam'?-1:1)*s*(4.6+7.5*spread+shift*1.47);
  center.y+=s*((g.id==='cam'?6:4.85)+(g.id==='vtx'?9:4)*spread+shift*1.25)
  if(g.id==='rx'){
   center.x+=10*s*spread;
   center.y-=14*s*spread;
   center.z-=18*s*spread
  }
 }
 const out=head.clone().lerp(center,.49),enter=tail.clone().lerp(center,.48);
 if(battery){out.z+=5*s;enter.z+=5*s}
 else if(stack){out.z-=2.2*s;enter.z-=2.2*s}
 else{out.y+=s*(1.71+spread*3.5);enter.y+=s*(1.17+spread*1.8)}
 return [a,head,out,center,enter,tail,b]
}

export function loomFor(groups,rig,parts){
 const root=new T.Group();root.name='Display loom';root.scale.setScalar(.001);
 const anchors=terminals(groups,rig,parts),s=anchors.s;
 let stamp='',alive=0;const leads=[];
 const brushed=new T.MeshStandardMaterial({roughness:.31,metalness:.39});
 const bright=new T.MeshStandardMaterial({roughness:.19,metalness:.56});
 const matte=new T.MeshStandardMaterial({roughness:.624,metalness:.16});
 const guide=new T.MeshBasicMaterial({transparent:true,opacity:.85,depthWrite:false,depthTest:false,side:T.DoubleSide});
 const rubber=new T.MeshStandardMaterial({vertexColors:true,roughness:.4,metalness:.07,side:T.DoubleSide});
 const muted=rubber.clone();muted.transparent=true;muted.opacity=.22;muted.depthWrite=false;
 const active=rubber.clone();active.roughness=.28;
 // Show the selected signal as a continuous trace, including the short
 // stretches inside a shroud or underneath the stack.
 active.transparent=true;active.depthWrite=false;active.depthTest=false;
 active.side=T.FrontSide;
 const batches=[];
 function batch(geometry,material){
  const m=new T.InstancedMesh(geometry,material,256);m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.userData.ids=[];if(material===guide)m.renderOrder=33;
  root.add(m);batches.push(m);
  return (key,p,scale,col,q=identity)=>{
   if(m.count>=256)return;
   const i=m.count++;tmp.compose(p,q,scale);m.setMatrixAt(i,tmp);
   m.setColorAt(i,ink.set(col));m.userData.ids[i]=key
  }
 }
 const tab=batch(new T.BoxGeometry(1,1,1),brushed);
 const pad=batch(new T.CylinderGeometry(.91,1,1,14),brushed);
 const bead=batch(new T.SphereGeometry(1,10,7),bright);
 const rough=batch(new T.DodecahedronGeometry(1,0),matte);
 const marker=batch(new T.RingGeometry(.8,1,36).rotateX(-Math.PI*.5),guide);
 const orient=new T.Quaternion(),rot=V(1,0,0);
 function landed(c,key,r,quality,dim,selected,preview,color){
  const scale=Math.min(c.pitch*.45,r*1.66);
  const center=c.p;
  orient.setFromUnitVectors(rot,c.along);
  const metal=dim?0x918778:quality==='burnt'?0x894026:0xffbb39;
  tab(key,center,V(scale*1.41,.4*s,scale*2.47),metal,orient);
  pad(key,center.clone().addScaledVector(Y,.21*s),V(scale,.29*s,scale),metal);
  if(quality&&!preview){
   const cold=quality==='cold'||quality==='burnt';
   const solder=cold?rough:bead;
   solder(key,center.clone().addScaledVector(Y,.45*s),V(scale*.814,scale*(cold?.91:.58),scale*.88),dim?0x8c949d:jointColor[quality]||0xd8e3f1);
   if(quality==='bridge')bead(key,center.clone().addScaledVector(c.along,c.pitch*.47).addScaledVector(Y,.56*s),V(c.pitch*.625,scale*.43,scale*.59),0xa7a0a9,orient)
  }
  if(selected){
   const x=Math.max(3.43*s,scale*1.61);
   const p=center.clone().addScaledVector(Y,.89*s);
   marker(key,p,V(x,x,x),color);
   marker(key,p,V(x*.716,x*.716,x*.716),0xf8fdff)
  }
 }
 function update(data,b,t,work,trace,hidden){
  root.visible=!hidden&&data.length>0;
  if(!root.visible)return;
  const key=JSON.stringify([t,work,trace,b.layout,b.stackGap,b.led?.night,b.led?.type,b.p,data.map(g=>[g.id,g.dst,g.pads.map(p=>p.id),g.wires.map(w=>[w.id,w.target,w.quality,w.color,w.route])])]);
  if(key===stamp)return;
  stamp=key;alive=0;
  for(const m of batches){m.count=0;m.userData.ids.length=0}
  const picked=trace?.groupId,which=trace?.wireId,night=b.led?.night;
  rubber.emissive.setHex(night?0x09131f:0x020304);
  active.emissive.setHex(night?0x162432:0x070b0e);
  const factor=work?1.17+.27*t:1+.16*t;
  for(const g of data){
   const focus=picked===g.id,subdued=picked&&!focus;
   const options=new Map();
   const strength=g.id==='bat'?1.46:/^m[1-4]$/.test(g.id)?.819:g.id==='cap'?.9:.633;
   const normalR=strength*s*factor;
   const wires=g.wires.map((w,i)=>{
    const start=anchors.start(g,i,b),selected=focus&&which===w.id;
    const target=selected&&trace.previewTarget||w.target;
    const to=g.pads.findIndex(p=>p.id===target);
    const color=tint(selected&&trace.previewColor||w.color||w.defColor);
    const preview=selected&&!!trace.previewTarget;
    const mode=selected&&trace.route||w.route;
    const highlight=focus&&(!which||selected);
    const dim=subdued||focus&&which&&!selected;
    const wire={w,start,to,color,preview,mode,highlight,dim,selected,key:conductor(g,w)};
    if(to>=0&&(selected||!options.has(to)))options.set(to,wire);
    return wire
   });
   const pads=g.pads.map((p,i)=>{
    const c=anchors.end(g,i),wire=options.get(i);
    if(c){
     const key=wire?.key||conductor(g);
     landed(c,key,normalR,wire?.w.quality||null,wire?.dim??subdued,wire?.selected,wire?.preview,wire?.preview?0x00d7b4:0xffb52b)
    }
    return c
   });
   for(const [i,wire] of wires.entries()){
    const {w,start,to,key,color,preview,mode,highlight,dim,selected}=wire;
    if(!start)continue;
    landed(start,key,normalR,to<0?null:'good',dim,selected,preview,preview?0x00d7b4:0xffb52b);
    const end=pads[to];if(!end)continue;
    let mesh=leads[alive];
    if(!mesh){
     mesh=new T.Mesh(tube(),rubber);mesh.name='Silicone lead';root.add(mesh);leads.push(mesh)
    }
    alive++;mesh.visible=true;mesh.userData=key;
    mesh.material=highlight?active:dim?muted:rubber;
    mesh.renderOrder=highlight?31:0;
    const r=normalR*(selected?1.75:highlight?1.31:dim?.77:1);
    const points=routePath(g,mode,start,end,s,i-(g.wires.length-1)*.5,t,r);
    jacket(mesh,points,r,color,dim,preview)
   }
  }
  for(const m of batches){
   m.visible=m.count>0;
   if(!m.visible)continue;
   m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;
   m.computeBoundingSphere()
  }
  for(let i=alive;i<leads.length;i++)leads[i].visible=false
 }
 return {root,update,visible:()=>root.visible?root.children.filter(o=>o.visible):[],
  dispose(){
   root.removeFromParent();
   for(const m of root.children){m.geometry.dispose();if(m.isInstancedMesh)m.dispose()}
   for(const m of [brushed,bright,matte,guide,rubber,muted,active])m.dispose();
  }}
}
