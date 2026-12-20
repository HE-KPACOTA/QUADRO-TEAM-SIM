// Editor assets in metres. The pivot sits on the ground, +Y is up.
// A single mesh with baked vertex colours per model keeps repeated props cheap.
import * as T from 'three';

export const catalog = [
  ['warehouse', 'Ангар',       'Строения', 42, 24, 11, '#b4c3ce'],
  ['frame',     'Каркас',      'Строения', 21, 15, 10.3, '#c2c3bd'],
  ['container', 'Контейнер',   'Промзона', 12.2, 2.44, 2.6, '#d4482e'],
  ['tank',      'Резервуар',   'Промзона', 6, 6, 9, '#cd673f'],
  ['pine',      'Сосна',       'Природа', 3.7, 3.7, 7, '#387653'],
  ['gate',      'Ворота',      'Трасса', 6, 1.4, 5, '#eb1023'],
  ['pipe',      'Трубы',       'Промзона', 20, 1.9, 3.7, '#d17442'],
  ['mast',      'Мачта',       'Промзона', 2.6, 2.6, 26.7, '#eb472b'],
  ['pad',       'Площадка',    'Трасса', 5.4, 5.4, 0.14, '#e62228'],
  ['crate',     'Ящик',        'Промзона', 1.8, 1.8, 1.8, '#b88450'],
  ['barrel',    'Бочка',       'Промзона', 0.8, 0.8, 1.1, '#278398'],
  ['bush',      'Куст',        'Природа', 2.2, 2.2, 1.8, '#699744'],
  ['grass',     'Трава',       'Природа', 1, 1, 0.7, '#91ac40'],
  ['wall',      'Стена',       'Строения', 6, 0.35, 3, '#c4c6bf'],
  ['column',    'Колонна',     'Строения', 0.8, 0.8, 5, '#bcbdb7'],
  ['slab',      'Плита',       'Строения', 130, 100, 0.06, '#a7acaa'],
].map(([type, label, category, w, d, h, color]) => ({ type, label, category, w, d, h, color }));

const palette = new Map(catalog.map(x => [x.type, x]));
const cache = new Map();
const surface = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78 });
const white = 0xfffcf2, steel = 0x566271, dark = 0x283647, yellow = 0xffb636, iron = 0x91a0ad;
const shade = (color, ratio) => new T.Color(color).multiplyScalar(ratio);

function build(type, color) {
  const pos = [], colors = [], boxes = [];
  const c = new T.Color(color);
  const mid = shade(c, 0.73), deep = shade(c, 0.45), light = c.clone().lerp(new T.Color(white), 0.21);
  const rotation = new T.Quaternion(), matrix = new T.Matrix4(), unit = new T.Vector3(1,1,1);
  const v = new T.Vector3(), paint = new T.Color();
  // Bake transforms into positions before calculating flat normals. No texture loads.
  function part(geometry, col, x, y, z, rx = 0, ry = 0, rz = 0) {
    rotation.setFromEuler(new T.Euler(rx, ry, rz));
    matrix.compose(v.set(x, y, z), rotation, unit);
    const points = geometry.attributes.position, index = geometry.index;
    paint.set(col);
    for (let i = 0, n = index ? index.count : points.count; i < n; i++) {
      v.fromBufferAttribute(points, index ? index.getX(i) : i).applyMatrix4(matrix);
      pos.push(v.x, v.y, v.z);
      colors.push(paint.r, paint.g, paint.b);
    }
    geometry.dispose();
  }
  function collider(x, y, z, w, h, d, yaw = 0) {
    boxes.push({ x, y, z, hx: w / 2, hy: h / 2, hz: d / 2, yaw });
  }
  function box(x, y, z, w, h, d, col, rx = 0, ry = 0, rz = 0) {
    part(new T.BoxGeometry(w, h, d), col, x, y, z, rx, ry, rz);
  }
  function solid(x, y, z, w, h, d, col) {
    box(x, y, z, w, h, d, col);
    collider(x, y, z, w, h, d);
  }
  function cyl(x, y, z, r, h, col, n = 16, horizontal = false, top = r, turn = 0) {
    part(new T.CylinderGeometry(top, r, h, n, 1, false, turn), col, x, y, z, 0, 0, horizontal ? Math.PI/2 : 0);
  }
  const both = [-1, 1];
  switch (type) {
    case 'warehouse': {
      // The bays, window strip and two missing six-metre roof panels are open.
      for (const s of both) {
        const z = s * 11.8;
        const piers = s < 0 ? [[-17, 8], [0.5, 7], [17, 8]] : [[-16, 10], [0, 6], [16, 10]];
        for (const [x, width] of piers) {
          solid(x, 3, z, width, 6, 0.4, c);
          box(x, 0.55, s*12, width, 1.1, 0.06, steel);
          for (let dx = 0.6; dx < width; dx += 1.05) box(x - width/2 + dx, 3.55, s*12, 0.1, 4.9, 0.085, mid);
          for (const side of both) {
            const edge = x + side * (width/2 - 0.21);
            box(edge, 3, s*12.01, 0.39, 6, 0.14, dark);
            for (let k=0; k<3; k++) box(edge, 0.5 + k*0.68, s*12.09, 0.38, 0.3, 0.03, yellow);
          }
        }
        solid(0, 7.25, z, 42, 2.5, 0.4, mid);
        solid(0, 10.4, z, 42, 1.2, 0.4, deep);
        for (const x of [-14, -4.5, 5, 14.5]) solid(x, 9.15, z, 0.3, 1.3, 0.4, dark);
        box(0, 6.36, s*12, 42, 0.68, 0.2, 0xd5432b);
        box(0, 8.25, s*12, 42, 0.38, 0.18, steel);
        box(0, 9.92, s*12, 42, 0.24, 0.18, steel);
        for (const x of [-7, 7]) {
          box(x, 7.4, s*12, 3.4, 0.48, 0.4, dark);
          box(x, 7.4, s*12.21, 2.9, 0.23, 0.05, white);
        }
        const x = s*20.8;
        for (const [pz, length] of [[-8.5, 7], [6.5, 11]]) {
          solid(x, 4.25, pz, 0.4, 8.5, length, c);
          box(s*21, 0.55, pz, 0.08, 1.1, length, steel);
          for (let j = 0.5; j < length; j++) box(s*21, 4.7, pz - length/2 + j, 0.09, 7.1, 0.11, mid);
        }
        solid(x, 9, -2, 0.4, 4, 6, mid);
        solid(x, 10.4, 0, 0.4, 1.2, 24, deep);
        box(s*21, 7.35, 0, 0.15, 0.68, 24, 0xd5432b);
        for (const px of [-13,-3,7,17]) {
          solid(px, 5.4, s*4, 0.45, 10.8, 0.45, iron);
          box(px, 0.63, s*4, 0.5, 1.26, 0.5, yellow);
        }
      }
      for (const x of [-18, -12, 0, 6, 18]) {
        solid(x, 10.865, 0, 6, 0.25, 24, steel);
        for (let j=0; j<6; j++) box(x - 2.5 + j, 11, 0, 0.1, 0.07, 24, iron);
        box(x - 2.93, 10.97, 0, 0.13, 0.13, 24, dark);
      }
      solid(0,5.08,10.4,36,0.16,1.4,steel);
      solid(0,6.1,9.72,36,0.085,0.08,yellow);
      for (const x of [-15, 0, 15]) solid(x,3,9.72,0.15,6,0.15,steel);
      break;
    }
    case 'frame': {
      for (const x of [-9.5, 0, 9.5]) for (const z of [-6.5,0,6.5]) {
        solid(x, 4.5, z, 0.55, 9, 0.55, c);
        box(x, 0.6, z, 0.59, 1.2, 0.59, yellow);
        box(x, 0.24, z, 0.62, 0.46, 0.62, steel);
        box(x, 4.35, z, 0.85, 0.3, 0.85, mid);
      }
      for (const y of [4.5, 9]) {
        solid(0, y+0.2, 0, 21, 0.4, 15, c);
        box(0, y+0.05, 0, 21.02, 0.1, 15.02, deep);
        for (const x of [-7,0,7]) box(x, y+0.405, 0, 0.04, 0.01, 15, mid);
        for (const z of [-3.75,0,3.75]) box(0, y+0.405, z, 21, 0.01, 0.04, mid);
      }
      for (const s of both) {
        solid(0,9.85,s*7.35,21,0.9,0.3,mid);
        box(0,10.28,s*7.35,21,0.05,0.34,light);
      }
      break;
    }
    case 'container': {
      collider(0,1.3,0,12.2,2.6,2.44);
      box(0,1.3,0,12.03,2.53,2.31,mid);
      for (let i=0; i<28; i++) {
        const x = (i-13.5)*0.42;
        for (const s of both) box(x,1.3,s*1.164,0.24,2.34,0.07,c);
        box(x,2.566,0,0.23,0.054,2.1,c);
      }
      for (const s of both) {
        for (const y of [0.08,2.52]) {
          box(0,y,1.15*s,12.2,0.16,0.14,c);
          box(6*s,y,0,0.2,0.16,2.44,c);
        }
        for (const side of both) {
          box(6*s,1.3,1.13*side,0.2,2.6,0.18,deep);
          box(6.018*s,1.3,side*0.52,0.07,2.24,0.98,c);
          for (const z of [0.2,0.81]) {
            box(6.064*s,1.3,side*z,0.058,2.33,0.055,iron);
            box(6.078*s,0.86,side*z,0.044,0.07,0.24,dark);
          }
          box(5.97*s,2.5,side*1.15,0.22,0.17,0.14,steel);
        }
        box(-4.4*s,1.86,s*1.205,1.8,0.36,0.026,white);
        box(-4.9*s,1.53,s*1.205,0.8,0.13,0.026,white);
        box(5.33*s,0.59,s*1.21,0.31,0.31,0.018,yellow,0,0,Math.PI/4);
      }
      break;
    }
    case 'tank': {
      collider(0,4.5,0,6,9,6);
      cyl(0,4.4,0,2.91,8.8,c,24);
      cyl(0,8.85,0,2.94,0.3,light,24,false,2.6);
      cyl(0,6.6,0,2.94,1.1,white,24);
      for (const y of [0.15,2.2,4.4,7.9,8.72]) cyl(0,y,0,3,y<1?0.3:0.11,y<1?steel:deep,24);
      for (const x of [-0.31,0.31]) box(x,4.5,2.96,0.065,8.95,0.065,dark);
      for (let i=0; i<20; i++) box(0,0.38+i*0.44,2.965,0.68,0.049,0.06,steel);
      cyl(0.95,9.01,0,0.57,0.035,steel);
      break;
    }
    case 'pipe': {
      for (const y of [2.2,3.2]) {
        collider(0,y,0,20,0.7,0.7);
        cyl(0,y,0,0.35,20,c,16,true);
        for (const x of [-9.91,-7,0,7,9.91]) cyl(x,y,0,0.434,0.18,deep,16,true);
        for (const s of both) cyl(10*s,y,0,0.287,0.02,dark,16,true);
      }
      for (const x of [-7,7]) {
        for (const z of [-0.8,0.8]) {
          solid(x,1.8,z,0.25,3.6,0.25,steel);
          box(x,0.4,z,0.3,0.8,0.3,yellow);
        }
        solid(x,3.6,0,0.25,0.2,1.9,steel);
        solid(x,1.75,0,0.25,0.2,1.9,steel);
      }
      break;
    }
    case 'mast': {
      collider(0,13,0,2.5,26,2.5);
      const angle = Math.atan2(2.2,3.25);
      for (let j=0; j<8; j++) {
        const y = (j+0.5)*3.25, col = j%2 ? c : white;
        for (const s of both) {
          for (const side of both) box(s*1.1,y,side*1.1,0.21,3.25,0.21,col);
          box(0,y+1.55,s*1.1,2.38,0.15,0.18,col);
          box(s*1.1,y+1.55,0,0.18,0.15,2.38,col);
          box(0,y,s*1.1,0.13,3.91,0.13,col,0,0,(j%2?1:-1)*angle);
          box(s*1.1,y,0,0.13,3.91,0.13,col,(j%2?-1:1)*angle);
        }
      }
      box(0,25.89,0,2.6,0.22,2.6,steel);
      cyl(0,26.35,0,0.33,0.7,0xff1523,8);
      break;
    }
    case 'barrel': {
      collider(0,0.55,0,0.8,1.1,0.8);
      cyl(0,0.55,0,0.385,1.08,c);
      cyl(0,0.55,0,0.39,0.24,white);
      for (const y of [0.02,0.32,0.78,1.08]) cyl(0,y,0,0.4,0.04,deep);
      cyl(0.22,1.095,0,0.055,0.01,dark,8);
      break;
    }
    case 'crate': {
      collider(0,0.9,0,1.8,1.8,1.8);
      box(0,0.9,0,1.66,1.64,1.66,mid);
      for (const s of both) {
        for (const side of both) {
          box(s*0.82,0.9,side*0.82,0.16,1.8,0.16,c);
          box(0,0.9+side*0.82,s*0.82,1.49,0.16,0.16,c);
          box(s*0.82,0.9+side*0.82,0,0.16,0.16,1.49,c);
        }
        box(0,0.9,s*0.85,0.135,1.98,0.09,light,0,0,s*Math.PI/4);
        box(s*0.85,0.9,0,0.09,1.98,0.135,light,s*Math.PI/4);
        box(s*0.43,1.77,0,0.095,0.04,1.78,dark);
      }
      break;
    }
    case 'pine': {
      collider(0,2,0,0.44,4,0.44);
      cyl(0,1.7,0,0.26,3.4,0x795237,7,false,0.145);
      cyl(0,2.96,0,1.85,2.91,deep,9,false,0.12,0.31);
      cyl(0,4.32,0,1.53,2.62,mid,9,false,0.075,0.03);
      cyl(0,5.85,0,1.08,2.3,c,8,false,0,0.21);
      break;
    }
    case 'bush': {
      for (const [x,y,z,rad,col] of [
        [-0.47,0.59,0.05,0.694,mid],[0.39,0.62,-0.18,0.76,c],
        [0.15,0.48,0.55,0.57,mid],[-0.14,0.956,-0.12,0.855,c],
      ]) part(new T.IcosahedronGeometry(rad,0),col,x,y,z,0.26,x,0.2);
      break;
    }
    case 'grass': {
      for (let i=0; i<13; i++) {
        const a = i * 2.4, h = 0.7 - 0.025*i, r = 0.03*i;
        const x = Math.cos(a)*r, z = Math.sin(a)*r;
        part(new T.ConeGeometry(0.075,h,3),[c,mid,light][i%3],x,h*0.5,z,z,0,-x);
      }
      break;
    }
    case 'gate': {
      for (const s of both) {
        solid(s*2.8,2.3,0,0.4,4.6,0.4,c);
        solid(s*2.8,0.1,0,0.4,0.2,1.4,dark);
        for (const y of [0.92,1.65,3.72]) box(s*2.8,y,0,0.412,0.32,0.412,white);
      }
      solid(0,4.8,0,6,0.4,0.4,c);
      box(0,4.8,0,1.54,0.41,0.41,white);
      for (const s of both) for (const dx of [0,0.38]) {
        box(s*(0.16+dx),4.8,0,0.135,0.35,0.42,c,0,0,-0.43);
      }
      break;
    }
    case 'pad': {
      solid(0,0.07,0,5.4,0.14,5.4,dark);
      cyl(0,0.143,0,2.36,0.006,white,48);
      cyl(0,0.148,0,2.14,0.006,c,48);
      for (const s of both) {
        box(0.77*s,0.155,0,0.4,0.01,2.55,white);
        for (const side of both) box(s*2.35,0.145,side*2.35,0.47,0.01,0.47,c);
      }
      box(0,0.155,0,1.14,0.01,0.4,white);
      break;
    }
    case 'slab': {
      solid(0,-0.54,0,130,1.2,100,c);
      for (let x=-55;x<65;x+=10) box(x,0.064,0,0.05,0.008,100,mid);
      for (let z=-40;z<50;z+=10) box(0,0.064,z,130,0.008,0.05,mid);
      for (const s of both) {
        box(0,0.07,48*s,126,0.02,0.18,white);
        box(63*s,0.07,0,0.18,0.02,96,white);
      }
      break;
    }
    case 'wall': {
      solid(0,1.5,0,6,3,0.35,c);
      for (const s of both) {
        for (const x of [-2.7,-0.98,0.98,2.7]) for (const y of [0.45,2.5]) box(x,y,0.176*s,0.07,0.07,0.01,deep);
        for (const x of [-2,0,2]) box(x,1.5,0.176*s,0.035,3,0.01,mid);
      }
      break;
    }
    case 'column': {
      solid(0,2.5,0,0.68,5,0.68,c);
      for (const y of [0.21,4.79]) solid(0,y,0,0.8,0.42,0.8,mid);
      for (const y of [0.6,1.24]) box(0,y,0,0.7,0.32,0.7,yellow);
      break;
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return { geometry, boxes };
}

// Shared geometry and material are immutable. Instance editing uses the root transform.
export function makeAsset(type, color) {
  const spec = palette.get(type);
  if (!spec) throw new RangeError('Unknown object ' + type);
  const tint = typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : spec.color;
  const key = type + tint;
  let entry = cache.get(key);
  if (!entry) {
    entry = build(type, tint);
    if (cache.size >= 96) {
      const oldest = cache.keys().next().value;
      cache.get(oldest).geometry.dispose();
      cache.delete(oldest);
    }
    cache.set(key, entry);
  }
  const group = new T.Group();
  group.name = spec.label;
  group.userData.boxes = entry.boxes.map(b => ({ ...b }));
  const mesh = new T.Mesh(entry.geometry, surface);
  mesh.castShadow = type !== 'slab' && type !== 'grass';
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}
