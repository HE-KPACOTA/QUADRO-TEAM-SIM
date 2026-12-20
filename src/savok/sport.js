import * as THREE from 'three';

// All surfaces share one local atlas. The canvas coordinate unit is a metre.
function surfaces(ctx) {
  const scale = 16;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128 * scale;
  const g = canvas.getContext('2d');
  g.scale(scale, scale);
  const position = [], uv = [];
  function panel(x, z, w, d, u, v, color) {
    for (const [a,b] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]) {
      position.push(x + (a - .5) * w, .03, z + (b - .5) * d);
      uv.push((u + w * a) / 128, 1 - (v + d * b) / 128);
    }
    g.save();
    g.translate(u + w / 2, v + d / 2);
    g.fillStyle = color;
    g.fillRect(-w / 2 - .75, -d / 2 - .75, w + 1.5, d + 1.5);
    g.strokeStyle = '#f6f1d9';
    g.lineWidth = .135;
  }
  function round(x, y, r, color) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    if (color) { g.fillStyle = color; g.fill(); }
    else g.stroke();
  }
  function shade(x,y,rx,ry,power) {
    g.save();
    g.translate(x,y);
    g.scale(rx,ry);
    const fill = g.createRadialGradient(0,0,.05,0,0,1);
    fill.addColorStop(0,'rgba(28,26,38,' + power + ')');
    fill.addColorStop(1,'rgba(28,26,38,0)');
    round(0,0,1,fill);
    g.restore();
  }
  function line(x, y, w, h) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w, y + h);
    g.stroke();
  }
  function loop(r, color) {
    g.beginPath();
    g.arc(0, -24, r, Math.PI, 2 * Math.PI);
    g.arc(0, 24, r, 0, Math.PI);
    g.closePath();
    if (color) { g.fillStyle = color; g.fill(); }
    else g.stroke();
  }

  panel(56, -83, 78, 126, 1, 1, '#638741');
  loop(39, '#ccc4b0');
  loop(38.84, '#b06149');
  for (let lane = 0; lane < 5; lane++) {
    const r = 32.55 + lane * 1.2;
    loop(r);
    line(r, 18 - 2 * lane, 1.2, 0);
    for (let n = -21; n <= 21; n += 7) line(-r, n, -.45, 0);
    g.fillStyle = '#fcf2d6';
    g.textAlign = 'center';
    g.font = 'bold .95px sans-serif';
    g.fillText(String(lane + 1), r + .6, 19.2 - 2 * lane);
  }
  loop(38.55);
  line(32.55, -22, 6, 0);
  loop(32.4, '#67864b');
  g.save();
  g.clip();
  g.fillStyle = '#4f873f';
  g.fillRect(-24,-47,48,94);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i % 2 ? '#579447' : '#52883f';
    g.fillRect(-23, -46 + i * 9.2, 46, 9.2);
  }
  g.restore();
  g.lineWidth = .16;
  g.strokeRect(-22, -45, 44, 90);
  line(-22,0,44,0);
  round(0, 0, 7.5);
  round(0, 0, .23, '#f4f4e3');
  for (let end = 0; end < 2; end++) {
    g.strokeRect(-15, -45, 30, 13);
    g.strokeRect(-8, -45, 16, 5);
    round(0, -35.6, .2, '#fff');
    const arc = Math.acos(3.6 / 7.5);
    g.beginPath();
    g.arc(0,-35.6,7.5,Math.PI / 2 - arc,Math.PI / 2 + arc);
    g.stroke();
    shade(0,-46,5.3,1.8,.22);
    for (const side of [-1,1]) {
      g.beginPath();
      const a = side === 1 ? Math.PI / 2 : 0;
      g.arc(side*22,-45,1,a,a+Math.PI/2);
      g.stroke();
    }
    g.rotate(Math.PI);
  }
  g.restore();

  panel(-134,-42,18,36,82,1,'#447967');
  g.fillStyle = '#40759a';
  g.fillRect(-5.485,-11.885,10.97,23.77);
  g.lineWidth = .105;
  g.strokeRect(-5.485,-11.885,10.97,23.77);
  g.strokeRect(-4.115,-11.885,8.23,23.77);
  g.strokeRect(-4.115,-6.4,8.23,12.8);
  line(0,-6.4,0,12.8);
  line(0,-11.885,0,.24);
  line(0,11.885,0,-.24);
  for (const x of [-6.4,6.4]) shade(x,0,.65,.65,.37);
  shade(0,0,7,.54,.24);
  g.restore();

  panel(-306,84,35,22,82,42,'#527b79');
  round(-9,-2,7.65,'#ba6b42');
  round(-5,1,6,'#ba6b42');
  round(8,-4,5.75,'#dfab4f');
  round(10,6,4.35,'#c38b57');
  g.strokeStyle = '#eed8ac';
  round(8,-4,4.95);
  round(10,6,3.8);
  for (let i = 0; i < 14; i++) {
    round(-15 + i*1.54, 7.55 + .87 * Math.sin(i*.65), .47, i%2 ? '#e2c76f' : '#9eb6b9');
  }
  g.strokeStyle = '#c9c4aa';
  g.lineWidth = .31;
  g.strokeRect(-17.35,-10.85,34.7,21.7);
  shade(-6.8,-2,9,3.8,.35);
  shade(-9,-2,2.4,2.3,.28);
  shade(-4,-2,2.4,2.3,.28);
  shade(-.95,-2.14,1.9,1.18,.36);
  for (const x of [5,11]) for (const z of [-5.4,-2.6]) shade(x,z,.81,.81,.38);
  for (const x of [6.5,9.5]) shade(x,-4,1.4,.85,.29);
  for (const z of [3.83,8.17]) shade(10,z,4.35,.86,.46);
  for (const x of [7.28,12.72]) shade(x,6,.86,3.8,.45);
  g.restore();

  // Subtle fine speckle and weathering at a fixed seed, independent of the trees.
  const pixels = g.getImageData(0,0,canvas.width,canvas.height);
  const data = pixels.data;
  let state = 4628;
  for (let i = 0; i < data.length; i += 4) {
    state = Math.imul(1664525,state) + 1013904223 | 0;
    const grain = (state >> 24) * .107;
    data[i] += grain;
    data[i+1] += grain;
    data[i+2] += grain;
  }
  g.putImageData(pixels,0,0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  const surface = new THREE.Mesh(geo,new THREE.MeshLambertMaterial({
    map, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2,
  }));
  surface.name = 'Савок · стадион, корт и площадка';
  surface.receiveShadow = true;
  ctx.group.add(surface);
}

// A shared two-sided mesh for diamond fencing and sports nets.
function wire(ctx) {
  const pos = [], uv = [], colors = [];
  const canvas = document.createElement('canvas');
  canvas.height = canvas.width = 256;
  const g = canvas.getContext('2d');
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.4;
  g.beginPath();
  for (let i = -256; i <= 256; i += 32) {
    g.moveTo(i,0); g.lineTo(i + 256,256);
    g.moveTo(i,256); g.lineTo(i + 256,0);
  }
  g.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  function sheet(a,b,c,d,hex,repeat = 1) {
    const w = Math.hypot(...b.map((n,i) => n - a[i])) * repeat;
    const h = Math.hypot(...d.map((n,i) => n - a[i])) * repeat;
    const col = new THREE.Color(hex);
    for (const p of [a,b,c,a,c,d]) {
      pos.push(...p);
      uv.push(p === a || p === d ? 0 : w,p === a || p === b ? 0 : h);
      colors.push(col.r,col.g,col.b);
    }
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const mat = new THREE.MeshBasicMaterial({
      map, vertexColors:true, side:THREE.DoubleSide, transparent:true, depthWrite:false,
    });
    mat.forceSinglePass = true;
    const mesh = new THREE.Mesh(geo,mat);
    mesh.name = 'Савок · сетки';
    ctx.group.add(mesh);
  }
  return {sheet,finish};
}

export function addSport(ctx) {
  const {box,pole,solid,reserve} = ctx;
  reserve(59,-83,90,136);
  reserve(-134,-42,18,36);
  reserve(-306,84,35,22);
  surfaces(ctx);
  const {sheet,finish} = wire(ctx);
  const mesh = 0x294c42, white = 0xebece6, grey = 0x797e81;
  function fence(x,z,u,v,h) {
    const n = Math.ceil(Math.hypot(u-x,v-z)/3.2);
    for (let i = 0; i <= n; i++) {
      const px = x + (u-x)*i/n, pz = z + (v-z)*i/n;
      box(px,h/2,pz,.085,h+.08,.085,mesh);
    }
    for (const level of [.14,h]) {
      box((x+u)/2,level,(z+v)/2,Math.abs(u-x)+.06,.062,Math.abs(v-z)+.06,mesh);
    }
    solid((x+u)/2,h/2,(z+v)/2,Math.abs(u-x)+.08,h,Math.abs(v-z)+.08);
    sheet([x,.14,z],[u,.14,v],[u,h,v],[x,h,z],mesh);
  }
  for (const z of [-151,-15]) fence(14,z,104,z,3.8);
  for (const x of [14,104]) {
    fence(x,-151,x,-85,2.4);
    fence(x,-81,x,-15,2.4);
  }
  // Two open entrances at the long sides. The fronts of the goals are clear.
  for (const sign of [-1,1]) {
    const z = -83 + sign*45, rear = z + sign*1.83;
    for (const x of [52.34,59.66]) {
      pole(x,0,z,x,2.48,z,.06,white);
      pole(x,.06,rear,x,2.44,rear,.04,grey);
      pole(x,2.44,z,x,2.44,rear,.04,grey);
      pole(x,.06,z,x,.06,rear,.04,grey);
      solid(x,1.22,(z+rear)/2,.12,2.44,1.92);
      sheet([x,.06,z],[x,.06,rear],[x,2.44,rear],[x,2.44,z],white);
    }
    pole(52.34,2.44,z,59.66,2.44,z,.06,white);
    pole(52.34,2.44,rear,59.66,2.44,rear,.04,grey);
    sheet([52.34,.06,rear],[59.66,.06,rear],[59.66,2.44,rear],[52.34,2.44,rear],white);
    sheet([52.34,2.44,rear],[59.66,2.44,rear],[59.66,2.44,z],[52.34,2.44,z],white);
    solid(56,1.22,rear,7.4,2.44,.09);
    solid(56,2.44,(z+rear)/2,7.4,.11,1.93);
    for (const x of [34,78]) {
      pole(x,.04,z,x,1.68,z,.025,white);
      box(x+.205,1.48,z,.41,.35,.035,0xe5b635);
    }
  }

  // Tiered seating in two banks, stair aisles and a rear guardrail.
  for (const z of [-100,-76]) {
    for (let r = 0; r < 5; r++) {
      const h = .35*(r+1), x = 96.9 + r*.92;
      box(x,h/2,z,.92,h,17.4,0xb2b1ad);
      solid(x,(h+.45)/2,z,.92,h+.45,17.4);
      for (let i = -14; i <= 14; i++) {
        if (Math.abs(i) < 2) continue;
        const tint = r === 2 || i % 8 === 0 ? 0xdcd9c9 : (r%2 ? 0x4777ac : 0x315e89);
        box(x,h+.064,z+i*.54,.47,.12,.48,tint);
        box(x+.2,h+.32,z+i*.54,.07,.45,.48,tint);
      }
    }
    for (let i = -8; i <= 8; i += 2) pole(101.15,0,z+i,101.15,2.83,z+i,.045,grey);
    for (const y of [2.28,2.82]) pole(101.15,y,z-8,101.15,y,z+8,.045,grey);
    solid(101.15,2.28,z,.12,1.1,16);
  }
  for (const x of [19,94]) for (const z of [-134,-32]) {
    const dir = x < 56 ? 1 : -1;
    pole(x,0,z,x,16.3,z,.165,grey);
    box(x,.49,z,.75,.98,.75,0x95928e);
    solid(x,8.15,z,.34,16.3,.34);
    solid(x,.49,z,.75,.98,.75);
    box(x,16.4,z,.38,1.65,3.01,0x434d5b);
    solid(x,16.4,z,.46,1.65,3.01);
    for (let i = -2; i <= 2; i++) for (let t = -1; t <= 1; t++) {
      box(x+.21*dir,16.4+t*.51,z+i*.58,.07,.43,.48,white);
    }
  }

  fence(-143,-60,-125,-60,3.8);
  fence(-143,-24,-125,-24,3.8);
  fence(-143,-60,-143,-24,3);
  fence(-125,-60,-125,-44,3);
  fence(-125,-41,-125,-24,3);
  sheet([-140.4,.03,-42],[-127.6,.03,-42],[-127.6,.99,-42],[-140.4,.99,-42],0x18202d,2);
  box(-134,1,-42,12.8,.055,.05,white);
  for (const x of [-140.4,-127.6]) pole(x,.02,-42,x,1.12,-42,.06,mesh);
  solid(-134,.51,-42,12.92,1.04,.11);
  finish();

  playground(ctx);
}

function playground({box,pole,solid}) {
  const blue = 0x2d687e, red = 0xd7613c, yellow = 0xe7b54e, wood = 0xb47c50;
  // Stairs, bridge and two towers with striped square canopies.
  for (const x of [-316,-310]) {
    for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) {
      box(x+i,.5*3.4,82+j,.14,3.4,.14,blue);
      solid(x+i,1.7,82+j,.14,3.4,.14);
    }
    box(x,1.45,82,2.14,.21,2.14,wood);
    solid(x,1.45,82,2.14,.21,2.14);
    for (let i = 0; i < 6; i++) {
      box(x,3.35+i*.13,82,2.58-i*.435,.15,2.58-i*.435,i%2 ? yellow : red);
    }
    solid(x,3.55,82,2.4,.65,2.4);
  }
  for (let i = 0; i < 16; i++) box(-314.875+i*.25,1.46,82,.24,.14,1.68,wood);
  solid(-313,1.46,82,4,.14,1.68);
  for (const z of [81.16,82.84]) {
    pole(-317,2.31,z,-309,2.31,z,.06,yellow);
    for (let i = 0; i < 38; i++) pole(-317+i*.21,1.5,z,-317+i*.21,2.32,z,.034,blue);
    solid(-313,1.92,z,8,.84,.09);
  }
  for (let i = 0; i < 7; i++) {
    box(-318.7+i*.26,.13+i*.19,82,.28,.16,1.26,yellow);
    solid(-318.7+i*.26,.13+i*.19,82,.28,.16,1.26);
  }
  for (const z of [81.45,82.55]) pole(-309,1.72,z,-305.9,.36,z,.11,red);
  for (let i = 0; i < 17; i++) {
    const x = -308.91+i*.183, y = 1.49-i*.08;
    box(x,y,82,.22,.11,1.07,yellow);
    solid(x,y,82,.22,.19,1.16);
  }

  // Swings and sandbox.
  for (const x of [-301,-295]) {
    for (const sign of [-1,1]) {
      pole(x,.03,80+sign*1.4,x,2.93,80,.091,red);
      for (let i = 0; i < 4; i++) solid(x,.37+i*.72,80+sign*(1.22-.35*i),.18,.78,.46);
    }
  }
  pole(-301,2.93,80,-295,2.93,80,.1,blue);
  solid(-298,2.93,80,6,.2,.2);
  for (const x of [-299.5,-296.5]) {
    for (const dx of [-.42,.42]) pole(x+dx,.65,80,x+dx,2.94,80,.022,0x484742);
    box(x,.63,80,.93,.12,.48,blue);
    solid(x,.63,80,.93,.12,.48);
  }
  box(-296,.093,90,5.25,.126,4.24,0xd7b575);
  solid(-296,.093,90,5.25,.126,4.24);
  for (const sign of [-1,1]) {
    box(-296,.17,90+2.18*sign,5.62,.34,.23,red);
    solid(-296,.17,90+2.18*sign,5.62,.34,.23);
    box(-296+sign*2.7,.17,90,.23,.34,4.22,blue);
    solid(-296+sign*2.7,.17,90,.23,.34,4.22);
  }
}
