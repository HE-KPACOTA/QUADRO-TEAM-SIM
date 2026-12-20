import * as THREE from 'three';
import { glowBatch } from './park.js';

// One baked sheet for the masonry, canopy frieze, lit stone, entrance plaques
// and ground. The night lighting doesn't require a light for each uplighter.
const size = 2048;
function atlas(rand) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  function rect(x,y,w,h,paint) {
    g.fillStyle = paint;
    g.fillRect(x,y,w,h);
  }
  function grad(x,y,u,v,...stops) {
    const f = g.createLinearGradient(x,y,u,v);
    stops.forEach(([p,color]) => f.addColorStop(p,color));
    return f;
  }
  function light(x,y,w,h,color) {
    g.save();
    g.translate(x,y);
    g.scale(w,h);
    const f = g.createRadialGradient(0,0,0,0,0,1);
    f.addColorStop(0,color);
    f.addColorStop(1,'#ffb35500');
    rect(-1,-1,2,2,f);
    g.restore();
  }
  function pane(x,y,w,h,cols,rows,open) {
    rect(x-7,y-9,w+14,h+17,'#855336');
    rect(x-6,y-8,w+12,h+14,'#f1bc8a');
    rect(x-3,y-5,w+6,h+7,'#493837');
    const dx = w/cols, dy = h/rows;
    for (let i=0;i<cols;i++) {
      const lit = rand() < .22 && open;
      for (let j=0;j<rows;j++) {
        const a = i*dx+x, b = j*dy+y;
        const warm = lit && j>0 && rand()<.9;
        rect(a,b,dx,dy,'#a78064');
        rect(a+2,b+2,dx-3,dy-3,grad(a,b,a,b+dy,
          [0,warm?'#ffcd85':'#332b32'],[1,warm?'#aa6745':(rand()<.4?'#735042':'#4a4346')]));
        rect(a+4,b+5,dx-8,2,warm?'#ffefbf':'#ffb67944');
        rect(a+4,b+4,2,dy-8,'#efd3a427');
      }
    }
    rect(x-9,y+h+4,w+18,5,'#ffda9d');
    rect(x-7,y+h+9,w+14,4,'#965938');
  }
  function doors(x,raised) {
    const arch = raised?846:866;
    const base = raised?951:1024;
    g.save();
    g.translate(x,arch);
    g.beginPath();
    g.moveTo(-92,base-arch);
    g.lineTo(-92,0);
    g.quadraticCurveTo(0,-53,92,0);
    g.lineTo(92,base-arch);
    g.closePath();
    g.fillStyle = '#3a2826';
    g.fill();
    g.lineWidth = 14;
    g.strokeStyle = '#9b6840';
    g.stroke();
    g.lineWidth = 6;
    g.strokeStyle = '#f6bc7e';
    g.stroke();
    g.clip();
    for (let i=-2;i<2;i++) {
      const u = i*42;
      rect(u,-29,40,44,'#4e4544');
      rect(u,-2,40,2,'#c89d6f');
      rect(u,17,40,base-arch-20,'#87674e');
      rect(u+2,20,36,base-arch-32,grad(0,10,0,base-arch,
        [0,'#1c1c23'],[.47,'#413839'],[1,'#996344']));
      rect(u+3,23,2,base-arch-38,'#f5c99b41');
      rect(u+4,base-arch-46,32,1,'#caab8b');
      rect(u+(i%2===0?32:6),base-arch-58,2,21,'#efca8a');
    }
    g.restore();
    for (let j=-4;j<=4;j++) {
      rect(x+j*21-1,arch-32+j*j*1.6,2,12,'#946340');
    }
    rect(x-8,arch-39,16,19,'#ffdfaa');
    rect(x-22,arch-8,44,12,'#203c36');
    rect(x-11,arch-6,21,6,'#a1ecd1');
  }
  for (let k=0;k<4;k++) {
    g.save();
    g.translate(k*512,0);
    g.beginPath();
    g.rect(0,0,512,1024);
    g.clip();
    rect(0,0,512,1024,grad(0,0,0,1024,
      [0,'#493629'],[.14,'#c99668'],[.64,'#dea476'],[1,'#97664b']));
    for (let row=0;row<128;row++) {
      for (let col=0;col<24;col++) {
        const x=col*23-(row%2)*11;
        rect(x,row*8,22,7,rand()<.5?'#ffdeaa1a':'#5535221c');
      }
    }
    for (const x of [128,384]) {
      for (const u of [x-87,x+25]) {
        pane(u,106,62,60,2,2,false);
        pane(u,232,62,238,2,5,true);
        pane(u,545,62,94,2,2,true);
      }
      pane(x-22,106,44,60,1,2,false);
      pane(x-22,232,44,238,1,5,true);
      pane(x-22,545,44,94,1,2,true);
      for (let j=0;j<6;j++) {
        pane(x-85+j*30,684,20,40,1,1,false);
      }
      doors(x,k===3);
    }
    for (const x of [0,256,512]) {
      rect(x-27,38,54,718,'#c5956c');
      rect(x-23,38,46,718,'#f6c68b');
      rect(x-16,38,32,718,'#c5966e');
      for (let j=0;j<14;j++) rect(x-19,50+j*50,38,2,'#946748');
      light(x,530,93,584,'#ffbd6b58');
      light(x,967,90,286,'#ffcb8ca0');
    }
    for (const y of [63,193,499,654,756]) {
      rect(0,y,512,10,'#825033');
      rect(0,y-3,512,5,'#ffca88');
      rect(0,y+10,512,22,grad(0,y+10,0,y+32,[0,'#5d352aaa'],[1,'#5d352a00']));
    }
    for (const x of [60,452]) light(x,42,128,460,'#ffbd63a3');
    rect(0,0,512,1024,grad(0,0,0,1024,
      [0,'#1b102255'],[.47,'#150d232b'],[.84,'#1b0e1c0c'],[1,'#371d1080']));
    rect(0,0,512,98,grad(0,0,0,98,[0,'#291e20dd'],[1,'#291e2000']));
    g.restore();
  }

  // Bronze perforations, with a succession of running and jumping figures.
  rect(0,1024,size,192,grad(0,1024,0,1216,
    [0,'#b07945'],[.13,'#edb36f'],[.52,'#bc7a43'],[1,'#613a2a']));
  for (let i=0;i<12;i++) {
    g.save();
    g.translate(80+i*170,1123);
    g.strokeStyle = g.fillStyle = '#5c321f72';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.arc(20,-49,11,0,Math.PI*2);
    g.fill();
    const jump = i%3===0, phase = i%2===0?1:-1;
    g.beginPath();
    g.moveTo(12,-29);
    g.lineTo(-4,7);
    g.lineWidth = 20;
    g.stroke();
    g.beginPath();
    g.moveTo(-49,jump?-52:-8);
    g.lineTo(-18,-31);
    g.lineTo(15,-28);
    g.lineTo(41,-10);
    g.lineTo(61,jump?-56:-28);
    g.moveTo(-4,7);
    g.lineTo(23,18+phase*15);
    g.lineTo(49,43-phase*10);
    g.moveTo(-4,7);
    g.lineTo(-34,29);
    g.lineTo(-61,29-phase*9);
    g.lineWidth = 10;
    g.stroke();
    g.restore();
  }
  for (let x=0;x<size;x+=5) {
    for (let y=1026;y<1216;y+=5) rect(x,y,2,2,'#281e2760');
  }
  for (let i=0;i<3;i++) light(256+i*512,1056,276,184,'#ffd77d78');
  rect(1536,1024,512,192,grad(0,1024,0,1216,
    [0,'#5e3a2a'],[.62,'#875338'],[1,'#c48551']));
  g.save();
  g.beginPath();
  g.rect(1536,1024,512,192);
  g.clip();
  for (const x of [1540,2040]) light(x,1180,210,180,'#ffb857b8');
  g.restore();
  for (let i=0;i<6;i++) rect(1536,1024+i*32,512,2,'#2d212047');
  // Stone pier faces. Different channel on the reveal for self-shadowing.
  for (let i=0;i<2;i++) {
    const x = i*128;
    rect(x,1216,128,832,grad(x,1216,x,2048,
      [0,'#fff3cf'],[.12,'#ebc397'],[.6,'#d7ac85'],[.9,'#ffda99'],[1,'#fffbe0']));
    for (let y=1234;y<2048;y+=51) {
      rect(x,y,128,1,'#87512b65');
      rect(x,y+1,128,1,'#fff4c658');
    }
    rect(x,1216,128,832,grad(x,0,x+128,0,[0,'#65311e66'],
      [.07,'#ffedcd77'],[.14,'#ffc98011'],[.88,'#ed914419'],[1,'#471c1488']));
    if (i===1) rect(x,1216,128,832,'#5127297c');
  }
  // Arcade pavement, including light cast beyond the row of pier bases.
  g.save();
  g.translate(256,1216);
  g.beginPath();
  g.rect(0,0,512,832);
  g.clip();
  rect(0,0,512,832,grad(0,0,0,832,[0,'#634538'],[.22,'#97755d'],
    [.56,'#6e594e'],[1,'#373644']));
  for (const x of [0,512]) {
    light(x,268,277,438,'#ffe8bcec');
    light(x,330,102,330,'#ffdc9cca');
  }
  for (let y=0;y<832;y+=32) {
    for (let x=0;x<512;x+=64) {
      rect(x,y,63,31,rand()<.5?'#ede7d11b':'#241b221c');
      rect(x,y,64,1,'#2b273640');
    }
  }
  rect(0,0,512,38,grad(0,0,0,38,[0,'#17172591'],[1,'#17172500']));
  g.globalCompositeOperation = 'destination-out';
  rect(0,465,512,367,grad(0,465,0,831,[0,'#0000'],[.92,'#000'],[1,'#000']));
  g.restore();

  for (let n=0;n<16;n++) {
    const x=768+320*(n%4), y=1216+208*Math.floor(n/4);
    rect(x,y,320,208,'#302d32');
    rect(x+4,y+4,312,200,'#ad845c');
    rect(x+6,y+6,308,196,'#453634');
    g.fillStyle = '#ffeac2';
    g.textAlign = 'center';
    g.font = 'bold 32px sans-serif';
    g.fillText('ЛУЖНИКИ',x+160,y+48);
    g.font = 'bold 116px sans-serif';
    g.fillText('ABCD'[Math.floor(n/4)]+' '+(n%4+1),x+160,y+170);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function addFacade(ctx) {
  const glow = glowBatch(ctx);
  const cladding={pos:[],uv:[],indices:[]}, pavingLayer={pos:[],uv:[],indices:[]};
  function quad(a,b,c,d,x,y,w,h,{pos,uv,indices}=cladding) {
    const i=pos.length/3, l=(x+1)/size, r=(x+w-1)/size;
    const t=1-(y+1)/size, f=1-(y+h-1)/size;
    pos.push(...a,...b,...c,...d);
    uv.push(l,f,r,f,r,t,l,t);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  // Each bay is a chord. Its ends are shared with adjacent bays at every
  // offset, preserving the open gap between piers and the inner facade.
  const count=72, step=Math.PI*2/count;
  const point=(i,r,h)=>[(141+r)*Math.sin(i*step),h,(117+r)*Math.cos(i*step)];
  function frame(i,r) {
    const [x0,,z0]=point(i-.5,r,0), [x1,,z1]=point(i+.5,r,0);
    const yaw=Math.atan2(z0-z1,x1-x0), w=Math.hypot(x1-x0,z1-z0);
    return {yaw,w,x:(x0+x1)/2,z:(z0+z1)/2};
  }
  for (let i=0;i<count;i++) {
    const sector=(i+2)%18, main=sector<4;
    const slab=main?1.8:.022;
    function strip(r,y,h,d,color,solid=false) {
      const {x,z,w,yaw}=frame(i+.5,r);
      if (color!==null) ctx.box(x,y,z,w+.08,h,d,color,yaw);
      if (solid) ctx.solid(x,y,z,w+.12,h,d,yaw);
    }
    function wall(r,b,t,x,y,w,h) {
      quad(point(i,r,b), point(i+1,r,b), point(i+1,r,t), point(i,r,t), x,y,w,h);
    }
    function paving(level,start,end,v) {
      quad(point(i,end,level),point(i+1,end,level),point(i+1,start,level),
        point(i,start,level),256,1216,512,v,main?cladding:pavingLayer);
    }
    const variant=main?3:(i*7+Math.floor(i/4))%3;
    wall(0,0,25.2,512*variant,0,512,1024);
    strip(-.5,12.6,25.2,1.08,null,true);
    for (const height of [6.6,12.9,20.45,23.7]) {
      strip(.08,height,.16,.29,0xeeb77a);
      strip(.06,height-.13,.1,.24,0x985e3e);
    }
    // Narrow projecting masonry pilasters flank every pair of portals.
    const bay=frame(i+.5,0);
    function detail(u,y,r,w,h,d,color) {
      ctx.box(bay.x+u*Math.cos(bay.yaw)+r*Math.sin(bay.yaw),y,
        bay.z-u*Math.sin(bay.yaw)+r*Math.cos(bay.yaw),w,h,d,color,bay.yaw);
    }
    detail(0,14.95,.11,.73,16.62,.24,0xce9666);
    detail(-.31,14.95,.24,.1,16.62,.1,0xf7cb91);
    detail(.31,14.95,.24,.1,16.62,.1,0xf7cb91);
    for (const y of [6.82,23.27]) detail(0,y,.19,.98,.32,.38,0xe6b27e);
    const spring=(1024-(main?846:866))*25.2/1024;
    for (const sign of [-1,1]) {
      const u=bay.w*sign/4, half=bay.w*92/512;
      const h=spring-slab;
      for (const side of [-1,1]) {
        const x=u+half*side;
        detail(x,slab+h/2,.095,.16,h,.2,0xe7b27c);
        detail(x,spring,.13,.31,.16,.28,0xffdb9f);
        detail(x,slab+.25,.13,.31,.5,.28,0xa57150);
      }
      detail(u,spring+.65,.12,.34,.43,.27,0xffd69a);
    }
    // Main entries have raised platforms, swept steps and bronze handrails.
    if (main) {
      strip(4.5,.9,1.8,9.12,null,true);
      paving(slab+.012,-.08,9.04,416);
      for (const v of [i,i+1]) {
        if (v%18!==2 && v%18!==16) continue;
        quad(point(v,0,0),point(v,9.35,0),point(v,9.35,slab+.012),
          point(v,0,slab+.012),1536,1024,512,150);
      }
      for (let j=0;j<10;j++) {
        const level=1.8-j*.18, r=9.33+j*.58;
        strip(r,level/2,level,.68,j%2?0xa58067:0xae886b,true);
        strip(r+.34,level-.07,.095,.03,0x59423e);
        strip(r+.33,level,.025,.085,0xe4c191);
      }
      for (const offset of [-.04,.04]) {
        const ix=i+offset;
        const post=(j,top)=>point(ix,9.12+.58*j,1.8-j*.18+top);
        for (const j of [0,3,6,9]) ctx.pole(...post(j,0),...post(j,1),.04,0xa48665);
        ctx.pole(...post(0,1),...post(9,1),.05,0xf5c686);
        for (const j of [1.5,4.5,7.5]) {
          ctx.solid(...post(j,.55),.09,1.1,1.77,ix*step);
        }
      }
      const n=Math.floor(((i+2)%count)/18)*4+sector;
      const bay=frame(i+.5,.25);
      ctx.box(bay.x,5.63,bay.z,1.75,1.06,.15,0x3e302c,bay.yaw);
      const plaque=(u,h)=>[bay.x+Math.cos(bay.yaw)*u+.09*Math.sin(bay.yaw),h,
        bay.z-Math.sin(bay.yaw)*u+.09*Math.cos(bay.yaw)];
      quad(plaque(-.86,5.12),plaque(.86,5.12),plaque(.86,6.14),plaque(-.86,6.14),
        768+320*(n%4),1216+208*Math.floor(n/4),320,208);
    } else {
      paving(slab,-.08,17,832);
    }
    wall(7,25.2,28.94,512*(i%3),1024,512,192);
    quad(point(i,7,25.2),point(i+1,7,25.2),point(i+1,0,25.2),
      point(i,0,25.2),1536,1024,512,192);
    strip(3,27.04,3.8,8.15,null,true);
    strip(7.11,25.22,.25,.41,0x422f28);
    strip(7.24,25.4,.065,.24,0xffd185);
    strip(7.04,28.68,.14,.27,0xffd892);

    // Gently tapered, square-faced piers at the roof bearing axes.
    const {yaw}=frame(i,6);
    const [x,,z]=point(i,6,0), c=Math.cos(yaw), s=Math.sin(yaw);
    function column(u,h,out) {
      return [x+c*u+s*out,h,z-s*u+c*out];
    }
    function base(y,w,h,d,color,hit=false) {
      ctx.box(x,y,z,w,h,d,color,yaw);
      if (hit) ctx.solid(x,y,z,w,h,d,yaw);
    }
    for (let j=0;j<4;j++) {
      const a=j*Math.PI/2, b=(j+1)*Math.PI/2;
      const edge=(angle,k,height)=>column(k*(Math.sin(angle)-Math.cos(angle)),
        height,k*(Math.cos(angle)+Math.sin(angle)));
      quad(edge(a,.66,.85),edge(b,.66,.85),edge(b,.56,24.68),edge(a,.56,24.68),
        j===0?0:128,1216,128,832);
    }
    ctx.solid(x,12.71,z,1.25,24.02,1.25,yaw);
    // Axis columns shared by the raised and lower arcade take the lower base.
    const foot=main&&sector!==0?slab:0;
    base(foot+.13,2.18,.26,2.2,0x5d483e,true);
    base(foot+.34,1.98,.16,2,0xb48154);
    base(foot+.68,1.79,.52,1.75,0x976440,true);
    base(foot+1,1.89,.12,1.88,0xe2ab77);
    base(foot+1.12,1.55,.14,1.58,0xffdb9c);
    base(24.43,1.46,.22,1.42,0xd7a369);
    base(24.77,1.86,.52,1.91,0xf6c48f,true);
    base(25.08,2.04,.16,2.05,0xffe6ac);
    for (const y of [foot+1.2,24.27]) {
      ctx.box(...column(0,y,.76),.59,.11,.21,0xfff9d5,yaw);
      glow.add(...column(0,y,.92),6,0xffc585,1.35);
    }
  }
  glow.finish();
  const map=atlas(ctx.rand);
  for (const layer of [cladding,pavingLayer]) {
    const {pos,uv,indices}=layer;
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    const floor=layer===pavingLayer;
    const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
      map,side:THREE.DoubleSide,transparent:floor,depthWrite:!floor,
      polygonOffset:floor,polygonOffsetFactor:-.25,polygonOffsetUnits:-2,
    }));
    mesh.name=floor?'Лужники / мощение':'Лужники / аркада, бронзовый фриз и порталы';
    if (floor) {
      mesh.renderOrder=-1;
      mesh.material.forceSinglePass=true;
    }
    ctx.group.add(mesh);
  }
}
