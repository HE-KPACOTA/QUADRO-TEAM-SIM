import * as THREE from 'three';
import { seed } from './plan.js';

// The dirt court runs alongside the lane behind No. 9. Dappled light,
// scuffed areas and grounding for the equipment are baked once at load.
function dirt({group,box,solid}) {
  const page = document.createElement('canvas'), rand = seed(34911);
  page.width = 512;
  page.height = 1536;
  const g = page.getContext('2d');
  const w = 7.4, d = 26;
  g.scale(page.width/w,page.height/d);
  g.translate(53,-129.5);
  g.fillStyle = '#937758';
  g.fillRect(-53,129.5,w,d);
  function spot(x,z,a,b,color) {
    g.save();
    g.translate(x,z);
    g.scale(a,b);
    const gradient = g.createRadialGradient(0,0,.08,0,0,1);
    gradient.addColorStop(0,color);
    gradient.addColorStop(1,color.slice(0,7)+'00');
    g.fillStyle = gradient;
    g.fillRect(-1,-1,2,2);
    g.restore();
  }
  for (let j = 0; j < 570; j++) {
    spot(-53+rand()*w,129.5+rand()*d,.2+rand(),.35+rand(),j%2 ? '#9a975340' : '#44342a3d');
  }
  for (const [x,z] of [[-51.5,130.9],[-51.9,138.6],[-46.35,141.1],[-52.05,150.5],[-46.6,154.6]]) {
    spot(x,z,1.4,1.1,'#302b25ad');
    for (let k=0;k<200;k++) {
      const t = rand()*6.283, r = Math.sqrt(rand())*6;
      spot(x+r*Math.cos(t),z+r*Math.sin(t),.4+rand(),.2+rand(),'#17212f2c');
    }
  }
  for (const [x,z,a,b] of [[-48.2,132.15,1.8,1.35],[-48.9,136.8,1.8,1.52],
    [-46.3,136.8,.73,1],[-48.55,144.5,1.6,1.55],[-50.5,139.5,.87,.71],
    [-52.27,133,.78,1.35],[-52.27,146.4,.78,1.35],[-49,149,.94,2.1],[-49,153,2.3,1.75]]) {
    spot(x,z,a*1.35,b*1.15,'#cdac8363');
    spot(x,z,a,b,'#34271fc7');
  }
  for(let i=0;i<32000;i++) {
    g.fillStyle = i%2 ? '#342c2546' : '#dfbf8a42';
    g.fillRect(-53+rand()*w,129.5+rand()*d,.006+rand()*.021,.009+rand()*.021);
  }
  const map = new THREE.CanvasTexture(page);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshLambertMaterial({map}));
  floor.name = 'Савок / двор, грунт';
  floor.rotation.x = -Math.PI/2;
  floor.position.set(-49.3,.019,142.5);
  floor.receiveShadow = true;
  floor.renderOrder = -95;
  group.add(floor);
  solid(-49.3,0,142.5,w,.038,d);
  for(const s of [-1,1]) {
    box(-49.3+s*3.65,.037,142.5,.1,.074,d,0x92867a);
    box(-49.3,.037,142.5+s*12.95,w,.074,.1,0x92867a);
    solid(-49.3+s*3.65,.037,142.5,.1,.074,d);
    solid(-49.3,.037,142.5+s*12.95,w,.074,.1);
  }
}

export function addPlaycourt(ctx) {
  const {group,box,pole,solid,reserve} = ctx;
  const yellow = 0xffc222, red = 0xc23428, blue = 0x1666a2, teal = 0x267d73;
  const silver = 0xbfc6bf, brown = 0x783520, white = 0xe7e2cb, iron = 0x393f44;
  const signs = [-1,1];
  dirt(ctx);
  // All custom shapes (roofs, seats, globe and slide) share one mesh.
  const positions = [], colors = [], tint = new THREE.Color();
  function face(a,b,c,d,paint) {
    tint.set(paint);
    for(const pt of d ? [a,b,c,a,c,d] : [a,b,c]) {
      positions.push(...pt);
      colors.push(tint.r,tint.g,tint.b);
    }
  }
  function block(x,y,z,w,h,d,col,angle=0) {
    box(x,y,z,w,h,d,col,angle);
    solid(x,y,z,w,h,d,angle);
  }
  function post(x,z,h,r,c) {
    pole(x,0,z,x,h,z,r,c);
    solid(x,h/2,z,2*r,h,2*r);
  }

  // Painted wire safety screen and a white courtyard lamp at the crossing.
  reserve(-46.9,129.95,2.25,.25);
  reserve(-45.95,130.9,.26,.26);
  for(const s of signs) post(-46.9+.95*s,129.91,1.04,.032,yellow);
  for(let i=-8;i<=8;i++) pole(-46.9+i*.11,.09,129.91,-46.9+i*.11,1,129.91,.0065,0xc28b10);
  for(let i=0;i<=8;i++) {
    const y = .09+.114*i;
    pole(-47.85,y,129.91,-45.95,y,129.91,i%8 ? .0065 : .029,yellow);
  }
  solid(-46.9,.54,129.91,1.92,.98,.061);
  post(-45.95,130.9,3.8,.061,0xc7c9c4);
  pole(-45.95,.01,130.9,-45.95,.48,130.9,.11,0x888d90);
  pole(-45.95,3.72,130.9,-45.95,3.85,130.9,.15,iron);
  const globe = new THREE.SphereGeometry(.245,14,9);
  const vertex = i => {
    const a = globe.attributes.position, j = globe.index.getX(i);
    return [a.getX(j)-45.95,a.getY(j)+4.02,a.getZ(j)+130.9];
  };
  for(let i=0;i<globe.index.count;i+=3) {
    const a = vertex(i);
    face(a,vertex(i+1),vertex(i+2),null,0xfffaeb);
  }
  globe.dispose();
  solid(-45.95,4.02,130.9,.43,.45,.43);

  // The A-frame remains open between the blue legs and the hanging seats.
  reserve(-48.2,132.15,3.55,2.36);
  for(const end of signs) {
    const x = -48.2 + end*1.58;
    for(const s of signs) {
      pole(x,.025,132.15+s*1.04,x,2.48,132.15,.048,blue);
      for(let k=0;k<6;k++) solid(x,.22+.41*k,132.15+s*(.953-.173*k),.096,.44,.255);
    }
    pole(x,.56,131.34,x,.56,132.96,.032,blue);
    solid(x,.56,132.15,.064,.064,1.64);
    const u = -48.2+end*.757;
    block(u,.515,132.15,.7,.095,.46,red);
    block(u,.69,132.35,.67,.29,.05,yellow);
    for(const s of signs) {
      const a = u+s*.306;
      pole(a,.53,132.15,a,2.44,132.15,.021,white);
      solid(a,1.48,132.15,.045,1.91,.045);
      box(a,.676,132.15,.061,.27,.46,red);
      box(a,.82,132.15,.092,.032,.5,yellow);
      box(a,2.4,132.15,.088,.153,.104,iron);
      pole(a-.04,2.414,132.15,a+.04,2.414,132.15,.027,silver);
    }
    pole(u-.335,.769,131.95,u+.335,.769,131.95,.018,white);
  }
  pole(-49.91,2.46,132.15,-46.49,2.46,132.15,.062,red);
  solid(-48.2,2.46,132.15,3.42,.124,.124);

  // A timber tower with a painted gable roof, low ladder and steel chute.
  const x = -48.9, z = 136.8;
  reserve(-48.2,136,4.8,4.5);
  for(const i of signs) for(const j of signs) {
    const u = x+i*.67, v = z+j*.66;
    block(u,1.51,v,.117,3.02,.117,white);
    box(u,.18,v,.132,.36,.132,blue);
    box(u,2.88,v,.141,.15,.141,teal);
  }
  block(x,1.22,z,1.48,.152,1.46,blue);
  pole(x,3.51,z-.95,x,3.51,z+.95,.037,teal);
  for(let i=-4;i<=4;i++) box(x+.142*i,1.306,z,.135,.02,1.22,0xbb8349);
  for(const s of signs) {
    const u = x+s*.86;
    face([x,3.51,z-.92],[u,2.9,z-.92],[u,2.9,z+.92],[x,3.51,z+.92],s===1 ? 0x138871 : 0x2b7286);
    for(let k=-4;k<=4;k++) pole(x,3.51,z+k*.188,u,2.9,z+k*.188,.013,0x29716c);
    for(let i=0;i<3;i++) {
      solid(x+s*(i+.5)*.286,3.51-(i+.5)*.203,z,.3,.28,1.85);
    }
    for(const side of signs) {
      const v = z+side*.92;
      pole(x,3.51,v,u,2.9,v,.044,teal);
    }
    pole(u,2.9,z-.92,u,2.9,z+.92,.029,yellow);
    const a = x+s*.46;
    pole(a,.041,z-2.52,a,1.3,z-.71,.058,blue);
    pole(a,.73,z-2.52,a,2.04,z-.71,.041,red);
    for(let i=0;i<=4;i++) {
      const y = i*.312, v = z-2.52+i*.45;
      pole(a,.06+y,v,a,.73+y,v,.021,white);
      solid(a,.396+y,v,.079,.76,.071);
      if(i<4) solid(a,.89+y,v+.225,.076,.39,.49);
    }
    const v = z+s*.353;
    pole(x+.73,1.72,v,x+.73,1.29,v,.033,yellow);
  }
  for(let k=0;k<7;k++) block(x,.12+.184*k,z-2.39+k*.255,.946,.082,.256,k%2 ? red : yellow);
  for(let k=-3;k<=3;k++) {
    box(x+k*.164,1.68,z+.66,.134,.7,.061,k%2 ? teal : yellow);
    box(x-.67,1.68,z+k*.164,.061,.7,.134,k%2 ? blue : red);
  }
  solid(x,1.68,z+.66,1.28,.7,.061);
  solid(x-.67,1.68,z,.061,.7,1.28);
  const chute = [[.71,1.298],[1.02,1.25],[2.43,.345],[2.69,.258],[2.97,.25]];
  for(let j=1;j<chute.length;j++) {
    const [a,y] = chute[j-1], [b,h] = chute[j];
    face([x+a,y,z-.344],[x+b,h,z-.344],[x+b,h,z+.344],[x+a,y,z+.344],silver);
    for(const s of signs) {
      const v = z+s*.344;
      face([x+a,y-.06,v],[x+b,h-.06,v],[x+b,h+.14,v],[x+a,y+.14,v],red);
      pole(x+a,y+.14,v,x+b,h+.14,v,.025,yellow);
    }
    const n = Math.ceil((b-a)/.23);
    for(let k=0;k<n;k++) {
      const t = (k+.5)/n;
      solid(x+a+(b-a)*t,y+(h-y)*t+.038,z,(b-a)/n,.205+Math.abs(h-y)/n,.723);
    }
  }
  block(x+2.7,.133,z,.109,.266,.55,blue);

  // Painted benches and waste bin along the footpath.
  for(const v of [133,146.4]) {
    reserve(-52.27,v,.77,2.03);
    for(const s of signs) {
      box(-52.27,.219,v+s*.726,.474,.42,.103,iron);
      box(-52.523,.632,v+s*.726,.07,.55,.073,iron);
      solid(-52.27,.22,v+s*.726,.474,.438,.103);
    }
    for(let j=0;j<4;j++) {
      box(-52.425+j*.114,.45,v,.102,.056,1.908,j%2 ? 0x985434 : brown);
      box(-52.48,.58+j*.101,v,.056,.09,1.908,j%2 ? 0x924e32 : brown);
    }
    solid(-52.27,.45,v,.474,.056,1.91);
    solid(-52.49,.72,v,.085,.425,1.91);
  }
  reserve(-52.23,134.37,.5,.5);
  post(-52.23,134.37,.615,.219,0x914932);
  pole(-52.23,.59,134.37,-52.23,.65,134.37,.237,iron);
  pole(-52.23,.65,134.37,-52.23,.655,134.37,.196,0x161a1c);

  // Rocking horse on a coil spring and a hand-powered roundabout.
  reserve(-50.5,139.5,1.18,.69);
  const point = k=>[-50.5+.109*Math.cos(k*.55),.037+.007*k,139.5+.109*Math.sin(k*.55)];
  for(let k=0;k<53;k++) pole(...point(k),...point(k+1),.024,blue);
  solid(-50.5,.21,139.5,.25,.42,.25);
  block(-50.5,.47,139.5,.86,.216,.281,red);
  block(-50.16,.728,139.5,.242,.461,.238,yellow);
  block(-50.06,.9,139.5,.422,.206,.232,yellow);
  box(-50.56,.589,139.5,.468,.057,.36,teal);
  box(-50.21,1.023,139.5,.099,.105,.148,yellow);
  box(-50.33,.82,139.5,.144,.293,.177,red);
  pole(-50.79,.477,139.5,-51.03,.311,139.5,.062,teal);
  pole(-50.29,.348,139.23,-50.29,.348,139.77,.028,blue);
  pole(-50.19,.79,139.23,-50.19,.79,139.77,.028,blue);
  pole(-50.097,.932,139.372,-50.097,.932,139.628,.035,iron);

  reserve(-48.55,144.5,2.58,2.58);
  post(-48.55,144.5,.94,.11,blue);
  pole(-48.55,.17,144.5,-48.55,.256,144.5,1.18,0x8c6339);
  for(let i=0;i<4;i++) {
    const angle = Math.PI*.5*i+.14, dx = Math.cos(angle), dz = -Math.sin(angle);
    const a = -48.55+dx*.829, b = 144.5+dz*.829;
    block(a,.529,b,.406,.078,.63,i%2 ? red : yellow,angle);
    block(a,.35,b,.096,.317,.44,teal,angle);
    pole(-48.55,.89,144.5,a,.89,b,.029,blue);
    pole(a,.53,b,a,.89,b,.034,blue);
    solid(a-dx*.4,.89,b-dz*.4,.865,.065,.065,angle);
  }
  for(let j=-3;j<=3;j++) solid(-48.55+j*.32,.214,144.5,.33,.088,2*Math.sqrt(1.34-(j*.32)**2));
  reserve(-49,149,1.34,3.84);
  for(const s of signs) block(-49+s*.2,.265,149,.102,.53,.318,blue);
  pole(-49.297,.51,149,-48.703,.51,149,.07,silver);
  block(-49,.545,149,.268,.127,3.74,0xad6b37);
  for(const s of signs) {
    block(-49,.625,149+1.5*s,.42,.09,.63,red);
    pole(-49,.56,149+1.07*s,-49,.927,149+1.07*s,.037,yellow);
    solid(-49,.745,149+1.07*s,.074,.382,.074);
    pole(-49.27,.927,149+1.07*s,-48.73,.927,149+1.07*s,.039,yellow);
    pole(-49,.04,149+1.65*s,-49,.14,149+1.65*s,.189,iron);
    solid(-49,.09,149+1.65*s,.33,.13,.33);
  }
  reserve(-49,153,3.46,2.43);
  block(-49,.067,153,3.2,.134,2.2,0xcba970);
  for(const s of signs) {
    block(-49,.146,153+1.14*s,3.42,.28,.102,teal);
    block(-49+1.63*s,.146,153,.102,.28,2.2,red);
    box(-49+1.53*s,.305,153,.346,.044,2.39,yellow);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  mesh.name = 'Савок / двор, горка и фонарь';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
