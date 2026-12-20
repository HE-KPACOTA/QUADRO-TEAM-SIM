import * as THREE from 'three';
import { directions, facadeMetrics } from './fronts.js';
import { paintWalls, paintRoof, styles, atlasRows } from './walls.js';

// All facades share the same atlas. Batching avoids creating separate
// scene objects for each window, projection and balcony.
function batch(ctx, name) {
  const pos = [], norm = [], uv = [], rgb = [], indices = [];
  function panel(x,z,dx,dz,bottom,top,cell,low=1,high=1) {
    const n = Math.hypot(dx,dz);
    if (n < .001 || top<=bottom) return;
    const i = pos.length/3;
    pos.push(x,bottom,z,x+dx,bottom,z+dz,x+dx,top,z+dz,x,top,z);
    for (let k=0;k<4;k++) {
      norm.push(-dz/n,0,dx/n);
      const c = k<2 ? low : high;
      rgb.push(c,c,c);
    }
    const cols = 10, rows = atlasRows;
    const u = (cell%cols + .021)/cols, v = 1 - (Math.floor(cell/cols) + .979)/rows;
    const u1 = u+.958/cols, v1 = v+.958/rows;
    uv.push(u,v,u1,v,u1,v1,u,v1);
    indices.push(i,i+1,i+2,i+2,i+3,i);
  }
  function roof(x,z,w,d,y,c) {
    const i = pos.length/3;
    pos.push(x,y,z, x+w,y,z, x+w,y,z-d, x,y,z-d);
    for (let k=0;k<4;k++) {
      norm.push(0,1,0);
      rgb.push(c,c,c);
    }
    // Keep adjoining roofs in register where the plan has intersecting wings.
    uv.push(x/8,-z/8,(x+w)/8,-z/8,(x+w)/8,(d-z)/8,x/8,(d-z)/8);
    indices.push(i,i+1,i+2,i+2,i+3,i);
  }
  function cap(x,z,h,x1,z1,x2,z2,c) {
    const i=pos.length/3;
    for (const [px,pz] of [[x,z],[x1,z1],[x2,z2]]) {
      pos.push(px,h,pz);
      norm.push(0,1,0);
      rgb.push(c,c,c);
      uv.push(px/8,-pz/8);
    }
    indices.push(i,i+1,i+2);
  }
  function attach(map,lit=.16) {
    if (!pos.length) return;
    const geom = new THREE.BufferGeometry();
    for (const [k,v,len] of [['position',pos,3],['normal',norm,3],['uv',uv,2],['color',rgb,3]]) {
      geom.setAttribute(k,new THREE.Float32BufferAttribute(v,len));
    }
    geom.setIndex(indices);
    const mat = new THREE.MeshLambertMaterial({
      map,vertexColors:true,emissive:0xffffff,emissiveMap:map,emissiveIntensity:lit,
    });
    const mesh = new THREE.Mesh(geom,mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    ctx.group.add(mesh);
  }
  return { panel, roof, cap, attach };
}

const plinth = [0x814634,0x923f31,0x86867b,0x757770,0xa4907c,0x9a968c,0x866c5d,0x73706a,0,0,
  0x843622,0x77382c,0x813c31,0,0x773c33,0x762737];

// Choose colours by frontage rather than across all buildings of the same
// size. The shaded rear elevations in the courtyard have lighter brick.
function brickRow(b) {
  if(b.street==='Башиловская') {
    if(['9','11','14к2'].includes(b.label))return 10;
    if(['13','14к1'].includes(b.label))return 11;
    return 0;
  }
  if(b.street==='3-я Бебеля')return b.label==='34'?11:10;
  return b.detail && b.street ? [10,0,11][Math.abs(Math.round(b.z+b.x))%3] : 0;
}

function wallSide(ctx,b,side,parts) {
  const { faces } = parts;
  const { x,z,h,kind,detail } = b;
  const {nx,nz,tx,tz,width,depth,raised,hh,count,bay,floorCount,
    school,redSchool,preschool,stepped}=facadeMetrics(b,side);
  const stores=ctx.fronts?.get(b)?.[side];
  const px = x+nx*depth/2, pz = z+nz*depth/2;
  const isFront = side===b.front;
  const schoolEntrance = isFront && (school || ctx.schoolDoors?.has(b));
  const [fx,fz] = directions[b.front] || directions.S;
  const back = nx*fx+nz*fz < 0;
  const end = width < depth*.63 && !isFront;
  const main = isFront || back;
  const avenue = b.street==='Башиловская';
  const inner = b.street==='3-я Бебеля';
  const b34 = inner && b.label==='34';
  // Retain the yellow balcony fronts, but use the newer courtyard finish
  // at no. 34 from the supplied 2025 view.
  const greenBase = b.street==='1-я Бебеля' && /^7[АA]$/iu.test(b.label);
  const greySchool = school && b.street==='Вятская' && b.label==='29';
  const nine = avenue && b.label==='9';
  const northNine = nine && side==='N';
  const southEleven = avenue && b.label==='11' && side==='S';
  const bank = avenue && b.label==='11' && side==='E';
  const storefront = avenue && b.label==='10' && side==='W';
  const hero = detail===2 || inner || (avenue && String(b.label).startsWith('14к'));
  const row = preschool ? 15 : redSchool || stepped ? 14 : greySchool ? 5 :
    kind==='brick' ? brickRow(b) : (styles[kind] ?? 7);
  const pier = kind==='brick' && !preschool, old = kind==='classic';
  const baseColor=greenBase?0x386653:plinth[row];
  const shop = kind==='shop';
  const originX = (t,a) => px+tx*t+nx*a;
  const originZ = (t,a) => pz+tz*t+nz*a;
  function stripe(t,y,a,w,rise,d,c,solid=false) {
    const X = originX(t,a), Z = originZ(t,a);
    ctx.box(X,y,Z,nx?d:w,rise,nx?w:d,c);
    if (solid) ctx.solid(X,y,Z,nx?d:w,rise,nx?w:d);
  }
  function panel(t,y,a,w,height,cell,lo=1,hi=1) {
    faces.panel(originX(t-w/2,a),originZ(t-w/2,a),tx*w,tz*w,y,y+height,cell,lo,hi);
  }
  function project(t,y,w,height,reach,cell,edge,solidHeight=height) {
    const lo = y<4 ? .6 : .88;
    panel(t,y,reach,w,height,cell,lo,.93);
    const l=t-w/2, r=t+w/2;
    faces.panel(originX(l,0),originZ(l,0),nx*reach,nz*reach,y,y+height,edge,lo*.81,.82);
    faces.panel(originX(r,reach),originZ(r,reach),-nx*reach,-nz*reach,y,y+height,edge,lo*.81,.82);
    stripe(t,y+.042,reach*.5,w+.08,.11,reach+.05,0x88857f);
    stripe(t,y+height-.05,reach*.5,w+.05,.10,reach+.04,0xb0aaa2);
    if (solidHeight>.001) {
      ctx.solid(originX(t,reach*.5),y+solidHeight*.5,originZ(t,reach*.5),
        nx?reach:w,solidHeight,nx?w:reach);
    }
  }

  // Shells of open balconies are modelled individually. Space between
  // an upper slab and the balustrade remains open for small FPV models.
  function balcony(t,y,w,cell) {
    const reach=1.02;
    stripe(t,y+.042,.5,w+.08,.125,1.08,0x968e7e,true);
    stripe(t,y+.115,.49,w+.027,.042,1.03,0x777974);
    stripe(t,y+.59,reach-.049,w,.91,.08,0x96948b,true);
    panel(t,y+.14,reach,w,.91,cell,.78,1);
    stripe(t,y+1.068,reach-.04,w+.05,.064,.11,0xe3e1d7);
    for(const dir of [-1,1]) {
      stripe(t+dir*(w*.5-.035),y+.59,.483,.075,.94,.98,0xbfb8a7,true);
      stripe(t+dir*(w*.5-.035),y+1.065,.51,.08,.054,1.03,0xe0dfd5);
      stripe(t+dir*(w*.36),y-.11,.28,.072,.16,.56,0x6a6860);
    }
  }
  function condenser(t,y) {
    stripe(t,y,.184,.71,.515,.38,0xc0beb2);
    panel(t,y-.245,.385,.71,.50,131,.91,1);
    for(const p of [-.235,.235]) {
      stripe(t+p,y-.28,.2,.04,.05,.41,0x616362);
      stripe(t+p,y-.38,.025,.04,.21,.057,0x616362);
    }
    stripe(t+.40,y+.08,.052,.04,.54,.04,0xb7b8ae);
    stripe(t+.31,y+.35,.057,.21,.053,.04,0xb7b8ae);
  }
  function doorway(t) {
    if (nine) {
      stripe(t,.115,.615,2.44,.23,1.23,0x95948c,true);
      stripe(t,.06,1.345,2.44,.12,.23,0x8c8b83,true);
      stripe(t,2.95,.685,2.55,.106,1.37,0x818682,true);
      stripe(t,3.015,.687,2.59,.04,1.39,0xb5b7b2);
      stripe(t,2.85,.64,.41,.044,.18,0xedebd8);
      panel(t,.223,.022,1.84,2.715,95,.9,.82);
      stripe(t-1.305,1.503,.07,.63,.717,.08,0x6f7776);
      panel(t-1.305,1.169,.115,.61,.695,96,.86,.96);
      for (const dir of [-1,1]) {
        stripe(t+dir*1.17,1.52,1.13,.061,2.84,.065,0x747c79,true);
        stripe(t+dir*.84,1.1,.675,.044,.039,1.32,0xc0c6c2);
        stripe(t+dir*.84,.663,1.235,.043,.9,.043,0xaeafaa);
        stripe(t+dir*.84,.663,.173,.043,.9,.043,0xaeafaa);
      }
      return;
    }
    stripe(t,.067,.5,bay*.83,.135,1.15,0x89857b,true);
    stripe(t,.195,.44,bay*.81,.124,.882,0xa9a499,true);
    stripe(t,.322,.32,bay*.8,.13,.644,0xa19c93,true);
    const top=2.84;
    stripe(t,top,.69,bay*.92,.17,1.38,0x696964,true);
    stripe(t,top+.103,.7,bay*.97,.06,1.45,0xa5aaa0);
    stripe(t,top-.095,.69,.48,.038,.245,0xdedbc3);
    const rim=inner?0xeed4a1:0xaeb8ad;
    for(const dir of [-1,1]){
      const r=t+dir*bay*.39;
      stripe(r,top*.5,1.028,.07,top,.067,0x626461);
      stripe(r,1,.54,.048,.045,1.08,0x545e5d);
      stripe(t+dir*bay*.43,top,.68,.069,.12,1.38,rim);
    }
    stripe(t,top,1.38,bay*.92,.095,.052,rim);
    stripe(t-.86,1.84,.026,.26,.45,.06,0x464d55);
    for(let i=0;i<5;i++) stripe(t-.86,1.948-i*.044,.061,.16,.021,.015,0xccccbd);
  }
  function streetEntry(t) {
    const w=4.83, y=3.08;
    stripe(t,1.68,.083,w,3.35,.17,0x3c3934);
    panel(t,.29,.178,2.4,2.71,133);
    for(const dir of [-1,1]) panel(t+dir*1.78,.29,.178,1.14,2.71,134);
    stripe(t,y,.97,w+.28,.31,1.96,0x626764,true);
    stripe(t,y+.26,1.95,w+.32,.53,.06,0xdfe2d7);
    panel(t,y-.012,1.994,w+.32,.55,132);
    stripe(t,.17,.81,w,.34,1.68,0x8e8d81,true);
    stripe(t,.075,1.83,w,.15,.46,0x9c9b8e,true);
    for(const dir of [-1,1]) {
      stripe(t+dir*2.35,1.52,1.6,.077,3.04,.077,0x838981,true);
      stripe(t+dir*1.75,.65,1.99,.052,.98,.06,0x838981);
      stripe(t+dir*1.75,.76,.53,.05,1,.05,0x838981);
      stripe(t+dir*1.75,1.23,.955,.048,.04,1.68,0xaaa99b);
    }
    // A linked set of shallow segments at the side of the landing.
    for(let j=0;j<12;j++){
      const tall=.335*(1-j/12);
      stripe(t+2.55+j*.27,tall/2,.84,.271,tall,1.49,0x959485);
    }
    for (let j=0;j<4;j++) {
      const height=.335*(1-(j*3+1)/12);
      ctx.solid(originX(t+2.82+j*.81,.84),height*.5,originZ(t+2.82+j*.81,.84),
        nx?1.49:.81,height,nx?.81:1.49);
    }
  }

  function stairs(t) {
    // Raised landing and two open rails at 2-я Квесисская, 24к3.
    const w=bay*.86;
    ctx.reserve(originX(t,1.3),originZ(t,1.3),nx?3:w+.6,nx?w+.6:3);
    stripe(t,.34,.64,w,.68,1.28,0x99938c,true);
    for(let i=0;i<4;i++) {
      const height=.544-.136*i, a=1.44+i*.32;
      stripe(t,height/2,a,w,height,.32,0x999792,true);
      stripe(t,height+.006,a+.13,w,.016,.06,0xd3bb86);
    }
    for(const dir of [-1,1]) {
      const u=t+dir*(w/2-.055);
      for(const [a,y] of [[.23,.68],[1.24,.68],[2.43,.136]]) {
        stripe(u,y+.45,a,.048,.9,.048,0x484c49,true);
      }
      for(const rise of [.48,.91]) {
        stripe(u,.68+rise,.715,.055,.05,1.05,0x424a48,true);
        ctx.pole(originX(u,1.24),.68+rise,originZ(u,1.24),
          originX(u,2.43),.136+rise,originZ(u,2.43),.027,0x424a48);
        for(let i=0;i<4;i++) {
          const a=1.24+1.19*(i+.5)/4, y=.68+rise-.136*(i+.5);
          ctx.solid(originX(u,a),y,originZ(u,a),nx?.30:.055,.158,nx?.055:.30);
        }
      }
    }
    stripe(t,3.2,.82,w+.23,.155,1.64,0x725244,true);
    stripe(t,3.285,.82,w+.28,.048,1.69,0xb7b0a7);
  }

  if (detail) {
    stripe(0,h-.105,.062,width+.19,.21,.21,old || school ? 0xb5ab96 : 0x8c8d88);
    // Keep the plinth lip clear of garage doors and residential entrances.
    if (!(hero && pier) && !greenBase && !school && !stepped && !schoolEntrance) stripe(0,raised,.045,width+.18,.115,.14,baseColor);
    if (old || school) {
      stripe(0,h-.375,.087,width+.21,.16,.22,0xe7dcbc);
      if(!greySchool) stripe(0,raised+hh,.091,width+.21,.13,.22,0xf5ebd7);
    }
    if(greySchool) {
      const y=raised+hh*Math.max(1,Math.floor(floorCount/2));
      stripe(0,y,.045,width+.19,.77,.13,0x812d41);
      stripe(0,y+.397,.063,width+.23,.048,.16,0xdfd7ce);
    }
  }
  if ((hero || greenBase) && (pier || kind==='peach' || kind==='red' && !redSchool) && !back && !northNine) {
    // Suspended yellow service line visible along Bashilovskaya.
    const line=raised+hh-.18;
    stripe(0,line,.13,width+.32,.074,.073,0xe8a400);
    if (isFront && pier) {
      // Return elbows around the ends of the street main.
      const t=width*.5-.92;
      stripe(t,line-.96,.12,.081,1.98,.084,0xd59d28);
      stripe(t-.58,line-1.91,.121,1.22,.082,.084,0xe2a831);
      stripe(t-1.17,line-2.28,.117,.086,.79,.087,0xd7a42a);
      stripe(t-1.17,line-2.4,.136,.154,.087,.134,0x75634b);
    }
    stripe(0,raised+hh-.28,.022,width,.092,.057,0x7f6238);
    for (let t=-width*.49;t<width*.5;t+=4.5) {
      stripe(t,raised+hh-.16,.083,.045,.24,.14,0x745a31);
    }
  }
  if (southEleven) {
    const cornice=raised+hh-.014;
    stripe(0,cornice-.245,.077,width,.14,.132,0x835e4a);
    stripe(0,cornice-.357,.082,width,.081,.162,0x695341);
    stripe(0,cornice-.427,.063,width,.048,.123,0xab8580);
    panel(-width*.254,cornice-.8,.03,width*.484,.32,130,.96,1);
    panel(-width*.25,.44,.03,1.17,1.32,129,.92,.99);
    for (const t of [-width*.25,width*.23]) {
      stripe(t,2.78,.1,.049,1.85,.042,0x493935);
      stripe(t,3.73,.26,.047,.061,.418,0x483e35);
      stripe(t,3.7,.45,.16,.076,.31,0x403f3c);
      stripe(t,3.65,.45,.12,.025,.25,0xe2e1cd);
    }
  }
  const mid = Math.floor(count/2);
  const hasElevator = old && hero && back;
  const brightness = .92 + ctx.rand()*.14;
  for (let i=0;i<count;i++) {
    const t=-width*.5+(i+.5)*bay;
    const edge = (i===0 || i===count-1) && count>2;
    const inStore = stores?.some(a=>Math.abs(a.t-t)<(a.w+bay)*.5);
    const door = !inStore && !shop && detail && (!end || main) &&
      (school || stepped ? isFront && i===mid : pier ? (inner?isFront:back) && i%5===2 :
        (row===2 || row===3) ? back && i%5===2 :
        (isFront || back) && i===mid);
    const lift = hasElevator && i%6===1 && i!==mid;
    const loggia = !!detail && main && count>=4 && !edge && !door && !lift &&
      ((pier && i%4===1 && !(bank && i===mid+1)) || (old && i%4===2) || ((row===2 || row===3 || row===7) && i%4===1));
    const blank = (end && pier && !southEleven && !northNine && i!==mid) || (northNine && edge) || (end && (row===2 || row===3 || row===7) && i%2);
    const baseCell = row*10;
    const bayDoor=southEleven && i<2;
    if (!door && !bayDoor) {
      panel(t,-.12,0,bay,raised+.12,greenBase?97:baseCell+7,.45,.84);
      if ((hero && pier || school || stepped || greenBase || schoolEntrance) && !(bank && i===mid)) stripe(t,raised,.045,bay,.115,.14,baseColor);
    }
    if (shop) {
      panel(t,raised,0,bay,h-raised,90+i%3,.88,1.08);
      continue;
    }
    const sparse = !detail && blank;
    if (sparse) {
      panel(t,raised,0,bay,h-raised,baseCell+9,.66,1);
      continue;
    }
    for (let k=0;k<floorCount;k++) {
      const y = raised+k*hh;
      const street = k===0;
      const last = k===floorCount-1;
      const rate = Math.min(k*.14+.62,1) * brightness;
      const dim = .94+ctx.rand()*.09;
      let pick = Math.floor(ctx.rand()*5);
      if (blank) pick=9;
      else if (school && row===4) pick=last || Math.abs(i-mid)<=1 ? 5 : pick;
      else if (school) pick=pick%4;
      else if (street && pier && i%4===0) pick=6;
      else if (ctx.rand()<.095 && !street) pick=5;
      if (hero && pier && !blank && !loggia && !(door && street)) {
        const sill=pick===1||pick===3?bay*.65:bay*.53;
        if (!(street && (inStore || bayDoor || bank && Math.abs(i-mid)<2 || storefront && i<4))) {
          stripe(t,y+hh*.304,.077,sill,.053,.165,0xe3ded3);
          stripe(t,y+hh*.83,.036,sill,.069,.092,0xd4cdba);
        }
      }
      if (street && inStore) {
        panel(t,y,0,bay,hh,baseCell+9,rate*dim,1);
      } else if (bayDoor && street) {
        panel(t,-.06,.002,bay,y+hh+.06,120+i,.71,.92);
        stripe(t,2.956,.081,bay*.682,.088,.202,0x8a6e5f);
        stripe(t,.082,.16,bay*.67,.165,.33,0x938776,true);
      } else if (northNine && street) {
        panel(t,y,0,bay,hh,edge ? 129 : 126,.87,1.07);
      } else if (bank && street && Math.abs(i-mid)<2) {
        panel(t,y,0,bay,hh,baseCell+(i===mid ? 9 : 0),rate*dim,1);
        if(i===mid)streetEntry(t);
      } else if (storefront && street && i<4) {
        panel(t,y,0,bay,hh,134,.8,1);
        stripe(t,y+hh-.071,.145,bay+.02,.14,.33,0xafab9f);
      } else if (door && street && stepped) {
        panel(t,-.08,0,bay,y+hh+.08,baseCell+8,.69,.97);
        stairs(t);
      } else if (door && street && pier && hero) {
        panel(t,-.08,0,bay,y+hh+.08,greenBase?98:baseCell+8,.62,.9);
        doorway(t);
      } else if (door && street) {
        panel(t,-.08,0,bay,y+hh+.08,greenBase?98:baseCell+8,.56,.92);
        stripe(t,.14,.53,bay*.88,.28,1.06,0x928981,true);
        stripe(t,.33,.31,bay*.75,.11,.62,0xa09a8e);
        stripe(t,hh+.2,.72,bay*.84,.19,1.45,0x817d76,true);
        if (hero && !schoolEntrance) for (const s of [-1,1]) {
          stripe(t+s*bay*.34,hh*.5+.15,.67,.075,hh,.077,0x565654);
        }
      } else {
        panel(t,y,0,bay,hh,baseCell+pick,rate*dim,Math.min(1.05,rate+.17)*dim);
      }
      if (southEleven && i===0 && k>1) {
        balcony(t,y,bay*.67,138);
      } else if (loggia && !street && (!old || !last)) {
        const glazed = ctx.rand();
        const style = row===2 ? 80 : row===3 ? 81 : nine && back ?
          [82,84,87][(i+k)%3] : 82+Math.floor(glazed*6);
        const open = hero && pier && (inner || glazed<(nine && back ? .09 : .35));
        if (open) {
          const tint=b34 ? (k%3?135:136) : inner ? [135,138,135,136][(k+i)%4] : [138,139,138][(k+i)%3];
          balcony(t,y,bay*.81,tint);
        } else {
          // A separate shape per storey allows open and closed balconies
          // to alternate without filling the air above a balustrade.
          const perFloor=hero && pier;
          const collisionHeight=perFloor ? hh : (k===1 ? hh*(floorCount-(old?2:1)) : 0);
          project(t,y,bay*(old ? .91 : .88),hh-.02,old?1.21:1.04,style,88,collisionHeight);
        }
      }
      if (hero && !street && !loggia && !blank && !lift &&
          (southEleven ? (k===1 && i===0 || k===2 && i===2 || k===3 && i===3) :
            northNine ? i===1 && k%2===1 : ctx.rand()<.115)) {
        condenser(t+bay*.36,y+hh*.195);
      }
      if (hero && row===4 && isFront && (i===mid-1 || i===mid+1)) {
        project(t,y,bay*.93,hh,1.07,baseCell+(last?6:3),baseCell+9,street?h-raised:0);
      }
    }
    if (lift) {
      project(t,0,bay*.89,h-.03,1.7,93,93);
      for (let k=1;k<floorCount;k++) stripe(t,raised+k*hh,1.72,bay*.91,.15,.08,0xebe9df);
    }
    if (hero && !school && (pier || old) && (i%6===0 || i===count-1)) {
      const dt = t+bay*(i===0?-.44:.44);
      stripe(dt,h*.494,.1,.132,h*.967,.134,0x878d88);
      for (let k=0;k<floorCount;k++) stripe(dt,raised+k*hh+.14,.108,.16,.048,.155,0x636564);
    }
  }
  if (shop) stripe(0,h-.55,.011,width+.11,1.08,.22,0xcc2715);
}

function rooftop(ctx,b,roofs) {
  const {x,z,w,d,h,detail} = b;
  roofs.roof(x-w/2,z+d/2,w,d,h,.84+.1*Math.cos(h));
  if (!detail || b.kind==='shop' || Math.min(w,d)<4) return;
  const east = w>d, n = Math.max(1, Math.floor(Math.max(w,d)/14));
  if (b.street && (detail===2 || b.street==='3-я Бебеля') && Math.min(w,d)>9) {
    // Run paired ducts to a roof service core. Keep a substantial edge
    // setback, leaving the full flat parapet clear and at its authored level.
    const delta=2.65;
    const run=Math.max(w,d)-5;
    const X=x+(east?0:delta), Z=z+(east?delta:0);
    ctx.box(X,h+.152,Z,east?run:.8,.30,east?.8:run,0x848682);
    ctx.box(X,h+.31,Z,east?run:.9,.041,east?.9:run,0xbcbeb6);
    ctx.solid(X,h+.168,Z,east?run:.87,.335,east?.87:run);
    for(let i=0;i<run;i+=2.1) {
      const t=i-run*.5;
      ctx.box(X+(east?t:0),h+.32,Z+(east?0:t),east?.042:.9,.064,east?.9:.042,0x6f736d);
    }
    for (let j=0;j<n;j++) {
      const t=Math.max(w,d)*((j+.5)/n-.5);
      const u=x+(east?t:0),v=z+(east?0:t);
      const midX=u+(east?0:delta*.5),midZ=v+(east?delta*.5:0);
      ctx.box(midX,h+.15,midZ,east?.59:delta,.29,east?delta:.59,0x989d99);
      ctx.solid(midX,h+.15,midZ,east?.59:delta,.30,east?delta:.59);
    }
  }
  for (let i=0;i<n;i++) {
    const t = Math.max(w,d)*((i+.5)/n-.5);
    const high = i===0 && detail===2;
    const height=high ? 1.5 : .73;
    const X=x+(east?t:0), Z=z+(east?0:t);
    const ww = high ? 2.66 : 1.35, dd = high ? 2.38 :.89;
    ctx.box(X,h+height/2,Z,ww,height,dd,high?0xac9f87:0x958980);
    ctx.box(X,h+height+.045,Z,ww+.2,.097,dd+.2,0x585a59);
    ctx.solid(X,h+(height+.1)/2,Z,ww+.15,height+.1,dd+.15);
    if (detail===2) {
      ctx.box(X,h+.012,Z,ww+.47,.023,dd+.5,0x474942);
      for(const j of [-1,1]) {
        ctx.box(X,h+height*.72,Z+j*(dd*.5+.02),ww*.78,.16,.043,0x4b4a47);
      }
    }
  }
}

// Curved southern elevation of the prominent 20к1 tower. Divide the
// semicircle into short tangent bays, and its volume into narrow bands.
function curvedFront(ctx,b,{faces,roofs}) {
  const {x,w,h,floors} = b;
  const z = b.z+b.d/2, r=w*.465, count = 20, step=Math.PI/count;
  for (let i=0;i<count;i++) {
    const x1=x-r*Math.cos(i*step), z1=z+r*Math.sin(i*step);
    const x2=x-r*Math.cos((i+1)*step), z2=z+r*Math.sin((i+1)*step);
    for (let j=0;j<floors;j++) {
      const lo = h*j/floors, hi = h*(j+1)/floors;
      const tone = j%5===4 ? 1 : .79;
      const cell = i%3===0 ? 79 : (j%5===4 ? 88 : 51+(i+j)%3);
      faces.panel(x1,z1,x2-x1,z2-z1,lo,hi,cell,lo<2 ? .53 : tone,tone);
    }
    roofs.cap(x,z,h,x1,z1,x2,z2,.84+.1*Math.cos(h));
    // Sample along the flatter axis so box edges do not protrude far
    // through the curved skin near the two ends of the semicircle.
    const dx=x2-x1, dz=z2-z1;
    const bands=Math.ceil(Math.min(dx,Math.abs(dz))/.14);
    for (let k=0;k<bands;k++) {
      const progress=(k+.5)/bands;
      if (Math.abs(dz)>dx) {
        if (dz<0) continue;  // Mirrored bands span the full width.
        const halfWidth=x-(x1+dx*progress);
        ctx.solid(x,h*.5,z1+dz*progress,halfWidth*2,h,dz/bands);
      } else {
        const start=z+r/Math.SQRT2;
        const depth=z1+dz*progress-start;
        ctx.solid(x1+dx*progress,h*.5,start+depth/2,dx/bands,h,depth);
      }
    }
  }
}

export function addHouses(ctx, buildings) {
  const zones=new Map();
  for (const b of buildings) {
    const key=Math.floor(b.x/248)+'/'+Math.floor(b.z/248);
    if(!zones.has(key))zones.set(key,{
      faces:batch(ctx,'savok.walls'),
      roofs:batch(ctx,'savok.roofs'),
    });
    const parts=zones.get(key);
    for (const side of Object.keys(directions)) wallSide(ctx,b,side,parts);
    rooftop(ctx,b,parts.roofs);
    if (b.kind==='tower' && b.label==='20к1') curvedFront(ctx,b,parts);
  }
  const fronts=paintWalls(), roof=paintRoof();
  for(const parts of zones.values()){
    parts.faces.attach(fronts);
    parts.roofs.attach(roof,.035);
  }
}
