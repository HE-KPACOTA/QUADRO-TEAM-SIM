import * as THREE from 'three';
import { paintSurface } from './walls.js';

// All drawings use metres on the elevation, origin at its upper left.
// The main building volumes and street plaques come from the city plan.
const white = 0xeee9dc, red = 0x923c30, iron = 0x343b3c;
const sides = [-1,1];

function elevation(ctx,name,side,x,y,z,w,h,paint,px = 2048) {
  const py = Math.ceil(h*px/w);
  const texture = paintSurface(px,py,g=>{
    g.scale(px/w,py/h);
    paint(g);
  });
  const mat = new THREE.MeshLambertMaterial({
    map:texture,emissiveMap:texture,emissive:0xffffff,emissiveIntensity:.13,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
  mesh.name = 'Савок / '+name;
  if(side === 'E') mesh.rotation.y = Math.PI/2;
  mesh.position.set(x,y,z);
  mesh.receiveShadow = true;
  ctx.group.add(mesh);
}

function rect(g,x,y,w,h,c) {
  g.fillStyle = c;
  g.fillRect(x,y,w,h);
}

function title(g,text,x,y,w,size,color) {
  g.font = 'bold '+size+'px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text,x,y,w);
}

// Reflected sky, rooflines and transoms. Clip on the outside for arches.
function glass(g,x,y,w,h,n,blue = false) {
  const sky = g.createLinearGradient(0,y,0,y+h);
  sky.addColorStop(0,blue ? '#5186b2' : '#667b82');
  sky.addColorStop(.59,blue ? '#94c9dd' : '#a6b0a7');
  sky.addColorStop(.61,blue ? '#345471' : '#3f5354');
  sky.addColorStop(1,blue ? '#173558' : '#223336');
  rect(g,x,y,w,h,sky);
  const step = w/n;
  for(let i = 0; i < n; i++) {
    const u = x+i*step, length = (.33+.31*Math.sin(i*12.6+x+u))*h;
    rect(g,u,y+h-length,step,length,blue ? '#0a29466b' : '#1f322f72');
    rect(g,u,y,step*(i%3 ? .11 : .48),h,'#ecffff23');
    rect(g,u,y,.079,h,blue ? '#21415c' : '#253336');
    rect(g,u+.062,y,.029,h,'#e1ebdf');
  }
  rect(g,x,y,w,.089,'#232b33');
  rect(g,x,y+.31*h,w,.065,'#33404a');
  rect(g,x,y+.31*h+.063,w,.024,'#ccdae1');
  rect(g,x+w-.066,y,.068,h,'#314450');
  rect(g,x,y+h-.08,w,.08,'#35424a');
}

function keller(ctx,block) {
  const { box,solid,pole,group } = ctx;
  const ochre = 0xd5a45a, copper = 0x8e4d35;
  ctx.reserve(324.5,-41,39,58);
  elevation(ctx,'Дом Келлера','E',336.032,4.5,-46,28,9,g=>{
    rect(g,0,0,28,9,'#e5bf7c');
    rect(g,0,4.32,28,4.68,'#cf9e5e');
    for(let i = 0; i < 13; i++) rect(g,0,4.35+i*.32,28,.031,'#ad824b');
    rect(g,0,8.35,28,.65,'#605754');
    for(const u of [2.4,6.2,10.05,14,18.05,21.8,25.55]) {
      const arch = u===6.2 || u===14 || u===18.05;
      const span = arch ? 3.13 : 1.94;
      const left = u-span/2;
      g.save();
      g.beginPath();
      g.moveTo(left,3.54);
      if(arch) g.arc(u,2.24,span/2,Math.PI,Math.PI*2);
      else {
        g.lineTo(left,.98);
        g.lineTo(left+span,.98);
      }
      g.lineTo(left+span,3.54);
      g.closePath();
      g.lineWidth = .34;
      g.strokeStyle = '#fff2d6';
      g.stroke();
      g.clip();
      glass(g,left,.65,span,2.91,arch ? 5 : 3);
      if(arch) for(let i = 1; i < 6; i++) {
        const a = i*Math.PI/6;
        g.beginPath();
        g.moveTo(u,2.22);
        g.lineTo(u+1.6*Math.cos(a),2.22-1.6*Math.sin(a));
        g.lineWidth = .057;
        g.strokeStyle = '#ebe9d8';
        g.stroke();
      }
      g.restore();
      rect(g,left,3.81,span,.36,'#b68a4a');
      rect(g,left+.071,3.862,span-.14,.22,'#eccb88');
      if(u===14) {
        rect(g,u-1.32,5.35,2.64,3.65,'#6c4732');
        glass(g,u-1.1,5.53,2.2,2.57,2);
        for(const t of sides) rect(g,u+t*.11,7.56,.058,.47,'#d0a059');
      } else {
        rect(g,u-1.12,5.03,2.24,2.78,'#f8eaca');
        glass(g,u-1,5.19,2,2.46,3);
      }
    }
  });
  for(const [y,h] of [[.62,.12],[4.51,.155],[8.65,.139],[8.944,.112]]) {
    box(336.137,y,-46,.296,h,28.28,white);
    solid(336.137,y,-46,.296,h,28.28);
  }
  for(const u of [.28,4.25,8.11,12.02,20.01,23.74,27.75]) {
    const z = -32-u;
    box(336.13,4.49,z,.222,8.93,.36,ochre);
    box(336.179,8.299,z,.293,.48,.54,white);
    solid(336.133,4.49,z,.261,8.93,.39);
  }
  for(const [z,d] of [[-38.2,3.74],[-48,7.77]]) {
    block(335.86,9.584,z,.77,1.21,d,ochre);
    block(335.86,10.25,z,.932,.125,d+.25,white);
    for(let j = -1; j <= 1; j++) box(336.26,9.61,z+j*.22*d,.062,.784,.12*d,0xa5723b);
  }
  block(337,3.58,-46,2,.19,3.66,copper);
  for(let i = 0; i < 3; i++) block(336.34+.42*i,.075*(3-i),-46,.65,.15*(3-i),3.12,0x998e7e);

  // The neighbouring low wing has a broken, standing-seam copper roof.
  block(333,1.93,-21.8,12,3.86,12.8,ochre);
  const profile = [[326.78,3.86],[328.19,6.1],[333,7.12],[337.81,6.1],[339.22,3.86]];
  const outline = new THREE.Shape(profile.map(([x,y])=>new THREE.Vector2(x,y)));
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:13.27,bevelEnabled:false}),
    new THREE.MeshLambertMaterial({color:copper}));
  roof.name = 'Савок / медная мансарда';
  roof.position.z = -28.42;
  roof.receiveShadow = roof.castShadow = true;
  group.add(roof);
  for(let j = 0; j < 4; j++) {
    const [x,y] = profile[j], [u,v] = profile[j+1];
    for(let i = 0; i <= 16; i++) {
      const z = -28.38+i*.824;
      pole(x,y,z,u,v,z,.035,0x693e32);
    }
    for(let i = 0; i < 5; i++) {
      const t = (i+.5)/5, h = y+(v-y)*t-3.86;
      solid(x+(u-x)*t,3.86+h/2,-21.785,(u-x)/5,h,13.27);
    }
  }
  for(let j = -2; j <= 2; j++) {
    const z = -21.8+j*2.39;
    for(const [x,y,width,height] of [[339.04,2.05,1.41,2.21],[338.62,4.94,1.1,1.23]]) {
      if(y > 4) {
        block(338.44,4.87,z,1.23,1.61,1.423,copper);
        block(338.39,5.697,z,1.656,.134,1.694,0x733e34);
      }
      const edge = y>4 ? 339.072 : x;
      box(edge,y,z,.122,height,width,white);
      box(edge+.07,y,z,.047,height-.18,width-.174,0x42545b);
      box(edge+.096,y,z,.051,height,.056,white);
      box(edge+.096,y+.17*height,z,.052,.054,width,white);
    }
  }
  // An opening in line with the front door splits the wrought-iron rail.
  for(const [from,to] of [[-66,-48.35],[-43.65,-13]]) {
    const mid = (from+to)/2, len = to-from;
    box(343,.257,mid,.39,.514,len,white);
    box(343,.511,mid,.428,.088,len,0xaba79e);
    for(const y of [.687,1.748,1.946]) box(343,y,mid,.067,.055,len,iron);
    const n = Math.round(len/.21);
    for(let i = 0; i <= n; i++) {
      const z = from+i*len/n;
      box(343,1.294,z,.03,1.56,.029,iron);
      box(343,2.073,z,.071,.149,.071,iron,Math.PI/4);
      if(i%14===0) box(343,1.34,z,.132,1.79,.139,iron);
    }
    solid(343,.269,mid,.429,.538,len);
    solid(343,1.328,mid,.096,1.69,len);
  }
  const conifers = new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,11),
    new THREE.MeshLambertMaterial(),9);
  conifers.name = 'Савок / туи';
  const matrix = new THREE.Matrix4();
  for(let i = 0; i < 3; i++) {
    const z = [-55.33,-51.67,-39.28][i];
    pole(340,.013,z,340,1,z,.133,0x684d34);
    for(let j = 0; j < 3; j++) {
      const r = 1.01-.158*j, y = 1.71+j*.954;
      matrix.makeScale(r,2.94,r).setPosition(340,y,z);
      conifers.setMatrixAt(i*3+j,matrix);
      conifers.setColorAt(i*3+j,new THREE.Color([0x214936,0x346139,0x49783b][j]));
      solid(340,.93+j*1.35,z,1.68-j*.45,1.51,1.68-j*.45);
    }
  }
  conifers.receiveShadow = conifers.castShadow = true;
  group.add(conifers);
}

function svoboda(ctx,block) {
  const { box,solid,pole } = ctx;
  ctx.reserve(319,-250,52,84);
  // Melnikov's paired exterior stairs, central pylon and long glazing.
  elevation(ctx,'Клуб «Свобода»','E',336.033,7,-243,63,14,g=>{
    rect(g,0,0,63,14,'#eeeae1');
    rect(g,0,7.9,63,6.1,'#963e31');
    glass(g,1.15,1.74,60.7,5.64,43);
    for(const u of [2.5,19,37,53.5]) glass(g,u,10.11,7.08,3.15,5);
    for(const u of [16.2,41.8]) glass(g,u,6.09,5,3.12,4);
    glass(g,26.35,10.1,10.3,3.9,7);
    rect(g,0,7.4,63,.54,'#803324');
  });
  for(const y of [6.25,12.33,13.98]) block(336.184,y,-243,.406,.19,63.26,y===6.25 ? red : white);
  for(const s of sides) {
    const outer = -243+29.1*s;
    block(336.64,6.86,outer,1.51,13.72,3.47,red);
    block(336.71,13.81,outer,1.62,.19,3.51,white);
    for(let j = 0; j < 4; j++) box(337.423,2.31+j*2.67,outer,.101,1.929,1.34,0x4d636a);
    // The stepped slab and high masonry parapets stay open underneath.
    const top = -243+s*12.8;
    block(339.54,4.65,top,7.08,.38,4.71,white);
    block(342.96,5.36,top,.229,1.1,4.71,white);
    box(342.96,5.92,top,.25,.072,4.71,red);
    for(const t of sides) block(337.15,2.31,top+t*1.88,.319,4.62,.32,red);
    const start = top-2.332*s;
    for(let i = 0; i < 28; i++) {
      const z = start-(i+.5)*s*.36, y = 4.84-(i+1)*.1728;
      box(340.42,y-.208,z,5.22,.418,.362,0x666461);
      solid(340.42,y-.208,z,5.22,.418,.362);
      for(const t of sides) box(340.42+t*2.55,y+.15,z,.171,1.698,.365,white);
    }
    for(const t of sides) {
      const x = 340.42+t*2.55;
      pole(x,5.865,start,x,1.027,start-10.08*s,.084,red);
      for(let i = 0; i < 14; i++) {
        const z = start-(i+.5)*s*.72, y = 4.84-(i+.5)*.3456;
        solid(x,y+.13,z,.177,1.98,.723);
      }
    }
    block(337.26,7.96,top,2.54,.18,5.21,red);
    for(const t of sides) block(337.24,6.37,top+t*2.33,2.5,3.09,.194,white);
    block(310.06,5.41,-243+27*s,7.34,10.82,8.47,red);
    for(const y of [2.33,6.13,9.14]) box(306.34,y,-243+27*s,.14,1.784,6.41,0x546771);
  }
  block(338.51,8.48,-243,4.96,16.96,1.5,white);
  pole(341,0,-243,341,17.05,-243,1.006,white);
  solid(341,8.619,-243,1.97,17.238,1.97);
  pole(341,17,-243,341,17.246,-243,1.097,red);
  block(336.485,13.19,-226.97,.297,1.38,15.46,red);
  elevation(ctx,'Афиша клуба','E',336.655,13.19,-226.97,15.42,1.371,g=>{
    rect(g,0,0,15.42,1.375,'#913827');
    title(g,'Д О М   К У Л Ь Т У Р Ы    •    С В О Б О Д А',7.71,.719,14.61,.835,'#fff5dc');
  },1024);
}

function marketSign(g) {
  // A grain-and-awning device drawn specifically for this level.
  rect(g,0,0,32,2.77,'#16364c');
  for(const y of [.11,2.59]) rect(g,.21,y,31.58,.058,'#e8bc78');
  for(const side of sides) {
    const x = 16+side*14.37;
    rect(g,x-.046,.58,.092,1.53,'#e8bc78');
    for(const dir of sides) for(let j = 0; j < 3; j++) {
      g.beginPath();
      g.ellipse(x+dir*.269,.694+j*.411,.14,.338,dir*.844,0,Math.PI*2);
      g.fillStyle = '#e8bc78';
      g.fill();
    }
  }
  title(g,'Б У Т Ы Р С К И Й',11.16,1.494,16.76,1.95,'#fff3d4');
  title(g,'Р Ы Н О К',24.77,1.494,8.48,1.95,'#eebb6f');
}

function market(ctx,block) {
  const { box,solid,pole } = ctx;
  const sand = 0xcdb08e;
  ctx.reserve(109.5,370,123,80);
  // The concrete envelope and its neighbour are part of the block plan.
  // A rear canopy faces the service passage between the two structures.
  block(100,4.32,334.77,13.41,.379,8.48,sand);
  for(const t of sides) {
    const x = 100+6.21*t;
    block(x,2.094,331.1,.234,4.19,.237,iron);
    box(x,4.597,334.75,.259,.211,8.41,white);
  }
  block(113,.023,405.39,96,.058,8.72,0xa9a398);
  for(let i = -23; i <= 23; i++) box(113+i*2,.056,405.39,.039,.01,8.71,0x746e64);
  elevation(ctx,'Стеклянная галерея','S',113,5,401.034,94,10,g=>{
    rect(g,0,0,94,10,'#c9aa89');
    glass(g,1,1.17,92,4.24,61,true);
    glass(g,1,6.33,92,3.49,61,true);
    for(const x of [19,47,75]) {
      rect(g,x-2.85,6.04,5.7,3.96,'#17324b');
      glass(g,x-2.6,6.21,5.2,3.75,4,true);
      for(const t of sides) rect(g,x+t*.17,8.04,.085,1.1,'#eeeacf');
      title(g,'В Х О Д',x,6.807,3.79,.58,'#fff6d8');
    }
  });
  for(const s of sides) {
    const x = 113+46.66*s;
    block(x,5,401.28,.678,10,.638,sand);
    for(let i = 0; i < 10; i++) box(x,1+i*.978,401.616,.678,.047,.045,white);
  }
  // Ribbed upper cornice and a covered footway on two-tone columns.
  block(113,9.52,401.42,94.82,.97,.945,sand);
  for(let j = -80; j <= 80; j++) box(113+j*.585,9.61,401.972,.197,.943,.275,white);
  block(113,10.146,401.637,94.92,.17,1.17,white);
  block(113,4.227,404.6,93.64,.476,7.27,sand);
  block(113,4.13,408.25,93.93,.621,.27,white);
  box(113,4.27,408.401,93.932,.096,.061,0xb59565);
  for(let j = -6; j <= 6; j++) {
    const x = 113+j*7.01;
    pole(x,0,407.42,x,4.05,407.42,.337,white);
    for(const y of [.284,3.785]) pole(x,y-.224,407.42,x,y+.224,407.42,.413,sand);
    solid(x,2,407.42,.719,4,.719);
    box(x,3.971,404.384,2.4,.063,.436,0xfff1c8);
  }
  block(113,5.819,407.78,32.14,2.792,.29,0x15344a);
  elevation(ctx,'Бутырский рынок','S',113,5.82,407.943,32,2.76,marketSign);
  // A raised, sheltered loading dock on the west wall.
  block(62.98,.52,367,6.08,1.04,41,0x696969);
  block(62.52,5.93,367,7,.287,42.23,0x919a9b);
  for(let j = -2; j <= 2; j++) {
    const z = 367+j*8.14;
    block(65.81,3.109,z,.416,4.219,4.21,iron);
    box(65.567,3.125,z,.123,3.89,3.936,0x747c7c);
    for(let i = 0; i < 18; i++) box(65.492,1.305+i*.21,z,.042,.034,3.895,0x9ca5a5);
    for(const t of sides) {
      box(65.46,2.22,z+t*1.92,.21,2.37,.154,0xd39829);
      box(59.915,.716,z+t*1.55,.133,.468,.282,iron);
    }
    block(59.67,2.978,z-3,.17,5.914,.162,iron);
    for(let i = 0; i < 4; i++) box(59.67,.42+i*.436,z-3,.18,.199,.17,0xeab934);
  }
  for(const [x,z,n,y] of [[61.4,350,2,1.04],[62.9,357,2,1.04],[61.82,364,4,1.04],[64.27,374,3,1.04],
    [60.965,381,1,1.04],[56,353,4,0],[54.51,353,2,0],[56.1,354.26,3,0],[57,374,3,0]]) {
    for(let j = 0; j < n; j++) {
      const h = y+.197*j;
      for(let i = -1; i <= 1; i++) box(x+i*.49,h+.074,z,.114,.141,.984,0x97633c);
      for(let k = -2; k <= 2; k++) box(x,h+.165,z+.207*k,1.255,.049,.176,0xd3a56e);
    }
    solid(x,y+n*.098,z,1.26,n*.196,1.024);
  }
  for(let i = 0; i < 6; i++) block(61.62,.085*(6-i),387.71+i*.37,2.67,.17*(6-i),.393,0x93908d);
}

export function addLandmarks(ctx) {
  function block(x,y,z,w,h,d,color) {
    ctx.box(x,y,z,w,h,d,color);
    ctx.solid(x,y,z,w,h,d);
  }
  keller(ctx,block);
  svoboda(ctx,block);
  market(ctx,block);
}
