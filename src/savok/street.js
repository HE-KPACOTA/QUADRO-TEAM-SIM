import * as THREE from 'three';
import { junctions, schoolCrossings } from './paint.js';
import { lanes, pads } from './plan.js';

const deadEnd = 32, giveWay = 33, reverseTriangle = 34, children = 35, firstStreet = 36;
const atlasSize = 2048;
const cells = atlasSize/256;

// A single locally painted sheet for reflectors, signs and shelter graphics.
function makeSigns(titles) {
  const page = document.createElement('canvas');
  page.width = page.height = atlasSize;
  const g = page.getContext('2d');
  const white = '#fffefa', dark = '#151d25', blue = '#074aa9', red = '#d72b2c';
  const tile = i => g.setTransform(.96, 0, 0, .96, (i % cells) * 256 + 5, Math.floor(i / cells) * 256 + 5);
  const rect = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  function circle(x, y, r, color) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }
  function line(color, width, ...path) {
    g.beginPath();
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.moveTo(...path[0]);
    for (const p of path.slice(1)) g.lineTo(...p);
    if (width) { g.strokeStyle = color; g.stroke(); }
    else { g.fillStyle = color; g.fill(); }
  }
  const label = (str, size, x, y, color, width = 232) => {
    g.font = 'bold ' + size + 'px Arial, sans-serif';
    g.fillStyle = color;
    g.textAlign = 'center';
    g.fillText(str, x, y, width);
  };
  tile(0);
  rect(0, 0, 256, 256, '#d6f12b');
  rect(27, 27, 202, 202, dark);
  rect(29, 29, 198, 198, white);
  rect(33, 33, 190, 190, blue);
  line(white, 0, [128,42], [39,201], [217,201]);
  for (let n = -2; n <= 2; n++) line(dark, 0, [118+n*26,186], [136+n*26,186], [139+n*28,197], [117+n*28,197]);
  circle(118, 102, 10, dark);
  line(dark, 10, [98,180], [121,149], [131,164], [151,178]);
  line(dark, 15, [135,148], [122,119]);
  line(dark, 7, [88,144], [104,137], [120,119], [147,134], [150,151]);
  tile(1);
  circle(128, 128, 126, white);
  circle(128, 128, 122, red);
  circle(128, 128, 100, blue);
  line(red, 18, [53,52], [203,204]);
  line(red, 18, [53,204], [203,52]);
  tile(2);
  rect(0, 0, 256, 256, white);
  rect(5, 5, 246, 246, blue);
  label('P', 226, 128, 211, white);
  tile(3);
  rect(0, 0, 256, 256, white);
  rect(5, 5, 246, 246, blue);
  rect(36, 22, 184, 176, white);
  rect(51, 65, 155, 69, dark);
  for (let i = 0; i < 5; i++) rect(56 + 30*i, 72, 24, 32, white);
  for (const i of [85,172]) { circle(i,135,18,dark); circle(i,135,8,white); }
  label('А', 44, 128, 240, white);
  tile(4);
  rect(0, 0, 256, 256, white);
  rect(4, 4, 248, 248, dark);
  rect(9, 9, 238, 238, white);
  label('СТОП', 174, 128, 188, dark, 218);
  tile(5);
  circle(128, 128, 127, white);
  circle(128, 128, 122, '#474a50');
  circle(128, 128, 101, white);
  label('20', 123, 128, 172, '#7c7872');
  for (let i = -2; i < 3; i++) line('#333333', 5,
    [56 + 9*i, 199 + 9*i], [200 + 9*i, 55 + 9*i]);
  tile(6);
  rect(0, 0, 256, 256, '#7a8288');
  tile(7);
  circle(128, 128, 126, '#7a8288');
  // Lit and dark signal lenses. Small dots read as the LED array close up.
  for (let i = 0; i < 3; i++) {
    tile(8 + i);
    circle(128, 128, 126, '#10171c');
    const radial = g.createRadialGradient(114,105,4,128,128,114);
    radial.addColorStop(0, ['#ffb3a5','#c1ffd9','#415159'][i]);
    radial.addColorStop(.4, ['#ff2310','#10ff91','#273237'][i]);
    radial.addColorStop(.98, ['#e31405','#00ad6a','#151c21'][i]);
    circle(128,128,114,radial);
    for (let x=10; x < 249; x+=12) for (let y=10; y < 249; y+=12)
      if (Math.hypot(x-128,y-128) < 112) circle(x,y,3,'#15161666');
  }
  tile(11);
  rect(0,0,256,256,'#dfe4e5');
  rect(0,0,256,51,'#174493');
  label('ОСТАНОВКА', 30,128,35,white);
  for (let j=0; j<3; j++) {
    rect(9, 62+j*64, 34, 20, '#d52e38');
    label(['72','82','384'][j], 13,26,76+j*64,white,30);
    for (let i=0; i<6; i++) rect(53,62+j*64+6*i,178-15*(i%4),2,'#445166');
  }
  tile(12);
  rect(0,0,256,256,'#124480');
  rect(0,0,28,256,'#de2f3c');
  label('А',118,14,177,white,20);
  label('Башиловская улица',124,141,175,white,205);
  rect(39,210,204,6,'#a8defa');
  // Tow-away plate below the no-stopping sign.
  tile(13);
  rect(0,0,256,256,dark);
  rect(4,8,248,240,white);
  rect(26,144,108,32,dark);
  line(dark,12,[41,146],[62,102],[103,102],[123,155]);
  rect(146,122,82,55,dark);
  rect(191,85,36,48,dark);
  line(dark,13,[163,152],[120,45],[117,107]);
  for (const x of [51,110,163,211]) circle(x,189,17,dark);
  tile(14);
  rect(0,0,256,256,'#f8e6b9');
  circle(137,106,81,'#ea5c32');
  rect(0,173,256,56,'#9cc4c5');
  for (let i=0;i<17;i++) {
    const x = i*16, y = 110 + (i*39)%51;
    rect(x,y,16,178-y,'#193946');
    for (let j=y+4; j<172; j+=6) rect(x+2,j,9,2,'#58818c');
  }
  line('#1b344c',3,[0,159],[66,133],[167,169],[225,157],[256,160]);
  line('#193946',6,[65,173],[65,109]);
  label('САВЁЛОВСКИЙ',34,128,39,'#142d42');
  label('ПРОГУЛКИ ПО ГОРОДУ',19,128,231,'#183756');
  tile(15);
  rect(0,0,256,256,'#142f37');
  circle(77,131,69,'#1ea2a1');
  circle(77,131,51,'#163037');
  for (const [x,y] of [[112,80],[190,68],[139,132],[216,120]]) {
    circle(x,y,25,'#effdf7');
    circle(x,y,20,'#1a5459');
    line('#ee4d31',4,[x-13,y-12],[x+13,y+12]);
    line('#ee4d31',4,[x-12,y+13],[x+12,y-13]);
  }
  line('#fffefa',11,[112,80],[216,120]);
  line('#fffefa',11,[190,68],[139,132]);
  label('QUADRO.TEAM',30,128,208,white);
  label('ЛЕТАЙ ЕЩЁ БОЛЬШЕ',15,128,232,'#ffa35f');
  for (const [id,speed] of [[16,'40'],[17,'20']]) {
    tile(id);
    circle(128,128,126,white);
    circle(128,128,121,red);
    circle(128,128,101,white);
    label(speed,137,128,174,dark,170);
  }
  tile(18);
  line(red,0,[128,3],[253,231],[3,231]);
  line(white,0,[128,42],[221,213],[35,213]);
  line(dark,0,[59,186],[82,186],[104,156],[122,148],[138,148],[154,156],[176,186],[197,186],[197,191],[59,191]);
  tile(19);
  rect(0,0,256,256,white);
  rect(4,4,248,248,blue);
  line(white,0,[128,25],[243,221],[13,221]);
  line(dark,0,[55,184],[79,184],[101,157],[126,147],[145,151],[172,184],[200,184],[200,190],[55,190]);
  tile(20);
  rect(0,0,256,256,white);
  rect(4,4,248,248,blue);
  line(white,0,[128,29],[204,107],[160,107],[160,226],[96,226],[96,107],[52,107]);
  tile(21);
  rect(0,0,256,256,'#00a4de');
  for(let i=0;i<16;i++) rect(10+i*16,177-i%3*12,15,62,'#0084c8');
  label('САВЁЛОВСКИЙ',34,128,48,'#002559');
  label('РАЙОН',39,128,90,'#002559');
  circle(130,131,20,'#fdc831');
  line(white,5,[21,194],[105,162],[164,167],[231,129]);
  label('ВИД С ВЫСОТЫ',21,128,228,white);
  // Two pedestrian signals and the blank rear face of the warning triangle.
  for(const id of [22,23]) {
    tile(id);
    const on=id===23, tint=on?'#2affaa':'#ff4141';
    circle(128,128,123,'#141a18');
    circle(128,55,17,tint);
    line(tint,28,[128,89],[128,144]);
    if (on) {
      line(tint,14,[77,132],[128,89],[149,111],[171,113]);
      line(tint,16,[93,202],[128,139],[156,166],[177,180]);
    } else {
      line(tint,13,[97,140],[97,90],[159,90],[159,140]);
      for(const x of [115,141]) line(tint,17,[x,144],[x,204]);
    }
  }
  tile(24);
  line('#7a8288',0,[128,3],[253,231],[3,231]);
  tile(25);
  rect(0,0,256,256,white);
  rect(5,14,246,228,blue);
  rect(8,24,240,208,white);
  rect(11,31,234,194,blue);
  label('Писцовая',102,101,136,white,161);
  label('улица',55,101,195,white,95);
  line(white,10,[182,129],[230,129]);
  line(white,0,[229,128],[205,78],[247,128],[205,180]);
  for(const [name,id] of titles) {
    const title = name.replace(/ (?:переулок|пер\.?|улица|ул\.?|проезд|пр-д)$/i,'');
    const type = / пер/i.test(name)?'ПЕРЕУЛОК':/ пр/i.test(name)?'ПРОЕЗД':'УЛИЦА';
    tile(id);
    rect(0,0,256,256,'#134294');
    rect(2,7,252,242,'#faf6e9');
    rect(4,14,248,228,'#134294');
    label(title.toUpperCase(),127,128,154,white,230);
    label(type,57,128,215,white,type==='УЛИЦА'?96:151);
  }
  tile(deadEnd);
  rect(0,0,256,256,white);
  rect(6,6,244,244,blue);
  rect(105,65,46,158,white);
  rect(51,38,154,63,white);
  rect(57,44,142,51,red);
  tile(giveWay);
  line(red,0,[4,18],[252,18],[128,237]);
  line(white,0,[34,36],[222,36],[128,201]);
  tile(reverseTriangle);
  line('#7a8288',0,[4,18],[252,18],[128,237]);
  tile(children);
  rect(0,0,256,256,'#d7e82d');
  line(red,0,[128,8],[249,226],[7,226]);
  line(white,0,[128,40],[222,210],[34,210]);
  circle(103,117,10,dark);
  line(dark,11,[134,139],[111,131],[99,149],[85,157]);
  line(dark,15,[111,131],[125,163]);
  line(dark,11,[89,195],[124,162],[137,183],[148,188]);
  circle(148,130,8,dark);
  line(dark,9,[181,161],[165,145],[152,143],[134,139]);
  line(dark,13,[152,145],[162,165]);
  line(dark,9,[155,195],[160,174],[174,190],[188,189]);
  tile(30);
  rect(0,0,256,256,'#101715');
  label('САВЁЛОВСКАЯ',135,128,172,'#ffc252',230);
  for(let i=0;i<256;i+=4)rect(i,0,1,256,'#0e120d64');
  tile(31);
  rect(0,0,256,256,'#131d29');
  label('Это электробус',134,128,181,'#dbe9ed',242);
  const tex = new THREE.CanvasTexture(page);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Keep graphic faces batched independently of the solid fittings.
function makeBatch(ctx, material) {
  const pos = [], uv = [];
  function panel(x,y,z,nx,nz,w,h,id) {
    const left = ((id%cells)*256 + 5.5) / atlasSize;
    const top = 1 - (Math.floor(id/cells)*256 + 5.5) / atlasSize;
    for (const idx of [0,1,2,0,2,3]) {
      const i = idx===1 || idx===2 ? 1 : 0;
      const j = idx>=2 ? 1 : 0;
      pos.push(x + (i-.5)*w*nz, y + (j-.5)*h, z - (i-.5)*w*nx);
      uv.push(left + i*245/atlasSize, top - (1-j)*245/atlasSize);
    }
  }
  function finish() {
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    const mesh = new THREE.Mesh(geo,material);
    mesh.name = 'Savok / ' + (material.transparent ? 'shelter glass' : 'street signs');
    ctx.group.add(mesh);
  }
  return {panel,finish};
}

export function addStreet(ctx, roads) {
  const titles = new Map();
  for(const r of roads) if (r.name && !titles.has(r.name) && firstStreet+titles.size<cells*cells)
    titles.set(r.name,firstStreet+titles.size);
  const signs = makeBatch(ctx, new THREE.MeshBasicMaterial({ map:makeSigns(titles), alphaTest:.4 }));
  const glass = makeBatch(ctx, new THREE.MeshBasicMaterial({
    color:0x5295a7, transparent:true, opacity:.22, depthWrite:false, side:THREE.DoubleSide,
    forceSinglePass:true,
  }));
  const cables = [], wireIndices = [];
  function wire(x, y, z, X, Y, Z, east) {
    // Two crossing strips remain visible both overhead and down at street level.
    const r = .013, dx = east ? 0 : r, dz = east ? r : 0;
    const i = cables.length / 3;
    cables.push(x,y-r,z, x,y+r,z, X,Y-r,Z, X,Y+r,Z,
      x-dx,y,z-dz, x+dx,y,z+dz, X-dx,Y,Z-dz, X+dx,Y,Z+dz);
    for (const n of [i,i+4]) wireIndices.push(n,n+1,n+2,n+1,n+2,n+3);
  }
  const metal = 0x929da4, steel = 0x65727a, dark = 0x2a343b, coal = 0x152028;
  const ground = .09;
  for (const r of roads) {
    if (r.w<6 || r.name==='3-я Бебеля') continue;
    const east = r.axis === 'x';
    const coord = (a,b) => east ? [a, r.c+b] : [r.c+b, a];
    const size = (l,w) => east ? [l,w] : [w,l];
    function box(a,b,y,l,w,h,col) {
      const [x,z] = coord(a,b), [dx,dz] = size(l,w);
      ctx.box(x,y,z,dx,h,dz,col);
    }
    function solid(a,b,y,l,w,h) {
      const [x,z] = coord(a,b), [dx,dz] = size(l,w);
      ctx.solid(x,y,z,dx,h,dz);
      if (y-h*.5 < 1) ctx.reserve(x,z,dx+.85,dz+.85);
    }
    function shaft(a,b,y,A,B,Y,rad,col) {
      const [x,z] = coord(a,b), [X,Z] = coord(A,B);
      ctx.pole(x,y,z,X,Y,Z,rad,col);
    }
    function post(a,b,h,rad,base = false) {
      shaft(a,b,0,a,b,h,rad,base ? metal : steel);
      solid(a,b,h/2,rad*2,rad*2,h);
      if (base) {
        shaft(a,b,ground,a,b,1.08,rad*1.52,steel);
        for (const y of [.15,.28,1.06,1.14])
          shaft(a,b,y,a,b,y+.055,rad*(y<.2?2.45:1.75),dark);
      }
    }
    function face(a,b,y,da,db,w,h,tile,back = false) {
      const [x,z] = coord(a,b), [nx,nz] = size(da,db);
      signs.panel(x,y,z,nx,nz,w,h,tile);
      const rear = [1,5,16,17].includes(tile)?7:tile===18?24:tile===giveWay?reverseTriangle:6;
      if (back) signs.panel(x-.022*nx,y,z-.022*nz,-nx,-nz,w,h,rear);
    }
    function plate(a,b,y,dir,id,w,h=w,offset=.084) {
      face(a-dir*offset,b,y,-dir,0,w,h,id,true);
      if (id>=firstStreet) solid(a-dir*(offset-.011),b,y,.025,w,h);
    }
    function light(a,b,y,dir,go) {
      box(a-dir*.22,b,y,.27,.39,1.01,coal);
      for (let i=0; i<3; i++) {
        const yy = y + .31 - i*.31;
        const id = (go && i===2) ? 9 : ((!go && i===0) ? 8 : 10);
        face(a-dir*.358,b,yy,-dir,0,.273,.273,id);
        box(a-dir*.445,b,yy+.138,.18,.27,.025,coal);
      }
    }
    // A crosswalk on each approach, with paired near and far plates.
    const half = r.w/2;
    const edge = half + .62;
    const gaps = [];
    const here = Math.abs(r.c)<.1;
    const bash = here && !east;
    const onAxis = r.c===0 || (east?r.c===255:r.c===-175);
    // Keep poles off curb cuts and courtyard entrances.
    if (bash) for (const a of [30,62,123,178,183]) gaps.push([a,3.8]);
    if (here && east) for (const a of [-65,-111]) gaps.push([a,3.5]);
    for (const [x,z,w,d] of lanes) {
      const along=east?w:d, across=east?d:w;
      const distance=Math.abs((east?z:x)-r.c);
      if (Math.abs(distance-edge)<across/2+.5) gaps.push([east?x:z,along/2+.7]);
    }
    for (const p of pads) {
      if (Math.abs((east?p.z:p.x)-r.c)<edge+3) gaps.push([east?p.x:p.z,4]);
    }
    function outreach(a,b,dir) {
      const end=Math.sign(b)*Math.max(1.38,half*.44);
      const middle=(end+b)/2;
      shaft(a,b,6.35,a,end,6.35,.052,metal);
      shaft(a,b,5.75,a,middle,6.35,.032,steel);
      shaft(a,end,5.87,a,end,6.38,.034,steel);
      solid(a,middle,6.35,.11,Math.abs(b-end),.11);
      plate(a,end,5.79,dir,0,.98,.98,.075);
      solid(a-dir*.06,end,5.79,.046,.98,.98);
    }
    function walk(a,b,open) {
      const s=Math.sign(b);
      box(a,b-s*.22,2.38,.3,.22,.62,coal);
      solid(a,b-s*.22,2.38,.3,.22,.62);
      face(a,b-s*.333,2.52,0,-s,.258,.258,open?10:22);
      face(a,b-s*.333,2.24,0,-s,.258,.258,open?23:10);
      box(a,b-s*.123,1.1,.145,.12,.19,0xe8a329);
      box(a,b-s*.19,1.1,.075,.011,.075,0x163737);
    }
    function stack(a,s,ids) {
      gaps.push([a,1.6]);
      const b=s*edge, direction=east?s:-s;
      post(a,b,2.66+(ids.length-1)*.735,.04);
      ids.forEach((id,j)=>{
        const h=id===13 ? .28 : .68;
        const y=2.40+.735*(ids.length-j-1)+(id===13 ? .18 : 0);
        plate(a,b,y,direction,id,.68,h);
      });
    }
    function crossing(a,dir,withSignals) {
      const side = east ? dir : -dir;
      const b = side*edge;
      const h = withSignals || bash ? 6.44 : 3.40;
      post(a,b,h,h>5 ? .089 : .043,h>5);
      plate(a,b,withSignals?4.7:2.86,dir,0,.92,.92,.116);
      if (!withSignals) {
        if(bash) {
          outreach(a,b,dir);
          plate(a,b,2.86,-dir,0,.92,.92,.116);
        }
        return;
      }
      const lane = side * Math.max(1.7, half*.57);
      const arm = Math.abs(b-lane);
      const over = (b+lane)/2;
      shaft(a,b,6.27,a,lane,6.27,.064,metal);
      shaft(a,b,5.55,a,b+(lane-b)*.42,6.27,.035,steel);
      solid(a,over,6.27,.125,arm,.125);
      light(a,b,3.54,dir,!east);
      solid(a-dir*.22,b,3.54,.27,.39,1.01);
      light(a,lane,5.78,dir,!east);
      walk(a,b,east);
      solid(a-dir*.22,lane,5.78,.27,.39,1.01);
      plate(a,b,2.52,dir,4,.72,.36,.116);
      box(a,b+side*.17,1.08,.22,.24,.46,dark);
    }
    const joints = junctions(r, roads);
    for (const {other,radius,signals,zebra,arms,room} of joints) {
      gaps.push([other.c,radius+8]);
      const title=titles.get(other.name);
      for (const dir of arms) {
        const a = other.c - dir*(radius+5.25);
        const b = (east ? -dir : dir)*edge;
        if (!zebra) {
          if (title===undefined || room[dir]<21) continue;
          const stand=a+dir*2.7;
          post(stand,-b,3.12,.047);
          plate(stand,-b,2.88,dir,title,1.76,.39);
          if (other.name==='3-я Бебеля') plate(stand,-b,2.28,dir,deadEnd,.67);
          continue;
        }
        crossing(a,dir,signals);
        const near = a+dir*3.4;
        const core=onAxis && (other.c===0 || (east?other.c===-175:other.c===255));
        post(near,b,core?6.45:title===undefined?3.38:4.08,core ? .083 : .043,core);
        plate(near,b,2.86,dir,0,.92,.92,.111);
        if(title!==undefined) plate(near,b,3.86,dir,title,1.80,.4,.115);
        if(!signals && room[dir]>=21) {
          post(a-dir*2.4,-b,2.97,.044);
          plate(a-dir*2.4,-b,2.62,dir,giveWay,.84);
        }
        if(core) {
          outreach(near,b,dir);
          walk(near,b,east);
          const offset = b+Math.sign(b)*1.12;
          box(a,offset,.72,.69,.49,1.28,0x858780);
          box(a,offset,1.39,.76,.55,.067,0xb7b9b2);
          box(a,offset,.19,.78,.59,.22,0x565a58);
          solid(a,offset,.74,.77,.56,1.34);
        }
        else if(signals) walk(near,b,east);
      }
    }
    if (r.name==='1-я Квесисская') {
      // These short ends have no through traffic. Leave the turning area
      // open, with the blue sign on the approach and short kerb bollards.
      for (const dir of [-1,1]) {
        const end=dir===1 ? r.to : r.from;
        if (joints.some(j=>Math.abs(j.other.c-end)<j.radius+12)) continue;
        const side=east?dir:-dir;
        stack(end-dir*10,side,[deadEnd]);
        gaps.push([end,12]);
        for(const s of [-1,1]) {
          const a=end-dir*.42,b=edge*s;
          shaft(a,b,ground,a,b,.89,.102,coal);
          shaft(a,b,.72,a,b,.79,.105,0xe3e1cf);
          solid(a,b,.47,.21,.21,.84);
        }
      }
    }
    for (const mid of schoolCrossings(r,joints)) {
      gaps.push([mid,5]);
      for (const dir of [-1,1]) {
        crossing(mid-dir*1.9,dir,false);
        if (here) continue;
        const side=east?dir:-dir;
        const warning = [14,16,12,10].map(dist=>mid-dir*dist)
          .find(a=>!gaps.some(([v,dist])=>Math.abs(a-v)<dist));
        if (warning!==undefined) stack(warning,side,[children,17]);
        const b=side*(half+.36);
        const [px,pz]=coord(mid,b);
        if (lanes.some(([x,z,w,d])=>Math.abs(x-px)<w/2+1.4 && Math.abs(z-pz)<d/2+1.4)) continue;
        box(mid,b,.096,2.7,.45,.012,0xcbbb64);
        for(let i=-6;i<=6;i++)
          box(mid+i*.2,b,.105,.047,.38,.008,0xdacb73);
      }
    }
    function shelter(a,s) {
      const b = (half+2.01)*s;
      gaps.push([a,5]);
      solid(a,b,2.86,5.22,1.94,.19);
      solid(a,b+s*.82,1.44,5.02,.08,2.73);
      solid(a,b+s*.42,.36,3.92,.51,.55);
      const [x,z] = coord(a,b), [dx,dz] = size(5.65,2.35);
      ctx.reserve(x,z,dx,dz);
      box(a,b,2.86,5.22,1.94,.18,dark);
      box(a,b,2.965,5.18,1.91,.039,metal);
      box(a,b-s*.966,2.81,5.19,.042,.034,0xeaf0f2);
      // Back glazing and frosted bands.
      const [gx,gz] = coord(a,b+s*.82), [nx,nz] = size(0,-s);
      glass.panel(gx,1.5,gz,nx,nz,5.01,2.51,0);
      for (const h of [1.32,1.42]) box(a,b+s*.82,h,5.01,.021,.022,0xdbe6e3);
      for (const j of [-2,-1,0,1,2]) box(a+j*1.24,b+s*.82,1.434,.085,.112,2.7,dark);
      for (const dir of [-1,1]) {
        const i = a+dir*2.48;
        solid(i,b,1.44,.102,1.68,2.73);
        box(i,b-s*.8,1.44,.098,.098,2.73,dark);
        box(i,b,1.56,.102,1.64,2.31,dark);
        face(i+dir*.054,b,1.56,dir,0,1.52,2.19,s>0 ? (dir<0?21:15) : (dir>0?14:15));
        face(i-dir*.054,b,1.56,-dir,0,1.45,2.04,11);
      }
      box(a,b-s*.94,2.74,3.64,.077,.36,dark);
      face(a,b-s*.986,2.74,0,-s,3.62,.34,12);
      for (const j of [-1.52,0,1.52]) {
        box(a+j,b+s*.42,.32,.11,.41,.45,dark);
        box(a+j,b+s*.42,.585,.064,.49,.155,steel);
      }
      for (let slat=0;slat<5;slat++) {
        const col = [0x9d6134,0xb47d48,0xb67c40,0x885735,0xb0783e][slat];
        box(a,b+s*(.225+slat*.095),.545,3.86,.086,.055,col);
        box(a,b+s*.68,.66+slat*.092,3.86,.062,.083,col);
      }
      const dir = east ? s : -s;
      const pos = a+dir*3.2;
      post(pos,s*edge,3.76,.054);
      plate(pos,s*edge,3.21,dir,3,.72,1.03);
      plate(pos,s*edge,1.78,dir,11,.48,.68);
      box(a-dir*3.12,b,.5,.5,.48,.82,steel);
      box(a-dir*3.12,b,.91,.53,.51,.097,coal);
      solid(a-dir*3.12,b,.5,.5,.48,.82);
    }
    function electricBus(a,b) {
      // The blue low-floor bus faces +Z. Side doors open toward the stop.
      const azure=0x1870c4, black=0x121d2b, clear=0x314453, grey=0x858f97;
      const paint=(x,y,z,w,h,d,c)=>box(a+z,b+x,y,d,w,h,c);
      const axle=(x,y,z,r,thick,c)=>shaft(a+z,b+x-thick*.5,y,a+z,b+x+thick*.5,y,r,c);
      solid(a,b,1.56,11.6,2.45,3.12);
      solid(a-.5,b,3.28,7.8,1.94,.34);
      paint(0,.15,0,2.09,.24,10.94,black);
      paint(0,.73,0,2.43,.93,11.57,azure);
      paint(0,2.04,0,2.42,1.69,11.55,black);
      paint(0,2.99,0,2.44,.24,11.6,azure);
      paint(0,3.21,-.5,1.94,.2,7.8,grey);
      paint(0,3.38,-.5,1.91,.14,7.75,0xc0cacf);
      for(const z of [-2.7,-1.7,-.7]) {
        shaft(a+z,b,3.425,a+z,b,3.47,.411,black);
        shaft(a+z,b,3.445,a+z,b,3.48,.327,steel);
        for(let i=-2;i<=2;i++)paint(i*.114,3.488,z,.045,.02,.59,dark);
      }
      for(const s of [-1,1]) {
        paint(1.217*s,.33,0,.02,.061,11.5,dark);
        paint(1.217*s,1.16,0,.02,.044,11.43,0x68a1cc);
        paint(1.222*s,2.9,0,.02,.06,11.47,0x8cbde1);
        for(let i=0;i<9;i++){
          const z=(i-4)*1.256;
          const door=s<0 && (i===0 || i===4 || i===8);
          if(door){
            paint(1.23*s,1.52,z,.03,2.52,1.26,black);
            for(const dir of [-1,1]) {
              paint(1.255*s,1.61,z+dir*.302,.023,2.13,.53,clear);
              paint(1.27*s,1.2,z+dir*.302,.015,.11,.5,black);
              paint(1.27*s,.44,z+dir*.302,.013,.032,.52,0xcdbb36);
            }
          } else {
            paint(1.215*s,2.12,z,.019,1.05,1.19,i%2?0x314756:0x263943);
            paint(1.23*s,2.38,z,.014,.032,1.19,black);
          }
          paint(1.246*s,2.931,z,.022,.045,.17,0xeaf0ed);
        }
        for(const z of [-3.02,3.11]) {
          paint(1.219*s,.59,z,.044,.65,1.06,black);
          axle(s*1.13,.455,z,.467,.32,0x12171e);
          axle(s*1.29,.455,z,.292,.04,0xabb3b4);
          axle(s*1.315,.455,z,.191,.021,0x434d52);
          axle(s*1.333,.455,z,.106,.022,grey);
        }
        paint(.945*s,.728,5.787,.42,.265,.042,black);
        paint(.947*s,.761,5.815,.32,.115,.03,0xfff6df);
        paint(1.055*s,1.025,-5.795,.142,.818,.035,0xdb2322);
        shaft(a+5.51,b+s*1.13,2.67,a+5.72,b+s*1.4,2.75,.034,black);
        paint(s*1.395,2.57,5.72,.12,.408,.18,dark);
      }
      face(a+.48,b+1.23,1.398,0,1,4.92,.403,31);
      paint(0,1.91,5.776,2.255,1.27,.041,clear);
      paint(0,1.91,5.799,.04,1.27,.018,black);
      paint(0,2.61,-5.778,2.018,.38,.04,clear);
      for(let j=0;j<7;j++)paint(0,1.32+.094*j,-5.778,1.84,.041,.039,dark);
      face(a+5.80,b,2.70,1,0,1.8,.26,30);
      for(const s of [-1,1]) {
        paint(0,.56,s*5.793,.517,.112,.03,0xebca49);
        shaft(a+5.821,b+s*.98,1.45,a+5.821,b+s*.18,1.62,.02,black);
      }
    }
    if (bash && r.from<16 && r.to>140) {
      electricBus(106,-6.66);
      shelter(49,1);
      shelter(107,-1);
      stack(16.6,-1,[18,16,2]);
      stack(67,-1,[19,17]);
      stack(81,-1,[1,13]);
      stack(89,1,[19,17]);
      stack(70,1,[1,13]);
      stack(129,-1,[2]);
      stack(145,1,[18,16]);
      stack(173,-1,[2]);
      stack(220,-1,[2]);
      stack(201,1,[2]);
      // Wayfinding and the one-way blade at the corner by 14 к. 2.
      plate(9.25,edge,4.03,1,20,.62,.62,.115);
      post(18.9,-11.32,2.69,.041);
      plate(18.9,-11.32,2.38,1,25,1.44,.37,.075);
      gaps.push([18.9,1]);
    }
    const blocked = a => (!east && r.c===-82 && Math.abs(a+1071)<21) || gaps.some(([v,dist]) => Math.abs(a-v) < dist);
    for (const s of [-1,1]) {
      const b = s*edge;
      const dir = east ? s : -s;
      // Lamps follow a steady rhythm but skip intersections and shelters.
      const top = !r.main ? 7.3 : east ? 9.05 : 10.1;
      let prev = null;
      const every = !r.main ? 51 : r.w > 12 ? 34 : 40;
      for (let step = r.from + 8 + (s>0?13:0), k = 0; step < r.to-2; step += every,k++) {
        if (!east && r.c===-82 && Math.abs(step+1071)<21) {prev=null; continue;}
        let a=step;
        // A pole may be moved a few metres to keep both the driveway and
        // the overhead span continuous around the two bus bays.
        if (bash && a>=20 && a<228 && blocked(a)) {
          a=[-4,4,-7,7,-10,10].map(delta=>step+delta).find(x=>!blocked(x));
          if (a===undefined) continue;
        }
        if (blocked(a)) continue;
        post(a,b,top,.104,true);
        const lamp = b-2.27*s;
        shaft(a,b,top-1.42,a,b-.80*s,top-.87,.052,metal);
        shaft(a,b-.80*s,top-.87,a,lamp,top-.69,.052,metal);
        box(a,lamp,top-.70,.39,.91,.15,steel);
        box(a,lamp,top-.78,.28,.74,.07,0xdbe5dd);
        box(a,b+s*.11,.79,.135,.065,.285,dark);
        // Power lines hang between metal fittings. Their tiny diameter is visual only.
        if (s===-1 || r.w>=12) {
          shaft(a,b-.30,top-.13,a,b+.30,top-.13,.035,dark);
          for (const j of [-1,1]) {
            const lineB = b+j*.215, y = top + (j>0 ? -.02 : -.25);
            shaft(a,lineB,y-.13,a,lineB,y+.13,.057,dark);
            if (prev===null || a-prev>95) continue;
            const sag = Math.min(1.1,(a-prev)*.015) + (j>0 ? .05 : 0);
            let last = prev, ly = y;
            for (let k=1; k<=6; k++) {
              const t = k/6;
              const xx = prev+(a-prev)*t;
              const yy = y - 4*sag*t*(1-t);
              const [x,z] = coord(last,lineB), [X,Z] = coord(xx,lineB);
              wire(x,ly,z,X,yy,Z,east);
              last = xx;
              ly = yy;
            }
          }
        }
        prev = a;
        const p = a+dir*10.5;
        const byStop = bash && p>0 && p<235;
        if (k%3!==1 && !blocked(p) && !byStop && p>r.from+3 && p<r.to-3) {
          post(p,b,3.05,.037);
          const id = k%3===0 ? 2 : 1;
          plate(p,b,2.68,dir,id,.69);
          if (id===1) plate(p,b,2.12,dir,13,.52,.24);
        }
      }
    }
    if (here && east) {
      post(-87,edge,3.16,.045);
      plate(-87,edge,2.76,1,5,.78);
    }
  }
  signs.finish();
  glass.finish();
  if (cables.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(cables,3));
    geo.setIndex(wireIndices);
    const bundle = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({ color:0x353b41, side:THREE.DoubleSide }));
    bundle.name = 'Savok / suspended cables';
    ctx.group.add(bundle);
  }
}
