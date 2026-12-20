import * as THREE from 'three';
import { paintSurface } from './walls.js';

// Keep shop bays, school plaques and the wall generator on the same grid.
// A tangent always points right as one looks at the facade from the street.
export const directions = { E:[1,0], N:[0,-1], S:[0,1], W:[-1,0] };

export function facadeMetrics(b,side) {
  const [nx,nz]=directions[side], {kind,h}=b;
  const width=nx?b.d:b.w, depth=nx?b.w:b.d;
  const preschool=b.label==='24к1' && b.street?.startsWith('4-й Вятский');
  const redSchool=kind==='red' && b.street==='Писцовая';
  const stepped=b.label==='24к3' && b.street==='2-я Квесисская';
  const school=kind==='school' || redSchool || preschool;
  const floorCount=Math.max(1,Math.round(b.floors || h/3.3));
  const raised=Math.min(kind==='shop'?.39:kind==='brick'?.91:school?1.12:.84,h*.12);
  const hh=(h-raised)/floorCount;
  let count=Math.max(1,Math.round(width/(school?3.85:kind==='industrial'?4.7:kind==='shop'?3.55:3.18)));
  if((preschool || stepped || b.street==='Вятская' && school) && side===b.front && count%2===0)count++;
  return {nx,nz,tx:nz,tz:-nx,width,depth,count,bay:width/count,raised,hh,floorCount,
    school,redSchool,preschool,stepped};
}

// Each decal has its own aspect ratio. Sort by row height and pack each
// page once, without the former limit of 64 addresses per neighbourhood.
function atlas(ctx) {
  const tiles=new Map();
  function decal(key,width,height,paint) {
    // Fit ten address plates or five shop signs across a page. Use
    // the original coordinate system when painting each design.
    if(!tiles.has(key)) {
      const w=Math.round(width*2/3),h=height*.75;
      tiles.set(key,{w,h,width,height,paint,quads:[]});
    }
    return tiles.get(key);
  }
  function finish() {
    const size=2048, pages=[];
    let page,x=0,row=0;
    for(const tile of [...tiles.values()].sort((a,b)=>b.h-a.h)) {
      if(x+tile.w>size) { row=page.height; x=0; }
      if(!page || row+tile.h>size) {
        pages.push(page={height:0,list:[]});
        row=x=0;
      }
      tile.x=x;
      tile.y=row;
      page.list.push(tile);
      page.height=Math.max(page.height,row+tile.h);
      x+=tile.w;
    }
    for(const {list,height} of pages) {
      const pos=[],uv=[],indices=[];
      const map=paintSurface(size,height,g=>{
        for(const {x,y,w,h,width:dw,height:dh,paint,quads} of list) {
          g.save();
          g.translate(x,y);
          g.beginPath();g.rect(0,0,w,h);g.clip();
          g.scale(w/dw,h/dh);paint(g,dw,dh);
          g.restore();
          const l=(x+2)/size, r=(x+w-2)/size, top=1-(y+2)/height, bottom=1-(y+h-2)/height;
          for(const q of quads) {
            const i=pos.length/3;
            pos.push(...q);
            uv.push(l,bottom,r,bottom,r,top,l,top);
            indices.push(i,i+1,i+2,i,i+2,i+3);
          }
        }
      });
      const geom=new THREE.BufferGeometry();
      geom.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
      geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geom.setIndex(indices);geom.computeVertexNormals();
      const mesh=new THREE.Mesh(geom,new THREE.MeshLambertMaterial({
        map, emissive:0xffffff, emissiveMap:map, emissiveIntensity:.23, alphaTest:.35,
      }));
      mesh.name='savok.plates';
      mesh.receiveShadow=true;
      ctx.group.add(mesh);
    }
  }
  return {decal,finish};
}

function facade(ctx,b,side) {
  const grid=facadeMetrics(b,side);
  const {nx,nz,tx,tz,depth}=grid;
  const X=(t,a)=>b.x+nx*(depth*.5+a)+tx*t;
  const Z=(t,a)=>b.z+nz*(depth*.5+a)+tz*t;
  function box(t,y,a,w,h,d,color,solid=false) {
    const args=[X(t,a),y,Z(t,a),nx?d:w,h,nx?w:d];
    ctx.box(...args,color);
    if(solid) ctx.solid(...args);
  }
  function panel(tile,t,y,a,w,h,dir=0) {
    // dir = ±1 for the two faces of a projecting blade sign.
    const dx=(dir?-nx*dir:tx)*w/2, dz=(dir?-nz*dir:tz)*w/2;
    const x=X(t,a), z=Z(t,a), low=y-h/2, high=y+h/2;
    tile.quads.push([x-dx,low,z-dz,x+dx,low,z+dz,x+dx,high,z+dz,x-dx,high,z-dz]);
  }
  return {...grid,X,Z,box,panel};
}

function rect(g,x,y,w,h,color) {
  g.fillStyle=color;
  g.fillRect(x,y,w,h);
}
function text(g,str,x,y,max,size,color,font='bold',family='Arial, sans-serif') {
  g.fillStyle=color;
  g.textAlign='center';g.textBaseline='middle';
  g.font=font+' '+size+'px '+family;
  g.fillText(str,x,y,max);
}
function rule(g,x,y,w,h,color,line=2) {
  g.strokeStyle=color;g.lineWidth=line;
  g.strokeRect(x,y,w,h);
}
function disk(g,x,y,r,color) {
  g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
}

function address(ctx,at,buildings,b,wall) {
  // Where a wing covers the end of a block, try the other end first and
  // then the courtyard. Keep the assigned side of the main doors intact.
  const opposite={N:'S',S:'N',W:'E',E:'W'};
  let t=(wall.width-wall.bay)/2;
  for(const side of [b.front,opposite[b.front]]) {
    const f=side===b.front?wall:facade(ctx,b,side);
    const u=(f.width-f.bay)/2;
    const free=[u,-u].find(k=>{
      const x=f.X(k,.88), z=f.Z(k,.88);
      return !buildings.some(a=>a!==b && Math.abs(a.x-x)<a.w/2+1 && Math.abs(a.z-z)<a.d/2+1);
    });
    if(free!==undefined) { wall=f; t=free; break; }
  }
  const {width,bay,raised,hh,box,panel}=wall;
  const street=b.street.replace(/^(ул\.?|улица)\s+/iu,'').replace(/\s+(пер\.?|переулок|ул\.?|улица)$/iu,'');
  const lane=/Вятский|переулок|пер\.?$/iu.test(b.street);
  const tile=at.decal('addr/'+b.street+'/'+b.label,288,72,g=>{
    rect(g,0,0,288,72,'#124586');
    rule(g,8,7,272,58,'#e1f3fc',1.6);
    rect(g,200,7,1.7,58,'#e1f3fc');
    text(g,street.toUpperCase(),104,28,176,22,'white');
    text(g,lane?'П Е Р Е У Л О К':'У Л И Ц А',104,51,171,15,'#ebf3ff','normal');
    text(g,String(b.label),240,38,66,43,'white');
  });
  const w=Math.min(width*.6,bay*.83,2.1), h=w*.243;
  const market=b.kind==='market';
  const y=market?3.72:Math.min(b.h-.68,Math.max(3.98,raised+hh+.26));
  const a=market?.31:.046;
  box(t,y,a,w+.05,h+.05,.078,0x293d54);
  panel(tile,t,y,a+.054,w,h);
}

function schoolSign(at,wall,shop) {
  const {box,panel,count,bay}=wall;
  // The door occupies the middle half of the central bay. Keep the
  // plaque between its left jamb and the neighbouring arched window.
  const t=(Math.floor(count/2)+.5-count/2-.383)*bay;
  const w=Math.min(.93,bay*.207), h=w*.74, y=1.86;
  const tile=at.decal('school/'+shop.text,320,240,g=>{
    rect(g,0,0,320,240,'#153863');
    rule(g,10,10,300,220,'#e3ce99',3);rule(g,15,15,290,210,'#ac986c',1);
    // Open book with a gilt spine.
    for(const s of [-1,1]) {
      g.save();g.translate(160,0);g.scale(s,1);
      g.beginPath();g.moveTo(2,36);g.lineTo(27,30);g.lineTo(27,59);
      g.lineTo(2,66);g.fillStyle='#ffdfa1';g.fill();
      rect(g,6,43,17,2,'#bb9049');rect(g,6,50,17,2,'#bb9049');g.restore();
    }
    text(g,'М О С К В А',160,87,252,19,'#ffdea2');
    rect(g,53,105,214,1.6,'#ccb78e');
    const parts=shop.text.split(/\s*[·|—\n]\s*|\s+(?=корпус\s|«)/iu);
    if(parts.length>1) {
      text(g,parts[0],160,138,267,36,'white');
      text(g,parts.slice(1).join(' '),160,181,267,28,'#ffe9be','normal');
    } else text(g,shop.text,160,157,266,43,'white');
    for(const x of [23,297])for(const y of [23,217])disk(g,x,y,3,'#e1c889');
  });
  box(t,y,.041,w+.04,h+.04,.082,0xb69460);
  panel(tile,t,y,.094,w,h);
}

// Reusable glass panes. Successive display cases share a vanishing point
// with their own ceiling and floor. Reflections sit on the outer surface.
function glass(at,kind,variant,door) {
  const cafe=kind==='cafe'||kind==='food', blinds=kind==='office'||kind==='service';
  const style=door?'entry':cafe?'cafe':blinds?'office':
    ['flowers','books','pharmacy'].includes(kind)?kind:'goods';
  return at.decal('window/'+style+'/'+variant,176,224,(g,w,h)=>{
    const fill=(...args)=>rect(g,...args);
    const rear=door?'#202d35':cafe?'#493226':blinds?'#314352':'#4c5853';
    fill(0,0,w,h,'#233038');
    fill(20,40,w-40,142,rear);
    for(const k of [0,1,2]) {
      fill(20+4*k,31+k*4,136-8*k,1.9,'#b3c2b9');
      fill(22+4*k,213-k*12,132-8*k,1.2,'#7a7772');
    }
    if(door) {
      fill(44,55,88,123,'#17212b');fill(51,62,74,114,'#35424a');
      fill(87,64,3,111,'#18262d');fill(41,49,94,5,'#c2cac2');
      fill(8,145,160,6,'#efffff60');fill(8,154,160,2,'#efffff65');
      fill(112,91,42,18,'#1d3344');text(g,'ВХОД',133,101,36,12,'white');
    } else if(cafe) {
      for(const x of [40,129]) {
        fill(x,19,2,47+variant*6,'#1c1c1c');
        const y=66+variant*6;
        const glow=g.createRadialGradient(x,y,2,x,y,45);
        glow.addColorStop(0,'#ffba61aa');glow.addColorStop(1,'#ffab3a00');
        fill(x-45,y-45,90,90,glow);
        disk(g,x,y,7,'#ffeca9');fill(x-13,y-7,26,6,'#40281a');
      }
      fill(61,74,54,51,'#171c1a');rule(g,61,74,54,51,'#b18860',3);
      for(let i=0;i<6;i++)fill(67,82+i*7,38-i%3*3,2,'#e1d4ae');
      for(const x of [19,120]) {
        fill(x,131,34,32,'#332318');fill(x+6,137,22,18,'#5b402a');
        fill(x+1,158,4,36,'#282421');fill(x+29,158,4,36,'#282421');
      }
      fill(35,145,106,7,'#a16d39');fill(85,152,9,47,'#382318');
      fill(52,135,12,10,'#eee4c8');fill(74,135,12,10,'#eee6d4');
    } else if(blinds) {
      fill(36,147,112,25,'#77624e');fill(58,116,46,26,'#1b262d');fill(78,141,7,8,'#1b262d');
      for(let y=16;y<104+26*variant;y+=7) fill(7,y,162,5,'#c7c7b9af');
      for(const x of [24,150])fill(x,12,1,92+26*variant,'#f1e7d0ac');
    } else if(style==='flowers') {
      for(let j=0;j<4;j++) {
        const x=29+j*40, y=157-(j+variant)%3*20;
        const shade=['#d89f43','#c9425b','#eec2c7','#c398e5'][(j+variant)%4];
        fill(x-14,y,28,186-y,'#8e7266');fill(x-16,y,32,8,'#b79982');
        for(let i=0;i<18;i++) {
          const dx=Math.cos(i*13.4)*20;
          const top=y-29-Math.sin(i*12.36)*21;
          g.beginPath();g.moveTo(x,y);g.lineTo(x+dx,top);
          g.strokeStyle='#4b7344';g.lineWidth=2;g.stroke();
          disk(g,x+dx,top,6,i%4?shade:'#fff0c8');
          disk(g,x+dx-1,top-1,2,'#ffb96a');
        }
      }
    } else {
      const colors=kind==='pharmacy'?['#bdebe6','#d9e8d5','#658991','#c6c5a6']:
        ['#a44a35','#aa873d','#8fa35c','#cbc9af','#653b42'];
      for(let i=0;i<4;i++) {
        const y=81+i*29;
        fill(13,y,150,4,'#c4bba9');
        for(let j=0;j<14;j++) {
          const height=style==='books'?19+(j*7+variant)%9:10+((j*5+i+variant)%11);
          fill(16+j*10.4,y-height,8.5,height,colors[(i+j+variant)%colors.length]);
          fill(16+j*10.4,y-8,8.5,4,'#dcd0ac67');
        }
      }
      for(const x of [29,107])fill(x,23,39,4,'#dae9dd');
    }
    const sky=g.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#829dbd8a');sky.addColorStop(.48,'#667d994d');sky.addColorStop(.8,'#142d3766');
    sky.addColorStop(1,'#b6beba81');fill(0,0,w,h,sky);
    for(let i=0;i<58;i++) {
      const x=(i*37+variant*71)%184;
      disk(g,x,85+Math.sin((x+variant*78)/36)*21+Math.cos(i*13)*27,6+i%15,'#193d2d1f');
    }
    g.save();g.transform(1,0,-.34,1,64,0);
    fill(24+variant*19,0,27,h,'#d8f6ff1b');fill(56+variant*19,0,6,h,'#d5e6f322');g.restore();
    fill(0,0,w,14,'#121d295c');fill(0,0,9,h,'#0e131f59');
    rule(g,4,4,w-8,h-8,'#9babae',3);
  });
}

const palette={
  food:0xa93227, pharmacy:0x087952, cafe:0x583028, office:0x18436d,
  market:0x337042, service:0xa4431c, store:0x344653,
};

function emblem(g,kind,x,y,r,bg,ink) {
  g.save();g.translate(x,y);g.scale(r/32,r/32);
  g.lineJoin='round';g.lineCap='round';g.lineWidth=4;g.strokeStyle=ink;
  if(kind==='pharmacy') {
    rect(g,-9,-28,18,56,ink);rect(g,-28,-9,56,18,ink);
  } else if(kind==='flowers') {
    for(let i=0;i<6;i++) { disk(g,0,16,9,ink);g.rotate(Math.PI/3); }
    disk(g,0,0,12,ink);disk(g,0,0,7,bg);
  } else if(kind==='books') {
    for(const s of [-1,1]) {
      g.beginPath();g.moveTo(2*s,-14);g.lineTo(24*s,-20);
      g.lineTo(24*s,14);g.lineTo(2*s,20);g.fillStyle=ink;g.fill();
    }
  } else if(kind==='camera') {
    rect(g,-25,-14,50,33,ink);rect(g,-13,-20,26,6,ink);
    disk(g,0,2,13,bg);disk(g,0,2,7,ink);
  } else if(kind==='cafe') {
    g.beginPath();g.arc(16,1,9,0,Math.PI*2);g.stroke();
    g.beginPath();g.arc(-3,-4,18,0,Math.PI);g.fillStyle=ink;g.fill();
    rect(g,-24,18,44,3,ink);
    for(const i of [-10,-2,6]) {
      g.beginPath();g.moveTo(i,-11);g.bezierCurveTo(i+5,-15,i-6,-20,i,-25);g.stroke();
    }
  } else if(kind==='food') {
    g.fillStyle=ink;g.beginPath();g.ellipse(0,0,30,13,-.65,0,2*Math.PI);g.fill();
    g.rotate(-.65);g.strokeStyle=bg;
    for(const x of [-14,0,14]) { g.beginPath();g.moveTo(x-3,-11);g.lineTo(x+2,0);g.stroke(); }
  } else if(kind==='office') {
    for(let i=0;i<3;i++)rect(g,-22+i*16,-4-i*10,12,24+i*10,ink);
  } else if(kind==='service') {
    disk(g,0,0,20,ink);disk(g,0,0,11,bg);
    for(let i=0;i<8;i++){rect(g,-5,18,10,8,ink);g.rotate(Math.PI/4);}
  } else {
    g.beginPath();g.arc(0,-8,12,Math.PI,2*Math.PI);g.stroke();
    rect(g,-20,-9,40,30,ink);
    for(const x of [-12,12])disk(g,x,-3,2,bg);
  }
  g.restore();
}

function shopSign(at,shop,kind,symbol,bg,ink) {
  return at.decal('sign/'+bg+'/'+kind+'/'+shop.text,600,88,(g,w,h)=>{
    rect(g,0,0,w,h,bg);
    if(kind==='cafe')rule(g,7,8,w-14,h-16,'#e1c18b',2);
    emblem(g,symbol,55,44,33,bg,ink);
    rect(g,100,17,1.6,54,'#ffffff6b');
    g.shadowColor='#17232f80';g.shadowBlur=3;g.shadowOffsetY=3;
    if(shop.text==='Цветовик 24') {
      text(g,'Цветовик',285,45,279,55,'white');
      disk(g,475,44,35,'#f9faf3');
      text(g,'24',475,45,60,45,'#c32428');
      return;
    }
    text(g,shop.text,344,46,454,kind==='cafe'?57:52,ink,
      kind==='cafe'?'bold italic':'bold',kind==='cafe'?'Georgia, serif':'Arial, sans-serif');
  });
}

function storefront(ctx,at,wall,shop) {
  const {box,panel,X,Z,nx,nz,hh,raised,width}=wall;
  const kind=shop.kind in palette?shop.kind:'store';
  const symbol=/цвет/iu.test(shop.text)?'flowers':/книг/iu.test(shop.text)?'books':
    /ГКБ/iu.test(shop.text)?'pharmacy':/пекар|хлеб/iu.test(shop.text)?'food':
    /фото/iu.test(shop.text)?'camera':kind;
  const display=symbol==='books'||symbol==='flowers'?symbol:kind;
  const tone=typeof shop.tone==='string'?shop.tone.replace(/^(?:0x|#)?([0-9a-f]{6})$/i,'#$1'):shop.tone;
  const accent=new THREE.Color(tone ?? palette[kind]);
  const bg='#'+accent.getHexString();
  const ink=accent.r*.213+accent.g*.715+accent.b*.072>.47?'#192c3d':kind==='cafe'?'#ffebc4':'white';
  const color=accent.getHex(),frame=kind==='pharmacy'?0xe0e5df:kind==='cafe'?0x463027:0x33404a;
  const w=Math.min(shop.width || 8,width-.38);
  const t=THREE.MathUtils.clamp((nz-nx)*(shop.offset || 0),(w-width+.38)/2,(width-w-.38)/2);
  const top=Math.min(3.76,raised+hh-.11), band=Math.min(.88,top*.23), lip=top-band;
  const bays=Math.max(2,Math.round(w/2.12)), span=w/bays;
  const door=Math.floor((bays-1)*(kind==='office'?.5:.7));
  const center=i=>t-w/2+span*(i+.5), entry=center(door);
  const cap=kind==='cafe'?w:Math.min(w,span+.56);
  ctx.reserve(X(t,1),Z(t,1),nx?2.54:w+.15,nx?w+.15:2.54);
  box(t,lip*.5,.205,w,lip,.44,frame,true);
  box(t,lip+band*.5,.311,w+.05,band,.635,color,true);
  box(t,top-.012,.36,w+.12,.071,.735,0x535f64);
  box(t,lip+.012,.38,w+.09,.07,.735,0x28333b);
  const cafe=kind==='cafe', blade=!cafe && kind!=='office';
  const shift=blade && w<8?.5:0;
  panel(shopSign(at,shop,kind,symbol,bg,ink),t+shift,lip+band*(cafe?.58:.5),.645,
    Math.min(w-.11-shift*2,band*7.9),band-(cafe?.22:.074));
  for(let i=0;i<bays;i++) {
    const x=center(i), foot=door===i?.188:.435;
    const h=lip-foot-.127;
    panel(glass(at,display,i%3,i===door),x,foot+h/2,.447,span-.065,h);
    box(x,foot*.5,.25,span-.02,foot,.54,0x686865);
    box(x,foot,.484,span,.06,.114,0xa0a8a9);
    box(x-span*.5,lip*.5,.47,.088,lip,.142,frame);
    if(i===door) {
      box(x,lip*.5,.49,.078,lip,.1,frame);
      box(x,lip-.38,.48,span,.071,.088,frame);
      for(const s of [-1,1]) {
        box(x+s*.115,1.25,.567,.039,.57,.047,0xdedfdc);
        box(x+s*.29,1.46,.467,.18,.086,.027,0xe2ba48);
      }
    } else {
      box(x,lip-.485,.493,span,.047,.093,frame);
      box(x,foot+.17,.469,span-.08,.075,.033,color);
    }
  }
  box(t+w/2,lip*.5,.47,.088,lip,.142,frame);
  box(entry,.095,.85,span+.2,.19,1.78,0x938f86,true);
  box(entry,.048,1.88,span+.2,.096,.33,0x7d7e78,true);
  box(entry,.19,1.64,span+.21,.012,.07,0xd0b674);
  // Shallow overhead cap, with air underneath. Cafe valances alternate
  // canvas colours. Other entrances have metal trim and recessed lighting.
  const awning=cafe?t:entry, trim=cafe?Math.max(2.16,lip-.235):lip;
  box(awning,trim-.08,1.155,cap,.14,1.34,cafe?color:0x747f85,true);
  if(cafe) {
    const n=Math.ceil(w/.33);
    for(let i=0;i<n;i++)box(t-w/2+(i+.5)*w/n,trim-.13,1.793,w/n,.249,.1,i%2?0xeed6aa:color);
    ctx.solid(X(t,1.793),trim-.13,Z(t,1.793),nx?.1:w,.249,nx?w:.1);
  } else {
    box(awning,lip-.075,1.813,cap,.109,.064,color);
    box(awning,lip-.157,1.011,cap*.67,.028,.163,0xffedc8);
  }
  if(blade) {
    const tag=at.decal('blade/'+symbol+'/'+bg,96,96,g=>{
      rect(g,0,0,96,96,bg);rule(g,8,8,80,80,ink,2.4);
      emblem(g,symbol,48,48,35,bg,ink);
    });
    const u=t-w/2+.28, y=lip+band*.483, s=band*.93;
    box(u,y,.624+s*.5,.12,s,s+.07,color,true);
    for(const dir of [-1,1])panel(tag,u+dir*.072,y,.64+s*.5,s,s,dir);
  }
  return {t,w};
}

function schoolWing(buildings,b,side) {
  // A projecting central entrance on Писцовая, 7А covers the main wall.
  const {nx,nz,tx,tz,depth}=facadeMetrics(b,side);
  return buildings.find(p=>{
    if(p===b || p.kind!=='school' || p.front!==side) return false;
    const dx=p.x-b.x,dz=p.z-b.z;
    const reach=dx*nx+dz*nz+(nx?p.w:p.d)*.5-depth*.5;
    return reach>0 && reach<5 && Math.abs(dx*tx+dz*tz)<(nx?p.d:p.w)/2;
  }) || b;
}

// Two narrow strips of climbing foliage occupy the masonry piers of
// №34. Alpha cutouts share the sign atlas and do not add solid surfaces.
function ivy(at,wall) {
  const {panel,bay,width}=wall;
  for(const [i,height] of [[4,4.7],[11,7.2]]) {
    const tile=at.decal('ivy/'+i,112,448,(g,w,h)=>{
      let n=i*513;
      const rand=()=> (n=Math.imul(n,1664525)+1013904223>>>0)/4294967296;
      const leaf=['#2e5127','#344e27','#547031','#658539','#385730','#42672a'];
      for(let j=0;j<3;j++) {
        let x=w*.5, y=h;
        const top=j===0?22:rand()*h*.73+50;
        while(y>top) {
          g.beginPath();g.moveTo(x,y);
          x=Math.max(24,Math.min(w-24,x+rand()*12-6));y-=5;
          g.lineTo(x,y);g.strokeStyle='#514c32';g.lineWidth=1.6;g.stroke();
          for(let k=0;k<6;k++) {
            const spread=34+14*Math.sin(.071*y+j)+6*Math.cos(.17*y);
            const dx=(rand()-.5)*Math.min(spread,5+(y-top)*.73);
            const px=x+dx, py=y+rand()*6;
            g.fillStyle=leaf[Math.floor(rand()*leaf.length)];g.beginPath();
            g.ellipse(px,py,2+rand()*3,4+rand()*5,rand()-.5-dx*.053,0,Math.PI*2);g.fill();
          }
        }
      }
    });
    panel(tile,i*bay-width*.5,height*.5,.067,1.22,height);
  }
}

export function addFronts(ctx,buildings,shops=[]) {
  const at=atlas(ctx);
  // addHouses reads these intervals before placing residential doorsteps.
  ctx.fronts=new Map();
  ctx.schoolDoors=new Set();
  for(const b of buildings) {
    if(!b.street || !b.label) continue;
    const wall=facade(ctx,b,b.front);
    if(b.street==='3-я Бебеля' && b.label==='34')ivy(at,wall);
    if(b.kind==='shop' && b.street==='Башиловская' && b.label==='6') {
      // The glass annexe at №6 shares its address with the residential wing.
      const {panel,width}=wall;
      const tile=at.decal('annexe',704,88,(g,w,h)=>{
        rect(g,0,0,w,h,'#cc2715');
        g.shadowColor='#682500';g.shadowBlur=4;g.shadowOffsetY=3;
        text(g,'Семейный досуговый центр',w/2,46,w*.93,54,'#fffae4');
      });
      panel(tile,0,b.h-.55,.152,Math.min(width-.1,14.4),1.06);
    } else address(ctx,at,buildings,b,wall);
  }
  for(const shop of shops) {
    const b=buildings.find(p=>p.x===shop.x && p.z===shop.z);
    if(!b || !shop.text) continue;
    const side=shop.side||b.front;
    if(shop.kind==='school') {
      const wing=schoolWing(buildings,b,side);
      ctx.schoolDoors.add(wing);
      schoolSign(at,facade(ctx,wing,side),shop);
    } else {
      const wall=facade(ctx,b,side), area=storefront(ctx,at,wall,shop);
      if(!ctx.fronts.has(b))ctx.fronts.set(b,{});
      const ranges=ctx.fronts.get(b);
      (ranges[side]??=[]).push(area);
    }
  }
  at.finish();
}
