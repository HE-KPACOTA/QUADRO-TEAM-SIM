// Accessory mockups fitted to each of the six QUADRO display meshes.
// Local dimensions in mm; stylized visual fits, not production drawings.
import * as T from 'three';
import {leds,lockTrim} from './engineering.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const PI=Math.PI,TAU=PI*2,sides=[-1,1];
const vec=p=>new T.Vector3(...p);
const profiles={
 // motor shoe Y, shoe radius, thickness, prop radius, camera Y/Z/W/angle, antenna Y/Z/radius/pitch, deck LED Y
 'type-r':[-8,16,8,63.5, 5,-29,16.8,23, 15,33,8,0, -.4],
 void:[-8,16,8,63.5, 5,-26,16.8,23, 23.8,32,8.5,-27,-.4],
 pyro:[-4.4,14.4,6,38.1, 13,-24,13.7,27, 2,35.6,5.25,0, 3.8],
 vader:[-5,25,17,88.9, 6,-58,20,40, 2,65,8.3,0, 10.2],
 moth26:[-6.5,5.7,2.7,20, 10.15,-7.65,13.9,25, 6.2,15.2,3.55,-13,-2.4],
 solovey:[-11.75,10,5.2,31, 0,-56.2,16,12, 14,57,4,-18,-8.8]
};

// Collect the fittings into a few material batches per accessory. This keeps the
// number of draw calls independent of the number of lens ribs, screws or pixels.
function kit() {
 const pieces=new Map();
 function part(material,geo,at,rotation=[0,0,0]){
  if(!pieces.has(material))pieces.set(material,[]);
  const g=geo.index?geo.toNonIndexed():geo;
  for(const name of Object.keys(g.attributes))if(!['position','normal'].includes(name))g.deleteAttribute(name);
  if(!g.attributes.normal)g.computeVertexNormals();
  const rot=rotation.isQuaternion?rotation:new T.Quaternion().setFromEuler(new T.Euler(...rotation));
  g.applyMatrix4(new T.Matrix4().compose(vec(at),rot,new T.Vector3(1,1,1)));
  pieces.get(material).push(g);
 }
 function box(mat,p,dim,r=0,rot) {
  part(mat,r?new RoundedBoxGeometry(...dim,1,r):new T.BoxGeometry(...dim),p,rot)
 }
 function tube(mat,a,b,r,n=10){
  const u=vec(a),v=vec(b),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().sub(u).normalize());
  part(mat,new T.CylinderGeometry(r,r,v.distanceTo(u),n),u.lerp(v,.5).toArray(),q)
 }
 function band(mat,p,r,h,t,rot=[0,0,0],n=48){
  const bevel=Math.min(t*.29,h*.22);
  const pts=[[r-bevel,-h/2],[r,-h/2+bevel],[r,h/2-bevel],[r-bevel,h/2],[r-t+bevel,h/2],[r-t,h/2-bevel],[r-t,-h/2+bevel],[r-t+bevel,-h/2],[r-bevel,-h/2]].map(a=>new T.Vector2(...a));
  part(mat,new T.LatheGeometry(pts,n),p,rot)
 }
 function finish(slot) {
  const parent=new T.Group();
  parent.name=slot;
  for(const [mat,batch] of pieces) {
   const mesh=new T.Mesh(mergeGeometries(batch,false),mat);
   mesh.userData.slot=slot;
   parent.add(mesh)
  }
  return parent
 }
 return {box,tube,band,part,finish}
}
const common=(color,roughness=.65,metalness=.1)=>new T.MeshStandardMaterial({color,roughness,metalness});

// Single draw for soft camera-aligned light halos. Geometry occludes the lights
// from behind. The shader works without textures or a post-processing pipeline.
function halos(points,uniforms){
 const pos=[],uv=[],seq=[],idx=[];
 for(const [j,{p,size,phase}] of points.entries()){
  for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
   pos.push(...p);uv.push(x,y);seq.push(size,phase)
  }
  const i=j*4;idx.push(i,i+1,i+2,i,i+2,i+3)
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setAttribute('seq',new T.Float32BufferAttribute(seq,2));
 geo.setIndex(idx);
 const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,depthTest:true,
  vertexShader:`
    attribute vec2 seq;
    varying vec2 st;
    varying float power;
    uniform float t, chase, strength;
    void main() {
      st=uv;
      float d=0.5+0.5*cos(6.2831853*(seq.y-t));
      power=strength*mix(1.,.04+.96*d*d*d,chase);
      vec4 v=modelViewMatrix*vec4(position,1.);
      float size=length(modelViewMatrix[0].xyz)*seq.x;
      v.xy+=st*size;
      v.z+=.13*size;
      gl_Position=projectionMatrix*v;
    }
  `,fragmentShader:`
    varying vec2 st;
    varying float power;
    uniform vec3 tint;
    uniform float night;
    void main() {
      float d=dot(st,st);
      if(d>1.) discard;
      float core=exp(-92.*d);
      float halo=exp(-10.*d)*.52+exp(-4.*d)*.21;
      vec3 rgb=mix(tint,vec3(1.),.71*core*min(1.,power));
      float a=clamp(power*(core*.83+halo*(.76+night*.44)),0.,.97);
      gl_FragColor=vec4(rgb,a);
    }
  `});
 const glow=new T.Mesh(geo,mat);
 glow.renderOrder=45;
 glow.raycast=()=>{};
 return glow
}

export function makeEquipment(id,groups,rig){
 const [sy,shoeRadius,sh,rotorRadius,cy,cz,camWidth,tilt,ay,az,ar,at,ly]=profiles[id];
 const r=rig?rig.propD*.5:rotorRadius,sr=rig?Math.max(shoeRadius,rig.motorD*.58):shoeRadius;
 const cw=rig?rig.cam.cw:camWidth;
 const nodes=rig?.nodes||groups.prop.children.filter(n=>n.isGroup).map(o=>o.position.clone().multiplyScalar(1000).toArray());
 const tiny=id==='moth26',boxed=id==='solovey',ducted=tiny||boxed;
 const unit=sr/16;
 const hoop=tiny?22.6:boxed?34.5:Math.max(r*.62,Math.min(r*1.04+1,Math.min(Math.abs(nodes[0][0]),Math.abs(nodes[0][2]))-r*.044));
 const ringY=tiny?4.65:boxed?13.45:nodes[0][1]-.02*r;
 const root=new T.Group();root.name='TPU & LED';root.scale.setScalar(.001);
 const rubber=common(0x10baa7,.52,.025),rib=common(0x0d8078,.69,.01),hard=common(0x141923,.51,.28),chrome=common(0x999fad,.28,.66),white=common(0xe4eff7,.42,.18),gold=common(0xffbe53,.32,.49);
 const u={t:{value:0},chase:{value:0},strength:{value:1},night:{value:0},tint:{value:new T.Color()}};
 const diodes=Array.from({length:16},()=>new T.MeshBasicMaterial());
 const lens=new T.MeshBasicMaterial();
 const fittings={};
 const trims={
  shoes(g){
   for(const [x,_,z] of nodes) {
    const yaw=Math.atan2(x,z),k=unit;
    const radial=(a,d,y)=>[x+Math.sin(yaw+a)*d,y,z+Math.cos(yaw+a)*d];
    g.band(rubber,[x,sy,z],sr,sh,sr*.22,[0,0,0],32);
    g.band(rib,[x,sy-sh*.45,z],sr*.96,sh*.32,sr*.28);
    g.band(rubber,[x,sy-sh*.62,z],sr*.87,sh*.27,sr*.44);
    // Molded skid and vertical energy-absorbing ribs on the exposed outer lip.
    for(let i=-4;i<=4;i++) {
     const a=i*.32;
     g.box(i===0?hard:rubber,radial(a,sr,sy-.06*sh),[k*2.7,sh*1.08,sr*.18],.65*k,[0,yaw+a,0])
    }
    for(const s of sides) {
     g.box(hard,radial(s*.58,sr*.52,sy-sh*.67),[k*4,k*3.7,sr*.98],1.2*k,[0,yaw+s*.58,0]);
     g.box(white,radial(s*.325,sr*1.095,sy),[k*1.28,sh*.52,.24*k],0,[0,yaw+s*.325,0]);
     const bolt=radial(s*1.32,sr*.885,sy+sh*.5);
     g.tube(chrome,bolt,[bolt[0],bolt[1]+.28*k,bolt[2]],k*1.26,9)
    }
   }
  },
  canopy(g){
   const angle=tilt*PI/180, sin=Math.sin(angle),cos=Math.cos(angle);
   const p=(x,y,d)=>[x*cw,cy+(d*sin+y*cos)*cw,cz+(-d*cos+y*sin)*cw];
   const q=[angle-PI*.5,0,0];
   // Raised lip with exposed lens, sacrificial inner gasket and lens fluting.
   g.band(rubber,p(0,0,.393),cw*.626,cw*.326,cw*.177,q);
   g.band(rib,p(0,0,.567),cw*.59,cw*.045,cw*.143,q);
   g.band(rubber,p(0,0,.598),cw*.582,cw*.053,cw*.135,q);
   g.band(hard,p(0,0,.62),cw*.496,cw*.043,cw*.086,q);
   for(let j=0;j<20;j++){
    const a=TAU*j/20,x=.617*Math.cos(a),y=.617*Math.sin(a);
    g.tube(rubber,p(x,y,.269),p(x,y,.51),cw*.037,7)
   }
   for(const s of sides) {
    const w=boxed||tiny?.555:.686;
    const point=(x,y,d)=>p(s*x,y,d);
    g.tube(rubber,point(.45,.32,.46),point(w,.44,-.15),cw*.119);
    g.tube(rubber,point(.46,-.31,.45),point(w,-.46,-.18),cw*.126);
    g.box(rubber,point(w,0,-.091),[cw*.173,cw*1.094,cw*.457],.065*cw,[angle,0,0]);
    g.tube(hard,point(w,.01,-.05),point(w+.104,.01,-.05),cw*.174,18);
    g.tube(chrome,point(w+.104,.01,-.05),point(w+.12,.01,-.05),cw*.104,8);
    g.tube(hard,point(w+.12,.01,-.05),point(w+.124,.01,-.05),cw*.044,6)
   }
  },
  mount(g){
   const theta=at*PI/180,p=(x,y,z)=>[x*ar,ay+ar*(y*Math.cos(theta)-z*Math.sin(theta)),az+ar*(y*Math.sin(theta)+z*Math.cos(theta))];
   const q=[theta+PI/2,0,0];
   g.band(rubber,p(0,0,.19),ar*1.32,ar*1.2,ar*.45,q);
   g.band(hard,p(0,0,.57),ar*1.35,ar*.176,ar*.35,q);
   for(const s of sides){
    g.tube(rubber,p(s*.94,-.44,.33),p(s*1.48,-1.2,-.77),ar*.305);
    g.tube(rubber,p(s*1,.29,-.16),p(s*1.48,-1.2,-.77),ar*.225);
    g.box(rubber,p(s*1.5,-1.32,-.77),[ar*.87,ar*.42,ar*1.13],ar*.12,[theta,0,0]);
    g.tube(chrome,p(s*1.5,-1.14,-.94),p(s*1.5,-1.018,-.94),ar*.19,8)
   }
  },
  guard(g){
   for(const [x,_,z] of nodes){
    const y=ringY,h=ducted?r*.085:r*.124,thick=r*.044;
    g.band(rubber,[x,y,z],hoop+thick*.6,h,thick,[0,0,0],64);
    g.band(rib,[x,y-h*.42,z],hoop+thick*.69,h*.32,thick*1.4,[0,0,0],64);
    if(!ducted) support(g,x,z,ringY-h*.4,hard,rubber);
    const yaw=Math.atan2(x,z);
    for(let j=-1;j<=1;j++){
     const a=yaw+j*.19,rad=hoop+thick*.73;
     g.box(j===0?hard:white,[x+Math.sin(a)*rad,y,z+Math.cos(a)*rad],[r*.119,h*.62,r*.019],r*.008,[0,a,0])
    }
   }
  }
 };
 // Auxiliary modules share the host frame's display proportions. These mounts
 // communicate location in the prototype, not engineering clearances.
 const ink=common(0x282e39,.51,.25),wire=common(0xe74413,.55,.09),glass=common(0x204566,.12,.43),pcb=common(0x15564b,.51,.26),camGlass=common(0x070912,.24,.14);
 const [roof,centre,half,batteryY,batteryW,batteryH,strapZ]={
  'type-r':[19,8,17,-32,37.8,33.6,-15],
  void:[19,10,17,-32,37.8,33.6,-15],
  moth26:[18.5,0,9,-10,14.2,9,0],
  solovey:[34,-17,13,22,25,20,-16],
  pyro:[23,0,10,-15,25.9,19.5,-12],
  vader:[27,17,21,-22,35,14.5,-15]
 }[id];
 const scale=tiny?.48:boxed?.73:id==='pyro'?.736:id==='vader'?1.24:1;
 const extra={
  gps(g){
   const k=scale,y=ay+ar*1.6+k*7,z=az+ar+11*k;
   const p=(a,b,c)=>[a*k,y+k*b,z+k*c];
   for(const s of sides)g.tube(hard,[s*ar*1.1,ay-ar,az-5*k],p(s*6,-1,0),1.27*k);
   g.box(hard,p(0,0,0),[19*k,3*k,19*k],1.2*k);
   g.box(pcb,p(0,2,0),[17.4*k,1.35*k,17.4*k],.45*k);
   g.box(white,p(0,4.35,0),[15.2*k,3.8*k,15.2*k],.8*k);
   g.box(gold,p(0,6.35,0),[12.6*k,.32*k,12.6*k],.1*k);
   g.tube(chrome,p(0,6.39,-1.7),p(0,6.9,-1.7),.97*k);
   for(const s of sides)g.box(rubber,p(s*8.9,2,0),[2*k,5.5*k,6.5*k],.7*k)
  },
  action(g){
   const k=scale,angle=.26;
   const nose={'type-r':-35.5,void:-34,vader:-55}[id];
   const center=nose||centre;
   if(nose)for(const sign of sides){
    const x=sign*9.5*k;
    g.box(hard,[x,roof+.35*k,nose+8*k],[3.25*k,3*k,24*k],.65*k);
    g.tube(chrome,[x,roof+1*k,nose+16*k],[x,roof+2.42*k,nose+16*k],1.28*k,8)
   }
   const y=roof+k*21.6;
   const p=(x,dy,dz)=>[x*k,y+k*(dy*Math.cos(angle)-dz*Math.sin(angle)),center+k*(dz*Math.cos(angle)+dy*Math.sin(angle))];
   const box=(mat,x,dy,dz,w,h,d,r)=>g.box(mat,p(x,dy,dz),[w*k,h*k,d*k],r*k,[angle,0,0]);
   // Angle-adjustable camera body, friction hinge, textured grip and LCD.
   for(const s of sides){
    g.box(hard,[s*5.2*k,roof+3.1*k,center],[4*k,8.6*k,9*k],1.1*k);
    g.tube(chrome,[s*7*k,roof+5*k,center],[s*9*k,roof+5*k,center],2.24*k)
   }
   g.box(rubber,[0,roof+1*k,center],[21*k,2.4*k,14*k],.8*k);
   box(hard,0,-13.6,0,6.55,7,8,1.5);
   box(ink,0,0,0,41,26,15,2.5);
   box(hard,0,0,2.6,41.8,26.8,6,1.85);
   box(glass,0,.2,7.53,36.4,21,.56,.27);
   box(camGlass,-11,2.2,-7.42,14,12,1.27,.86);
   box(glass,-11,2.2,-8.13,11.9,9.7,.32,.13);
   box(wire,-15,-6.8,-7.57,5,1.6,.6,.21);
   for(let j=0;j<4;j++)box(white,-9.6+j*1.8,-6.8,-7.57,1.16,1.6,.6,.21);
   box(hard,9,2.65,-9,18.9,18.9,7.6,2.2);
   for(const [z,r,mat] of [[-13,8.3,ink],[-13.55,7.6,camGlass],[-14.3,6.3,glass],[-14.6,4.5,camGlass],[-14.8,3.29,glass]])g.tube(mat,p(9,2.65,z+1),p(9,2.65,z),r*k,24);
   g.tube(white,p(11.9,5.9,-14.5),p(11.9,5.9,-14.8),.9*k);
   box(wire,11,13.43,0,7.2,1.6,4,.65);
   for(let j=0;j<6;j++)box(ink,-15+j*1.52,13.43,0,.75,.22,4,.11);
  },
  buzzer(g){
   const k=scale,x=-half-2.95*k,y=cy-4*k,z=0;
   g.box(hard,[x,y,z],[7*k,14*k,13*k],1.5*k);
   g.tube(ink,[x-2*k,y,z],[x-6*k,y,z],5.79*k,20);
   g.tube(chrome,[x-6*k,y,z],[x-6.3*k,y,z],4.6*k,20);
   g.tube(camGlass,[x-6.25*k,y,z],[x-6.51*k,y,z],2.04*k,14)
  },
  cap(g){
   const k=scale,x=half+4.32*k;
   const y=cy-3*k,z=8*k;
   g.tube(ink,[x,y,z-8*k],[x,y,z+8*k],5.12*k,24);
   g.tube(white,[x,y,z+5.1*k],[x,y,z+6.48*k],5.19*k,24);
   g.tube(chrome,[x,y,z+7.9*k],[x,y,z+8.5*k],4.73*k,24);
   for(const s of sides)g.tube(chrome,[x,y+s*2*k,z-7.9*k],[half*.77,y+s*2*k,z-12*k],.49*k)
  },
  strap(g){
   const k=scale,w=batteryW,h=batteryH,z=strapZ,y=batteryY;
   for(const s of sides){
    g.box(hard,[0,y+s*h*.5,z],[w,2.5*k,8*k],.81*k);
    g.box(hard,[s*w*.5,y,z],[2.65*k,h+1.5*k,8*k],.81*k);
    g.box(rubber,[s*(w*.5+k),y,z],[k,h*.7,6*k],.31*k)
   }
   g.box(ink,[0,y-h*.5-k,z],[14*k,2*k,9.5*k],.54*k);
   for(let j=-1;j<2;j++)g.box(white,[j*3.4*k,y-h*.5-2*k,z],[1.2*k,k*.25,5.28*k],0,[0,.33,0]);
  },
  antenna(g){
   const k=scale,tip=[-half*.84,ay+24*k,az-1*k];
   g.tube(hard,[-half*.72,ay-ar,az*.53],tip,1.16*k);
   const p=a=>[tip[0]+a*k,tip[1],tip[2]];
   g.tube(ink,p(-19),p(19),1.44*k);
   g.tube(rubber,p(-3),p(3),2.64*k);
   for(const s of sides)g.tube(hard,p(s*17.82),p(s*20),1.85*k)
  },
  hardware(g){
   const k=scale;
   for(const s of sides)for(const d of sides){
    const x=s*half*.815,z=centre*.36+d*12*k;
    g.tube(gold,[x,cy-7*k,z],[x,roof-1.6*k,z],1.72*k,6);
    g.tube(ink,[x,roof-1.6*k,z],[x,roof+1.4*k,z],2.53*k,10);
    g.tube(chrome,[x,roof+1*k,z],[x,roof+1.76*k,z],1.62*k,6);
   }
  },
  leads(g){
   const k=scale;
   for(const s of sides){
    const a=[half*.65,cy+3*k*s,centre];
    const b=[half+7.1*k,cy-1*k+2*k*s,centre+11*k];
    const c=[half+5.2*k,cy+4*k+2*k*s,centre+18*k];
    g.tube(s===1?wire:hard,a,b,1.33*k);g.tube(s===1?wire:hard,b,c,1.33*k)
   }
   g.box(gold,[half+5.2*k,cy+4*k,centre+19.7*k],[6.7*k,8.6*k,6*k],1.1*k)
  }
 };
 function support(g,x,z,y,arm,lug) {
  for(let i=0;i<4;i++) {
   const a=PI*.5*i+.42,at=(d,h)=>[x+Math.sin(a)*d,h,z+Math.cos(a)*d];
   const p=at(sr*.5,sy-sh*.44),q=at(hoop*.92,sy-sh*.12),s=at(hoop,y);
   g.tube(arm,p,q,r*.022);
   g.tube(lug,q,s,r*.021);
   g.box(lug,s,[r*.11,r*.065,r*.056],r*.012,[0,a,0]);
  }
 }
 function strip(type){
  const g=kit(),points=[];
  const light=(p,size,phase,dims,rot)=>{
   const j=Math.round(phase*16)%16;
   g.box(diodes[j],p,dims,0,rot);
   points.push({p,size,phase:j/16})
  };
  if(type==='arm')for(const [x,_,z] of nodes){
   const angle=Math.atan2(x,z),d=Math.hypot(x,z);
   const p=(t,y,h=0)=>[x*t+h*z/d,y,z*t-h*x/d];
   const start=tiny?.44:boxed?.26:.232,end=tiny?.85:boxed?.795:.801,m=(start+end)*.5;
   const side=ducted?0:3*unit*Math.sign(x*z);
   const dims=[unit*8.6,unit*2.25,d*(end-start)+4*unit];
   const rot=[0,angle,0];
   g.box(hard,p(m,ly,side),dims,unit*.85,rot);
   g.box(lens,p(m,ly+unit,side),[unit*6.4,unit*1.04,d*(end-start)+unit*2],0,rot);
   const count=leds.arm[1]/4;
   for(let i=0;i<count;i++){
    const progress=i/(count-1),t=start+(end-start)*progress;
    light(p(t,ly+2.18*unit,side),20*unit,progress*.68,[unit*5.5,unit*2.18,unit*5.68],rot);
    for(const s of sides)g.box(gold,p(t,ly+1.16*unit,side+s*3.53*unit),[unit*.78,unit*.25,unit*1.74],0,rot)
   }
  }
  if(type==='rear'&&rig?.fdm?.led){
   const {at,q}=rig.fdm.led;
   const p=(x,z)=>new T.Vector3(x,0,z).applyQuaternion(q).add(at).toArray();
   g.box(hard,p(0,.45),[22,5,.9],.22,q);
   for(let j=0;j<4;j++){
    const x=-7.65+5.1*j;
    g.box(white,p(x,1.43),[3.9,3.85,1.08],.2,q);
    light(p(x,2.1),12,j*.25,[3.49,3.46,.28],q)
   }
  }else if(type==='rear'){
   const k=tiny?.52:boxed?.84:unit;
   const depth=az+ar*.28,ey=ay+1.49*ar+2.8*k;
   const p=(x,y=0,z=0)=>[x*k,ey+y*k,depth+z*k];
   g.box(hard,p(0,-1),[49*k,7.8*k,10.4*k],2.2*k);
   g.box(lens,p(0,.84),[45*k,5.7*k,10.8*k],1.7*k);
   for(const s of sides) {
    g.tube(hard,[s*1.39*ar,ay-ar,az-ar*.7],p(s*15,-2.2),k*1.82);
    g.box(hard,p(s*23.4),[4*k,8.8*k,11.3*k],1.1*k);
    g.tube(chrome,p(s*23.4,4.2),p(s*23.4,4.6),1.25*k,8)
   }
   for(let j=0;j<leds.rear[1];j++){
    const x=(j-2.5)*7.1;
    light(p(x,1,1.1),k*23,j*.11,[5.99*k,6.21*k,9.79*k]);
   }
  }
  if(type==='ring')for(const [x,_,z] of nodes){
   const y=ringY+.074*r;
   g.band(hard,[x,y-r*.033,z],hoop+r*.031,r*.059,r*.061,[0,0,0],64);
   g.band(lens,[x,y,z],hoop+r*.034,r*.047,r*.067,[0,0,0],64);
   if(!ducted)support(g,x,z,y-r*.059,hard,hard);
   const count=leds.ring[1]/4;
   for(let i=0;i<count;i++){
    const phase=i/count,a=TAU*phase;
    light([x+hoop*Math.sin(a),y+r*.016,z+hoop*Math.cos(a)],.46*r,phase,[r*.157,r*.056,r*.077],[0,a,0])
   }
  }
  const model=g.finish('led');
  model.add(halos(points,u));return model
 }
 let state={},last=null,active=false,strapOn=false;
 const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')||{matches:true};
 const tint=new T.Color(),mixed=new T.Color(),ice=new T.Color(0xffffff),off=new T.Color(0x31343b);
 function update(b,now){
  state=b.led||{};strapOn=!!b.extras?.strap;
  rubber.color.set(b.trim?.color||'#03babb');
  rib.color.copy(rubber.color).multiplyScalar(.47);
  for(const key of Object.keys(trims)){
   const on=!!b.trim?.[key]&&!lockTrim(b,key);
   if(on&&!fittings[key]){
    const g=kit();trims[key](g);fittings[key]=g.finish('trim');root.add(fittings[key])
   }
   if(fittings[key])fittings[key].visible=on;
  }
  for(const key of Object.keys(extra)){
   const on=!!b.extras?.[key];
   if(on&&!fittings[key]){
    const g=kit();extra[key](g);fittings[key]=g.finish('extras');root.add(fittings[key])
   }
   if(fittings[key])fittings[key].visible=on;
  }
  if(fittings.canopy){
   const tilt=(b.layout?.tilt||0)*PI/180,mesh=fittings.canopy;
   mesh.rotation.x=tilt;
   mesh.position.set(0,cy*(1-Math.cos(tilt))+cz*Math.sin(tilt),cz*(1-Math.cos(tilt))-cy*Math.sin(tilt))
  }
  const type=state.type;
  if(last)last.visible=false;
  active=['arm','rear','ring'].includes(type);
  if(active){
   if(!fittings[type]){fittings[type]=strip(type);root.add(fittings[type])}
   last=fittings[type];last.visible=true;
   tint.set(state.color||'#00ffdb');
   u.tint.value.copy(tint).convertLinearToSRGB();
  } else last=null;
  u.night.value=state.night?1:0;
  tick(now);
 }
 function tick(now){
  if(!active)return;
  const time=reduced.matches?0:now*.000525;
  const pulse=state.effect==='pulse'&&!reduced.matches?.57+.43*Math.cos(TAU*time):1;
  const chase=state.effect==='chase'&&!reduced.matches;
  const brightness=T.MathUtils.clamp(state.brightness??.9,0,1)*pulse;
  u.strength.value=brightness*(state.night?1.12:.9);
  u.chase.value=chase?1:0;u.t.value=time;
  lens.color.copy(off).lerp(tint,brightness*(chase?.072:state.night?.4:.37));
  diodes.forEach((m,j)=>{
   const intensity=brightness*(chase?.042+.958*Math.pow(.5+.5*Math.cos(TAU*(j/16-time)),3):1);
   mixed.copy(tint).lerp(ice,intensity*(state.night?.45:.1));
   m.color.copy(off).lerp(mixed,intensity)
  })
 }
 return {root,update,tick,
  positionPack(group){
   if(!fittings.strap)return;
   fittings.strap.position.copy(group.position).multiplyScalar(1000);
   if(rig?.pack){
    const c=rig.pack;
    const kX=(c.w+1.6*scale)/batteryW,kY=(c.h+1.6*scale)/batteryH;
    fittings.strap.scale.set(kX,kY,1);
    fittings.strap.position.y+=c.y-batteryY*kY;
   } else fittings.strap.scale.z=group.scale.z;
   fittings.strap.visible=strapOn&&group.visible
  },
  active:()=>Object.values(fittings).filter(o=>o.visible),
  animated:()=>active&&!reduced.matches&&['pulse','chase'].includes(state.effect)&&(state.brightness??.9)>0
 }
}
