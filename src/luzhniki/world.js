import * as THREE from 'three';
import { mulberry32 } from '../world/noise.js';
import { makePropDisc } from '../world/textures.js';
import { getPad } from './entry.js';
import { addPark } from './park.js';
import { addFacade } from './facade.js';
import { addRoof } from './roof.js';
import { addStands } from './stands.js';
import { addPitch } from './pitch.js';
import { twilight } from './twilight.js';

// Base geometry is shared. Only a matrix and an RGB multiplier are stored per
// repeated part. The baked side tint keeps beams legible without shadow maps.
function batches(ctx) {
  const box = new THREE.BoxGeometry(), pole = new THREE.CylinderGeometry(1,1,1,6);
  for (const shape of [box,pole]) {
    const n = shape.attributes.normal;
    const color = [];
    for (let i=0; i<n.count; i++) {
      const t = shape===pole ? .86 + .14*n.getX(i) : .90 + n.getY(i)*.10 - Math.abs(n.getX(i))*.13;
      color.push(t,t,t);
    }
    shape.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  }
  const sets = new Map(), pos = new THREE.Vector3(), size = new THREE.Vector3();
  const rot = new THREE.Quaternion(), matrix = new THREE.Matrix4(), tint = new THREE.Color();
  const vertical = new THREE.Vector3(0,1,0), direction = new THREE.Vector3();
  function store(shape,x,y,z,w,h,d,rgb) {
    if (!(w>0 && h>0 && d>0)) return;
    const key = [shape.id,Math.round(x/150),Math.round(z/150)].join('/');
    if (!sets.has(key)) sets.set(key,{shape,matrices:[],colors:[]});
    const { matrices, colors } = sets.get(key);
    matrix.compose(pos.set(x,y,z),rot,size.set(w,h,d)).toArray(matrices,matrices.length);
    tint.set(rgb).toArray(colors,colors.length);
  }
  ctx.box = (x,y,z,w,h,d,color,yaw=0) => {
    rot.setFromAxisAngle(vertical,yaw);
    store(box,x,y,z,w,h,d,color);
  };
  ctx.pole = (x,y,z,a,b,c,r,color) => {
    direction.set(a-x,b-y,c-z);
    const length = direction.length();
    rot.setFromUnitVectors(vertical,direction.normalize());
    store(pole,(a+x)/2,(b+y)/2,(c+z)/2,r,length,r,color);
  };
  return () => {
    const material = new THREE.MeshBasicMaterial({vertexColors:true});
    for (const b of sets.values()) {
      const mesh = new THREE.InstancedMesh(b.shape,material,b.colors.length/3);
      mesh.name = 'Лужники / '+ctx.part;
      mesh.instanceMatrix.array.set(b.matrices);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(b.colors),3);
      mesh.computeBoundingSphere();
      ctx.group.add(mesh);
    }
    sets.clear();
  };
}

export function makeStadium(point,cfg) {
  const spawn = getPad(point);
  const group = new THREE.Group(), colliders = [], trackers = [], settings = [];
  group.name = 'Лужники';
  const ctx = {
    group, track:fn=>trackers.push(fn), onQuality:fn=>settings.push(fn),
    solid(x,y,z,w,h,d,yaw=0) {
      if (!(w>0 && h>0 && d>0 && Number.isFinite(x+y+z+w+h+d+yaw))) {
        throw new RangeError('Bad geometry in '+ctx.part);
      }
      colliders.push({x,y,z,hx:w*.5,hy:h*.5,hz:d*.5,yaw,c:Math.cos(yaw),s:Math.sin(yaw),
        rb:Math.hypot(w*.5,h*.5,d*.5)+.5});
    },
  };
  const finish = batches(ctx);
  // One random stream per part. Changes to the grass never move park props.
  const parts = [
    ['газон',addPitch], ['трибуны',addStands], ['фасад',addFacade],
    ['кровля',addRoof], ['парк',addPark],
  ];
  for (const [i,[name,add]] of parts.entries()) {
    ctx.part = name;
    ctx.rand = mulberry32(19560731+i);
    add(ctx);
    finish();
  }
  const up = new THREE.Vector3(0,1,0);
  const pad = {type:'pad',x:spawn.x,z:spawn.z,k:1,yaw:spawn.yaw,y:spawn.ground};
  let seconds = 0;
  function applyQuality(preset) {
    const name = Object.keys(cfg.graphics.presets).find(k=>cfg.graphics.presets[k]===preset)
      ?? cfg.graphics.quality;
    for (const fn of settings) fn(name);
  }
  return {
    doc:{name:'Лужники',list:[pad]}, spawn, colliders,
    scenery:{group}, textures:{propDisc:makePropDisc()},
    terrain:{getHeight:()=>0,getNormal:()=>up},
    attach(scene,renderer) {
      renderer.shadowMap.enabled = false;
      twilight(scene);
      scene.add(group);
      const before = scene.onBeforeRender;
      scene.onBeforeRender = function(renderer,scene,camera,...args) {
        before?.call(this,renderer,scene,camera,...args);
        for (const fn of trackers) fn(camera,seconds);
      };
      applyQuality(cfg.graphics.presets[cfg.graphics.quality]);
    },
    applyQuality,
    update(now) { seconds=now; },
    outside({x,y,z}) { return Math.abs(x)>325 || Math.abs(z)>280 || y< -1 || y>250; },
  };
}
