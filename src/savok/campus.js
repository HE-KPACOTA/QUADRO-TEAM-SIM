import * as THREE from 'three';

// Interpretive yard details. These illustrations are drawn in metres on
// one sheet and do not depend on downloaded images or the city's random seed.
const white = 0xfff1de, zinc = 0x455b60, oak = 0xae7342, petrol = 0x366865;
const palette = [0x367aa3,0xda6742,0xe9b84b,0x57a89d];

function sheet(ctx, name, size, repeat = false) {
  const page = document.createElement('canvas');
  page.width = page.height = size;
  const g = page.getContext('2d');
  const pos = [], uv = [];
  function panel(a,b,c,d, u,v,w,h) {
    for (const [xyz,s,t] of [[a,0,0],[b,1,0],[c,1,1],[a,0,0],[c,1,1],[d,0,1]]) {
      pos.push(...xyz);
      uv.push(u+s*w,1-(v+t*h));
    }
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    const map = new THREE.CanvasTexture(page);
    map.colorSpace = THREE.SRGBColorSpace;
    if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;
    const mesh = new THREE.Mesh(geo,new THREE.MeshLambertMaterial({
      map, side:THREE.DoubleSide, alphaTest:repeat ? .32 : 0,
    }));
    mesh.name = 'Савок / '+name;
    mesh.receiveShadow = true;
    mesh.castShadow = repeat;
    ctx.group.add(mesh);
  }
  return {g,panel,finish};
}

function markings(ctx) {
  const {g,panel,finish} = sheet(ctx,'Школьные дворы',1024);
  const chalk = '#f9f2da';
  g.scale(16,16);
  function paint(x,z,w,d,u,v,base,draw) {
    const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,y=.027;
    panel([a,y,c],[b,y,c],[b,y,e],[a,y,e],u/64,v/64,w/64,d/64);
    ctx.solid(x,y/2,z,w,y,d);
    ctx.reserve(x,z,w,d);
    g.save();
    g.translate(u+w/2,v+d/2);
    g.fillStyle=base;
    g.fillRect(-w/2-.4,-d/2-.4,w+.8,d+.8);
    g.strokeStyle=chalk;
    g.lineWidth=.11;
    g.textBaseline='middle';
    g.textAlign='center';
    draw();
    g.restore();
  }
  function ring(x,z,r,color) {
    g.beginPath();
    g.arc(x,z,r,0,2*Math.PI);
    if (color) { g.fillStyle=color; g.fill(); }
    else g.stroke();
  }
  // 1601, Vyatskaya. Two-tone basketball court and perimeter lanes.
  paint(277,55,38,24,1,1,'#487778',()=>{
    for (let i=0;i<3;i++) g.strokeRect(-18.5+i,-11.5+i,37-2*i,23-2*i);
    g.fillStyle='#547898';
    g.fillRect(-14,-7.5,28,15);
    g.strokeRect(-14,-7.5,28,15);
    g.fillStyle=chalk;
    g.fillRect(-.055,-7.5,.11,15);
    ring(0,0,1.8,'#bf7150');
    ring(0,0,1.8);
    for(let i=0;i<2;i++) {
      g.fillStyle='#bf7150';
      g.fillRect(-14,-2.45,5.8,4.9);
      g.strokeRect(-14,-2.45,5.8,4.9);
      ring(-8.2,0,1.8);
      g.beginPath();
      g.moveTo(-14,-6.75);
      g.arc(-12.4,0,6.75,-Math.PI/2,Math.PI/2);
      g.lineTo(-14,6.75);
      g.stroke();
      g.rotate(Math.PI);
    }
  });
  // Numbered sprint lanes and a spiral of stepping stones by the Barto wing.
  paint(-130,97,15.5,38,41,1,'#4e807c',()=>{
    g.fillStyle='#af664e';
    g.fillRect(-7,-18,6,36);
    g.font='bold 1px sans-serif';
    for(let i=0;i<4;i++) {
      g.fillStyle=chalk;
      g.strokeRect(-7+1.5*i,-18,1.5,36);
      for(const z of [-17,17]) g.fillText(String(i+1),-6.25+1.5*i,z);
    }
    for (let z=-16;z<=16;z+=8) g.fillRect(-7,z,6,.1);
    for (let i=0;i<18;i++) {
      const t=i*.6, x=3.33+2.35*Math.sin(t), z=13-i*1.38;
      ring(x,z,.67,['#ecc362','#c96842','#6098ac'][i%3]);
      g.fillStyle=chalk;
      g.fillText(String(i+1),x,z);
    }
    for (let i=0;i<6;i++) for(let j=0;j<4;j++) {
      g.fillStyle=i%2===j%2?'#e1c489':'#485e79';
      g.fillRect(.75+i*.92,-16.1+j*.92,.93,.93);
    }
  });
  // Lomonosov courtyard. A compass rose is set into the paving.
  paint(-121,41,12,12,1,28,'#bba68f',()=>{
    ring(0,0,5.15,'#395e69');
    for(let i=0;i<16;i++) {
      g.fillStyle=i%2?'#d9b056':'#eadfbe';
      g.beginPath();
      g.moveTo(0,-(i%2?2.7:4));
      g.lineTo(-.52,0);
      g.lineTo(.52,0);
      g.fill();
      if (!(i%4)) {
        g.font='bold .88px sans-serif';
        g.fillText('СВЮЗ'[i/4],0,-4.53);
      }
      g.rotate(Math.PI/8);
    }
    ring(0,0,.58,'#af5a38');
    ring(0,0,5.1);
  });
  // Preschool. Curved stepping paths finish at the two play pavilions.
  paint(-408,-431,34,19,1,43,'#538a8b',()=>{
    for (let i=0;i<27;i++) {
      const x=-14+i*1.1,z=3.5*Math.sin(i*.427);
      ring(x,z,.64,['#ce734f','#e9c161','#f3e5b7','#83aa9f'][i%4]);
    }
    for (const i of [-1,1]) {
      ring(i*11,0,2.4);
      ring(i*11,0,1.8);
      ring(i*11,0,1.2);
      for(let j=0;j<6;j++) {
        g.fillStyle=j%2?'#cc7959':'#edc668';
        g.fillRect(-3.5+j*1.19,i*6-1.5,1.05,3);
      }
    }
  });
  finish();
}

// A tiled metal grille keeps the number of submitted bars independent
// of perimeter length. Gate openings are physically clear, including at ground level.
function boundaries(ctx) {
  const {g,panel,finish} = sheet(ctx,'Ограды школьных дворов',256,true);
  g.fillStyle='#304d4a';
  for(let i=0;i<12;i++) g.fillRect(4+i*256/12,54,4,202);
  g.lineWidth=4;
  g.strokeStyle='#385251';
  for(let i=0;i<6;i++) {
    const x=i*256/6;
    g.beginPath();
    g.moveTo(x,36);
    g.lineTo(x+256/12,18);
    g.lineTo(x+256/6,36);
    g.lineTo(x+256/12,56);
    g.closePath();
    g.stroke();
  }
  for (const y of [16,54,208,240]) g.fillRect(0,y,256,5);
  function span(x,z,u,v) {
    const w=Math.abs(u-x), d=Math.abs(v-z);
    const n=Math.ceil((w+d)/3);
    if (!n) return;
    for(let i=0;i<=n;i++) {
      const px=x+(u-x)*i/n,pz=z+(v-z)*i/n;
      ctx.box(px,1.04,pz,.096,2.08,.096,petrol);
      ctx.box(px,2.09,pz,.124,.05,.124,zinc);
    }
    panel([x,1.98,z],[u,1.98,v],[u,.12,v],[x,.12,z],0,0,n,1);
    const cx=(x+u)/2, cz=(z+v)/2;
    ctx.box(cx,.075,cz,w||.18,.15,d||.18,0x888986);
    ctx.solid(cx,1,cz,w||.12,2,d||.12);
    ctx.reserve(cx,cz,w+.48,d+.48);
  }
  span(253,10,340,10);
  span(340,10,340,41);
  span(340,47,340,87);
  span(253,10,253,87);
  span(253,87,278,87);
  span(283,87,340,87);
  span(-444,-451,-371,-451);
  span(-444,-451,-444,-378);
  span(-371,-451,-371,-378);
  span(-444,-378,-411,-378);
  span(-405,-378,-371,-378);
  // Return walls of the Barto grounds, with breaks for the access paths.
  span(-162,71,-145.7,71);
  span(-140.3,71,-83,71);
  span(-162,71,-162,103);
  span(-162,110,-162,155);
  span(-162,155,-102,155);
  span(-96,155,-83,155);
  span(-83,71,-83,153);
  finish();
}

function basketball(ctx,x,dir) {
  const z=55, post=x-dir*1.9, ring=x+dir*.36;
  ctx.box(post,1.68,z,.16,3.36,.16,zinc);
  ctx.solid(post,1.68,z,.16,3.36,.16);
  ctx.box(post,1.02,z,.3,2,.3,0x39739c);
  ctx.solid(post,1.02,z,.3,2,.3);
  ctx.box((post+x)/2,3.35,z,1.92,.1,.1,zinc);
  ctx.solid((post+x)/2,3.35,z,1.92,.1,.1);
  ctx.box(x,3.5,z,.078,1.08,1.82,white);
  ctx.solid(x,3.5,z,.078,1.08,1.82);
  const face=x+dir*.048;
  for(const s of [-1,1]) {
    ctx.box(face,3.32,z+s*.31,.018,.5,.041,0xc5583a);
    ctx.box(face,3.32+s*.23,z,.018,.04,.65,0xc5583a);
  }
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6,b=a+Math.PI/6;
    const px=ring+.24*Math.cos(a),pz=z+.24*Math.sin(a);
    ctx.pole(px,3.08,pz,ring+.24*Math.cos(b),3.08,z+.24*Math.sin(b),.025,0xd55930);
    ctx.pole(px,3.08,pz,ring+.15*Math.cos(b),2.72,z+.15*Math.sin(b),.008,white);
    ctx.pole(px,3.08,pz,ring+.15*Math.cos(a),2.72,z+.15*Math.sin(a),.008,white);
  }
  ctx.box(x+dir*.09,3.08,z,.18,.06,.12,0xc5583a);
  ctx.solid(ring,2.91,z,.52,.4,.52);
}

function pavilion(ctx,x,z,color) {
  ctx.reserve(x,z,7,5);
  for(const s of [-1,1]) {
    for(const t of [-1,1]) {
      ctx.box(x+s*2.7,1.32,z+t*1.75,.15,2.64,.15,zinc);
      ctx.solid(x+s*2.7,1.32,z+t*1.75,.15,2.64,.15);
    }
    ctx.box(x,2.59,z+s*1.75,5.72,.17,.14,zinc);
  }
  for(let i=0;i<14;i++) ctx.box(x-2.86+i*.44,2.72,z,.4,.105,4.35,i%3 ? color : white);
  ctx.solid(x,2.67,z,6.12,.23,4.36);
  for(let i=0;i<12;i++) ctx.box(x-2.42+i*.44,.65,z-1.75,.406,1.29,.105,i%2 ? oak : color);
  ctx.solid(x,.65,z-1.75,5.36,1.3,.105);
  for (let i=0;i<5;i++) ctx.box(x,.45,z-1.49+i*.112,5.35,.085,.099,oak);
  ctx.solid(x,.26,z-1.25,5.35,.49,.56);
}

function planter(ctx,x,z,n) {
  ctx.reserve(x,z,3.3,1.4);
  ctx.box(x,.24,z,2.9,.45,1.05,0x797870);
  ctx.box(x,.46,z,3,.08,1.14,0xb7b8ac);
  ctx.box(x,.51,z,2.86,.04,1.01,0x503b28);
  ctx.solid(x,.39,z,3,.78,1.14);
  for(let i=0;i<11;i++) {
    const X=x+(i-5)*.24,Z=z+Math.sin(i*7)*.21;
    ctx.pole(X,.51,Z,X,.83,Z,.203,i%3===0?0x5d772f:0x688646);
    ctx.pole(X,.82,Z,X,.92,Z,.106,i%4===0 ? white : palette[n]);
  }
}

function tableTennis(ctx,x,z) {
  // Freestanding table by the covered bench, clear below the deck.
  ctx.box(x,.724,z,1.525,.072,2.74,0x35698c);
  ctx.solid(x,.724,z,1.525,.072,2.74);
  ctx.box(x,.835,z,1.8,.15,.02,zinc);
  ctx.box(x,.91,z,1.8,.018,.024,white);
  ctx.solid(x,.84,z,1.8,.16,.024);
  ctx.box(x,.761,z,.013,.004,2.7,white);
  for (const s of [-1,1]) {
    ctx.box(x+s*.75,.761,z,.024,.004,2.74,white);
    ctx.box(x,.761,z+s*1.36,1.52,.004,.02,white);
    ctx.box(x,.35,z+s*.85,1.21,.68,.13,0x989a94);
    ctx.solid(x,.35,z+s*.85,1.21,.68,.13);
    const u=x+s*.45,v=z+s*.97;
    ctx.pole(u,.763,v,u,.78,v,.084,s>0 ? 0xb83431 : 0x242636);
    ctx.box(u,.774,v+s*.124,.035,.02,.113,oak);
  }
}

function academy(ctx) {
  // IT campus forecourt. An open-frame sculpture with the perforated
  // digits 21. The collision geometry follows the individual light blocks.
  const x=167,z=10;
  ctx.reserve(181,10,33,6);
  ctx.box(181,.01,9.67,33,.05,5.54,0x7f8786);
  ctx.solid(181,.01,9.67,33,.05,5.54);
  ctx.box(x,.2,z,4.8,.4,.86,zinc);
  ctx.solid(x,.2,z,4.8,.4,.86);
  const rows=['1110010','0010110','1110010','1000010','1110111'];
  rows.forEach((row,i)=>{
    for(let j=0;j<7;j++) if(row[j]==='1') {
      const X=x+(3-j)*.55,Y=.675+(4-i)*.55;
      ctx.box(X,Y,z,.53,.53,.47,0x16b790);
      ctx.box(X,Y,z-.24,.436,.436,.024,0x8af5c3);
      ctx.solid(X,Y,z,.53,.53,.48);
    }
  });
  for (const s of [-1,1]) {
    const X=181+s*6;
    for(let i=0;i<3;i++) {
      const h=.38+.25*i;
      ctx.box(X+i*.86,h/2,z,.86,h,.84,0x3f5154);
      ctx.box(X+i*.86,h+.03,z,.857,.06,.86,oak);
      ctx.solid(X+i*.86,(h+.06)/2,z,.86,h+.06,.86);
    }
  }
}

export function addCampus(ctx) {
  markings(ctx);
  boundaries(ctx);
  academy(ctx);
  basketball(ctx,264.2,1);
  basketball(ctx,289.8,-1);
  pavilion(ctx,268,72,petrol);
  pavilion(ctx,286,72,petrol);
  pavilion(ctx,-419,-437,palette[2]);
  pavilion(ctx,-397,-437,palette[1]);
  pavilion(ctx,-150,-45,petrol);
  pavilion(ctx,-130,126,palette[0]);
  tableTennis(ctx,-152.3,-28.5);
  for(const [x,z,n] of [[-115,12,1],[-103,12,2],[-131,43,2],[-81,43,1],[-152.3,-35,2],[-147.7,-35,1],
    [-137,127,1],[-136,132,2],[332,39,2],[332,49,1],[-414,-386,1],[-402,-386,2],[194,10,1]]) {
    planter(ctx,x,z,n);
  }
  // A low canopy between a pair of steel gateposts. No solid volumes
  // span the walk below the lintel.
  for(const [x,z,side] of [[340,44,true],[-408,-378,false],[-162,106.5,true]]) {
    for(const dir of [-1,1]) {
      const px=side?x:x+2.86*dir, pz=side?z+2.86*dir:z;
      ctx.box(px,1.63,pz,.22,3.26,.22,zinc);
      ctx.solid(px,1.63,pz,.22,3.26,.22);
      ctx.box(px,1.32,pz,.33,.32,.33,petrol);
      ctx.box(px,3.44,pz,.22,.21,.22,white);
    }
    const w=side?1.67:6.25,d=side?6.25:1.67;
    ctx.box(x,3.22,z,w,.16,d,petrol);
    ctx.box(x,3.33,z,w+.05,.06,d+.05,0x939b95);
    ctx.solid(x,3.25,z,w,.22,d);
  }
  // Paved aprons lead to each main entrance. The two-centimetre
  // depth offset leaves them visible over the municipal base pavement.
  for(const [x,z,w,d] of [[334.83,44,20.54,5.4],[-408,-384.42,5.4,24.04],[-152.7,106.5,29.9,3],
    [-121.155,108.875,2.19,3.3],[280.5,77.5,4,21],[-150,-38,7.8,29]]) {
    ctx.box(x,.002,z,w,.04,d,0xa69f94);
    ctx.solid(x,.002,z,w,.04,d);
  }
  // Keep the main approaches clear, even when the seed changes.
  for(const [x,z,w,d] of [[335,44,22,6],[-408,-384,6,25],[-142,107,48,7],[280.5,77.5,5,22],[-150,-38,8,30],
    [-121,43,21,17],[-107,49,56,4]]) {
    ctx.reserve(x,z,w,d);
  }
}
