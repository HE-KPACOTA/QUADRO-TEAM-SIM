import * as THREE from 'three';
import { paintSurface } from './walls.js';
import { seed } from './plan.js';

// One atlas for the shopfronts. The panorama colours and reflections are
// painted locally so the signs remain legible on a close street pass.
function facadeSheet() {
  const rand=seed(12491);
  return paintSurface(2048,1024,g=>{
    const rect=(x,y,w,h,colour)=>{g.fillStyle=colour;g.fillRect(x,y,w,h);};
    function glass(x,y,w,h,top,bottom) {
      const grad=g.createLinearGradient(0,y,0,y+h);
      grad.addColorStop(0,top);
      grad.addColorStop(.64,bottom);
      grad.addColorStop(.67,'#57605d');
      grad.addColorStop(1,'#243238');
      rect(x,y,w,h,grad);
      g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
      for(let i=0;i<w/140;i++) {
        const a=x+rand()*w,b=y+rand()*h*.3;
        rect(a,b,3+rand()*4,h*.84,'#0e201f88');
        for(let j=0;j<90;j++) {
          const t=rand()*6.28,dist=rand()*h*.31;
          const cx=a+Math.cos(t)*dist,cy=b+Math.sin(t)*dist;
          rect(cx,cy,rand()*21,rand()*19,j%2?'#31444085':'#14262461');
        }
      }
      for(let i=0;i<w;i+=16) rect(x+i,y,rand()*16,h,'#d0eff815');
      rect(x,y,w,h*.06,'#161e2273');
      g.restore();
    }
    glass(0,0,2048,256,'#627480','#252e34');
    for(let i=0;i<16;i++) {
      const x=i*128;
      rect(x+7,27,105,4,'#fffada79');
      for(const row of [105,144,183]) {
        rect(x+15,row,102,4,'#cad3bc66');
        for(let j=0;j<14;j++)rect(x+15+7*j,row-13-rand()*12,6,16,
          ['#bd692f5b','#fcdfa557','#ef708653','#759b915b'][Math.floor(rand()*4)]);
      }
      if(i%4===0) {
        rect(x+19,75,90,116,'#ede7d6a0');
        rect(x+22,78,84,110,i%8?'#d93032a8':'#679643a4');
        for(let n=0;n<28;n++) {
          g.fillStyle=n%2?'#eba64ae0':'#ffaa31aa';
          g.beginPath();g.arc(x+37+rand()*54,123+rand()*40,9,0,6.284);g.fill();
        }
        g.fillStyle='#ffefda';g.font='800 16px Arial';g.fillText('СВЕЖЕЕ',x+31,102);
      }
    }
    for(let i=0;i<4;i++) {
      const x=i*256;
      rect(x,256,256,256,['#c7c7c3','#a8adaf','#797f81','#494d53'][i]);
      if(i===3) for(let j=0;j<256;j+=10) {
        rect(x,256+j,256,4,'#2c3038');
        rect(x,260+j,256,2,'#848988');
      }
      else for(let j=0;j<5;j++)for(let k=0;k<4;k++) {
        const u=x+j*51,v=256+k*64;
        rect(u+1,v+1,50,63,['#efede7','#cdd6db','#a8aeb0'][i]);
        rect(u+1,v+1,50,63,'rgba(39,44,52,'+(rand()*.05)+')');
        rect(u+1,v+1,50,1,'#ffffff3c');
      }
    }
    for (let i=0;i<4;i++) {
      const x=1024+256*i;
      glass(x,256,256,256,i===1?'#354657':'#627887',i===3?'#8f6348':'#1f2832');
      if(i===2) {
        rect(x,268,256,25,'#14202d');
        for(const y of [404,416])rect(x,y,256,5,'#fffad979');
        for(const a of [104,148])rect(x+a,365,5,74,'#bac3c8');
        rect(x+125,293,6,219,'#212a32');
        rect(x+13,319,66,33,'#f8f3e8');
        g.fillStyle='#1f2c36';g.font='700 18px Arial';g.fillText('8–22',x+23,342);
      }
      if(i===3)for(const a of [46,135,210]) {
        rect(x+a,256,2,31,'#151616');rect(x+a-19,287,40,9,'#171c1f');
        rect(x+a-15,296,32,5,'#ffeeae');
      }
    }
    const sign=(x,y,w,bg,fg,title,italic=false)=>{
      rect(x,y,w,128,bg);
      g.save();g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';
      g.shadowColor='#18202765';g.shadowOffsetY=3;g.shadowBlur=2;
      g.font=(italic?'italic ':'')+'900 83px Arial, sans-serif';
      g.fillText(title,x+w/2,y+67,w*.88);g.restore();
    };
    rect(0,512,1024,128,'#c7c8c8');
    sign(143,512,881,'#c7c8c8','#d11a21','Пятёрочка',true);
    for(const [r,c] of [[56,'#bcbbc0'],[54,'#ffffff'],[47,'#d02329']]) {
      g.fillStyle=c;g.beginPath();g.arc(77,579,r,0,6.2832);g.fill();
    }
    g.fillStyle='#ffffff';g.font='italic 1000 100px Arial';g.fillText('5',47,614);
    g.fillStyle='#359438';g.beginPath();g.ellipse(111,536,29,12,-.36,0,6.284);g.fill();
    sign(1024,512,512,'#f1f3eb','#198952','СБЕР');
    sign(1536,512,512,'#188a45','#ffffff','СДЭК',true);
    sign(0,640,512,'#54392e','#ffe8b1','ПЕКАРНЯ');
    sign(512,640,512,'#416c66','#faf7e6','ЦВЕТЫ');
    sign(1024,640,512,'#2d4d70','#f7f9ff','ОПТИКА');
    sign(1536,640,512,'#202732','#f1e8c8','КОФЕ');
    rect(0,768,2048,256,'#696d72');
    for(let i=0;i<2048;i+=40) rect(i,768,2,256,'#51595f');
    for(let i=0;i<45000;i++) rect(rand()*2048,768+rand()*256,2,1,i%2?'#1f273719':'#dadad61f');
  });
}

// N points out of a wall. T is the horizontal direction seen from outside.
function fronts(ctx) {
  const pos=[],uv=[],idx=[];
  function wall(x,z,nx,nz) {
    const tx=nz,tz=-nx;
    function box(t,y,a,w,h,d,color,solid=false) {
      const X=x+nx*a+tx*t,Z=z+nz*a+tz*t;
      ctx.box(X,y,Z,nx?d:w,h,nx?w:d,color);
      if(solid) ctx.solid(X,y,Z,nx?d:w,h,nx?w:d);
    }
    function face(t,y,a,w,h,u,v,du,dv) {
      const k=pos.length/3, X=x+a*nx+t*tx,Z=z+a*nz+t*tz;
      const l=(u+2)/2048,r=(u+du-2)/2048,b=1-(v+dv-2)/1024,top=1-(v+2)/1024;
      for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        pos.push(X+i*w*.5*tx,y+j*h*.5,Z+i*w*.5*tz);
        uv.push(i===1?r:l,j===1?top:b);
      }
      idx.push(k,k+1,k+2,k,k+2,k+3);
    }
    return {box,face};
  }
  function finish() {
    if(!idx.length) return;
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(idx);geometry.computeVertexNormals();
    const map=facadeSheet();
    const material=new THREE.MeshLambertMaterial({
      map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.13,
    });
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name='Савок / витрины и облицовка';
    mesh.receiveShadow=true;ctx.group.add(mesh);
  }
  return {wall,finish};
}

const steel=0x9ca6a6,black=0x252b30;
function market(ctx,atlas,b) {
  const {x,z,w,d,h}=b,west=x-w/2,north=z-d/2;
  ctx.reserve(west-1.6,z,4.2,d+1);
  // Roof apron, parapet and the mechanical plant above the service wing.
  ctx.box(x,h-.16,z,w,.30,d,0x73787b);
  for(const s of [-1,1]) {
    ctx.box(x+s*(w/2-.09),h-.05,z,.2,.1,d,0x44484c);
    ctx.box(x,h-.05,z+s*(d/2-.09),w,.1,.2,0x44484c);
  }
  for(const [a,c,l,y] of [[5,-5,6,1.3],[6,4,3,.94],[-3,5,4,.78]]) {
    ctx.box(x+a,h+y/2,z+c,l,y,2.4,0xa0a7a9);
    ctx.solid(x+a,h+y/2,z+c,l,y,2.4);
    ctx.box(x+a,h+y,z+c,l+.16,.08,2.5,0x60696d);
    atlas.wall(x+a-l/2,z+c,-1,0).face(0,h+y/2,.016,2.11,y*.75,768,256,256,256);
  }
  ctx.box(x,1.95,z,w-.1,3.98,d-.1,0x65696b);
  for(const [nx,nz] of [[-1,0],[0,-1],[1,0],[0,1]]) {
    const {box,face}=atlas.wall(x+w*.5*nx,z+d*.5*nz,nx,nz);
    const width=nx?d:w,count=Math.round(width/3.95),span=width/count;
    const front=nx<0,service=nx>0;
    for(let i=0;i<count;i++) {
      const t=span*(i+.5)-width/2;
      if(!front) {
        face(t,2,0,span,4,512,256,256,256);
        if(service) face(t,1.57,.015,span*.78,3,768,256,256,256);
        else if(i%3!==2) face(t,2,.015,span*.74,1.73,1024,256,256,256);
      }
      for(let j=0;j<3;j++) {
        const rise=(h-4)/3,center=4+rise*(.5+j);
        const inset=j===2&& (i%2===0||i===count-1);
        const dark=service||j===2;
        const clean=j===0 && (i+nx)%3===1;
        if(!inset) face(t,center,0,span,rise,dark?256:0,256,256,256);
        if(clean) continue;
        const wide=inset||(j*3+i*5+nx+1)%3!==0;
        const glassW=wide?span*.57:span*.31;
        const glassH=inset?rise*.79:rise*.53;
        const offset=inset?-.62:.035,side=wide?0:span*.09;
        if(inset) {
          // A shallow loggia on the top storey with side returns and railing.
          const strip=(span-glassW)/2;
          for(const s of [-1,1]) {
            box(t+s*(glassW+strip)*.5,center,-.35,strip,rise,.7,0xbec5c8);
            box(t,center+s*(rise+glassH)*.25,-.36,glassW,(rise-glassH)*.5,.72,0xafb6b9);
          }
          for(let bar=0;bar<4;bar++)box(t,center-.98+bar*.22,-.015,glassW,.033,.031,0x343b40);
          for(const s of [-1,1])box(t+s*glassW*.38,center-.77,-.026,.028,.91,.032,0x41494b);
        }
        box(t+side,center,offset-.033,glassW,glassH,.064,black);
        face(t+side,center,offset+.014,glassW-.17,glassH-.18,i%2?1024:1280,256,256,256);
        if(wide) box(t+side-.18,center,offset+.055,.057,glassH,.075,black);
        box(t+side,center-glassH/2,offset+.025,glassW+.09,.052,.13,0x596164);
      }
    }
    if(!front) continue;
    // The west-facing showroom has a continuous window reflection.
    box(0,.27,.11,d,.56,.27,0x595c5e);
    face(0,1.875,.068,d,2.69,0,0,2048,256);
    for(let j=0;j<=16;j++)box(d*(j/16-.5),1.865,.11,.08,2.7,.14,0x38424a);
    box(0,2.76,.11,d,.075,.13,0x303b43);
    box(0,3.69,.13,d+.1,1.12,.31,0xc6c7c8);
    box(0,3.115,.15,d+.2,.08,.39,0x46484a);
    for(let j=-5;j<=5;j++)box(j*2,3.68,.288,.018,1.1,.017,0x979fa1);
    // Primary fascia and an extra blade sign visible on the approach.
    face(-1.3,3.73,.315,8.35,1.03,0,512,1024,128);
    box(-8.2,3.74,.90,.10,1.08,1.22,0xc9c9c8,true);
    for(const dir of [-1,1]) {
      atlas.wall(west-.90,z-8.2+dir*.071,0,dir).face(0,3.74,0,1.13,1.07,8,512,135,128);
    }
    face(3.35,1.69,.19,2.65,2.36,1536,256,256,256);
    for(const dir of [-1,1])box(3.35+dir*1.35,1.71,.19,.12,2.41,.2,0x273639);
    box(3.35,2.905,.18,2.83,.16,.19,0x202c34);
    // Raised entrance and a pedestrian canopy, open underneath.
    box(3.35,3.085,1.82,5.08,.115,3.51,0xbac7cd,true);
    box(3.35,3.10,3.54,5.14,.11,.105,0x48555c);
    for(const dir of [-1,1]) {
      const q=z+3.35+dir*2.39;
      ctx.pole(west-.2,4.1,q,west-3.13,3.14,q,.027,0x57616a);
      box(3.35+dir*2.39,3,1.79,.084,.103,3.44,0x586165);
    }
    box(3.35,.265,1.02,4.82,.53,2.02,0x989590,true);
    for(let j=0;j<4;j++) {
      const height=.53-.115*(j+1);
      box(3.35,height/2,2.2+.34*j,3.93,height,.34,0x9e9d99,true);
      box(3.35,height+.006,2.34+.34*j,3.93,.014,.055,j===0?0xe5bc3b:0x747775);
    }
    // Ramp approximated by a 3 cm step every half metre, below drone radius.
    for(let i=0;i<18;i++) {
      const height=.09+(i+1)*.44/18;
      box(-7.8+.50*i,height/2,1.32,.50,height,1.41,0x8c8c88,true);
    }
  }
  const start=z-8.05;
  // The concrete ramp runs along the wall in +Z. Individual railings stay narrow.
  for(const s of [-1,1]) {
    const px=west-1.32+s*.69;
    for(let j=0;j<=6;j++) {
      const p=start+1.5*j,rise=.09+.44*j/6;
      ctx.pole(px,rise,p,px,rise+.9,p,.024,steel);
    }
    for(const high of [.49,.90])ctx.pole(px,.09+high,start,px,.53+high,start+9,.027,steel);
    for(let i=0;i<6;i++)ctx.solid(px,.52+i*.073,start+.75+i*1.5,.052,1.01,1.5);
  }
  sideGate(ctx,west+2,north-4);
}

function sideGate(ctx,x,z) {
  ctx.reserve(x,z,1.05,5.3);
  ctx.box(x,.57,z-2.02,.52,1.14,.51,0xe06b16);
  ctx.solid(x,.57,z-2.02,.52,1.14,.51);
  ctx.box(x,.54,z+2,.12,1.08,.12,0xe16e1c);
  ctx.solid(x,.54,z+2,.13,1.08,.13);
  ctx.box(x-.28,.85,z-2.02,.10,.46,.31,0x32353a);
  for(const y of [.68,.96])ctx.box(x,y,z,.077,.067,4,0xee7e22);
  for(let i=0;i<7;i++)ctx.box(x,.82,z-1.62+i*.56,.058,.24,.051,0xe48024);
  ctx.solid(x,.82,z,.088,.35,4);
}


// Street-level commercial units for the west side of Poltavskaya
// and the long southern frontage of 2-ya Kvesisskaya.
function localShop(ctx,atlas,x,z,nx,nz,width,advert,color) {
  const {box,face}=atlas.wall(x,z,nx,nz);
  ctx.reserve(x+nx,z+nz,nx?2.8:width+1,nx?width+1:2.8);
  box(0,1.78,.24,width,3.56,.54,0x474949,true);
  box(0,.27,.39,width,.54,.42,0x6a6561);
  box(0,3.21,.46,width+.03,.87,.47,color,true);
  box(0,3.64,.52,width+.14,.056,.55,0x383e41);
  const bays=Math.round(width/2),span=width/bays;
  const door=Math.floor(bays*.7),tDoor=span*(door+.5)-width/2;
  for(let i=0;i<bays;i++) {
    const t=-width/2+span*(i+.5);
    if(i===door) face(t,1.59,.531,span-.1,2.38,1536,256,256,256);
    else if(advert>=2) face(t,1.68,.53,span-.11,2.23,1792,256,256,256);
    else face(t,1.68,.53,span-.10,2.23,256*(i%8),0,256,256);
    box(t-span*.5,1.64,.55,.09,2.28,.13,0x485153);
  }
  box(width/2,1.64,.55,.09,2.28,.13,0x485153);
  const left=advert<2?1024+advert*512:512*(advert-2);
  face(0,3.19,.71,3.62,.84,left,advert<2?512:640,512,128);
  box(tDoor,2.82,1.09,span+.4,.1,1.17,0x616969,true);
  for(let j=0;j<3;j++) {
    const h=.40-.127*j;
    box(tDoor,h*.5,.81+j*.39,span+.31,h,.53,0x87837d,true);
  }
}

export function addCommerce(ctx,buildings) {
  const atlas=fronts(ctx);
  for(const b of buildings) {
    if(b.kind==='market') market(ctx,atlas,b);
    if(b.label==='4с3' && b.street==='2-я Квесисская') {
      const z=b.z-b.d*.5;
      localShop(ctx,atlas,b.x-39,z,0,-1,18,0,0xeff4ee);
      localShop(ctx,atlas,b.x-14,z,0,-1,13,1,0x188a45);
      localShop(ctx,atlas,b.x+32,z,0,-1,16,5,0x202732);
    }
    if(b.label==='33' && b.street==='Полтавская') {
      const x=b.x+b.w*.5;
      localShop(ctx,atlas,x,b.z-13,1,0,10,3,0x416c66);
      localShop(ctx,atlas,x,b.z+14,1,0,13,2,0x54392e);
    }
    if(b.label==='9–11' && b.street==='Писцовая')
      localShop(ctx,atlas,b.x+16,b.z-b.d*.5,0,-1,12,4,0x2d4d70);
  }
  atlas.finish();
}
