import * as THREE from 'three';
import { roads, yards, lanes, paths, buildings, seed } from './plan.js';
import { roadBox } from './life.js';

function texture(size,draw,linear=false) {
  const page=document.createElement('canvas');
  page.width=page.height=size;
  draw(page.getContext('2d'),size);
  const tex=new THREE.CanvasTexture(page);
  if (!linear) tex.colorSpace=THREE.SRGBColorSpace;
  tex.anisotropy=4;
  tex.wrapS=tex.wrapT=linear ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  return tex;
}

// A static contact layer keeps cars, foliage and walls grounded beyond the
// moving high-resolution shadow frustum. Metres are shared across materials.
const shadowSpan=2048, shadowZ=-290;
function shade(trees,cars) {
  const rand=seed(7544);
  return texture(4096,(g,size)=>{
    g.fillStyle='white';g.fillRect(0,0,size,size);
    g.translate(size/2,size/2);
    g.scale(size/shadowSpan,size/shadowSpan);
    g.translate(0,-shadowZ);
    for(const b of buildings) {
      for (let j=4;j>0;j--) {
        g.fillStyle='rgba(25,30,40,.095)';
        g.fillRect(b.x-b.w*.5-j*.64,b.z-b.d*.5-j*.64,b.w+j*1.28,b.d+j*1.28);
      }
    }
    function oval(x,z,rx,rz,a) {
      g.fillStyle='rgba(16,28,47,'+a+')';
      g.beginPath();g.ellipse(x,z,rx,rz,0,0,6.284);g.fill();
    }
    for (const {x,z,yaw} of cars) {
      g.save();g.translate(x,z);g.rotate(-yaw);
      for(let j=4;j>=0;j--) {
        g.fillStyle='rgba(8,15,32,.23)';
        g.fillRect(-1-j*.12,-2.16-j*.11,2+j*.24,4.32+j*.22);
      }
      g.restore();
    }
    const leaves=Array.from({length:6},()=>{
      const c=document.createElement('canvas');c.width=c.height=64;
      const p=c.getContext('2d');
      for (let k=0;k<200;k++) {
        const a=rand()*6.284, s=24*Math.sqrt(rand());
        const x=32+s*Math.cos(a),z=32+s*Math.sin(a);
        p.fillStyle='rgba(0,13,35,.12)';
        p.beginPath();p.arc(x,z,.9+rand()*5.9,0,6.284);p.fill();
      }
      return c;
    });
    for(const {x,z,h,kind} of trees) {
      const r=h*(kind==='bush'?.9:kind==='poplar'?.25:.41);
      oval(x,z,r*.72,r*.63,.085);
      oval(x,z,.45+r*.18,.4+r*.16,.23);
      const tx=x+.42*h,tz=z-.27*h;
      if(h>4) {
        g.beginPath();g.moveTo(x,z);g.lineTo(tx,tz);
        g.lineWidth=.25;g.strokeStyle='rgba(10,18,40,.21)';g.stroke();
      }
      g.drawImage(leaves[Math.floor(rand()*6)],tx-r,tz-r*.94,r*2,r*1.88);
    }
  },true);
}

function grain(kind) {
  const grass=kind===0, street=kind===1;
  const rand=seed(1907+kind);
  return texture(512,(g,n)=>{
    const im=g.createImageData(n,n);
    const grid=Array.from({length:1024},()=>rand()-.5);
    function noise(x,z,scale) {
      const i=Math.floor(x/scale), j=Math.floor(z/scale);
      const a=x/scale-i,b=z/scale-j;
      const sample=(u,v)=>grid[(u%(n/scale))+(v%(n/scale))*32];
      return (1-b)*(sample(i,j)*(1-a)+sample(i+1,j)*a)+
        b*(sample(i,j+1)*(1-a)+sample(i+1,j+1)*a);
    }
    const color=grass?[113,139,65]:street?[109,106,103]:[154,149,140];
    for(let i=0;i<n*n;i++) {
      const u=i%n, v=Math.floor(i/n);
      const blotch=noise(u,v,128)*.7+noise(u,v,32)*.65+noise(u,v,16)*.5;
      const d=(rand()-.5)*(grass?60:street?37:30)+blotch*(grass?43:13);
      im.data[4*i]=color[0]+d;
      im.data[4*i+1]=color[1]+d+(grass?rand()*10-4:0);
      im.data[4*i+2]=color[2]+d*(grass?.7:1);
      im.data[4*i+3]=255;
    }
    g.putImageData(im,0,0);
    if(grass) {
      for(let i=0;i<18000;i++) {
        const x=rand()*n,z=rand()*n;
        g.strokeStyle=i%2?'#31422666':'#e5e79855';
        g.beginPath();g.moveTo(x,z);g.lineTo(x+rand()*3-1.5,z+rand()*5);g.stroke();
      }
    } else {
      for(let i=0;i<(street?5:3);i++) {
        let x=rand()*n,y=rand()*n;
        g.beginPath();g.moveTo(x,y);
        for(let j=0;j<20;j++)g.lineTo(x+=3+rand()*4,y+=rand()*9-4);
        g.strokeStyle='#33292340';g.lineWidth=.8;g.stroke();
      }
      if(!street) {
        // Stagger the joints of 50 × 25 cm pavers, including at the
        // repeated edges of the eight-metre texture.
        for(let i=0;i<n;i+=16) {
          g.fillStyle='#594c4561';
          g.fillRect(0,i,n,1);
          for(let j=i%32-32;j<n;j+=32) {
            g.fillStyle=rand()<.5?'#513b2810':'#faf2d415';
            g.fillRect(j+1,i+1,31,15);
            g.fillStyle='#594c4552';
            g.fillRect(j,i,1,16);
            g.fillStyle='#fff9e42d';
            g.fillRect(j+1,i+1,31,1);
          }
        }
      }
    }
  });
}

export function addGround(ctx,trees,cars) {
  const shadow=shade(trees,cars),layers=[[],[],[]];
  const rect=(kind,x,z,w,d,y)=>layers[kind].push({x,z,w,d,y});
  rect(0,0,0,4150,4150,-.015);
  rect(1,-82,-1135,16,10,0);
  // Service apron beside the market and its return to the south gallery.
  rect(1,57.5,367,16.9,45,-.003);
  rect(1,57.5,393,5.6,22,-.003);
  rect(1,61.7,402,13.8,5.6,-.003);
  // Paved car bays outside the kerbs, including the short yard aprons.
  for(const a of cars) {
    if(Math.abs(a.x)<8 || Math.abs(a.z-255)<6.5 || Math.abs(a.x-478)<12)continue;
    const cross=Math.abs(Math.sin(a.yaw))>.5;
    rect(1,a.x,a.z,cross?5.8:3.1,cross?3.1:5.8,-.003);
  }
  for(const [x,z,w,d] of yards)rect(1,x,z,w,d,-.004);
  for(const [x,z,w,d] of lanes)rect(1,x,z,w,d,-.003);
  for(const b of buildings) {
    if(!b.detail)continue;
    rect(2,b.x,b.z,b.w+2.55,b.d+2.55,.002);
  }
  // Sunlit lanes around the school, paths in the park, and driveways.
  for(const [x,z,w,d] of [
    ...paths,
    [-316,237.8,2.7,21.6],[-316,231.25,4.4,3.8],
    [-331,300,17.4,1.8],[-337.7,300,2.8,4.8],
    [-154,29,4,43],[-109,11,5,12],[-91,51,4,40],[-99,49,116,3],[-66,29,3,44],
    [-65,-14,6,22],[-111,-10,5,18],[-17,156,1.5,46],[20,103,2,85],
    [-215,10.4,14,9],[-96,268,107,8],[-187,207,7,45],[-46.3,251,12,2],[-190,238,23,2],
    [-154,237,2,26],[-179,241,16,2],[-165,18,3,20],[-193,26,18,2],
    [-40,81,1.65,66],
    ...[140,156,172].map(z=>[-37.7,z,8.5,2.1]),
    ...[71.81,87.44,103.06].map(z=>[-38.2,z,6,2.1]),
    ...[96.9,113.21,129.53,145.84].map(z=>[-55,z,2.3,2.2]),
    ...[183.32,199.37,215.42,231.47].map(z=>[-52.6,z,3.4,2.1]),
    ...[191.53,207.58,223.63,239.68].map(z=>[-32.15,z,6,2.2]),
    [132,-34,22,4],[269,-151,112,3],[289,-119,3,94],[254,-118,73,3],
    [245,-135,3,76],[265,-86,43,3],[268,-90,3,132],[-164,-95,3,82],
    [-309,90,64,3],[-284,80,3,53],[-353,149,3,141],[-368,150,3,155],
    [13.5,179,10,7],[11.8,62,7.8,2],[20,236,16,24],[-161,67,13,7],[-134,191,55,3],
  ]) rect(2,x,z,w,d,.003);
  for (const road of roads) {
    // At ground level this is a shared, kerb-lined lane. It has no continuous
    // raised pavement. The courtyard module places the individual kerbs.
    if (road.name==='3-я Бебеля') {
      const {x,z,w,d}=roadBox(road);
      rect(1,x,z,w,d,0);
      continue;
    }
    const {x,z,w,d}=roadBox(road);
    rect(1,x,z,w,d,0);
    const east=road.axis==='x', side=road.main?2.9:1.75, a=road.w/2;
    for(const sign of [-1,1]) {
      const cut=[];
      for(const r of roads) {
        if(r.axis===road.axis || road.c<r.from || road.c>r.to || r.c<road.from || r.c>road.to) continue;
        // A T junction interrupts only the pavement on the joining side.
        if ((sign>0 ? r.to : r.from)===road.c) continue;
        cut.push([r.c-r.w/2-.38,r.c+r.w/2+.38]);
      }
      // A driveway reaches the carriageway through a lowered apron.
      // Test its projection on this side, ignoring parallel service lanes.
      for(const [x,z,w,d] of lanes) {
        const pos=east?x:z, width=east?w:d, reach=east?d:w;
        if(width<2.8 || width>9 || width>reach || pos<=road.from || pos>=road.to) continue;
        const outward=sign*((east?z:x)-road.c);
        if(outward-reach/2>a+side+.25 || outward+reach/2<a+side-.15) continue;
        // Dedicated apron meshes already match the reference courtyard.
        if(road.c===0 && (east ? pos>=-175 && pos<=0 : pos>=0 && pos<=255)) continue;
        const half=width/2+.21, b=road.c+sign*(a+side/2);
        cut.push([pos-half,pos+half]);
        rect(1,east?pos:b,east?b:pos,east?2*half:side+.6,east?side+.6:2*half,-.003);
      }
      if(road.c===0) {
        const drive=east?(sign<0?[-65,-109]:[-109]):(sign<0?[123]:[30,60,179]);
        for (const pos of drive) {
          const opening=pos===123?3.7:2.55;
          cut.push([pos-opening,pos+opening]);
        }
      }
      cut.sort((p,q)=>p[0]-q[0]);cut.push([road.to,road.to]);
      let prev=road.from;
      for(const [end,after] of cut) {
        const len=Math.min(road.to,end)-prev;
        if(len>.1) {
          const mid=prev+len*.5, b=road.c+sign*(a+side*.5);
          const sx=east?mid:b,sz=east?b:mid,sw=east?len:side,sd=east?side:len;
          rect(2,sx,sz,sw,sd,.09);
          ctx.solid(sx,.033,sz,sw,.114,sd);
          for(const [off,tint] of [[.075,0xbfb9af],[side-.075,0x959084]]) {
            const edge=road.c+sign*(a+off);
            ctx.box(east?mid:edge,.043,east?edge:mid,east?len:.15,.114,east?.15:len,tint);
          }
          for(const pos of [prev+.036,prev+len-.036]) {
            ctx.box(east?pos:b,.036,east?b:pos,east?.07:side,.1,east?side:.07,0x98948f);
          }
        }
        prev=Math.max(prev,after);
      }
    }
  }
  for(const [kind,batch] of layers.entries()) {
    const position=[],uv=[];
    const scale=[6,10,8][kind];
    for(const {x,z,w,d,y} of batch) {
      for (const [i,j] of [[-1,-1],[-1,1],[1,1],[-1,-1],[1,1],[1,-1]]) {
        const xx=x+w*i*.5, zz=z+d*j*.5;
        position.push(xx,y,zz);uv.push(xx/scale,zz/scale);
      }
    }
    const geom=new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
    geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geom.computeVertexNormals();
    const tex=grain(kind);
    // Shared UVs prevent seams where paths meet. Additional octave at an
    // oblique angle reduces repetition when viewed from above.
    const mat=new THREE.MeshLambertMaterial({map:tex});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.contactSheet={value:shadow};
      shader.fragmentShader='uniform sampler2D contactSheet;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>',`#include <map_fragment>
        vec2 XZ = vMapUv * ${scale.toFixed(1)};
        vec2 contactUv = vec2(0.5) + (XZ - vec2(0.,${shadowZ.toFixed(1)}))
          * vec2(1.,-1.) / ${shadowSpan.toFixed(1)};
        vec3 contact = texture2D(contactSheet,contactUv).rgb;
        vec3 d = texture2D(map,mat2(.26,.17,-.17,.26)*vMapUv).rgb;
        diffuseColor.rgb *= contact * (0.68 + d*${kind===0?'vec3(1.75,1.2,5.)':kind===1?'vec3(2.0)':'vec3(1.0)'});
        `);
    };
    mat.customProgramCacheKey=()=> 'savok-surface-'+kind;
    const mesh=new THREE.Mesh(geom,mat);
    mesh.name='Савок / '+['газоны','асфальт','тротуары'][kind];
    // Tile layers are drawn in cartographic order. Millimetre offsets
    // alone cause distant grass to win the depth test from low FPV angles.
    mesh.renderOrder=-100+kind;
    mat.depthWrite=false;
    mesh.receiveShadow=true;
    ctx.group.add(mesh);
  }
}
