import { addFronts } from './fronts.js';
import { addCampus } from './campus.js';
import { addYards } from './yards.js';
import { addLandmarks } from './landmarks.js';
import { addBend } from './bend.js';
import { addRail } from './rail.js';
import * as THREE from 'three';
import { buildings, roads, pads, bounds, seed, sites, shops } from './plan.js';
import { landscape } from './life.js';
import { lights } from './light.js';
import { addSport } from './sport.js';
import { addHouses } from './houses.js';
import { addStreet } from './street.js';
import { addFences } from './fences.js';
import { addTrees } from './trees.js';
import { addAutos } from './autos.js';
import { addGround } from './ground.js';
import { addCommerce } from './commerce.js';
import { addPlaycourt } from './playcourt.js';
import { addCourt } from './courtyard.js';
import { addPaint } from './paint.js';

// Spatial batches for repetitive solid details. Buildings and map-specific
// atlases have their own batches. Box axes follow the game's +Y convention.
function batch(ctx) {
  const m=new THREE.Matrix4(),axis=new THREE.Vector3(0,1,0),vec=new THREE.Vector3();
  const loc=new THREE.Vector3(),scale=new THREE.Vector3(),q=new THREE.Quaternion();
  const box=new THREE.BoxGeometry(),pole=new THREE.CylinderGeometry(1,1,1,7);
  const material=new THREE.MeshLambertMaterial();
  const bins=new Map();
  function add(shape,x,y,z,w,h,d,color,rot) {
    if(!(w>0 && h>0 && d>0)) return;
    const id=[shape.id,Math.floor((x+120)/220),Math.floor((z+75)/220)].join('/');
    if(!bins.has(id))bins.set(id,{shape,matrices:[],colors:[]});
    const b=bins.get(id);
    m.compose(loc.set(x,y,z),rot,scale.set(w,h,d)).toArray(b.matrices,b.matrices.length);
    b.colors.push(color);
  }
  ctx.box=(x,y,z,w,h,d,color,yaw=0)=>add(box,x,y,z,w,h,d,color,q.setFromAxisAngle(axis,yaw));
  ctx.pole=(x,y,z,a,b,c,r,color)=>{
    vec.set(a-x,b-y,c-z);
    const length=vec.length();
    add(pole,(x+a)/2,(y+b)/2,(z+c)/2,r,length,r,color,q.setFromUnitVectors(axis,vec.normalize()));
  };
  const detail=[];
  ctx.track(camera=>{
    const v=camera.matrixWorld.elements;
    for(const obj of detail) {
      const {center:p,radius:r}=obj.boundingSphere;
      obj.visible=(v[12]-p.x)**2+(v[14]-p.z)**2 < (r+334)**2;
    }
  });
  return ()=>{
    const c=new THREE.Color();
    for(const b of bins.values()) {
      const obj=new THREE.InstancedMesh(b.shape,material,b.colors.length);
      obj.name='Савок / детали квартала';
      obj.instanceMatrix.array.set(b.matrices);
      b.colors.forEach((v,i)=>obj.setColorAt(i,c.set(v)));
      obj.castShadow=obj.receiveShadow=true;
      obj.computeBoundingSphere();
      detail.push(obj);
      ctx.group.add(obj);
    }
    bins.clear();
  };
}

export function makeCity(id='bash') {
  const group=new THREE.Group(),colliders=[],reserved=[],callbacks=[];
  group.name='Савок';
  const ctx={
    rand:seed(),group,
    track:fn=>callbacks.push(fn),
    reserve:(x,z,w,d)=>reserved.push({x,z,w,d}),
    solid(x,y,z,w,h,d,yaw=0) {
      colliders.push({x,y,z,hx:w*.5,hy:h*.5,hz:d*.5,yaw,c:Math.cos(yaw),s:Math.sin(yaw),
        rb:Math.hypot(w*.5,h*.5,d*.5)+.5});
    },
  };
  const finish=batch(ctx);
  for(const b of buildings)ctx.solid(b.x,b.h*.5,b.z,b.w,b.h,b.d);
  addFronts(ctx,buildings,shops);
  addHouses(ctx,buildings.filter(b=>b.kind!=='market'));
  addCommerce(ctx,buildings);
  addCourt(ctx);
  addPlaycourt(ctx);
  addStreet(ctx,roads);
  addFences(ctx);
  addSport(ctx);
  addLandmarks(ctx);
  addCampus(ctx);
  addYards(ctx,sites);
  addRail(ctx);
  ctx.reserve(-42,-479,118,121);
  for(const [x,z,w,d] of [[56,-83,78,126],[-134,-42,18,36],[-306,84,35,22]])ctx.solid(x,0,z,w,.06,d);
  const {trees,cars}=landscape(reserved);
  addAutos(ctx,cars);
  for(const a of cars) {
    const h=({suv:1.75,van:2,hatch:1.49})[a.type]??1.43;
    ctx.solid(a.x,.41,a.z,1.84,.77,4.52,a.yaw);
    ctx.solid(a.x+.21*Math.sin(a.yaw),.4+h/2,a.z+.21*Math.cos(a.yaw),1.68,h-.8,2.85,a.yaw);
  }
  addTrees(ctx,trees);
  for(const t of trees) {
    if(t.kind==='bush')continue;
    const d=t.h*(t.kind==='birch'?.022:.032);
    ctx.solid(t.x,t.h*.28,t.z,d,t.h*.56,d);
  }
  addGround(ctx,trees,cars);
  addPaint(ctx,roads);
  addBend(ctx);
  finish();
  const pad=pads.find(p=>p.id===id)??pads[0];
  const spawn={x:pad.x,z:pad.z,yaw:pad.yaw,ground:pad.id==='oval'?.03:0};
  const marker={type:'pad',x:spawn.x,z:spawn.z,k:1,yaw:spawn.yaw,y:spawn.ground};
  const up=new THREE.Vector3(0,1,0);
  let quality;
  return {
    doc:{name:'Савок',list:[marker]}, spawn, colliders,
    scenery:{buildings,roads,trees,cars,group,sites,shops},
    terrain:{getHeight:()=>0,getNormal:()=>up},
    attach(scene,renderer,preset) {
      scene.add(group);
      renderer.shadowMap.enabled=true;
      renderer.shadowMap.type=THREE.PCFSoftShadowMap;
      quality=lights(scene,callbacks);
      quality(preset);
    },
    applyQuality(preset){quality?.(preset);},
    update(){},
    outside({x,z,y}) {
      return x<bounds.minX||x>bounds.maxX||z<bounds.minZ||z>bounds.maxZ||y< -1;
    },
  };
}
