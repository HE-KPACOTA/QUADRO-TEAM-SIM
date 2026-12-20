import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Quaternion, Vector3 } from 'three';
import { DroneModel } from '../../src/drone/DroneModel.js';
import { motorIndex } from '../../src/drone/hangarBlades.js';

function setup() {
  const model = new DroneModel({}, 'moth26');
  const scene = new Scene();
  scene.add(model.group);
  const rotors = Array.from({length:4},()=>({
    scale:1,
    geometry:Array.from({length:3},()=>({extent:100})),
  }));
  const quad = { armed:true, motor:.7, pos:new Vector3(2,.2,3), quat:new Quaternion(),
    hangar:{powerOff:false, fire:'off', rotors} };
  return {model, scene, quad, rotors};
}

test('Винты · М2 спереди справа, работает отдельная лопасть, исправный профиль цел', () => {
  const {model, quad, rotors} = setup();
  const i = model.blades.findIndex(g=>g.position.x>0 && g.position.z<0);
  assert.equal(motorIndex(model.blades[i],i,false),1);
  assert.equal(motorIndex(model.blades[i],0,true),0);
  const m2 = model.blades[i], mould = m2.children[0].geometry;
  const original = mould.attributes.position.array.slice();
  rotors[1].geometry = [{extent:100}, {extent:72,bend:28,twist:8,drift:11}, {extent:0}];
  model.update(quad,1/60);
  assert.deepEqual(m2.children.map(f=>f.visible), [true,true,false]);
  assert.equal(m2.children[0].geometry,mould);
  assert.notEqual(m2.children[1].geometry,mould);
  assert.ok(m2.children[1].geometry.attributes.position.array.every(Number.isFinite));
  assert.notDeepEqual(m2.children[1].geometry.attributes.position.array,original);
  assert.deepEqual(mould.attributes.position.array,original);
  assert.equal(model.blades.filter(g=>g.visible).length,1);
  assert.ok(model.props[i].material.opacity<.25);
  rotors[1].geometry = [{extent:0},{extent:0},{extent:0}];
  model.update(quad,1/60);
  assert.equal(m2.visible,false);
  assert.equal(model.props[i].visible,false);
  assert.equal(model.props.filter(m=>m.visible).length,3);
  rotors[1].geometry = rotors[0].geometry;
  rotors[1].scale=0;
  model.update(quad,1/60);
  assert.equal(m2.visible,true);
  assert.ok(m2.children.every(f=>f.visible && f.geometry===mould));
  assert.equal(model.props[i].visible,false);
  assert.equal(model.props[i].material.opacity,.5);
});

test('АКБ · отключение не означает пожар, дым и огонь реагируют на состояние SITL', () => {
  const {model,scene,quad} = setup();
  const advance = n => {for (let i=0;i<n;i++) model.update(quad,1/60);};
  quad.hangar.powerOff = true;
  advance(2);
  assert.ok(model.lamps.every(m=>m.emissiveIntensity===0));
  assert.ok(model.props.every(m=>!m.visible));
  assert.equal(scene.children.length,1);
  quad.hangar.fire = 'smoke';
  advance(25);
  const [smoke, fire] = model.plume.group.children;
  assert.ok(smoke.visible && !fire.visible);
  const puff = smoke.geometry.attributes.puff;
  const first = puff.array.slice();
  model.update(quad,0);
  assert.deepEqual(puff.array,first);
  quad.pos.z=30;
  advance(3);
  assert.ok(puff.getZ(0)<5);
  quad.hangar.fire = 'fire';
  advance(75);
  assert.ok(smoke.visible && fire.visible);
  assert.ok(smoke.geometry.instanceCount<=48 && fire.geometry.instanceCount<=17);
  let disposed=false;
  smoke.geometry.addEventListener('dispose',()=>{disposed=true;});
  quad.hangar.fire = 'spent';
  advance(33);
  assert.ok(smoke.visible && !fire.visible);
  advance(180);
  assert.equal(scene.children.length,1);
  assert.ok(disposed);
  quad.hangar.fire = 'smoke';
  advance(1);
  scene.remove(model.group);
  assert.equal(scene.children.length,0);
});

