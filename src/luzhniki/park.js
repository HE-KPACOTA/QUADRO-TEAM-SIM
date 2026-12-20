import * as THREE from 'three';
import { courts } from './courts.js';

const TAU = Math.PI * 2;
const sides = [-1, 1];

// A few static meshes share a paint atlas. All colours are pre-lit for dusk.
function mesh(ctx, name, map, options = {}) {
  const pos = [], uv = [], idx = [], rgb = [];
  const tint = new THREE.Color();
  function quad(a, b, c, d, colour = 0xffffff, u = 0, v = 0, U = 1, V = 1) {
    const k = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    uv.push(u,v, U,v, U,V, u,V);
    tint.set(colour);
    for (let i = 0; i < 4; i++) tint.toArray(rgb, rgb.length);
    idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  function finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    g.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide, ...options });
    const m = new THREE.Mesh(g, mat);
    m.name = 'Лужники / ' + name;
    ctx.group.add(m);
    return m;
  }
  return { quad, finish };
}

function paint(w, h, draw) {
  if (typeof document === 'undefined') return null;
  const page = document.createElement('canvas');
  page.width = w;
  page.height = h;
  draw(page.getContext('2d'));
  const tex = new THREE.CanvasTexture(page);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function pool(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(x-r, y-r, 2*r, 2*r);
}

// One draw call for emissive lamp haloes, independently of resolution.
export function glowBatch(ctx) {
  const pos = [], rgb = [], size = [], st = [], ids = [];
  const col = new THREE.Color();
  function add(x, y, z, width, colour, power) {
    const k = pos.length / 3;
    col.set(colour).multiplyScalar(power);
    for (let i = 0; i < 4; i++) {
      col.toArray(rgb, rgb.length);
      pos.push(x,y,z);
      size.push(width);
    }
    st.push(-1,-1, 1,-1, 1,1, -1,1);
    ids.push(k,k+1,k+2,k,k+2,k+3);
  }
  function finish() {
    const g = new THREE.BufferGeometry();
    for (const [name, array, count] of [['position',pos,3],['light',rgb,3],['span',size,1],['uv',st,2]]) {
      g.setAttribute(name, new THREE.Float32BufferAttribute(array, count));
    }
    g.setIndex(ids);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 light;
        attribute float span;
        varying vec2 st;
        varying vec3 tint;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.);
          p.xy += uv * span * .5;
          gl_Position = projectionMatrix * p;
          st = uv;
          tint = light;
        }`,
      fragmentShader: `
        varying vec2 st;
        varying vec3 tint;
        void main() {
          float d = dot(st,st);
          float a = exp(-d * 5.) * .09 + exp(-d * 43.) * .25 + exp(-d * 400.) * .92;
          gl_FragColor = vec4(tint * a, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    m.name = 'Лужники / Ореолы фонарей';
    ctx.group.add(m);
  }
  return { add, finish };
}

function grounds(ctx, trees, lamps) {
  // The atlas only bakes diffuse bounce, foliage shadows and paving. The
  // colonnade can therefore be flown up to without any shadow cascades.
  const extent = 352;
  let noise = 817;
  const grain = () => (noise = Math.imul(1664525, noise) + 1013904223 >>> 0) / 4294967296;
  const pavement = paint(2048, 2048, c => {
    c.translate(1024, 1024);
    c.scale(1024/extent, 1024/extent);
    const rect = (x,z,w,d,col) => { c.fillStyle = col; c.fillRect(x-w/2,z-d/2,w,d); };
    const oval = (r, col, width) => {
      c.beginPath();
      c.ellipse(0,0,r+24,r,0,0,TAU);
      c.strokeStyle = col;
      c.lineWidth = width;
      c.stroke();
    };
    rect(0,0,710,710,'#162728');
    for (const s of sides) {
      for (const z of [185,274]) rect(0,s*z,710,6,'#28303a');
      for (const x of [190,308]) rect(s*x,0,7,710,'#2b343e');
      for (const x of [39,142]) rect(s*x,0,5,710,'#252b33');
      rect(0,s*119,710,5,'#313540');
      rect(0,s*7,710,20,'#343c47');
      rect(s*10,0,24,710,'#3b3e40');
      rect(0,s*300,710,14,'#252932');
      rect(0,s*295,710,.4,'#626676');
      rect(0,s*305,710,.4,'#626676');
    }
    oval(162,'#5f6367',5);
    oval(162,'#313943',4.3);
    oval(128,'#44444a',29);
    for (let i = 0; i < 144; i++) {
      const t = TAU*i/144;
      c.lineWidth = .23;
      c.strokeStyle = '#292a3688';
      c.beginPath();
      c.moveTo(143*Math.cos(t),119*Math.sin(t));
      c.lineTo(166*Math.cos(t),142*Math.sin(t));
      c.stroke();
      pool(c,147*Math.cos(t),123*Math.sin(t),15,'#ffb566aa');
      pool(c,149*Math.cos(t),125*Math.sin(t),7.4,'#ffcc7cbd');
    }
    for (let r = 126; r < 142; r += 2) oval(r,'#1b243448',.24);
    oval(148,'#73767a',13);
    oval(148,'#282d38',12.4);
    oval(148,'#565e6a',.26);
    c.setLineDash([3,5]);
    for (const r of [145,151]) oval(r,'#7e8087',.23);
    c.setLineDash([]);
    for (let i = 0; i < 8; i++) {
      c.save();
      const t = TAU*i/8;
      c.translate(172*Math.sin(t),148*Math.cos(t));
      c.rotate(-t);
      for (let j = -4; j <= 4; j++) rect(j,0,.5,11,'#444a52');
      c.restore();
    }
    for (const [x,z,accent] of courts) {
      rect(x,z,88,60,'#4e5862');
      rect(x,z,87,59,'#254553');
      rect(x,z,80,54,'#31604f');
      for (let i = -4; i <= 4; i++) rect(x+i*8,z,4,54,'#366955');
      c.strokeStyle = '#bcd5cc';
      c.lineWidth = .34;
      c.strokeRect(x-37,z-24,74,48);
      rect(x,z,.34,48,'#bcd5cc');
      c.beginPath();
      c.arc(x,z,6,0,TAU);
      c.stroke();
      for (const s of sides) {
        c.strokeRect(x+37*s,z-11,-10*s,22);
        c.strokeRect(x+37*s,z-5,-4*s,10);
        const out = Math.sign(z);
        rect(x+16*s,z+out*29,21.5,5.6,'#101827a8');
        rect(x+13*s,z-out*28.5,10,3.8,'#10182799');
        pool(c,x+16*s,z+out*26,8,'#c7e4ff55');
        pool(c,x+13*s,z-out*27,5,'#'+accent.toString(16)+'50');
      }
    }
    for (const [x,z,r] of trees) {
      pool(c,x+1,z+2,1.8*r,'#060811cb');
      pool(c,x,z,r*.4,'#050813ec');
    }
    for (const [x,z,h,white] of lamps) {
      pool(c,x,z,1.8*h,white ? '#bde7ff77' : '#fcb8557e');
      pool(c,x,z,.78*h,white ? '#e5f6ff64' : '#ffd58773');
    }
    // Local grain must never affect the RNG that sets collision geometry.
    const image = c.getImageData(0,0,2048,2048);
    const d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (grain()-.5)*8;
      d[i] += n;
      d[i+1] += n;
      d[i+2] += n;
    }
    c.putImageData(image,0,0);
  });
  const floor = mesh(ctx, 'Площадь и Большая спортивная аллея', pavement);
  // Cut out the centre for the separately lit pitch.
  for (let i = 0; i < 192; i++) {
    function points(n) {
      const t = TAU*n/192, x = Math.cos(t), z = Math.sin(t);
      const k = extent/Math.max(Math.abs(x),Math.abs(z));
      return [[x*136,0,z*112],[x*k,0,z*k]];
    }
    const [p,q] = points(i), [r,s] = points(i+1);
    floor.quad(p,q,s,r);
  }
  const ground = floor.finish(), geo = ground.geometry;
  // Fine joints between the slabs stay sharp at pilot height. Separate UVs
  // keep their scale independent of the baked plaza illumination.
  const tile = paint(256,256,c => {
    c.fillStyle = '#ffffff';
    c.fillRect(0,0,256,256);
    for (let y = 0; y < 8; y++) {
      for (let x = -1; x < 5; x++) {
        const col = Math.round(215+grain()*40);
        c.fillStyle = 'rgb('+col+','+col+','+col+')';
        c.fillRect(64*x+32*(y%2),32*y,64,32);
        c.fillStyle = '#9b9b9b';
        c.fillRect(64*x+32*(y%2),32*y,1.15,32);
        c.fillRect(64*x+32*(y%2),32*y,64,1.15);
      }
    }
  });
  if (tile) {
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
    tile.channel = 1;
    tile.colorSpace = THREE.NoColorSpace;
    const second = [];
    const vertex = geo.attributes.position;
    for (let i = 0; i < vertex.count; i++) {
      second.push(vertex.getX(i)/4.8,vertex.getZ(i)/4.8);
    }
    geo.setAttribute('uv1',new THREE.Float32BufferAttribute(second,2));
    ground.material.aoMap = tile;
    ground.material.aoMapIntensity = .82;
  }
  const crossings = mesh(ctx,'Переходы',null,{ polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2 });
  for (let i = 0; i < 8; i++) {
    const t = TAU*i/8;
    const corner = (x,z) => [(172+z)*Math.sin(t)+x*Math.cos(t),0,(148+z)*Math.cos(t)-x*Math.sin(t)];
    for (let j = -4; j <= 4; j++) {
      crossings.quad(corner(j-.26,-5.5),corner(j+.26,-5.5),corner(j+.26,5.5),corner(j-.26,5.5),0x858889);
    }
  }
  crossings.finish();
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i,.5+position.getX(i)/(extent*2),.5-position.getZ(i)/(extent*2));
  }
}

function groves(ctx, trees) {
  let seq = 1209;
  const rnd = () => (seq = (Math.imul(seq,1103515245)+12345)>>>0) / 4294967296;
  const atlas = paint(1024,256,c => {
    for (let i = 0; i < 4; i++) {
      const x = 128+256*i;
      // The branches and open gaps keep the silhouette readable in backlight.
      const leaves = [];
      for (let n = 0; n < 43; n++) {
        const a = rnd()*TAU, r = Math.sqrt(rnd());
        const px = x+89*Math.cos(a)*r, py = 125+96*Math.sin(a)*r;
        c.strokeStyle = '#514351';
        c.lineWidth = 2+rnd()*3;
        c.beginPath();
        c.moveTo(x,231);
        c.quadraticCurveTo(x+(px-x)*.24,py+25,px,py);
        c.stroke();
        leaves.push([px,py]);
      }
      leaves.sort((a,b) => b[1]-a[1]);
      for (const [px,py] of leaves) {
        for (let j = 0; j < 80; j++) {
          const t = rnd()*TAU, r = Math.sqrt(rnd())*25;
          const h = Math.round(13+rnd()*10+(125-py)/11-Math.sin(t)*6);
          c.fillStyle = 'hsl('+(154+11*i)+' 27% '+h+'%)';
          c.beginPath();
          c.arc(px+Math.cos(t)*r,py+Math.sin(t)*r,1.7+rnd()*5,0,TAU);
          c.fill();
        }
      }
    }
  });
  const crowns = mesh(ctx,'Липовые аллеи',atlas,{ alphaTest:.46 });
  for (const [x,z,r,h,ang] of trees) {
    const i = Math.floor(rnd()*4);
    for (let j = 0; j < 3; j++) {
      const theta = ang+j*TAU/3;
      const a = r*Math.sin(theta), b = r*Math.cos(theta);
      // Slant each slice as well as turning it, retaining crowns from above.
      const p = (s,t) => [x+s*a+t*.44*b, h+r*t, z+s*b-t*.44*a];
      crowns.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),0x8097ac,i/4,0,(i+1)/4,1);
    }
  }
  crowns.finish();
}

// Two grandstands on the outer touchline. The 10 m passage under the
// scoreboard and the approaches from the short sides stay open for FPV.
function clubStands(ctx, glow) {
  const atlas = paint(512,512,c => {
    c.font = 'bold 42px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    courts.forEach(([,,accent],i) => {
      const y = 64*i;
      c.fillStyle = '#0b1325';
      c.fillRect(0,y,512,64);
      c.fillStyle = '#'+accent.toString(16);
      c.fillRect(307,y+4,200,56);
      for (let j = 0; j < 3; j++) c.fillRect(8+j*10,y+13,5,38);
      c.fillStyle = '#ffffff';
      c.fillText('ЛУЖНИКИ',170,y+34,250);
      c.fillStyle = '#0b1325';
      c.fillText('ПОЛЕ '+String(i+1).padStart(2,'0'),407,y+34,174);
    });
  });
  const signs = mesh(ctx,'Номера малых стадионов',atlas);
  courts.forEach(([x,z,accent],i) => {
    // Positive local depth always points away from the main arena.
    const out = Math.sign(z);
    const shell = new THREE.Color(accent).multiplyScalar(.67);
    function part(u,y,v,w,h,d,color,solid=true) {
      ctx.box(x+u,y,z+out*v,w,h,d,color);
      if (solid) ctx.solid(x+u,y,z+out*v,w,h,d);
    }
    part(0,4.23,26.35,11.44,1.56,.36,0x243044);
    for (const sign of sides) {
      const face = (a,b) => [x+out*sign*a,b,z+out*(26.35+sign*.185)];
      signs.quad(face(-5.6,3.53), face(5.6,3.53), face(5.6,4.93), face(-5.6,4.93),
        0xffffff,0,1-(i+1)/8,1,1-i/8);
      part(5.35*sign,1.725,26.35,.24,3.45,.29,0x3e4c61);
      const a = 16*sign;
      for (let row=0; row<4; row++) {
        const v = 26.95+row*.91, top = .39*(row+1);
        part(a,top/2,v,20,top,.91,0x586579);
        for (const end of sides) {
          const cx = a+end*4.98;
          part(cx,top+.135,v+.12,8.64,.27,.54,0x263344);
          // One collision strip per row spans the 4 cm joints between seats.
          for (let seat=0; seat<16; seat++) {
            const pale = (seat+row+i)%8 < 2;
            part(cx+(seat-7.5)*.54,top+.40,v+.30,.5,.26,.18,pale ? 0xe2edff : shell,false);
          }
          ctx.solid(x+cx,top+.40,z+out*(v+.30),8.64,.26,.18);
        }
      }
      part(a,1.21,30.23,20,2.42,.18,0x3b4558);
      for (const dx of [-9.8,0,9.8]) part(a+dx,2.05,30.48,.24,4.1,.3,0x8595a3);
      part(a,4.24,28.27,20.55,.28,4.9,0x4d607d);
      part(a,4.24,25.79,20.55,.25,.07,accent,false);
      for (let j=-4; j<=4; j++) part(a+j*2.35,4.4,28.27,.09,.04,4.8,0x8394ae,false);
      for (const dx of [-7,0,7]) {
        part(a+dx,4.07,26.34,4.9,.06,.24,0xf2fbff,false);
        glow.add(x+a+dx,4,z+out*26.34,5,0xc0e4ff,.85);
      }
      // Lower team shelters leave the view towards the large arena open.
      const b = 13*sign;
      part(b,1.1,-28.93,9,2.2,.15,0x254058);
      part(b,.24,-28.45,8.8,.48,.56,accent);
      part(b,2.29,-28.04,9.36,.18,2.2,0x65768e);
      part(b,2.29,-26.91,9.36,.15,.07,accent,false);
      for (const dx of [-4.42,4.42]) part(b+dx,1.1,-27.1,.14,2.2,.14,0x94a2b3);
    }
  });
  signs.finish();
}

function parkDetails(ctx, glow) {
  const lamps = [], trees = [];
  function lamp(x,z,h = 6,white = false) {
    lamps.push([x,z,h,white]);
    ctx.pole(x,0,z,x,h,z,.112,0x444854);
    ctx.box(x,.37,z,.43,.74,.43,0x242432);
    ctx.box(x,.12,z,.54,.24,.54,0x3e4351);
    ctx.box(x,.77,z,.49,.06,.49,0x997756);
    ctx.box(x,.87,z,.31,.14,.31,0x373743);
    ctx.box(x,h-.38,z,.28,.21,.28,0x695748);
    ctx.box(x,h-.23,z,.39,.09,.39,0xd3985f);
    ctx.box(x,h-.16,z,.47,.12,.47,0x404550);
    ctx.box(x,h+.03,z,.4,.32,.4,white ? 0xedfdff : 0xffe6b4);
    ctx.box(x,h+.23,z,.51,.08,.51,0x605150);
    ctx.box(x,h+.32,z,.32,.11,.32,0x776451);
    ctx.solid(x,(h+.27)/2,z,.33,h+.27,.33);
    glow.add(x,h,z,white ? 12 : 7,white ? 0xc3e6ff : 0xffb562,1.8);
  }
  for (let i = 0; i < 72; i++) {
    if (i%9 === 0) continue;
    const t = TAU*i/72;
    lamp(180*Math.cos(t),156*Math.sin(t),6.8);
  }
  for (const s of sides) {
    for (let i = 0; i < 7; i++) {
      for (const k of sides) lamp(18*s,(171+i*21)*k,5.5);
    }
  }
  for (const [x,z] of courts) {
    for (const s of sides) {
      for (const t of sides) lamp(x+42*s,z+28*t,12,true);
      for (const t of sides) {
        ctx.box(x+s*37,1,z+t*2.7,.12,2,.12,0xbbcfd6);
        ctx.solid(x+s*37,1,z+t*2.7,.12,2,.12);
      }
      ctx.box(x+s*37,2,z,.12,.12,5.52,0xc0d1d0);
      ctx.solid(x+s*37,2,z,.12,.12,5.52);
    }
  }
  function tree(x,z) {
    const r = 2.9+ctx.rand()*2.2, h = r+3.4+ctx.rand()*2.4;
    trees.push([x,z,r,h,ctx.rand()*TAU]);
    ctx.pole(x,0,z,x,h,z,.19,0x241d24);
    ctx.solid(x,h*.5,z,.38,h,.38);
    ctx.solid(x,h,z,1.22*r,1.4*r,1.22*r);
  }
  for (const s of sides) {
    for (const k of sides) {
      for (let j = 0; j < 12; j++) tree(28*s,k*(178+j*10.1));
      for (let j = 0; j < 10; j++) tree((200+j*10.3)*s,21*k);
      for (let j = 0; j < 14; j++) tree((48+j*10)*s,266*k);
      for (let x = 54; x < 309; x += 15) {
        for (let z = 36; z < 262; z += 15) {
          const xx = x+ctx.rand()*7, zz = z+ctx.rand()*7;
          if (Math.hypot(xx/200,zz/176) < 1 || Math.abs(zz-185)<8 ||
              Math.abs(xx-190)<8 || Math.abs(zz-119)<8 || Math.abs(xx-142)<8 ||
              courts.some(([a,b]) => Math.abs(xx*s-a)<51 && Math.abs(zz*k-b)<36)) continue;
          tree(xx*s,zz*k);
        }
      }
    }
  }
  clubStands(ctx, glow);
  grounds(ctx,trees,lamps);
  groves(ctx,trees);
}

// Behind the flyable zone we use ribbons bent along the river rather than a
// second scene render. Reflections, bank and embankment lights share stations.
const nearBank = x => -368+.00034*x*x;
const farBank = x => nearBank(x)-204;
function river(ctx, glow) {
  const lamps = [];
  for (let i = -61; i <= 61; i++) {
    const x = 20*i;
    const warm = Math.abs(i%13) < 6;
    lamps.push([x, warm]);
    for (const [z,y] of [[farBank(x)-7,11],[nearBank(x)+5,7]]) {
      const col = warm ? 0xffc270 : 0xabc8ff;
      ctx.box(x,y*.5,z,.28,y,.28,0x263346);
      ctx.box(x,y,z,1.35,.72,1.35,0xffe6c6);
      glow.add(x,y,z,14,col,warm ? 1.65 : 1.2);
    }
  }
  const water = paint(2048,256,c => {
    const g = c.createLinearGradient(0,0,0,256);
    g.addColorStop(0,'#0e203c');
    g.addColorStop(.4,'#1c4066');
    g.addColorStop(1,'#0b172a');
    c.fillStyle = g;
    c.fillRect(0,0,2048,256);
    let s = 726;
    const rnd = () => (s = (Math.imul(s,1664525)+1013904223)>>>0)/4294967296;
    for (let i = 0; i < 18500; i++) {
      c.fillStyle = i%2 ? '#0d0e262e' : '#879ec00f';
      c.fillRect(rnd()*2048,rnd()*256,2+14*rnd(),1);
    }
    for (const [x,warm] of lamps) {
      const u = (x/2440+.5)*2048;
      c.fillStyle = warm ? '#ffb755' : '#d7ecff';
      for (let j = 0; j < 165; j++) {
        const d = rnd()**3;
        c.globalAlpha = (.12+.55*rnd())*(1-d);
        const width = 1.6+(.7+2*d)*rnd();
        c.fillRect(u+(rnd()-.5)*(2+d*10)-width/2,j%2 ? d*139 : 256-d*66,width,1);
      }
    }
  });
  const w = mesh(ctx,'Москва-река',water);
  const shore = mesh(ctx,'Воробьёвы горы', null);
  const cut = (x,n) => [
    [x,-.4,nearBank(x)+104],[x,.2,nearBank(x)+15],[x,1.3,nearBank(x)],
    [x,.38,nearBank(x)],[x,.38,farBank(x)],[x,3.8,farBank(x)],
    [x,3.8,farBank(x)-19],[x,6,farBank(x)-22],
    [x,38 + Math.sin(x*.019)*3,farBank(x)-110],
    [x,75 + 8*Math.sin(x*.009),farBank(x)-225],
    [x,78,-1100],[x,74,-1800]
  ][n];
  const colours = [0x142329,0x394251,0x18202d,0,0x303141,0x55505a,0x2a3645,
    0x132937,0x112036,0x102032,0x1d2636];
  for (let i = 0; i < 122; i++) {
    const a = i*20-1220, b = a+20;
    for (let j = 0; j < colours.length; j++) {
      const points = [cut(a,j),cut(b,j),cut(b,j+1),cut(a,j+1)];
      if (j === 3) w.quad(...points,0xffffff,i/122,0,(i+1)/122,1);
      else shore.quad(...points,colours[j]);
    }
  }
  shore.finish();
  w.finish();
  // Backlit tree line, irregular at each distance and both banks.
  const woods = paint(1024,128,c => {
    c.fillStyle = '#ffffff';
    c.fillRect(0,72,1024,56);
    for (let i = 0; i < 180; i++) {
      const x = (137*i)%1024, y = 44+14*Math.sin(i)+10*Math.sin(x*.012);
      c.fillRect(x-2,y,4,125-y);
      c.beginPath();
      c.ellipse(x,y,9+4*Math.sin(i),21+6*Math.cos(i),.2*Math.sin(i),0,TAU);
      c.fill();
    }
  });
  const bank = mesh(ctx,'Склоны набережной',woods,{alphaTest:.5});
  for (let i = -8; i < 8; i++) {
    for (const [d,h,r,col] of [[-36,-1,15,0x11232a],[42,6,22,0x12202c],
      [115,31,26,0x0c1826],[218,56,23,0x172236]]) {
      const p = (n,y) => [n*150,y,(d < 0 ? nearBank : farBank)(n*150)-d];
      bank.quad(p(i,h),p(i+1,h),p(i+1,h+r),p(i,h+r),col);
    }
  }
  bank.finish();
}

function skyline(ctx, glow) {
  const rnd = ctx.rand;
  const windows = paint(512,512,c => {
    c.fillStyle = '#29364c';
    c.fillRect(0,0,512,512);
    for (let j = 0; j < 32; j++) {
      c.fillStyle = '#1c273f';
      c.fillRect(0,j*16,512,2);
      for (let i = 0; i < 32; i++) {
        const x = i*16, y = j*16;
        c.fillStyle = rnd() < .32 ? ['#ffda9d','#96a1bc','#ffc576','#fbf3d9'][Math.floor(rnd()*4)] : '#142034';
        c.fillRect(x+2,y+5,9,7);
      }
    }
  });
  const city = mesh(ctx,'Окна Москвы',windows,{fog:false});
  // Several broken belts leave sightlines open along the university axis.
  for (const [R,N] of [[2280,228],[1360,148],[786,78],[505,42]]) {
    for (let i = 0; i < N; i++) {
      const t = TAU*(i+rnd()*.54)/N;
      const r = R+190*rnd(), x = r*Math.sin(t), z = r*Math.cos(t);
      if (z < -42 && Math.abs(x) < Math.max(-z*1.35,1200)) continue;
      const w = 27+rnd()*63, d = 19+rnd()*22;
      const h = 15+(10+75*rnd()**1.5)*(R/1430)**.68;
      const col = new THREE.Color((R > 1500 ? 0xc6d4ec : 0xe7eeff)).multiplyScalar(.48+rnd()*.62);
      const points = [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
      const p = (k,y) => [x+points[k%4][0],y,z+points[k%4][1]];
      for (let k = 0; k < 4; k++) {
        city.quad(p(k,0),p(k+1,0),p(k+1,h),p(k,h),col,0,0,(k%2 ? d : w)/128,h/128);
      }
      city.quad(p(0,h),p(1,h),p(2,h),p(3,h),0x445576,0,0,.001,.001);
      if (rnd() < .42) glow.add(x,h+1,z,14,0xff4c32,2.1);
    }
  }
  city.finish();
  const base = mesh(ctx,'Тёмный горизонт',null);
  base.quad([-2950,-1.2,2950],[2950,-1.2,2950],[2950,-1.2,-2950],[-2950,-1.2,-2950],0x10212a);
  base.finish();
  for (let i = 0; i < 1550; i++) {
    const t = rnd()*TAU, r = 430+rnd()**1.4*1530;
    const x = Math.sin(t)*r, z = Math.cos(t)*r;
    if (z < 70 && Math.abs(x) < 1230 && z < nearBank(x)+60) continue;
    const y = 3+rnd()**2*46;
    glow.add(x,y,z,5+rnd()*10,rnd() < .62 ? 0xffb871 : 0xb7dcff,1.65);
  }
}

// Stylised stepped silhouette with lit neoclassical pilasters, four side
// turrets, a dark reflecting basin and the illuminated university avenue.
function university(ctx, glow) {
  const { box } = ctx;
  const z = -1550, y = 76;
  const stone = 0xbb8659, rim = 0xf6c782;
  function wing(x,start,width,h,depth) {
    const face = z+depth/2;
    box(x,y+start+h/2,z,width,h,depth,0x765040);
    box(x,y+start+h-.5,z,width+1,1.4,depth+1,rim);
    box(x,y+start+1,z,width+1,2,depth+1,stone);
    const n = Math.round(width/4.3);
    for (let i = 0; i <= n; i++) {
      const q = x+width*(i/n-.5);
      box(q,y+start+h/2,face,1.35,h,1.8,i%3 ? stone : rim);
      if (i === n) continue;
      for (let j = 5; j < h-2; j += 5) {
        box(q+width/(2*n),y+start+j,face+.25,2.3,2.8,.5,ctx.rand() < .22 ? 0xffe294 : 0x30293b);
      }
    }
    glow.add(x,y+start+h/2,face+2,1.3*h,0xffae51,.34);
  }
  wing(0,0,286,33,45);
  for (const s of sides) {
    wing(147*s,0,26,52,58);
    wing(147*s,52,16,15,19);
    wing(90*s,0,26,75,60);
    wing(90*s,75,15,13,16);
    wing(45*s,0,26,83,57);
    for (const [x,h] of [[147,67],[90,88]]) {
      box(x*s,y+h+6,z,1,13,1,rim);
      glow.add(x*s,y+h+13,z,12,0xffd385,1.5);
    }
  }
  for (const args of [[0,0,66,100,68],[0,100,52,24,51],[0,124,39,19,40],
    [0,143,26,16,28],[0,159,18,16,18],[0,175,10,9,11]]) wing(...args);
  box(0,y+206,z,1.65,46,1.65,rim);
  for (let i = 0; i < 5; i++) {
    const a = i*TAU/5;
    ctx.pole(0,y+229,z,5*Math.sin(a),y+229+5*Math.cos(a),z,.92,0xffcf6e);
  }
  glow.add(0,y+229,z+1,34,0xff9f3f,2.8);
  box(0,78,-1195,121,2,630,0x202838);
  box(0,79,-1200,43,.5,386,0x284161);
  for (const s of sides) {
    for (const x of [36,57]) {
      box(s*x,79,-1195,6,.5,628,0x734835);
      for (let k = 0; k < 22; k++) {
        const p = -1490+28*k;
        box(s*x,85,p,2,1,2,0xffc976);
        glow.add(s*x,85,p,19,0xffad59,1.8);
      }
    }
  }
}

export function addPark(ctx) {
  const glow = glowBatch(ctx);
  parkDetails(ctx,glow);
  river(ctx,glow);
  skyline(ctx,glow);
  cityLights(ctx);
  embankment(ctx,glow);
  university(ctx,glow);
  glow.finish();
}

// A layered, hand-painted procedural panorama for the opposite ridge. At
// this distance one physical window can occupy less than half a pixel.
function cityLights(ctx) {
  let seq = 345;
  const rnd = () => (seq = (Math.imul(seq,1664525)+1013904223)>>>0)/4294967296;
  const atlas = paint(4096,384,c => {
    const rect = (x,y,w,h,tint) => {
      c.fillStyle = tint;
      c.fillRect(x,384-y-h,w,h);
    };
    const lamps = ['#ffc696','#96b5ff','#e7e8f4','#ffcb84','#8baae8','#ffc994'];
    function block(x,y,w,h,tint,layer,spire) {
      rect(x,y,w,h,tint);
      rect(x,y+h-1,w,1.3,'#939ab842');
      rect(x+w*.66,y,w*.32,h,'#03081961');
      rect(x+w*.12,y+h,w*.32,rnd()*6,tint);
      const step = layer === 0 ? 3 : 4;
      for (let j = y+3; j < y+h-4; j += step) {
        const col = lamps[Math.floor(rnd()*lamps.length)];
        for (let i = x+2; i < x+w-1; i += step) {
          if (rnd()>.27) continue;
          c.globalAlpha = .24+rnd()*.72;
          rect(i,j,1.55,1.4,rnd()<.48 ? lamps[Math.floor(rnd()*lamps.length)] : col);
        }
      }
      c.globalAlpha = 1;
      if (spire || rnd() < .32) {
        const mast = spire ? 24 : rnd()*12;
        rect(x+w*.38,y+h,.94,mast,tint);
        if (rnd() < .6 || spire) {
          pool(c,x+w*.38,384-y-h-mast,7,'#ff55365a');
          rect(x+w*.38,y+h+mast,1.6,1.55,'#ff4a24');
        }
      }
      if (spire) {
        rect(x+1,y+h-2,w-1,2.1,'#b9d1ff');
        rect(x+1,y,1.3,h,'#ffe6b4');
        for (let i = x+w*.4; i < x+w*.72; i += 5) rect(i,y,1.3,h,'#8db6de6a');
      }
    }
    for (let layer = 0; layer < 3; layer++) {
      let x = -20;
      while (x < 4096) {
        const w = 17 + rnd()*(layer ? 61 : 34);
        const h = 88 - layer*19 + rnd()*(layer ? 34 : 51) +
          Math.sin(x*.021)*6 + Math.sin(x*.004)*10;
        block(x,0,w,h,['#495274','#2d3858','#1f2947'][layer],layer,false);
        x += w*(.72+.57*rnd());
      }
      if (layer === 0) {
        const towers = [[-920,34,132],[-891,28,173],[-855,43,199],[-803,26,147],
          [-780,36,161],[-761,31,216],[-730,23,174],[-693,40,152],[-676,26,118]];
        for (const [q,w,h] of towers) block(q+2048,0,w,h,'#2b3652',0,true);
      }
    }
    for (let i = 0; i < 2450; i++) {
      const x = rnd()*4096, y = 384-(36+rnd()*56);
      const col = lamps[Math.floor(rnd()*lamps.length)];
      pool(c,x,y,4+12*rnd(),col+'1d');
      c.fillStyle = col;
      c.fillRect(x,y,1+rnd()*3,1.9);
    }
  });
  const city = mesh(ctx,'Панорама за университетом',atlas,{ alphaTest:.14,fog:false });
  for (let i = 0; i < 144; i++) {
    function p(n,h) {
      const t = (n/144-.5)*2.1;
      return [2200*Math.sin(t),h,-2200*Math.cos(t)];
    }
    city.quad(p(i,0),p(i+1,0),p(i+1,384),p(i,384),0xffffff,i/144,0,(i+1)/144,1);
  }
  city.finish();
}

function embankment(ctx, glow) {
  const rand = ctx.rand;
  const wooded = paint(2048,128,c => {
    for (let i = 0; i < 490; i++) {
      const x = 2048*rand(), h = 26+31*rand()+Math.sin(x*.044)*6;
      c.fillStyle = '#162036';
      c.fillRect(x-2,h,4,125-h);
      for (let j = 0; j < 19; j++) {
        const u = x+rand()*26-13, v = h+rand()*39-12;
        c.fillStyle = ['#0c1824','#101d31','#132237','#1b2b40','#21324a'][Math.floor(rand()*5)];
        c.beginPath();
        c.arc(u,v,3+9*rand(),0,TAU);
        c.fill();
      }
    }
  });
  const woods = mesh(ctx,'Лесопарк Воробьёвых гор',wooded,{ alphaTest:.5 });
  const road = mesh(ctx,'Косыгина и набережная',null);
  function hill(x,j) {
    const dist = 43+24*j;
    const h = Math.min(77, 5+.32*(dist-23));
    const wave = 2.4*Math.sin(x*.023+j*.5)+1.4*Math.sin(x*.048-j)+5*Math.cos(x*.005);
    return [x,h+wave,farBank(x)-dist];
  }
  for (let j = 0; j < 11; j++) {
    for (let i = -60; i < 60; i++) {
      const a = hill(20*i,j), b = hill(20*(i+1),j);
      const slice = (p,k) => [p[0],p[1]+k,p[2]];
      const u = ((i+60)%16)/16;
      const tint = [0xbbbde7,0xe1e6fa,0x818893,0xc0cce3,0x8badb3][j%5];
      woods.quad(slice(a,-8),slice(b,-8),slice(b,15),slice(a,15),tint,u,0,u+1/16,1);
      const q = Math.abs(i*.75)%5;
      if (![2,6,9].includes(j)) continue;
      const r = (p,offset,height) => [p[0],p[1]+height,p[2]+offset];
      road.quad(r(a,1,7),r(b,1,7),r(b,-8,7),r(a,-8,7),0x2d3b53);
      if (j === 9 || j === 2) {
        road.quad(r(a,1,7),r(b,1,7),r(b,1,8.2),r(a,1,8.2),q<2 ? 0x93806c : 0x65555a);
      }
      if (j === 6 && rand()<.63) continue;
      for (let k = 0; k < (j===9 ? 4 : 2); k++) {
        const t = rand(), x = 20*(i+t);
        const y = 9+rand()*3+a[1]*(1-t)+b[1]*t, z = 2+a[2]*(1-t)+b[2]*t;
        const col = rand() < .78 ? 0xffc57b : 0xd4e7ff;
        glow.add(x,y,z,6+rand()*8,col,.6+rand()*1.1);
        road.quad([x-1,y-.42,z],[x+1,y-.42,z],[x+1,y+.42,z],[x-1,y+.42,z],col);
      }
    }
  }
  // Strings of lights from the neighbourhoods below the skyline.
  for (let i = 0; i < 1690; i++) {
    const x = (rand()-.5)*2480, z = -935-rand()*500;
    if (Math.abs(x)<60) continue;
    const y = 78+rand()**2*21+Math.sin(.007*x)*7;
    const col = [0xffe6bb,0xffb965,0xbdd7ff,0xff9167][Math.floor(rand()*4)];
    glow.add(x,y,z,5+rand()*10,col,.72+rand()*.77);
    road.quad([x-1,y-.6,z],[x+1,y-.6,z],[x+1,y+.6,z],[x-1,y+.6,z],col);
  }
  road.finish();
  woods.finish();
}
