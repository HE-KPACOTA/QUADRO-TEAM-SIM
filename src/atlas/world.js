import * as T from 'three';
import { makePropDisc } from '../world/textures.js';
import { atlasSpawn } from './entry.js';
import { daylight } from './day.js';

export async function makeAtlas(doc,cfg) {
  const spawn=atlasSpawn(doc);
  const mill=doc.type==='zabroshka';
  const group=new T.Group();
  group.name=doc.name;
  const colliders=[];
  function box(x,y,z,w,h,d,yaw=0) {
    if (![x,y,z,w,h,d,yaw].every(Number.isFinite) || Math.min(w,h,d)<.001) {
      throw new RangeError('Bad geometry in '+doc.name);
    }
    const hx=w*.5, hy=h*.5, hz=d*.5;
    colliders.push({x,y,z,hx,hy,hz,yaw,c:Math.cos(yaw),s:Math.sin(yaw),rb:Math.hypot(hx,hy,hz)+.5});
  }
  const tier = p => p === cfg.graphics.presets.low ? 'low' : p === cfg.graphics.presets.medium ? 'medium' : 'high';
  const preset=cfg.graphics.presets[cfg.graphics.quality];
  const [build,contact,grade]=mill ?
    await import('./mill.js').then(m=>[m.buildMill,undefined,m.millGrade]) :
    await Promise.all([import('./drift.js').then(m=>m.buildDrift),import('./contact.js').then(m=>m.hitCar)]);
  const sceneMap=build(group,box,tier(preset));
  const pad={type:'pad',x:spawn.x,z:spawn.z,k:1,yaw:spawn.yaw,y:spawn.ground};
  const up=new T.Vector3(0,1,0);
  let quality;
  function applyQuality(p) {
    quality?.(p);
    sceneMap?.setQuality?.(tier(p));
  }
  return {
    doc:{name:doc.name,list:[pad]}, venue:doc.type, point:doc.point,
    spawn,colliders,scenery:{group},textures:{propDisc:makePropDisc()},
    // The global OFS plane must remain below the ramp and lower floor even
    // when the next checkpoint is on the tower. The visible grade stays 0.
    terrain:{physicsFloor:mill ? -6 : 0,getHeight:grade || (()=>0),getNormal:()=>up},
    attach(scene,renderer) {
      scene.add(group);
      quality=daylight(scene,renderer,mill);
      applyQuality(preset);
    },
    applyQuality,
    update(now,pos,simTime) { sceneMap?.update?.(simTime ?? 0); },
    contact,
    outside({x,y,z}) {
      return Math.abs(x-86)>240 || Math.abs(z-56)>196 || y< -5.75 || y>200;
    },
  };
}
