import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Locally painted, tileable masonry and railings. Thin individual bars use
// alpha-tested panels so the whole courtyard takes just two fence draws.
function surface(iron) {
  const page = document.createElement('canvas');
  page.width = 512;
  page.height = 256;
  const g = page.getContext('2d');
  if (iron) {
    for (let x = 0; x < page.width; x += 32) {
      g.fillStyle = '#242427';
      g.fillRect(x+12,0,8,256);
      g.fillStyle = '#55575a';
      g.fillRect(x+12,0,2,256);
    }
    for (const y of [0,233]) {
      g.fillStyle = '#242629';
      g.fillRect(0,y,9*64,7);
      g.fillStyle = '#696967';
      g.fillRect(0,y,9*64,1);
    }
  } else {
    let count = 11;
    const random = () => (count=count*16807%2147483647)/2147483647;
    g.fillStyle = '#8b655d';
    g.fillRect(0,0,512,256);
    for (let i=0; i<8; i++) {
      const y = i*32, dx = i%2*64;
      for (let j=-1; j<4; j++) {
        const x = j*128+dx;
        g.fillStyle = 'hsl('+(7+6*random())+' 34% '+(46+11*random())+'%)';
        g.fillRect(x+2,y+2,124,28);
        g.fillStyle = '#e9b18179';
        g.fillRect(x+2,y+2,124,2);
        g.fillStyle = '#4d302761';
        g.fillRect(x+2,y+28,124,2);
      }
    }
    for (let i=0; i<24000; i++) {
      g.fillStyle = i%2 ? '#f6dcb325' : '#361c141a';
      g.fillRect(Math.floor(512*random()),Math.floor(256*random()),2,2);
    }
  }
  const map = new THREE.CanvasTexture(page);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function sheet(iron) {
  const xyz = [], uv = [];
  return {
    add(x,z,X,Z,bottom,top) {
      const u = iron ? 1 : Math.hypot(X-x,Z-z)/1.01;
      const v = iron ? 1 : Math.round((top-bottom)/.078)/8;
      xyz.push(x,bottom,z, X,bottom,Z, X,top,Z, x,bottom,z, X,top,Z, x,top,z);
      uv.push(0,0, u,0, u,v, 0,0, u,v, 0,v);
    },
    finish(group) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
        side:THREE.DoubleSide, map:surface(iron), alphaTest:iron ? .32 : 0,
      }));
      mesh.name = iron ? 'Савок · решётка' : 'Савок · кирпичная ограда';
      group.add(mesh);
    },
  };
}

function bench(ctx,x,z) {
  const metal = 0x343b3c;
  for (const s of [-1,1]) {
    const X = x+s*.78;
    for (const d of [-.19,.19]) ctx.box(X,.255,z+d,.068,.51,.069,metal);
    ctx.box(X,.49,z,.075,.05,.53,metal);
    ctx.pole(X,.33,z+.16,X,1.04,z+.29,.038,metal);
    ctx.box(X,.716,z+.026,.077,.045,.51,metal);
    ctx.box(X,.592,z-.185,.049,.245,.051,metal);
  }
  for (let i=0; i<5; i++) {
    ctx.box(x,.534,z-.208+i*.104,1.96,.058,.094,i%2?0xa46539:0x9b5731);
  }
  for (let i=0; i<3; i++) {
    ctx.box(x,.735+i*.116,z+.19+i*.024,1.96,.104,.057,i%2?0xaa6537:0x925332);
  }
  ctx.solid(x,.321,z,1.96,.49,.51);
  ctx.solid(x,.801,z+.238,1.96,.47,.091);
  // Upright waste bin with a metal rain hood beside the timber seat.
  const X = x+1.57;
  ctx.box(X,.405,z,.41,.69,.41,0x353c3e);
  ctx.box(X,.752,z,.44,.038,.44,0x46494a);
  ctx.box(X,.774,z,.35,.01,.35,0x1d2123);
  for (const d of [-.18,.18]) ctx.box(X+d,.84,z,.036,.2,.04,metal);
  ctx.box(X,.924,z,.467,.041,.457,0x3e4748);
  ctx.solid(X,.51,z,.45,.86,.45);
  ctx.reserve(x+.44,z,3.8,1.1);
}

function monument(ctx) {
  const x = -154, z = 35;
  const stones = [[.2,2.25],[.16,1.86],[.17,1.48],[1.53,1.06],[.09,1.21],[.13,1.16],[.09,.86]];
  let y=0;
  stones.forEach(([height,width],i) => {
    ctx.box(x,y+height/2,z,width,height,width,i%2 ? 0x624b45 : 0x523d3a);
    ctx.solid(x,y+height/2,z,width,height,width);
    y+=height;
  });
  ctx.box(x-.536,1.42,z,.022,.49,.69,0x332a28);
  for (const dz of [-.305,.305]) for (const dy of [-.19,.19]) {
    ctx.box(x-.554,1.42+dy,z+dz,.02,.031,.031,0xcea66a);
  }
  for (const [i,d] of [.29,.50,.32].entries()) ctx.box(x-.555,1.52-i*.083,z,.023,.032,d,0xbb9764);
  // A patinated bronze bust on the western forecourt.
  const forms = [];
  const cast = (a,b,c,rx,ry,rz,rot=0) => {
    const piece = new THREE.SphereGeometry(1,12,8);
    piece.scale(rx,ry,rz).rotateZ(rot).translate(x+a,y+b,z+c);
    forms.push(piece);
  };
  cast(.02,.169,0,.269,.241,.494);
  cast(.038,.256,0,.247,.221,.393);
  cast(.019,.421,0,.152,.227,.162);
  cast(-.015,.605,0,.204,.272,.211);
  cast(.036,.729,0,.237,.213,.233);
  cast(-.216,.593,0,.062,.087,.044,-.37);
  cast(-.159,.437,0,.126,.159,.165,.22);
  for (const s of [-1,1]) {
    cast(-.181,.689,s*.081,.046,.026,.076);
    cast(-.011,.608,s*.203,.047,.079,.047);
    cast(-.209,.512,s*.064,.051,.035,.082);
    cast(.184,.593,s*.08,.079,.165,.121);
    for (let i=0;i<5;i++) cast(.15-i*.062,.772,s*(.17+.026*Math.sin(i)),.076,.103,.08);
  }
  const bust = new THREE.Mesh(mergeGeometries(forms),new THREE.MeshPhongMaterial({
    color:0x514339, specular:0x887f68, shininess:18,
  }));
  bust.name = 'Савок · бюст на постаменте';
  ctx.group.add(bust);
  ctx.solid(x,y+.24,z,.54,.48,.96);
  ctx.solid(x,y+.69,z,.52,.5,.5);
  ctx.reserve(x,z,3.5,3.5);
}

function boom(ctx) {
  const x=-65, z=-7.6;
  ctx.box(x-2.37,.66,z,.37,1.17,.392,0xef6b20);
  ctx.box(x-2.37,1.244,z,.36,.076,.376,0x353639);
  ctx.box(x-2.37,.795,z+.2,.225,.418,.012,0xe5e8e4);
  ctx.box(x-2.37,.902,z+.209,.174,.139,.014,0x242830);
  ctx.solid(x-2.37,.671,z,.37,1.244,.392);
  for (let i=0;i<13;i++) ctx.box(x-2.16+i*.36,1.104,z,.36,.097,.083,i%2?0xd72c22:0xfdf6e8);
  ctx.solid(x,1.104,z,4.68,.097,.083);
  ctx.box(x+2.28,.573,z,.078,.99,.088,0xed6622);
  ctx.solid(x+2.28,.573,z,.078,.99,.088);
  ctx.reserve(x,z,5.6,1);
}

export function addFences(ctx) {
  const brick = sheet(false), bars = sheet(true);
  const corners = new Set();
  function pillar(x,z) {
    const k=x+'|'+z;
    if (corners.has(k)) return;
    corners.add(k);
    const a=x-.189,b=x+.189,c=z-.189,d=z+.189;
    brick.add(a,c,b,c,0,2.2); brick.add(a,d,b,d,0,2.2);
    brick.add(a,c,a,d,0,2.2); brick.add(b,c,b,d,0,2.2);
    ctx.box(x,2.193,z,.45,.083,.45,0x8e4632);
    ctx.box(x,2.261,z,.32,.058,.32,0xad5940);
    ctx.solid(x,1.143,z,.38,2.286,.38);
  }
  function fence(x,z,X,Z) {
    const alongX=z===Z;
    const w=Math.abs(X-x), d=Math.abs(Z-z);
    const n=Math.max(1,Math.round((w+d)/3.35));
    const dx=(X-x)/n,dz=(Z-z)/n;
    for (let i=0; i<=n; i++) {
      const a=x+dx*i,c=z+dz*i;
      pillar(a,c);
      if (i<n) bars.add(a,c,a+dx,c+dz,.315,2.021);
    }
    for (const s of [-.125,.125]) {
      const a=alongX?0:s,c=alongX?s:0;
      brick.add(x+a,z+c,X+a,Z+c,0,.318);
    }
    ctx.box((x+X)/2,.324,(z+Z)/2,w||.28,.043,d||.28,0x965b48);
    ctx.box((x+X)/2,2.002,(z+Z)/2,w||.055,.052,d||.055,0x28272a);
    ctx.solid((x+X)/2,.17,(z+Z)/2,w||.25,.34,d||.25);
    ctx.solid((x+X)/2,1.18,(z+Z)/2,w||.062,1.69,d||.062);
    ctx.reserve((x+X)/2,(z+Z)/2,w+.69,d+.69);
  }
  // Gateways line up with the paths, and have no collision volume.
  fence(-160,9.7,-111.5,9.7); fence(-106.5,9.7,-59,9.7);
  fence(-160,9.7,-160,38.5); fence(-160,43.5,-160,59);
  fence(-59,9.7,-59,49.5); fence(-59,54.5,-59,59);
  fence(-160,59,-94.5,59); fence(-89.5,59,-59,59);
  for (const [x,z,w,d] of [[-109,11,5,9],[-160,41,12,5],[-59,52,10,5],[-92,59,5,12]]) {
    ctx.reserve(x,z,w,d);
  }
  // Short return wall by the tennis school, opposite 7А.
  fence(-158,-9,-124,-9); fence(-121,-9,-108,-9);
  // The wall facing the tree-lined side of 4th Vyatsky alternates
  // between brick bays and a gate. The gap stays passable.
  for(const [x,X] of [[367,399],[407,455]]) {
    fence(x,-374,X,-374);
    const w=X-x;
    ctx.box((x+X)/2,.84,-374,w,1.42,.24,0x985e45);
    ctx.box((x+X)/2,1.55,-374,w,.12,.28,0x875544);
  }
  for(const x of [370,374,378,382,386,390,394]) {
    ctx.box(x,1.24,-356,3.96,2.46,.125,0x788783);
    ctx.box(x+1.97,1.3,-356,.065,2.61,.14,0x46534e);
    ctx.solid(x,1.24,-356,4,2.46,.14);
    ctx.reserve(x,-356,4,.65);
  }
  brick.finish(ctx.group); bars.finish(ctx.group);
  bench(ctx,-153,47); bench(ctx,-154,30);
  bench(ctx,-129,54); bench(ctx,-86,54);
  monument(ctx);
  boom(ctx);
}
