import * as THREE from 'three';

// The four corner centres stay fixed as the rows get wider. The straights
// and the arcs therefore meet tangentially on every tread, not just at ground.
const HALF = Math.PI / 2;
// Tread and aisle spacing are tuned to fit 81,000 visible seats. Not an
// as-built seating manifest; no premium-room interiors are included.
const seatPitch = .423;
const tiers = [
  { start: 0, depth: 26.25, height: .95, rise: 11.7, rows: 35, corners: 3, exits: [15] },
  { start: 26.25, depth: 26.75, height: 18.3, rise: 16, rows: 39, corners: 5, exits: [7, 26] },
];

function sections(corners) {
  const runs = [];
  for (let k = 0; k < 4; k++) {
    const a = k * HALF, c = Math.cos(a), s = Math.sin(a);
    const length = k % 2 ? 108 : 66;
    const nx = Math.sign(Math.round(c - s)), nz = Math.sign(Math.round(s + c));
    runs.push({ a, x: c * 54, z: s * 33, length, parts: k % 2 ? 6 : 4 });
    runs.push({ a, x: nx * 54, z: nz * 33, length: 0, parts: corners });
  }
  return runs;
}

function angle(run, t) {
  return run.a + (run.length ? 0 : HALF * t);
}

function at(run, t, d, y) {
  const a = angle(run, t), c = Math.cos(a), s = Math.sin(a);
  const u = (t - .5) * run.length;
  return [run.x + (10 + d) * c - u * s, y, run.z + (10 + d) * s + u * c];
}

function span(run, d) {
  return run.length || HALF * (10 + d);
}

// Unlit batches have baked occlusion and light falloff in linear vertex colour.
function quads() {
  const points = [], colours = [], uv = [], indices = [];
  const tint = new THREE.Color();
  function quad(a, b, c, d, hex, top = 1, u = 0, v = 0, w = 1, h = 1) {
    const i = points.length / 3;
    points.push(...a, ...b, ...c, ...d);
    tint.set(hex);
    colours.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
    tint.multiplyScalar(top);
    colours.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
    uv.push(u,v, u+w,v, u+w,v+h, u,v+h);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  function geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    return g;
  }
  function finish(ctx, name, map = null) {
    const mesh = new THREE.Mesh(geometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, map }));
    mesh.name = name;
    ctx.group.add(mesh);
  }
  return { quad, geometry, finish };
}

function texture(width, height, paint) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function chair(detailed) {
  const { quad, geometry } = quads();
  // Backrest and folded seat stay legible in silhouette from across the pitch.
  quad([-.197,.23,.09],[.197,.23,.09],[.197,.68,.175],[-.197,.68,.175],0xb8a5a0,1.9);
  quad([-.19,.28,-.20],[.19,.28,-.20],[.19,.26,.09],[-.19,.26,.09],0xe8e5e3,.32);
  if (detailed) {
    quad([-.19,.23,-.20],[.19,.23,-.20],[.19,.28,-.20],[-.19,.28,-.20],0x8c8581,.8);
    quad([-.197,.68,.175],[.197,.68,.175],[.158,.72,.185],[-.158,.72,.185],0xf2eeea,1.28);
    quad([-.158,.72,.185],[.158,.72,.185],[.158,.72,.222],[-.158,.72,.222],0xfff9f2);
    quad([-.194,.23,.125],[.194,.23,.125],[.158,.72,.222],[-.158,.72,.222],0x948983,2);
    for (const k of [-1, 1]) {
      const x = .197 * k;
      quad([x,.23,.09],[x,.23,.13],[x,.68,.21],[x,.68,.175],0x898181,1.3);
      quad([x,.23,.09],[x,.68,.175],[x*.86,.64,.117],[x*.86,.23,.07],0xaaa19c,1.5);
      const u = k * .125;
      quad([u,0,-.12],[u,0,.15],[u,.25,.085],[u,.25,.015],0x585150);
      quad([u,0,-.12],[u-k*.034,0,-.12],[u-k*.034,.25,.015],[u,.25,.015],0x525052);
    }
  }
  return geometry();
}

function seating(ctx) {
  const near = chair(true), far = chair(false), clusters = [];
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true });
  const matrix = new THREE.Matrix4(), tint = new THREE.Color();
  const palette = [0x9d1833, 0x8a102d, 0xbb2c44, 0x952336, 0x66162e, 0xb63242, 0x70132c];
  const p = new THREE.Vector3();
  let distance = 45;
  ctx.onQuality(q => { distance = ({ low: 15, medium: 30, high: 45, ultra: 60 })[q] ?? 35; });
  ctx.track(camera => {
    p.setFromMatrixPosition(camera.matrixWorld);
    for (const mesh of clusters) {
      const b = mesh.boundingBox;
      mesh.geometry = b.distanceToPoint(p) < distance ? near : far;
    }
  });
  return function block(run, tier, sector) {
    const step = tier.depth / tier.rows;
    const seats = [];
    for (let i = 0; i < tier.rows; i++) {
      const d = tier.start + (i + .5) * step;
      const y = tier.height + tier.rise * i / (tier.rows - 1);
      const length = span(run, d);
      const aisle = tier.exits.some(row => i >= row - 1 && i <= row + 8) ? 2.28 : .775;
      const room = length / (2 * run.parts) - aisle;
      const count = Math.floor(room / seatPitch);
      const fraction = (i + (tier.start ? 35 : 0)) / 74;
      const light = (.66 + .36 * Math.sin(fraction * 3.1)) *
        (tier.start ? 1 - .35 * fraction ** 7 : 1 - .55 * (i / 35) ** 9);
      const flecks = .018 + .32 * Math.exp(-((fraction - .35) ** 2) / .025) +
        .08 * Math.exp(-((fraction - .55) ** 2) / .014);
      for (let j = 0; j < count; j++) for (const side of [-1, 1]) {
        const t = (sector + .5) / run.parts + side * (aisle + (j + .5) * room / count) / length;
        const pick = ctx.rand();
        const col = pick < flecks ? (ctx.rand() > .5 ? 0xf2dfd0 : 0xb99586) :
          palette[Math.floor(ctx.rand() * palette.length)];
        seats.push({ t, d, y, col, light: light * (.74 + ctx.rand() * .52) });
      }
    }
    const mesh = new THREE.InstancedMesh(far, mat, seats.length);
    mesh.name = 'Лужники / кресла ' + (tier.start ? 'верхнего' : 'нижнего') + ' яруса';
    seats.forEach(({ t,d,y,col,light }, i) => {
      matrix.makeRotationY(HALF - angle(run, t)).setPosition(...at(run, t, d, y));
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint.set(col).multiplyScalar(light));
    });
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += .2;
    ctx.group.add(mesh);
    clusters.push(mesh);
  };
}

// A closed service portal with a backlit wayfinding sign. All sections share
// one atlas, including their individual sector numbers, in one draw call.
function wayfinding() {
  return texture(2048, 2048, g => {
    for (let i = 0; i < 128; i++) {
      g.save();
      g.translate((i % 8) * 256, Math.floor(i / 8) * 128);
      g.fillStyle = '#cbc4b3';
      g.fillRect(0,0,256,128);
      g.fillStyle = '#242331';
      g.fillRect(10,9,236,119);
      g.fillStyle = '#080a15';
      g.fillRect(24,22,208,106);
      g.fillStyle = '#413d43';
      g.beginPath();
      g.moveTo(10,128); g.lineTo(42,94); g.lineTo(214,94); g.lineTo(246,128); g.fill();
      g.fillStyle = '#5c514e';
      for (let j = 0; j < 5; j++) g.fillRect(42-6*j, 96+7*j, 172+12*j, 2);
      g.fillStyle = '#088779';
      g.fillRect(86,5,84,27);
      g.textAlign = 'center';
      g.fillStyle = '#ecffff';
      g.font = 'bold 22px sans-serif';
      g.fillText('↑ ' + (i < 32 ? 101+i : 201+i-32), 128,26);
      g.fillStyle = '#ffdb91';
      g.fillRect(22,25,4,36);
      g.fillRect(230,25,4,36);
      g.restore();
    }
  });
}

function portal(ctx, labels, run, tier, t, row, id) {
  const d = tier.start + tier.depth * row / tier.rows;
  const y = tier.height + tier.rise * row / (tier.rows - 1);
  const yaw = HALF - angle(run,t);
  const point = (u, depth, h) => {
    const p = at(run, t, d+depth, y+h);
    return [p[0] - u*Math.sin(angle(run,t)),p[1],p[2] + u*Math.cos(angle(run,t))];
  };
  labels.quad(point(-1.85,-.06,0),point(1.85,-.06,0),point(1.85,-.06,2.38),point(-1.85,-.06,2.38),
    0xffffff,1,(id%8)/8,1-(1+Math.floor(id/8))/16,1/8,1/16);
  ctx.box(...point(0,1.05,1.12),3.7,2.42,2.12,0x939090,yaw);
  ctx.solid(...point(0,1.05,1.12),3.7,2.5,2.2,yaw);
  ctx.box(...point(0,1.05,2.36),4,.13,2.35,0xdbd6cb,yaw);
  for (const k of [-1,1]) {
    const x = 1.89 * k;
    ctx.pole(...point(x,.1,3.15),...point(x,2.1,3.15),.041,0xcac7bb);
    for (const z of [.1,2.1]) ctx.pole(...point(x,z,2.39),...point(x,z,3.15),.04,0xa29d94);
  }
}

function buildRows(ctx, concrete, labels) {
  const block = seating(ctx);
  let id = 0;
  for (const tier of tiers) {
    const step = tier.depth / tier.rows, rise = tier.rise / (tier.rows - 1);
    for (const run of sections(tier.corners)) {
      for (let row = 0; row < tier.rows; row++) {
        const d = tier.start + step * row, y = tier.height + rise * row;
        const n = run.length ? 1 : 16;
        for (let i = 0; i < n; i++) {
          const t = (i+.5)/n;
          const p = (end, back, h) => at(run,(i+end)/n,d+back*step,h);
          const a = p(0,0,y), b = p(1,0,y);
          const inside = row ? y - rise : 0;
          concrete.quad(p(0,0,inside),p(1,0,inside),b,a,row ? 0x52444b : 0x363039,.57);
          concrete.quad(a,b,p(1,1,y),p(0,1,y),0x6a5556,.34);
          const width = run.length || 2 * (10+d+step) * Math.sin(HALF/(2*n));
          const offset = run.length ? 0 : (10+d) * (1 - Math.cos(HALF/(2*n)));
          // Each stepped annular segment includes the seats. Avoid individual
          // seat colliders (~80k) in the 240 Hz collision loop.
          ctx.solid(...at(run,t,d+step/2-offset,(y+.58)*.5),width+.02,y+.58,step+.03,HALF-angle(run,t));
        }
      }
      for (let s = 0; s < run.parts; s++) {
        block(run,tier,s);
        const t = (s+.5)/run.parts;
        for (let r = 0; r < tier.rows; r++) {
          const d = tier.start + r*step, y = tier.height + r*rise;
          const w = tier.exits.some(row => r >= row-1 && r <= row+8) ? 2.26 : .755;
          const a = (side,back,h) => at(run,t+side*w/span(run,d+back*step),d+back*step,h);
          concrete.quad(a(-1,0,y+.016),a(1,0,y+.016),a(1,1,y+.016),a(-1,1,y+.016),0xdfd5c7,.68);
          concrete.quad(a(-1,-.03,y-rise),a(1,-.03,y-rise),a(1,-.03,y+.016),a(-1,-.03,y+.016),0xbeb4a8,.67);
          if (r % 4 === 1) {
            for (const k of [-1,1]) ctx.box(...a(k,.55,y+.06),.085,.06,.24,0xffdb94,HALF-angle(run,t));
          }
        }
        for (const row of tier.exits) portal(ctx, labels, run, tier, t, row, id);
        id++;
      }
    }
  }
}

function suites() {
  return texture(1536,256,g => {
    const glass = g.createLinearGradient(0,0,0,256);
    for (const [k,c] of [[0,'#1b1824'],[.11,'#211821'],[.14,'#5e3b2b'],[.22,'#1c1b27'],
      [.39,'#544641'],[.53,'#242432'],[.74,'#141620'],[.8,'#191821'],[1,'#42333a']]) {
      glass.addColorStop(k,c);
    }
    g.fillStyle = glass;
    g.fillRect(0,0,1536,256);
    for (let i = 0; i < 16; i++) {
      const x = i * 96;
      if ([2,3,7,9,10,11,14,15].includes(i)) {
        const lamp = g.createLinearGradient(0,43,0,158);
        lamp.addColorStop(0,'#edc688');
        lamp.addColorStop(.15,'#926747');
        lamp.addColorStop(1,'#2c2332');
        g.fillStyle = lamp;
        g.fillRect(x,43,96,116);
        g.fillStyle = '#fff2c9';
        g.fillRect(x+25,48,53,4);
      }
      g.fillStyle = '#11131d';
      for (let j = 0; j < 3; j++) g.fillRect(x+3+j*32,135,27,42);
      g.fillStyle = '#4d5364';
      g.fillRect(x+2,43,3,132);
      g.fillStyle = '#11111b';
      g.fillRect(x+5,43,5,132);
      g.fillRect(x,85,96,3);
      g.fillStyle = '#baa994';
      g.fillRect(x,175,96,2);
      g.fillStyle = '#fbe1ba';
      g.fillRect(x+19,209,59,3);
    }
    g.fillStyle = '#0c111a';
    g.fillRect(0,36,1536,6);
    g.fillRect(0,179,1536,7);
    g.fillStyle = '#e6ded6';
    g.font = 'bold 22px sans-serif';
    g.textAlign = 'center';
    g.fillText('Л  У  Ж  Н  И  К  И',768,245);
  });
}

// Match the variable soffit over the round-rectangle rim to the elliptical
// outer cladding. Stop below the skin, including at the four tight corners.
function soffit([x,,z]) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 14; i++) {
    const t = (lo + hi) / 2;
    if ((x/(151-71*t))**2 + (z/(127-72*t))**2 > 1) hi = t;
    else lo = t;
  }
  return 29.5 + 19.5*lo*(2-lo) - .18;
}

function gallery(ctx, concrete) {
  const glass = quads();
  for (const run of sections(4)) {
    const n = run.length ? run.parts : 16;
    for (let i = 0; i < n; i++) {
      function band(d,y,d2,y2,c,top = 1) {
        concrete.quad(at(run,i/n,d,y),at(run,(i+1)/n,d,y),
          at(run,(i+1)/n,d2,y2),at(run,i/n,d2,y2),c,top);
      }
      const a = i/n, b = (i+1)/n;
      const window = (t,y) => at(run,t,26.16,y);
      const slice = run.length ? 1 : 4;
      glass.quad(window(a,12.58),window(b,12.58),window(b,18.05),window(a,18.05),
        0xffffff,1,(i%slice)/slice,0,1/slice,1);
      band(26.1,12.58,26.1,12.95,0x332732,.78);
      band(26.1,12.95,26.3,12.95,0xc0ad9c);
      band(24.83,17.55,26.35,17.55,0x231e21);
      band(24.83,17.55,24.83,18.31,0xb3a99e,.55);
      band(24.83,18.31,26.45,18.31,0xb4abab);
      band(24.8,17.55,24.8,17.61,0xffddb4);
      band(-.1,.55,-.1,.86,0x722038);
      band(-.1,.86,0,.96,0xb59389);
      // Back closure behind the final row. This rear edge is mostly in
      // shade, apart from the narrow reflected rim under the roof.
      band(53,0,53,34.3,0x211c28);
      band(53,34.3,53,36.1,0x463338,.4);
      band(52.98,35.65,52.98,35.75,0xaf7963);
      const pa = at(run,a,53,36.1), pb = at(run,b,53,36.1);
      const h1 = soffit(pa), h2 = soffit(pb);
      concrete.quad(pa,pb,at(run,b,53,h2),at(run,a,53,h1),0x221f29,.3);
      const mid = (i+.5)/n;
      const yaw = HALF - angle(run,mid);
      const solid = (depth,y,h,w) => {
        const delta = run.length ? 0 : (10+depth)*(1-Math.cos(HALF/(2*n)));
        ctx.solid(...at(run,mid,depth-delta,y),span(run,depth+w/2)/n+.03,h,w,yaw);
      };
      solid(26.23,15.25,5.6,.2);
      solid(25.48,17.95,.8,1.3);
      const ceiling = (h1+h2)/2;
      solid(53,(34.3+ceiling)/2,ceiling-34.3,.24);
      const rails = run.length ? 10 : 2;
      for (let j = 0; j < rails; j++) {
        const t = a + j/(n*rails);
        ctx.pole(...at(run,t,25.14,18.33),...at(run,t,25.14,19.28),.026,0xb9aba2);
      }
      for (const y of [18.8,19.28]) {
        ctx.pole(...at(run,a,25.14,y),...at(run,b,25.14,y),.027,0xe5d1b3);
      }
    }
  }
  glass.finish(ctx,'Лужники / ложи и галерея',suites());

  // Midfield camera balcony. The front opening and its clear floor are
  // shared with the take-off point at (0,15.6,66.5).
  function solid(x,y,z,w,h,d,c) {
    ctx.box(x,y,z,w,h,d,c);
    ctx.solid(x,y,z,w,h,d);
  }
  solid(0,15.36,67.35,12,.48,5.3,0x857a77);
  ctx.box(0,15.29,64.68,12,.22,.07,0x522237);
  ctx.box(0,15.5,64.68,12,.035,.07,0xffdfb5);
  for (const k of [-1,1]) {
    solid(k*5.95,16.05,67.35,.1,.9,5.3,0x393e4e);
    solid(k*4,15.78,64.76,4,.36,.12,0x472231);
    for (const h of [16.05,16.57]) ctx.box(k*4,h,64.76,4,.048,.048,0xe2cec0);
    for (let i = 0; i <= 4; i++) ctx.box(k*(i+2),16.1,64.76,.04,1,.04,0xe2cec0);
    ctx.solid(k*4,16.25,64.76,4,.65,.1);
  }
}

function boards(ctx) {
  const display = texture(1536,640,g => {
    const gradient = g.createLinearGradient(0,0,1536,640);
    gradient.addColorStop(0,'#231539');
    gradient.addColorStop(.45,'#8e173b');
    gradient.addColorStop(1,'#e34739');
    g.fillStyle = gradient;
    g.fillRect(0,0,1536,640);
    g.save();
    g.translate(1290,318);
    g.rotate(-.43);
    for (let k = 0; k < 15; k++) {
      g.lineWidth = 2+k*.8;
      g.strokeStyle = 'rgba(255,201,146,.54)';
      g.beginPath();
      g.ellipse(0,0,195+k*38,100+k*15,0,0,Math.PI*2);
      g.stroke();
    }
    g.restore();
    g.textAlign = 'left';
    g.fillStyle = '#ffde9a';
    g.font = 'bold 48px sans-serif';
    g.fillText('QUADRO  /  FPV',78,130);
    g.fillStyle = '#fff9ef';
    g.font = '900 170px sans-serif';
    g.fillText('ЛУЖНИКИ',68,363,1000);
    g.fillRect(78,458,915,4);
    g.font = 'bold 35px sans-serif';
    g.fillText('М О С К В А       /       Б О Л Ь Ш А Я   А Р Е Н А',78,538);
    g.fillStyle = 'rgba(0,0,0,.25)';
    for (let i = 0; i < 640; i += 5) g.fillRect(0,i,1536,1);
  });
  const panels = quads();
  for (const k of [-1,1]) {
    const x = k*93.5;
    ctx.box(x,32.5,0,.8,8.2,18.7,0x161b29);
    ctx.solid(x,32.5,0,.9,8.2,18.7);
    const p = (z,y) => [x - k*.42,32.5+y,k*z];
    panels.quad(p(-9,-3.75),p(9,-3.75),p(9,3.75),p(-9,3.75),0xffffff);
    for (const z of [-7,7]) {
      ctx.pole(x,36.55,z,x,43,z,.13,0x302937);
      ctx.solid(x,39.775,z,.25,6.45,.25);
      ctx.pole(x,36.55,z,x,43,-z,.05,0x373036);
    }
  }
  panels.finish(ctx,'Лужники / видеотабло',display);
}

export function addStands(ctx) {
  const concrete = quads(), labels = quads();
  buildRows(ctx,concrete,labels);
  gallery(ctx,concrete);
  boards(ctx);
  labels.finish(ctx,'Лужники / сектора',wayfinding());
  concrete.finish(ctx,'Лужники / бетонные марши и ограждения');
}
