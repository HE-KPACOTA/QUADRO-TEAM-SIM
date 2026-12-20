import * as THREE from 'three';

// Both the white lines and the sign poles are driven by this same table.
// A direction of +1 means that traffic arrives from the smaller coordinate.
// Requiring both centre lines to meet keeps the end of a stub road from
// cutting through a parallel block. A T has only one approach on its stem.
export function junctions(road,roads) {
  const found = new Map();
  for (const other of roads) {
    if (other.axis===road.axis || road.c<other.from || road.c>other.to) continue;
    if (other.c<road.from || other.c>road.to) continue;
    const prev = found.get(other.c);
    if (!prev || other.w>prev.w) found.set(other.c,other);
  }
  const sorted = [...found.values()].sort((a,b)=>a.c-b.c);
  return sorted.map((other,i)=>{
    const radius = other.w/2;
    const before = sorted[i-1], after = sorted[i+1];
    const room = {
      1: other.c-radius-(before ? before.c+before.w/2 : road.from),
      '-1': (after ? after.c-after.w/2 : road.to)-other.c-radius,
    };
    const arms = [1,-1].filter(dir=>room[dir]>=8);
    const corner = (road.c===other.from || road.c===other.to)
      && (other.c===road.from || other.c===road.to);
    const signals = !corner && road.main && other.main;
    const zebra = signals || (!corner && !road.main && other.main && road.w>=6);
    return {other,radius,room,arms,signals,zebra};
  });
}

// Mid-block crossings are explicitly placed in the plan. Reserve enough
// room for the roadside warning plates and the triangular road marking.
export function schoolCrossings(road,joints) {
  const places=[];
  if (road.c===0) {
    const anchor=road.axis==='x' ? -109 : 77;
    if (road.from<anchor-15 && road.to>anchor+15) places.push(anchor);
    return places;
  }
  for (const a of road.walks??[]) {
    if (!Number.isFinite(a) || a<road.from+18 || a>road.to-18) continue;
    if (joints.some(j=>Math.abs(a-j.other.c)<j.radius+(j.other.main ? 34 : 19))) continue;
    if (places.every(prev=>Math.abs(a-prev)>34)) places.push(a);
  }
  return places;
}

// Reflective paint is slightly grey, with aggregate and small flakes of
// exposed asphalt. Using a private seed keeps trees and cars independent.
function wornPaint() {
  const size = 256;
  const pixels = new Uint8Array(size*size*4);
  let seed = 16913;
  const random = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296;
  for (let i=0; i<pixels.length; i+=4) {
    const speck = 248 - random()*38 - (random()<.12 ? random()*110 : 0);
    pixels[i] = pixels[i+1] = pixels[i+2] = speck;
    pixels[i+3] = 255;
  }
  for (let n=0; n<330; n++) {
    const x = Math.floor(random()*size), y = Math.floor(random()*size);
    const r = 1 + Math.floor(random()**3*5);
    for (let dy=-r; dy<=r; dy++) for (let dx=-r; dx<=r; dx++) {
      if (dx*dx + dy*dy*1.6 > r*r*(.4+random())) continue;
      const i = 4*((x+dx & 255) + size*(y+dy & 255));
      const value = 18 + random()*74;
      pixels[i] = pixels[i+1] = pixels[i+2] = value;
    }
  }
  const map = new THREE.DataTexture(pixels,size,size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function addPaint(ctx, roads) {
  const pos = [], uv = [], colours = [], indices = [];
  const white = new THREE.Color(0xe5e2d4);
  const chalk = new THREE.Color(0xc9c9bf);
  const blue = new THREE.Color(0x398fcb);
  const amber = new THREE.Color(0xe0b342);
  const old = new THREE.Color(0xbbb9aa);
  const blueDash = new THREE.Color(0x689ab2);
  const iron = new THREE.Color(0x333635);
  const slat = new THREE.Color(0x555857);
  for (const road of roads) {
    if (road.w<6 || road.name==='3-я Бебеля') continue;
    const east = road.axis === 'x';
    const half = road.w/2;
    const boulevard = road.w>=13;
    const parking = road.w===16;
    const here = road.c===0;
    const bash = here && !east;
    const lanes = road.w>=20 ? 3 : boulevard ? 2 : 1;
    const lane = (half - (parking ? 2.28 : .23))/lanes;
    // a measures distance along the road, b is offset from its midline.
    function polygon(col, ...points) {
      const first = pos.length/3;
      for (const [a,b] of points) {
        const x = east ? a : road.c+b;
        const z = east ? road.c+b : a;
        pos.push(x,.014,z);
        uv.push(x*.485+z*.073,z*.485-x*.073);
        colours.push(col.r,col.g,col.b);
      }
      for (let i=1; i<points.length-1; i++) {
        const j = first+i;
        const a = first*3, b = j*3, c = b+3;
        const up = (pos[b+2]-pos[a+2])*(pos[c]-pos[a])-(pos[b]-pos[a])*(pos[c+2]-pos[a+2]);
        if (up>0) indices.push(first,j,j+1);
        else indices.push(first,j+1,j);
      }
    }
    function band(start,end,b,width,col=white) {
      const p = b-width*.5, q = b+width*.5;
      polygon(col,[start,p],[end,p],[end,q],[start,q]);
    }
    function stroke(a,b,c,d,width,col) {
      const scale = width/(2*Math.hypot(c-a,d-b));
      const i = (d-b)*scale, j = (a-c)*scale;
      polygon(col,[a-i,b-j],[a+i,b+j],[c+i,d+j],[c-i,d-j]);
    }
    function dashes(start,end,b,width,len,period,col) {
      for (let a=start; a<end-.3; a+=period) band(a,Math.min(end,a+len),b,width,col);
    }
    function zebra(center,length) {
      const count = Math.floor((road.w-.34)/.98);
      const gap = (road.w-.30)/count;
      for (let i=0; i<count; i++) {
        const b = (i+.5-count/2)*gap;
        band(center-length/2,center+length/2,b,gap*.49);
      }
    }
    // Kerb inlets and a cast-iron cover. These are flush markings, so the
    // ground collision plane is unchanged. Rings share edges, not faces.
    function cover(a,b) {
      const xy=(k,r)=>[a+Math.cos(k*Math.PI/10)*r,b+Math.sin(k*Math.PI/10)*r];
      for (let k=0;k<20;k++) {
        polygon(iron,xy(k,.395),xy(k+1,.395),xy(k+1,.318),xy(k,.318));
        polygon(slat,[a,b],xy(k,.318),xy(k+1,.318));
      }
    }
    function inlet(a,side) {
      const b=side*(half-.265);
      for(let i=0;i<15;i++)band(a-.315+i*.042,a-.273+i*.042,b,.32,i%2?iron:slat);
    }
    function arrow(a,b,dir) {
      const tip = a+2.42*dir;
      band(a-dir*2.45,a+dir*.82,b,.21);
      polygon(white,[tip,b],[a+dir*.82,b-.46],[a+dir*.82,b+.46]);
    }
    function caution(a,side,dir) {
      const b = side*lane*.5;
      const l = [a-1.6*dir,b-.69], r = [a-1.6*dir,b+.69], tip = [a+1.6*dir,b];
      stroke(...l,...r,.15,chalk);
      stroke(...l,...tip,.14,chalk);
      stroke(...r,...tip,.14,chalk);
      band(a-.82*dir,a+.43*dir,b,.12,chalk);
      band(a-1.18*dir,a-1.02*dir,b,.16,chalk);
    }
    function speed(a,dir,limit) {
      // Driver's-eye lettering, stretched to read at a shallow angle.
      const b=-3.19*dir;
      const transform=([x,y])=>[a-y*dir*1.86,b-x*dir*1.13];
      function path(pts,w) {
        for(let i=1;i<pts.length;i++) stroke(...transform(pts[i-1]),...transform(pts[i]),w,old);
      }
      path(Array.from({length:37},(_,i)=>[Math.cos(i*Math.PI/18),Math.sin(i*Math.PI/18)]),.10);
      path([[.18,-.46],[.28,-.54],[.46,-.54],[.56,-.44],[.56,.41],[.46,.52],[.26,.52],[.15,.42],[.15,-.38],[.18,-.46]],.135);
      if(limit===40) {
        path([[-.24,.54],[-.24,-.54],[-.62,.17],[-.08,.17]],.138);
      } else {
        path([[-.61,-.32],[-.57,-.46],[-.47,-.54],[-.27,-.54],[-.18,-.46],[-.17,-.28],[-.23,-.13],[-.61,.39],[-.61,.5],[-.1,.5]],.133);
      }
    }
    function hump(a) {
      // Entire row is raised. The painted chequers sit on the approach.
      const extent=road.w-.46;
      ctx.box(road.c,.024,a,extent,.063,.48,0x353639);
      ctx.solid(road.c,.024,a,extent,.063,.48);
      for(const s of [-1,1]) {
        ctx.box(road.c,.018,a+s*.258,extent,.042,.110,0x4c4947);
        for(let i=0;i<42;i++) {
          const b=(i-20.5)*extent/42;
          const stripe=a+s*(.34+.236*(i%2));
          band(stripe,stripe+s*.222,b,.34,i%3?white:chalk);
          ctx.box(road.c+b,.058,a+s*.151,.205,.013,.105,i%2?0xd4aa36:0x9b843c);
        }
      }
    }
    function island(start,end) {
      const points=[[0,.135],[48,.135],[67,.78],[118,.78],[146,.135],[255,.135]];
      for(let i=1;i<points.length;i++){
        const [u,h]=points[i-1], [v,k]=points[i];
        const from=Math.max(start,u), to=Math.min(end,v);
        if(to<=from) continue;
        const radius=x=>h+(k-h)*(x-u)/(v-u);
        for(const s of [-1,1]) stroke(from,s*radius(from),to,s*radius(to),.125,white);
        const first=1.6+Math.ceil((from-.85)/2.62)*2.62;
        for(let a=first;a<to-.82;a+=2.62) {
          const w=radius(a)-.035;
          if(w>.25)stroke(a-w,-w,a+w,w,.23,white);
        }
      }
    }
    function curb(isStart,side) {
      const low=isStart?12:81, high=isStart?72:232;
      const stop=side<0?107:49;
      const drive=side<0?[63,123,183]:[30,62,178];
      const edge=side*(half-2.28);
      for(let z=low;z<high;z+=1.75) {
        if(Math.abs(z-stop)<10 || (z>68 && z<89) || drive.some(d=>Math.abs(d-z)<3.35))continue;
        band(z,z+.69,edge,.10,blueDash);
      }
      for(let z=low+3;z<high;z+=6.12) {
        if(Math.abs(z-stop)<10 || (z>68 && z<89) || drive.some(d=>Math.abs(d-z)<3.35))continue;
        band(z-.044,z+.044,side*(half-1.10),1.85,old);
      }
      for(let z=low+9;z<high;z+=22) {
        if (drive.some(d=>Math.abs(d-z)<3.35))continue;
        const b=side*(half-.225);
        band(z-.32,z+.32,b,.335,iron);
        for(let i=-3;i<=3;i++)band(z+.085*i-.018,z+.085*i+.018,b,.29,slat);
      }
    }
    // Signal posts are 5.25 m before the start of the cross street. The
    // opposite plate stands 3.4 m farther along the same crossing.
    const breaks = [];
    const joints = junctions(road,roads);
    for (const j of joints) {
      const {other,radius,arms,signals,room} = j;
      if (!j.zebra) {
        breaks.push([other.c-radius-.35,other.c+radius+.35]);
        // Keep the main street legible at a minor T. The short white ticks
        // lie across the mouth only, never on the opposite kerb.
        if (road.main && arms.length===2) {
          const a=other.c-radius+.08, b=other.c+radius-.08;
          dashes(a,b,0,.12,1.05,2.1,chalk);
          if (other.from<road.c) dashes(a,b,-half+.17,.12,.43,1.05,chalk);
          if (other.to>road.c) dashes(a,b,half-.17,.12,.43,1.05,chalk);
        }
        continue;
      }
      breaks.push([other.c-radius-5.73,other.c+radius+5.73]);
      for (const dir of arms) {
        const x = other.c - dir*radius;
        const side = east ? dir : -dir;
        zebra(x-dir*3.55,3.22);
        const line = x-dir*7.15;
        if (signals) band(line-.185,line+.185,side*(half+.08)/2,half-.5);
        else if (room[dir]>=21) {
          // A painted row of give-way triangles on a minor approach.
          for(let offset=.36;offset<half-.18;offset+=.60) {
            const b=side*offset;
            polygon(white,[line,b-.22],[line,b+.22],[line-.57*dir,b]);
          }
        }
        if (boulevard && room[dir]>=36) for (let i=0; i<lanes; i++) {
          arrow(x-dir*14.75,side*lane*(i+.5),dir);
          if(bash && other.c===0 && dir===-1 && i===0) {
            band(32.4,34.8,side*lane*.5,.18);
            const c=side*lane*.5;
            stroke(32.4,c,31.9,c-.73,.18,white);
            polygon(white,[31.9,c-1.07],[31.58,c-.57],[32.31,c-.57]);
          }
        }
        // Dotted guidance through the intersection, omitted on smaller roads.
        if (arms.length===2 && (road.c===0 || (east?road.c===255:road.c===-175)) &&
            (other.c===0 || (east?other.c===-175:other.c===255))) {
          dashes(other.c-radius+.44,other.c+radius-.38,side*(half-.26),.165,.46,1.05,chalk);
          if (boulevard) dashes(other.c-radius+.7,other.c+radius-.58,side*lane,.132,.52,1.48,chalk);
        }
      }
    }
    for (const mid of schoolCrossings(road,joints)) {
      zebra(mid,3.52);
      breaks.push([mid-2.36,mid+2.36]);
      if (bash) {
        hump(71.1);
        hump(82.9);
        speed(16.1,1,40);
        speed(65.8,1,20);
        speed(88.2,-1,20);
        speed(145,-1,40);
      } else for (const dir of [-1,1]) caution(mid-12.5*dir,east?dir:-dir,dir);
    }
    function run(start,end) {
      if (end-start<1) return;
      if (bash && start>0 && end<255) {
        // The narrow single-lane school zone widens toward each junction.
        island(start,end);
        const first=start<77;
        if(first) {
          band(start,27,lane,.126);
          dashes(28,52,lane,.12,2.1,7.1,chalk);
        } else {
          dashes(195,228,-lane,.12,2.25,7.1,chalk);
          band(230,end,-lane,.126);
        }
        for(const side of [-1,1])curb(first,side);
        return;
      }
      for (let a=start+17; a<end-13; a+=36) {
        inlet(a,-1);
        inlet(a+6,1);
        if (a>start+20 && a<end-19) cover(a-3,lane*.31);
      }
      if (!road.main) return;
      if (boulevard) {
        for (const side of [-1,1]) band(start,end,.135*side,.125);
      } else {
        const t = Math.min(12,(end-start)/2);
        band(start,start+t,0,.126,chalk);
        band(end-t,end,0,.126,chalk);
        dashes(start+t+2,end-t-1,0,.13,2.7,8.1,chalk);
      }
      for (const side of [-1,1]) {
        for (let n=1; n<lanes; n++) {
          const b = side*n*lane;
          const t = Math.min(10,(end-start)/2);
          band(start,start+t,b,.12,chalk);
          band(end-t,end,b,.12,chalk);
          dashes(start+t+1.5,end-t-.8,b,.12,2.3,7.1,chalk);
        }
        if (!parking) continue;
        // White ticks and short blue dividers at the kerb, clear of the stops.
        const s = side<0?107:49;
        const edge = side*(half-2.28);
        for (let a=start+16; a+5.8<end-14; a+=6.2) {
          if (a+6>s-11 && a<s+11) continue;
          dashes(a,a+6.05,edge,.10,.55,1.55,chalk);
          band(a-.05,a+.05,edge+side*.40,.8,blue);
          band(a-.05,a+.05,side*(half-.48),.72,blue);
        }
      }
    }
    let previous = road.from;
    for (const [left,right] of breaks.sort((a,b)=>a[0]-b[0])) {
      run(previous,left);
      previous = Math.max(previous,right);
    }
    run(previous,road.to);
    if (bash && road.from<39 && road.to>117) {
      for (const side of [-1,1]) {
        const stop = side<0?107:49;
        const a = side*(half-.30), b = side*(half-2.06);
        for (let k=stop-9; k<stop+9; k+=3) {
          stroke(k,a,k+1.5,b,.13,amber);
          stroke(k+1.5,b,k+3,a,.13,amber);
        }
      }
    }
  }
  if (!pos.length) return;
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  mesh.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  mesh.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  const paint = new THREE.Mesh(mesh, new THREE.MeshLambertMaterial({
    vertexColors:true, map:wornPaint(), polygonOffset:true,
    polygonOffsetFactor:-.25, polygonOffsetUnits:-1,
  }));
  paint.receiveShadow = true;
  paint.name = 'Savok / lane paint';
  ctx.group.add(paint);
}
