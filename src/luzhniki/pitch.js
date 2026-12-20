import * as THREE from 'three';

const TAU = Math.PI * 2;
const sides = [-1, 1];
const length = 105, width = 68;
const goalX = length / 2, touchZ = width / 2;
const lawnX = 68, lawnZ = 46;

function sheet(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}

function texture(g, repeat = false) {
  const map = new THREE.CanvasTexture(g.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

// One batch per surface type. Panel vertices start at the viewer's lower left.
function panels(ctx, name, options) {
  const position = [], uv = [], index = [];
  return {
    add(a, b, c, d, u = 1, v = 1) {
      const i = position.length / 3;
      position.push(...a, ...b, ...c, ...d);
      uv.push(0, 0, u, 0, u, v, 0, v);
      index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    },
    build() {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(index);
      const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...options });
      mat.forceSinglePass = true;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = name;
      ctx.group.add(mesh);
    },
  };
}

function markings(g) {
  function circle(x, z, r, a = 0, b = TAU) {
    g.beginPath();
    g.arc(x, z, r, a, b);
    g.stroke();
  }
  g.strokeStyle = '#faffed';
  g.lineWidth = .12;
  g.strokeRect(-goalX, -touchZ, length, width);
  g.strokeRect(0, -touchZ, 0, width);
  circle(0, 0, 9.15);
  circle(0, 0, .1);
  for (const end of sides) {
    g.save();
    g.scale(end, 1);
    // Each penalty arc terminates exactly at the penalty-area boundary.
    const arc = Math.acos(5.5 / 9.15);
    circle(goalX - 11, 0, .1);
    circle(goalX - 11, 0, 9.15, Math.PI - arc, Math.PI + arc);
    for (const d of [5.5, 16.5]) {
      const span = 3.66 + d;
      g.strokeRect(goalX - d, -span, d, span * 2);
    }
    for (const side of sides) {
      g.save();
      g.scale(1, side);
      circle(goalX, touchZ, 1, Math.PI, Math.PI * 1.5);
      g.fillStyle = '#faffed';
      g.fillRect(goalX - 9.15, touchZ + .16, .12, .26);
      g.fillRect(goalX + .16, touchZ - 9.15, .26, .12);
      g.restore();
    }
    g.lineWidth = .08;
    g.setLineDash([.55, .4]);
    g.strokeRect(5, -39.6, 16, 4.6);
    g.restore();
  }
}

function softSpot(g, x, z, w, h, color) {
  g.save();
  g.translate(x, z);
  g.scale(w, h);
  const grad = g.createRadialGradient(0, 0, .04, 0, 0, 1);
  grad.addColorStop(0, color);
  grad.addColorStop(1, color.slice(0, 7) + '00');
  g.fillStyle = grad;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

// Generate a fine repeating turf relief separately from the unique low-frequency
// paint and floodlight layer. The grass stays sharp within centimetres of the pad.
function turf(random) {
  const g = sheet(512, 512);
  const img = g.createImageData(512, 512);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = random() * 85 + random() * 50 + 57;
    img.data[i] = n + random() * 19 - 8;
    img.data[i + 1] = n;
    img.data[i + 2] = n + random() * 11 - 5;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (const color of ['#29313585', '#cad8af8a']) {
    g.beginPath();
    g.strokeStyle = color;
    g.lineWidth = .95;
    for (let blade = 0; blade < 20000; blade++) {
      const x = random() * 512, z = random() * 512;
      g.moveTo(x, z);
      g.lineTo(x + 4 * random() - 2, z - 1 - random() * 3);
    }
    g.stroke();
  }
  const map = texture(g, true);
  map.colorSpace = THREE.NoColorSpace;
  map.repeat.set(lawnX / 2, lawnZ / 2);
  return map;
}

function lawn(ctx) {
  let seed = 1980;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const g = sheet(lawnX * 32, lawnZ * 32);
  g.scale(16, 16);
  g.translate(lawnX, lawnZ);
  g.fillStyle = '#293847';
  g.fillRect(-lawnX, -lawnZ, lawnX * 2, lawnZ * 2);
  for (const [w, h, r, tint] of [[61.5, 41, 5, '#326961'], [58, 38, 4, '#42854e']]) {
    g.beginPath();
    g.roundRect(-w, -h, w * 2, h * 2, r);
    g.fillStyle = tint;
    g.fill();
  }
  g.save();
  g.clip();
  const spacing = length / 18;
  for (let i = -10; i < 10; i++) {
    g.fillStyle = i % 2 ? '#579d48' : '#418c45';
    g.fillRect(i * spacing, -38, spacing + .015, 76);
    for (let j = 0; j < 5; j++) {
      g.fillStyle = random() < .5 ? '#d2ea9c0a' : '#1729140c';
      g.fillRect((i + j / 5) * spacing, -38, .2 + random(), 76);
    }
  }
  for (let j = -5; j < 5; j += 2) {
    g.fillStyle = '#44713921';
    g.fillRect(-58, j * 8.5, 116, 8.5);
  }
  // Multiscale irregularities in the sod and slightly worn goalmouths.
  for (const [w, h, alpha] of [[69, 46, .10], [339, 220, .115], [1206, 852, .14]]) {
    const patch = sheet(w, h), img = patch.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = random() * 132;
      img.data[i] = 12 + v;
      img.data[i + 1] = 81 + v;
      img.data[i + 2] = 10 + v * .8;
      img.data[i + 3] = 255;
    }
    patch.putImageData(img, 0, 0);
    g.globalAlpha = alpha;
    g.drawImage(patch.canvas, -58, -38, 116, 76);
  }
  g.globalAlpha = 1;
  for (const s of sides) {
    softSpot(g, s * 51, 0, 3.4, 5.2, '#c6a56742');
    for (const z of sides) {
      softSpot(g, s * 28, z * 15, 44, 34, '#d7f0b22f');
      softSpot(g, s * 52, z * 34, 24, 21, '#0731364d');
    }
  }
  g.restore();
  markings(g);
  for (const s of sides) {
    // Surface contact under both goals, touchline boards and dugouts.
    softSpot(g, s * 54.2, 0, 2.4, 5.3, '#13293688');
    softSpot(g, s * 13, -38.6, 10.4, 2.6, '#101e25dc');
    for (const z of sides) softSpot(g, s * goalX, z * 3.66, .64, .62, '#14243899');
    for (const [x, z, w, h] of [[0, 39.9 * s, 112, 3.6], [60.2 * s, 0, 4.6, 66]]) {
      const grad = g.createLinearGradient(x, z, x + (x ? -s * w / 2 : 0), z + (z ? -s * h / 2 : 0));
      grad.addColorStop(0, '#131c2c75');
      grad.addColorStop(1, '#131c2c00');
      g.fillStyle = grad;
      g.fillRect(x - w / 2, z - h / 2, w, h);
    }
  }
  const geo = new THREE.PlaneGeometry(lawnX * 2, lawnZ * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: turf(random), lightMap: texture(g), lightMapIntensity: TAU,
  });
  const grass = new THREE.Mesh(geo, mat);
  grass.name = 'Лужники / газон 105 × 68 м';
  grass.rotation.x = -Math.PI / 2;
  ctx.group.add(grass);
}

function goals(ctx) {
  const g = sheet(64, 64);
  g.fillStyle = '#f7ffff';
  g.fillRect(0, 0, 3, 64);
  g.fillRect(0, 0, 64, 3);
  const net = panels(ctx, 'Лужники / сетки ворот', {
    map: texture(g, true), transparent: true, depthWrite: false, opacity: .94,
  });
  const post = 0xf6faff, brace = 0x9badb4;
  for (const s of sides) {
    const x = goalX * s, b = (goalX + 2.15) * s;
    const span = 3.72, h = 2.5;
    ctx.pole(x,h,-span, x,h,span, .06,post);
    ctx.solid(x,h,0,.12,.12,span*2);
    ctx.pole(b,.035,-span, b,.035,span, .035,brace);
    net.add([b,0,-span],[b,0,span],[b,h,span],[b,h,-span],62,21);
    ctx.solid(b,h/2,0,.035,h,span*2);
    net.add([x,h,-span],[x,h,span],[b,h,span],[b,h,-span],62,18);
    ctx.solid((x+b)/2,h,0,2.15,.035,span*2);
    for (const side of sides) {
      const z = side * span;
      ctx.pole(x,0,z, x,h,z, .06,post);
      ctx.solid(x,h/2,z,.12,h,.12);
      ctx.pole(b,0,z, b,h,z, .029,brace);
      ctx.pole(b,.035,z, x,.035,z, .035,brace);
      ctx.pole(x,h-.38,z, x+.38*s,h,z, .016,post);
      ctx.pole(x,h,z, b,h,z, .018,post);
      net.add([x,0,z],[b,0,z],[b,h,z],[x,h,z],18,21);
      ctx.solid((x+b)/2,h/2,z,2.15,h,.056);
    }
  }
  net.build();
}

function corners(ctx) {
  const g = sheet(128, 96);
  g.fillStyle = '#ffde3d';
  g.fillRect(0, 0, 128, 96);
  g.fillStyle = '#ee3225';
  g.fillRect(0, 0, 64, 48);
  g.fillRect(64, 48, 64, 48);
  const flags = panels(ctx, 'Лужники / угловые флаги', { map: texture(g) });
  for (const sx of sides) for (const sz of sides) {
    const x = sx * goalX, z = sz * touchZ;
    ctx.pole(x,0,z, x,1.63,z, .021,0xffdb31);
    ctx.pole(x,0,z, x,.16,z, .037,0x293144);
    ctx.solid(x,.81,z,.05,1.62,.05);
    const fx = x + sx * .4, fz = z + sz * .17;
    flags.add([x,1.29,z],[fx,1.23,fz],[fx,1.54,fz],[x,1.6,z]);
    ctx.solid((x+fx)/2,1.42,(z+fz)/2,.43,.33,.03,-Math.atan2(fz-z,fx-x));
  }
  flags.build();
}

function ribbons(ctx) {
  const g = sheet(2048, 128);
  const grad = g.createLinearGradient(0, 0, 2048, 0);
  for (const [t, c] of [[0,'#18265c'],[.25,'#084cbc'],[.5,'#18265c'],[.75,'#b20f41'],[1,'#18265c']]) {
    grad.addColorStop(t, c);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 2048, 128);
  g.textAlign = 'center';
  g.font = 'italic 900 89px sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText('QUADRO / SIM', 520, 96, 770);
  g.fillText('ЛУЖНИКИ', 1540, 96, 730);
  g.lineWidth = 12;
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = ['#ff4a76', '#ffddab', '#fff'][i];
    g.beginPath();
    g.moveTo(950 + i*42, 24);
    g.lineTo(990 + i*42, 64);
    g.lineTo(950 + i*42, 104);
    g.stroke();
  }
  for (let x = 0; x <= 2048; x += 2048) {
    for (let j = -1; j <= 1; j++) {
      g.strokeStyle = '#a1e2ff';
      g.lineWidth = 6;
      g.beginPath();
      g.ellipse(x, 64 + 13*j, 61, 20, 0, 0, TAU);
      g.stroke();
    }
  }
  g.fillStyle = '#040b2b55';
  for (let y = 0; y < 128; y += 4) g.fillRect(0, y, 2048, 1);
  for (let x = 0; x < 2048; x += 4) g.fillRect(x, 0, 1, 128);
  const screen = panels(ctx, 'Лужники / светодиодные борта', {
    map: texture(g, true), color: new THREE.Color(1.42, 1.42, 1.42),
  });
  // Clockwise in plan, +local Z always points towards the players.
  function board(x, z, endX, endZ) {
    const dx = endX - x, dz = endZ - z;
    const run = Math.hypot(dx, dz), yaw = -Math.atan2(dz, dx);
    const nx = -dz / run, nz = dx / run;
    const cx = x + dx / 2, cz = z + dz / 2;
    ctx.solid(cx, .53, cz, run, 1.06, .20, yaw);
    ctx.box(cx, .53, cz, run, 1.06, .16, 0x141d2a, yaw);
    const X = x + .097*nx, Z = z + .097*nz;
    screen.add([X,.08,Z], [X+dx,.08,Z+dz], [X+dx,1,Z+dz], [X,1,Z], Math.max(1,Math.round(run / 15)));
    const n = Math.ceil(run / 3);
    for (let i = 0; i < n; i++) {
      const px = x + dx*i/n, pz = z + dz*i/n;
      ctx.box(px-.12*nx, .53, pz-.12*nz, .06, 1.04, .1, 0x495767, yaw);
      ctx.box(px-.25*nx, .035, pz-.25*nz, .16, .07, .54, 0x273340, yaw);
      ctx.pole(px-.11*nx,.77,pz-.11*nz, px-.46*nx,.06,pz-.46*nz, .028,0x596978);
    }
  }
  for (const s of sides) {
    board(s*60.4, -s*33, s*60.4, -s*3.2);
    board(s*60.4, s*3.2, s*60.4, s*33);
    board(s*60.4, s*33, s*54, s*39.8);
    board(-s*54, s*39.8, -s*60.4, s*33);
  }
  board(54,39.8,-54,39.8);
  board(-54,-39.8,-23,-39.8);
  board(23,-39.8,54,-39.8);
  screen.build();
}

function dugouts(ctx) {
  const glass = panels(ctx, 'Лужники / крыши скамеек', {
    transparent: true, opacity: .46, color: 0x8db7d2, depthWrite: false,
  });
  const strut = 0xc3d3de;
  for (const side of sides) {
    const x = side * 13, left = x - 7, right = x + 7;
    const club = side === 1 ? 0xb42748 : 0x14467e;
    ctx.box(x,.13,-38.7,14,.26,2.4,0x202838);
    ctx.solid(x,.13,-38.7,14,.26,2.4);
    ctx.box(x,.26,-37.49,14,.08,.05,0xd4e1f4);
    // Two rows of bucket seats in each shelter. Follow the open front with
    // separate seat back, glass and canopy collision surfaces.
    for (let row = 0; row < 2; row++) {
      const y = .64 + .23*row, z = -38.08 - row;
      for (let i = 0; i < 20; i++) {
        const a = left + .55 + i * .68;
        ctx.box(a, y - .2, z, .13, .46, .18, 0x121a29);
        ctx.box(a, y, z, .56, .11, .52, club);
        ctx.box(a, y+.32, z-.225, .55, .63, .11, 0x192132);
        ctx.box(a, y+.36, z-.155, .39, .54, .08, club);
        ctx.box(a, y+.70, z-.20, .39, .14, .12, 0x212a43);
      }
      ctx.solid(x,(.24 + y)/2,z,13.65,y-.24,.54);
      ctx.solid(x,y+.38,z-.2,13.65,.78,.15);
    }
    ctx.box(x,.7,-39.91,14,1.3,.09,club);
    ctx.solid(x,1,-39.91,14,2,.1);
    ctx.box(x,2.38,-37.48,14,.18,.11,club);
    ctx.box(x,2.28,-37.48,14,.025,.11,0xf6faff);
    const frame = [[-39.91,1.35],[-39.91,1.88],[-39.63,2.21],[-39.1,2.38],[-37.48,2.38]];
    for (let j = 1; j < frame.length; j++) {
      const [z0, y0] = frame[j-1], [z1, y1] = frame[j];
      glass.add([left,y0,z0],[right,y0,z0],[right,y1,z1],[left,y1,z1]);
      ctx.pole(left,y1,z1,right,y1,z1,.031,strut);
      for (let i = 0; i <= 8; i++) {
        const a = left + 14*i/8;
        ctx.pole(a,y0,z0,a,y1,z1,.037,strut);
      }
      if (j > 1) ctx.solid(x,(y0+y1)/2,(z0+z1)/2,14,Math.max(.15,y1-y0+.06),z1-z0);
    }
    for (const a of [left, right]) {
      glass.add([a,.26,-39.91],[a,.26,-37.48],[a,2.38,-37.48],[a,1.88,-39.91]);
      ctx.pole(a,.26,-37.48,a,2.38,-37.48,.04,strut);
      ctx.solid(a,1.3,-38.7,.08,2.2,2.44);
    }
  }
  glass.build();
}

export function addPitch(ctx) {
  lawn(ctx);
  goals(ctx);
  corners(ctx);
  ribbons(ctx);
  dugouts(ctx);
}
