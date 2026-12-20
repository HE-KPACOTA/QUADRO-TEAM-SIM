import * as THREE from 'three';

const west=-470, east=457, axis=-82, z=-1071, halfSpan=14;
const tracks=[z-2.45,z+2.45], sides=[-1,1];
const steel=0x51656c, dark=0x34434a, zinc=0xa9b5b4, stone=0x9b9b92;

// One strip for both tracks. Outside the crossing, a small mipmapped tile
// carries the sleeper relief and stone grain instead of 3000 shadow casters.
function ballast(group) {
  const size=256, pixels=new Uint8Array(size*size*4);
  let state=1631;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++) {
    const side=Math.abs(j+.5-128);
    const k=(i+16)%32;
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const noise=(state/4294967296-.5);
    const tie=Math.abs(side-64)<36;
    const v=tie && k<12 ? (k===0?174:k>9?79:140)+noise*24 :
      (tie && k<15?62:100)+noise*54;
    pixels.set([v+5,v,v-6,255],4*(j*size+i));
  }
  const tile=new THREE.DataTexture(pixels,size,size);
  tile.wrapS=THREE.RepeatWrapping;
  tile.repeat.x=(east-west)/4.96;
  tile.colorSpace=THREE.SRGBColorSpace;
  tile.magFilter=THREE.LinearFilter;
  tile.minFilter=THREE.LinearMipmapLinearFilter;
  tile.generateMipmaps=true;
  tile.needsUpdate=true;
  const bed=new THREE.Mesh(new THREE.PlaneGeometry(east-west,9.8),
    new THREE.MeshLambertMaterial({map:tile}));
  bed.position.set((west+east)/2,7,z);
  bed.rotation.x=-Math.PI/2;
  bed.name='Савок / балласт и шпалы';
  bed.receiveShadow=true;
  group.add(bed);
}

export function addRail(ctx) {
  const {box,solid,pole}=ctx;
  const wall=(x,y,b,w,h,d,c)=>{
    box(x,y,b,w,h,d,c);
    solid(x,y,b,w,h,d);
  };
  ctx.reserve((west+east)/2,z,east-west,40);
  for(const s of sides) {
    const edge=axis+s*halfSpan, end=s<0?west:east;
    const w=Math.abs(end-edge), x=(end+edge)/2;
    // Grass-topped retaining terraces. Each step has its own matching box.
    for(let i=0;i<5;i++) {
      const depth=39-i*6.2, y=i*1.35;
      box(x,y+.61,z,w,1.22,depth,i===0?stone:0x858979);
      box(x,y+1.285,z,w,.13,depth,i===4?0x847f73:0x76834e);
      solid(x,y+.675,z,w,1.35,depth);
    }
    // Portal piers and concrete wing walls stay entirely outside the road.
    const p=edge+s*1.05;
    wall(p,3.415,z,2.1,6.83,33,0xb6b4a9);
    for(const dir of sides) {
      const b=z+dir*16.5;
      box(p,3.46,b+dir*.02,1.84,5.9,.05,stone);
      for(let j=0;j<5;j++) {
        box(p,1+j*.91,b+dir*.052,1.6,.33,.033,j%2?0xebe2ce:dark);
      }
      box(p,6.54,b+dir*.07,2.08,.32,.16,0xd7d1bb);
      box(p,6.35,b+dir*.158,2,.07,.03,0x535550);
      // Narrow vertical grooves in the inner faces of the abutments.
      for(let j=1;j<=7;j++)box(edge-s*.009,3.32,z+dir*(j*2),.02,6.5,.04,0x787970);
    }
  }

  // The supporting beams, not the top of the deck, define headroom.
  const span=2*halfSpan;
  wall(axis,6.66,z,span,.36,14.2,0xa6a59f);
  for(const off of [-6.65,-4,-1.2,1.2,4,6.65]) {
    const b=z+off;
    wall(axis,6.04,b,span,.88,.25,steel);
    wall(axis,5.56,b,span,.08,.56,dark);
    box(axis,6.44,b,span,.08,.56,dark);
    if(Math.abs(off)>6)for(let j=-9;j<=9;j++) {
      box(axis+j*1.45,6.03,b,.09,.75,.49,0x77868a);
    }
  }
  for(const s of sides) {
    for(let i=-2;i<=2;i++) {
      box(axis+4.8*i,6.4,z+s*5.25,1.3,.16,.28,dark);
      box(axis+4.8*i,6.305,z+s*5.25,1.16,.045,.21,0xfff3cd);
    }
    const b=z+s*6.81;
    wall(axis,6.955,b,span,.23,.46,stone);
    for(const y of [7.54,8.05])wall(axis,y,b,span,.065,.065,steel);
    for(let x=axis-13.75;x<=axis+13.75;x+=1.25)wall(x,7.56,b,.066,1,.066,steel);
  }
  ballast(ctx.group);
  // Keep the 1520 mm gauge and orient the rails east–west. Break long
  // sections into spatial batches so the opposite bank can be culled.
  for(let a=west;a<east;a+=110) {
    const w=Math.min(east-a,110), x=a+w/2;
    box(x,6.874,z,w,.248,9.8,0x72685a);
    solid(x,6.875,z,w,.25,9.8);
    for(const track of tracks)for(const s of sides) {
      const b=track+s*.76;
      box(x,7.055,b,w,.11,.08,0x815b46);
      box(x,7.145,b,w,.07,.091,0xb7b6ac);
      solid(x,7.09,b,w,.18,.091);
    }
  }
  // Short cantilevers, ceramic insulators and lightly sagging messenger wire.
  // As on the avenues, thin overhead wire is visual only.
  const bays=20, spacing=(east-west-1)/bays;
  for(let i=0;i<=bays;i++) {
    const x=west+.5+i*spacing;
    for(const s of sides) {
      const b=z+5.88*s, line=z+2.45*s;
      wall(x,7.18,b,.66,.86,.66,stone);
      wall(x,11.31,b,.22,7.4,.22,steel);
      wall(x,14.41,b-2*s,.09,.115,4,zinc);
      pole(x,13.07,b,x,14.38,b-2.3*s,.05,steel);
      pole(x,13.87,line,x,14.38,line,.068,dark);
      for(let j=0;j<4;j++)box(x,13.98+.092*j,line,.22,.043,.22,0x647b75);
      if(i===bays)continue;
      box(x+spacing/2,12.88,line,spacing,.04,.04,dark);
      const at=t=>13.9-2.8*t*(1-t);
      for(let j=0;j<4;j++) {
        const t=j/4;
        const a=x+t*spacing;
        pole(a,at(t),line,a+spacing/4,at(t+.25),line,.022,dark);
        box(a,(12.88+at(t))/2,line,.027,at(t)-12.88,.027,dark);
      }
    }
  }
}
