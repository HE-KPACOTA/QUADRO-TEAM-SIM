import * as T from 'three';
import {buildModel} from './parts/geometry.js';
import {placement,substrate} from './fc-mesh.js';

// Visual envelopes in local millimetres. Antennas remain outside the specified board size.
// The face layout is decorative. No trace, connector or landing is an electrical pinout.
const seat={
  'type-r':[[0,11,2,32,32],[0,1.3,18.3,15,8.5],[0,15,49]],
  void:[[0,11,2,32,32],[0,1.3,18.3,15,8.5],[0,26,36]],
  moth26:[[0,5,7,13,9],[0,-3.5,7,11,9],[0,9,30]],
  pyro:[[0,5.1,19,14,10],[0,-2.5,19,12,10],[0,2,43]],
  vader:[[0,8,34,32,28],[0,-5,40,25,20],[0,2,75]],
  solovey:[[0,2,24,17,18],[0,-3,-23,14,13],[0,43,68]]
};
const antennas={'type-r':[-24,9,47],void:[0,21,0],pyro:[-17,2,38],moth26:[0,0,20],vader:[0,0,62],solovey:[0,0,-38]};
const number=(n,x)=>+n>.01&&+n<=200?+n:x;
export function auxMesh(kind,profile,original,id,external=false){
  const p=profile||{}, rx=kind==='rx',esc=kind==='esc',vtx=kind==='vtx';
  if(!esc&&!rx&&!vtx)throw Error('Unknown electronics group');
  const aux=seat[id]||seat['type-r'],loc=aux[+rx],stock=placement(original);
  const c=!original?new T.Vector3():esc?stock.center:new T.Vector3(...loc);
  const isSmall=id==='moth26'||id==='pyro';
  const dim=id==='pyro'?25:stock.size.x||35;
  const w=number(p.width,esc?dim:loc[3]),l=number(p.length,esc?(id==='pyro'?25:stock.size.z||35):loc[4]);
  const d=Math.min(w,l),h=number(p.height,Math.min(rx?3:esc?6:5,d*.21));
  const color=/^#[0-9a-f]{6}$/i.test(p.color)?p.color:esc?0x192331:vtx?0x223043:0x145046;
  const builtin=rx&&/RP2|встроенн.+антенн|ceramic/i.test([p.name,p.summary].join(' '));
  const pitch=number(p.mount,rx||vtx&&d<19?0:d*.77);
  const bore=number(p.hole,Math.min(d*.1,pitch>26?4:2.9));
  const valid=pitch>bore+.2&&pitch+bore<d;
  const gap=valid?(d-pitch-bore)/2:d*.09;
  const bevel=valid?Math.min(d*.1,gap*.86+bore*.5):d*.075;
  const group=buildModel(g=>{
    g.slot(kind);
    const gold=g.mat(0xf7b641,.33,.31),metal=g.mat(0xa6afbb,.35,.41),shell=g.mat(color,.47,.19);
    const ink=0x141820,pale=0xe6e4da, gray=0x3e4654;
    substrate(g,w,l,shell,gold,valid,pitch,bore,bevel,gap);
    const sx=w/40,sz=l/40;
    const k=valid?Math.min(1,(pitch-bore)*1.48/Math.max(w,l)):1;
    const block=(m,x,y,z,u,v,t,r=0,a=0)=>g.box(m,[x*sx*k,y,z*sz*k],[u*sx*k,v,t*sz*k],r*Math.min(sx,sz)*k).rotation.y=a;
    const chip=(x,z,u,v,n=5)=>{
      block(ink,x,1.21,z,u,1.24,v,.28);
      for(const q of [-1,1]) for(let i=0;i<n;i++){
        const f=((i+.5)/n-.5)*.84;
        block(metal,x+q*(u/2+.24),.83,z+v*f,.67,.37,.31);
        block(metal,x+u*f,.83,z+q*(v/2+.24),.31,.37,.67);
      }
      block(0x88969e,x,1.84,z,u*.6,.08,.23);
      block(0x798590,x,1.84,z+.57,u*.45,.08,.22);
      block(pale,x-u*.33,1.84,z-v*.32,.36,.065,.36);
    };
    const dec=(x,z,tan=false)=>{
      block(tan?0xb39c77:gray,x,1,z,1.39,.75,.91);
      for(const s of [-1,1])block(metal,x+s*.84,1,z,.39,.83,.95);
    };
    const header=(x,z,side,n)=>{
      block(pale,x,side*1.63,z,n*1.55,2.1,3.54,.18);
      block(ink,x,side*2.675,z,n*1.39,.07,2.70);
      for(let j=0;j<n;j++)block(gold,x+(j-(n-1)/2)*1.37,side*2.705,z,.52,.06,1.93);
    };
    if(esc){
      // Three broad landing bars per channel flank banks of dark switching packages.
      for(const q of [-1,1])for(const s of [-1,1]){
        for(let i=0;i<3;i++){
          const z=q*(2.5+i*3.84);
          for(const face of [-1,1]){
            block(gold,s*17.53,face*.735,z,4.35,.29,3.18,.19);
            block(0x1b2430,s*10.91,face*1.29,z*.93,5.5,1.36,3.05,.23);
            block(gray,s*10.91,face*1.97,z*.93,4.73,.14,2.49);
            for(let j=-1;j<2;j++)block(metal,s*14.23,face*.85,z*.93+.75*j,1.13,.53,.44);
          }
          dec(s*6.28,z*.91,i===1);
        }
        chip(s*3.19,q*4.76,3.98,5.67,4);
        for(let j=0;j<4;j++)dec(s*(j*2.19+1.23),q*11.88,true);
        block(0x364052,s*4.2,-1.38,q*5.68,6.6,1.65,7.94,.27);
      }
      header(0,-15.7,1,8);
      for(const s of [-1,1]){
        block(gold,s*4.8,.78,16.79,7.32,.42,5.26,.17);
        block(s===1?0xb83229:ink,s*4.8,1.03,16.79,5.3,.1,.76);
      }
      if(p.amps>=55){
        block(0x252f39,0,2.31,0,15.77,.68,19.5,.3);
        for(let j=-4;j<=4;j++)block(metal,j*1.73,2.98,0,1.05,.96,18.87,.11);
      }
    }else if(vtx){
      const hd=p.system==='HDZero';
      block(metal,0,1.58,-.34,21.5,2.06,22.58,.65);
      block(0x272d36,0,2.61,-.34,20.87,.55,21.55,.28);
      for(let j=-5;j<=5;j++){
        block(hd?metal:0x606976,j*1.82,3.47,-.34,1.12,1.47,20.49,.18);
        for(const s of [-1,1])dec(12.81*s,j*1.94,j%2===0);
      }
      header(0,-15.27,1,8);
      for(let j=-1;j<=1;j++){
        block(ink,j*9.38,-1.38,-4.27,7.07,1.55,10.46);
      }
      for(let j=0;j<7;j++)block(gold,5.4+j*1.64,.72,14.95,1.02,.25,2.4);
      header(0,5.24,-1,8);
    }else{
      chip(-5.83,-3.83,12.79,13.66,9);
      chip(8.47,-3.53,9.73,10.65,7);
      for(let j=0;j<10;j++)dec(-13+j*2.87,-13.02,j%3===0);
      for(let j=0;j<4;j++){
        const x=(j-1.5)*8.55;
        block(gold,x,.75,-17.28,5.83,.43,4.77,.4);
        block(gold,x,-.75,-17.28,5.83,.43,4.77,.4);
        block(ink,x,.997,-17.28,2.14,.11,1.9,.27);
      }
      for(const s of [-1,1]){
        for(let j=-5;j<=4;j++)dec(16.34*s,j*2.07,j%2===0);
        block(ink,s*6,-1.24,2.56,9.56,1.42,14.31,.5);
      }
      block(metal,-8.66,1.46,7.56,8.66,1.71,4.72,.5);
      block(pale,-8.66,2.32,7.56,6.56,.16,3.16,.33);
      if(builtin){
        block(0xe4cca8,3.55,2.73,10.58,12.41,4.26,12.96,.97);
        block(pale,3.55,4.89,10.58,11.86,.13,12.39,.1);
        block(gold,3.55,5.05,10.58,5.02,.29,4.91,.1);
      }
    }
    if(!esc){
      if(!builtin){
        const x=rx?5:0;
        for(const [m,y,r] of [[metal,1.01,2.89],[gold,1.65,2.49],[ink,2.19,1.74],[gold,2.42,.84]]){
          g.cyl(m,[x*sx*k,y,14.14*sz*k],r*Math.min(sx,sz)*k,.69);
        }
      }
      g.led([-7.8*sx*k,1.24,14.3*sz*k],[2.67*sx*k,1.18,1.41*sz*k],vtx?0x60baff:0x65ef95);
    }
  },{})[kind];
  const bounds=new T.Box3().setFromObject(group,true),ym=(bounds.max.y+bounds.min.y)*.5;
  for(const child of group.children){
    const geo=child.geometry;
    geo.translate(0,-ym,0);
    geo.scale(1,h*.001/(bounds.max.y-bounds.min.y),1);
    geo.translate(c.x*.001,c.y*.001,c.z*.001);
    geo.computeBoundingBox();geo.computeBoundingSphere();
    child.userData.slot=kind;
  }
  if(!original||esc||builtin||external)return group;
  const [x,y,z]=c.toArray(), ink=0x181b24;
  const tone=({'type-r':0xfa6b14,void:0x8865d2,vader:0x474e59,solovey:0xde2635,pyro:0x16a09c,moth26:0xdd3c50})[id]||0x394659;
  const lead=buildModel(g=>{
    g.slot(kind);
    const [tx,ty,tz]=rx?(antennas[id]||antennas['type-r']):aux[2];
    const start=[x+(rx?w*.125:0),y+h*.19,z+l*.33];
    const bend=[x+(tx-x)*.37,y+(ty-y)*.06,z+(tz-z)*.64];
    if(rx){
      const span=id==='moth26'?10:isSmall?16:id==='vader'||id==='void'?31:19;
      g.tube(ink,[start,bend,[tx,ty,tz]],isSmall?.45:.74,8);
      g.bar(ink,[tx-span,ty,tz],[tx+span,ty,tz],isSmall?1.12:2.1,isSmall?1.2:2.1,.48);
      g.box(0x313947,[tx,ty,tz],[span*.53,3.3,4.48],.7);
      g.box(tone,[tx,ty+1.68,tz],[span*.32,.19,2]);
    }else{
      const k=id==='moth26'?.42:isSmall?.66:id==='vader'?1.25:1;
      const dir=new T.Vector3(0,ty-y,tz-z).normalize();
      const p=t=>[tx,ty+dir.y*t*k,tz+dir.z*t*k];
      g.tube(ink,[start,bend,p(-5),p(-1)],1.26*k,10);
      g.tube(tone,[p(-8),p(-1.5)],1.86*k,12);
      g.tube(ink,[p(-3.9),p(4)],5.07*k,18);
      g.tube(tone,[p(-2.87),p(2.91)],5.28*k,18);
      g.tube(0x36393f,[p(4),p(4.41)],3.7*k,18);
    }
  },{})[kind];
  group.add(...lead.children.slice());
  return group;
}
