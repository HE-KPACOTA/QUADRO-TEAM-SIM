import * as THREE from 'three';

// One local sheet shared by all vehicles. Tyres and lights have 3D profiles,
// with the fine spokes, heater lines, optics and glass reflections in the UVs.
function carSheet() {
  const img = document.createElement('canvas');
  img.width = img.height = 1024;
  const g = img.getContext('2d');
  const fill = (colour, x, y, w, h) => {
    g.fillStyle = colour;
    g.fillRect(x, y, w, h);
  };
  function disk(r, paint) {
    g.fillStyle = paint;
    g.beginPath();
    g.arc(136, 136, r, 0, 2 * Math.PI);
    g.fill();
  }
  function grad(y, h, cols) {
    const s = g.createLinearGradient(0, y, 0, y + h);
    cols.forEach((v, i) => s.addColorStop(i / (cols.length - 1), v));
    return s;
  }
  fill('#fff', 0, 0, 1024, 1024);
  fill('#1d2125', 0, 0, 272, 272);
  for (const [r, fill] of [[121,'#232830'], [116,'#1c1e21'], [90,'#14171a'], [83,'#a6b0bd'],
    [75,'#454a52'], [71,'#11161b'], [58,'#6d7174'], [48,'#54585a'], [33,'#21242a']]) disk(r, fill);
  for (let i = 0; i < 10; i++) {
    g.save();
    g.translate(136,136);
    g.rotate(Math.PI * i / 5);
    fill('#80858a', -10, -78, 20, 72);
    fill('#dfe1e1', -8, -78, 13, 61);
    fill('#b4b8bf', -4, -78, 9, 62);
    fill('#282e35', -3, -120, 6, 9);
    g.restore();
  }
  disk(25, '#b9c3cf'); disk(18, '#7b848b'); disk(11, '#424954');
  fill(grad(0,272,['#404e60','#688295','#a6bbce','#526371','#172332']),290,0,722,272);
  for (let k = 0; k < 18; k++) {
    g.fillStyle = k % 2 ? '#0d221e51' : '#20313047';
    g.beginPath();
    g.ellipse(315 + k * 38,199 + 23 * Math.sin(k * 1.3),45,53 + 35 * Math.cos(k * 2.8),0,0,2 * Math.PI);
    g.fill();
  }
  let state = 179;
  function sample() {
    state = state*16807%2147483647;
    return state/2147483647;
  }
  for (let i=0; i<1300; i++) {
    const x = 304 + sample()*692;
    const y = 138 + sample()*96 + 22*Math.cos(x*.023);
    fill(i%2 ? '#1836292a' : '#0a191f2a',x,y,4+10*sample(),9+16*sample());
  }
  fill('#0d131b58',290,228,722,44);
  for (let i = 0; i < 14; i++) fill('#13223038',290,10+i*18,722,2);
  fill('#16222a',3,300,314,79); fill('#e0e5e9',7,304,306,71);
  fill('#222934',229,305,3,68);
  g.fillStyle = '#1b2638';
  g.font = 'bold 43px monospace';
  g.fillText('QUADRO',28,355);
  g.font = 'bold 25px monospace';
  g.fillText('SIM',246,338);
  for (let i = 0; i < 3; i++) fill(['white','#33569d','#d13a3b'][i],243,345 + 7*i,52,7);
  fill('#101318',336,300,675,136);
  for (let i = 0; i < 8; i++) {
    fill('#4b5155',340,311+i*16,666,6);
    fill('#343b41',340,311+i*16,666,3);
  }
  fill(grad(455,121,['#66727a','#bed7e8','#e3edf8','#8796a2']),4,455,350,121);
  for (const x of [70,182]) {
    const lamp = g.createRadialGradient(x,515,1,x,515,55);
    ['#fffdfa','#8395a5','#c6d9e8','#f1f8ff','#536276'].forEach((col,i) => lamp.addColorStop(i/4,col));
    fill(lamp,x-55,460,110,110);
  }
  fill('#e8faff',5,548,337,10);
  fill('#e89727',291,474,48,62);
  fill(grad(455,121,['#600d18','#f41d24','#b0090e','#ff3f3b','#78141e']),385,455,350,121);
  fill('#ffab32',630,467,86,28); fill('#e7c8c0',401,497,155,25);
  for (let i = 0; i < 22; i++) fill('#46050a55',397+i*15,456,3,118);
  fill('#ffcc2c',5,609,605,104);
  for (let i = 0; i < 12; i++) fill('#242626',6+50*i,610+50*(i%2),50,50);
  const texture = new THREE.CanvasTexture(img);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

const white = [915,939,916,940], glass = [298,7,1000,268];
const grille = [340,304,1004,432], plate = [4,301,316,378];
const lights = [6,456,351,574], red = [388,456,732,574], checks = [7,611,605,710];
const dark = 0x161b22, trim = 0x333944, silver = 0xc3cbd2;
const colours = [0xe8ecf0,0x353942,0x1d242f,0x95a3b2,0xf6f6ed,0x465468,0x294158,
  0xac2933,0x2454a0,0xc0c7ca,0x353537,0x49525c,0x606269,0xe6dfd8,0x283c42];

function batch(shape) {
  const xyz = [], uv = [], rgb = [];
  const c = new THREE.Color();
  function point(p, tint, u, v) {
    xyz.push(...shape(...p));
    c.set(tint);
    rgb.push(c.r,c.g,c.b);
    uv.push(u/1024, 1-v/1024);
  }
  function quad(a,b,c,d, shade=0xffffff, rect=white) {
    const [u,v,r,t] = rect;
    point(a,shade,u,t); point(b,shade,r,t); point(c,shade,r,v);
    point(a,shade,u,t); point(c,shade,r,v); point(d,shade,u,v);
  }
  function geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();
    return g;
  }
  return { point, quad, geo };
}

function vehicle(type) {
  const van = type === 'van', suv = type === 'suv', hatch = type === 'hatch';
  const taxi = type === 'taxi', long = suv || van;
  const h = van ? 1.99 : suv ? 1.73 : hatch ? 1.49 : 1.43;
  const L = van ? 2.30 : hatch ? 1.995 : suv ? 2.25 : 2.23;
  const belt = van ? 1.02 : suv ? .98 : .88;
  const w = hatch ? .813 : long ? .899 : .86;
  const axle = L - (van ? .77 : hatch ? .76 : .86);
  const wheel = long ? .355 : .314;
  const frontGlass = van ? -1.54 : -1.04;
  const roofStart = van ? -1.09 : -.36;
  const roofEnd = van ? 1.94 : suv ? 1.56 : hatch ? 1.20 : .67;
  const backGlass = van ? 2.02 : suv ? 1.95 : hatch ? 1.73 : 1.53;
  const hip = w - .049, roof = w - (van ? .103 : .198);
  // The bonnet and the lamp clusters taper together. Restrict deformation
  // to the overhangs to keep both wheel hubs concentric with their arches.
  function shape(x,y,z) {
    const nose = Math.max(0, Math.min(1, (-z-L+.38)/.38));
    const tail = Math.max(0, Math.min(1, (z-L+.25)/.25));
    const up = Math.min(1, Math.max(0,(y-.36)/(belt-.36)));
    const lo = Math.min(1, Math.max(0,(.35-y)/.18));
    return [x, y - .125*up*nose - .033*up*tail,
      z + nose*(.078*up+.052*lo) - tail*(.018*up + .052*lo)];
  }
  const paint = batch(shape), parts = batch(shape);
  const panel = paint.quad, part = parts.quad;
  const line = [ [-L,.91*w,.23],[-L+.19,w,.175],[-L+.38,w,.175] ];
  const across = (q,z,x,y,v,b,u,shade,rect) => {
    q([-x,y,z],[x,y,z],[b,u,v],[-b,u,v],shade,rect);
  };
  const tyrePos = (a, s, r, theta) => [s*r, wheel+wheel*Math.sin(theta), a+wheel*Math.cos(theta)];
  for (const a of [-axle,axle]) {
    line.push([a-wheel-.061,w,.175]);
    for (let i = 0; i <= 6; i++) {
      const t = Math.PI * i / 6;
      line.push([a-(wheel+.061)*Math.cos(t),w,wheel+(wheel+.059)*Math.sin(t)]);
    }
    line.push([a+wheel+.061,w,.175]);
    for (const s of [-1,1]) {
      for (let i = 0; i < 14; i++) {
        const t = i*Math.PI/7, b = (i+1)*Math.PI/7;
        const outer = t => tyrePos(a,s,w+.004,t);
        part(outer(t),outer(b),tyrePos(a,s,w-.2,b),tyrePos(a,s,w-.2,t),0x1d2025);
        parts.point([s*(w+.004),wheel,a],0xffffff,136,136);
        for (const angle of [t,b]) parts.point(outer(angle),0xffffff,
          136+127*Math.cos(angle),136-127*Math.sin(angle));
      }
      const x = s*(w-.12);
      part([x,.176,a-.42],[x,.176,a+.42],[x,belt-.08,a+.42],[x,belt-.08,a-.42],dark);
    }
  }
  line.push([L-.25,w,.175],[L-.19,w,.175],[L,.91*w,.23]);
  for (let i = 1; i < line.length; i++) {
    const [z,x,y] = line[i-1], [Z,X,Y] = line[i];
    for (const s of [-1,1]) {
      if (y > .29 || Y > .29) {
        part([s*x,y,z],[s*X,Y,Z],[s*(X-.145),Y,Z],[s*(x-.145),y,z],dark);
      }
      panel([s*x,y,z],[s*X,Y,Z],[s*X,belt-.102,Z],[s*x,belt-.102,z],0xe9ebef);
      panel([s*x,belt-.102,z],[s*X,belt-.102,Z],[s*(X-.049),belt,Z],[s*(x-.049),belt,z]);
    }
  }
  across(part,-L+.1,w-.145,.172,L-.1,w-.145,.172,dark);
  function hood(z, a, b, Z, A, B) {
    across(panel,z,a*.76,belt+b,Z,A*.76,belt+B);
    for (const s of [-1,1]) {
      panel([s*a*.76,belt+b,z],[s*a*.92,belt,z],[s*A*.92,belt,Z],[s*A*.76,belt+B,Z],0xe8ecf1);
      panel([s*a*.92,belt,z],[s*a,belt,z],[s*A,belt,Z],[s*A*.92,belt,Z]);
    }
  }
  hood(-L,w*.91-.049,0,-L+.19,hip,.015);
  hood(-L+.19,hip,.015,-L+.38,hip,.029);
  hood(-L+.38,hip,.029,frontGlass,hip,0);
  hood(backGlass,hip,0,L-.25,hip,.009);
  hood(L-.25,hip,.009,L-.19,hip,.01);
  hood(L-.19,hip,.01,L,w*.91-.049,0);
  across(part,frontGlass,hip,belt,roofStart,roof,h-.046,0xced8e5,glass);
  across(part,roofEnd,roof,h-.046,backGlass,hip,belt,0xc3cdd5,[298,268,1000,7]);
  across(panel,roofStart,roof,h-.046,roofStart+.19,roof,h);
  across(panel,roofStart+.19,roof,h,roofEnd-.18,roof,h);
  across(panel,roofEnd-.18,roof,h,roofEnd,roof,h-.046);
  for (const s of [-1,1]) {
    const x = s*(w+.002), X = s*hip, R = s*roof;
    const c = van ? -.32 : .245;
    panel([X,belt,frontGlass],[X,belt,backGlass],[R,h-.046,roofEnd],[R,h-.046,roofStart],0xd4d8df);
    panel([R,h-.046,roofStart],[R,h-.046,roofEnd],[R,h,roofEnd-.18],[R,h,roofStart+.19]);
    const windowPane = (z0,z1,z2,z3,shade) => {
      const corner = s*(hip-.001), crown = s*(roof+.026);
      part([corner,belt+.024,z0],[corner,belt+.024,z1],[crown,h-.098,z2],[crown,h-.098,z3],shade,glass);
      part([X,belt+.012,z0],[X,belt+.012,z1],[corner,belt+.047,z1],[corner,belt+.047,z0],trim);
    };
    windowPane(frontGlass+.11,c-.022,c-.022,roofStart+.025,0xd3dce5);
    if (!van) windowPane(c+.019,backGlass-.146,roofEnd-.078,c+.019,0x95a8b8);
    else part([x,.61,c+.23],[x,.61,1.98],[x,.687,1.98],[x,.687,c+.23],trim);
    part([s*hip,belt+.02,c-.056],[s*hip,belt+.02,c+.047],[s*(roof+.03),h-.10,c+.047],
      [s*(roof+.03),h-.10,c-.056],dark);
    // Lower sill, doors, handles and wing mirrors.
    const inset = axle-wheel-.06;
    part([x,.178,-inset],[x,.178,inset],[x,.239,inset],[x,.239,-inset],trim);
    for (const z of [-inset+.046,c,inset-.031]) {
      part([x,.236,z],[x,.236,z+.011],[x,belt-.105,z+.011],[x,belt-.105,z],0x46484a);
    }
    for (const z of [c-.19,inset-.26]) {
      part([x,belt-.205,z],[x,belt-.205,z+.151],[x,belt-.166,z+.151],[x,belt-.166,z],0x434752);
      const u = x+s*.006;
      part([u,belt-.189,z],[u,belt-.189,z+.151],[u,belt-.163,z+.151],[u,belt-.163,z],silver);
    }
    if (taxi) {
      part([x,.51,-.85],[x,.51,.85],[x,.653,.85],[x,.653,-.85],0xffffff,checks);
      part([x,.655,-1.69],[x,.655,1.69],[x,.772,1.69],[x,.772,-1.69],0xffb317);
    }
    const m = s*.96, z = frontGlass+.32;
    part([X,belt+.023,z],[m,belt+.06,z],[m,belt+.168,z-.015],[X,belt+.152,z-.043],0x5c758a);
    panel([X,belt+.105,z-.137],[m,belt+.09,z-.105],[m,belt+.168,z-.015],[X,belt+.152,z-.043]);
    part([m,belt+.06,z],[m,belt+.09,z-.105],[m,belt+.148,z-.045],[m,belt+.168,z-.015],trim);
    part([X,belt+.023,z],[m,belt+.06,z],[m,belt+.09,z-.105],[X,belt+.105,z-.137],trim);
    if (suv) {
      part([R,h,roofStart+.24],[R,h,roofEnd-.27],[R,h+.049,roofEnd-.31],[R,h+.049,roofStart+.28],trim);
    }
  }
  for (const s of [-1,1]) {
    const t = .91*w;
    across(panel,s*L,t,.23,s*L,t,.36,0xc0c6ce);
    across(panel,s*L,t,.36,s*L,t,belt);
    for (const k of [-1,1]) {
      // Close the swept corners between the outer lip and the lights.
      panel([k*t,.23,s*L],[k*t,.36,s*L],[k*t,belt-.102,s*L],[k*w,.36,s*(L-.19)],0xe0e2e8);
      panel([k*t,belt-.102,s*L],[k*t,belt,s*L],[k*(t-.049),belt,s*L],[k*(t-.049),belt-.102,s*L]);
    }
    function decal(x,X,y,Y,shade,rect,offset=.003) {
      const z = s*(L+offset);
      part([x,y,z],[X,y,z],[X,Y,z],[x,Y,z],shade,rect);
    }
    decal(-t,t,.233,.31,trim);
    if (s<0) {
      decal(-.51,.51,.363,.458,0xffffff,grille);
      decal(-.371,.371,belt-.29,belt-.045,0xffffff,grille);
      decal(.25,-.25,.456,.566,0xffffff,plate,.008);
      decal(-.047,.047,belt-.215,belt-.142,silver,undefined,.01);
    } else {
      decal(-.432,.432,belt-.33,belt-.135,0x3f454e);
      decal(-.25,.25,belt-.28,belt-.163,0xffffff,plate,.008);
      decal(-.046,.046,belt-.106,belt-.057,silver);
      decal(-.62,-.51,.19,.232,trim);
    }
    for (const e of [-1,1]) {
      const rect = s<0 ? lights : red;
      decal(e*.38,e*(t-.006),belt-.234,belt-.063,0xffffff,rect);
      const side = e*(w+.006), end = e*(t+.006);
      part([end,belt-.233,s*L],[side,belt-.224,s*(L-.19)],
        [side,belt-.104,s*(L-.19)],[end,belt-.104,s*L],s<0?0xf9b354:0xe72528);
      decal(e*.585,e*.686,.356,.41,s<0?0xc2d0d5:0xb3292a);
    }
  }
  if (taxi) {
    across(part,-.14,.28,h,-.104,.22,h+.12,0xffab0a);
    across(part,.14,.28,h,.104,.22,h+.12,0xffab0a);
    across(part,-.104,.22,h+.12,.104,.22,h+.12,0xffcd28);
    for (const s of [-1,1]) {
      part([s*.28,h,-.14],[s*.28,h,.14],[s*.22,h+.12,.104],[s*.22,h+.12,-.104],0xffb613);
    }
  }
  return [paint.geo(),parts.geo()];
}

export function addAutos(ctx,cars) {
  if (!cars.length) return;
  const groups = { sedan:[], hatch:[], suv:[], taxi:[], van:[] };
  for (const car of cars) {
    const k = ctx.rand();
    const type = car.type && Object.hasOwn(groups,car.type) ? car.type :
      k<.38 ? 'sedan' : k<.61 ? 'hatch' : k<.84 ? 'suv' : k<.945 ? 'taxi' : 'van';
    const colour = type==='taxi' ? 0xfeb915 : type==='van' && ctx.rand()<.68 ? 0xe9e9df :
      colours[Math.floor(ctx.rand()*colours.length)];
    groups[type].push({...car,colour:car.paint??colour});
  }
  const mat = new THREE.MeshPhongMaterial({ side:THREE.DoubleSide, vertexColors:true,
    shininess:32, specular:0x393e43, map:carSheet() });
  const matrix = new THREE.Matrix4(), tint = new THREE.Color();
  // Only cars in the current view need bodywork, rims or number plates.
  const vp=new THREE.Matrix4(), frustum=new THREE.Frustum(), eye=new THREE.Vector3();
  const batches=[];
  ctx.track(camera=>{
    eye.setFromMatrixPosition(camera.matrixWorld);
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for (const {parts,list} of batches) {
      let n=0;
      for(const row of list) {
        if(row.region.center.distanceToSquared(eye)>395*395 || !frustum.intersectsSphere(row.region))continue;
        parts[0].setMatrixAt(n,row.pose);
        parts[0].setColorAt(n++,row.color);
      }
      for(const part of parts)part.count=n;
      if(n){
        parts[0].instanceMatrix.needsUpdate=true;
        parts[0].instanceColor.needsUpdate=true;
      }
    }
  });
  for (const [type,list] of Object.entries(groups)) {
    if (!list.length) continue;
    const parts=[];
    for(const car of list) {
      car.region=new THREE.Sphere(new THREE.Vector3(car.x,1,car.z),2.85);
      car.pose=new THREE.Matrix4().makeRotationY(car.yaw).setPosition(car.x,.015,car.z);
      car.color=new THREE.Color(car.colour);
    }
    batches.push({parts,list});
    vehicle(type).forEach((geometry,index) => {
      const mesh = new THREE.InstancedMesh(geometry,mat,list.length);
      mesh.name = 'Savok cars · '+type+(index ? ' · trim' : ' · body');
      list.forEach(({x,z,yaw,colour},i) => {
        mesh.setMatrixAt(i,matrix.makeRotationY(yaw).setPosition(x,.015,z));
        if (!index) mesh.setColorAt(i,tint.set(colour));
      });
      parts.push(mesh);
      mesh.frustumCulled=false;
      if(index)mesh.instanceMatrix=parts[0].instanceMatrix;
      else {
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
      ctx.group.add(mesh);
    });
  }
}
