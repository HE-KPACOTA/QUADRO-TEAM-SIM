import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { CameraRig } from '../../src/cameras/CameraRig.js';
import { radial, lensProfile, lensProjection } from '../../src/cameras/TrueLens.js';

const degrees = 180 / Math.PI;
const profile = (id,opts={}) => lensProfile({
  id:'moth26', hd:true, hangar:{enabled:true,guard:true,optics:{id,...opts}},
});
function close(a,b,tolerance=.001) {
  assert.ok(Math.abs(a-b)<tolerance, a+' vs '+b);
}

test('TrueLens · три опорных угла искажённой проекции и два источника у MOTH26', () => {
  for (const id of ['moth','nano3','nano90','hd','analog','eco','robin','lux']) {
    const p = profile(id), m = lensProjection(p, 16/9);
    const radii = [m.sx, m.sy, Math.hypot(m.sx,m.sy)];
    for (const [i,r] of radii.entries()) close(radial(m,r)*2*degrees, p.angles[i]);
    close(m.fitX,4/3);
    close(m.fitY,1);
    // Check coordinates of sample rays against each backing frustum.
    for (let i=0;i<=16;i++) for (let j=0;j<=16;j++) {
      const x=m.sx*i/16, y=m.sy*j/16, r=Math.hypot(x,y);
      const theta=radial(m,r), weight=r?Math.sin(theta)/r:1;
      const den=Math.cos(theta)*m.cs+x*weight*m.sn;
      assert(den>0);
      assert(Math.abs(x*weight*m.cs-Math.cos(theta)*m.sn) <= m.tx*den);
      assert(y*weight <= m.ty*den);
    }
  }
  assert(lensProjection(profile('moth'),1).yaw>0);
  assert.equal(lensProjection(profile('hd'),1).yaw,0);
});

test('TrueLens · оптический кроп и прямой режим сохраняют горизонтальный угол', () => {
  const full = lensProjection(profile('nano3',{shape:2}),16/9);
  const crop = lensProjection(profile('moth',{shape:1}),16/9);
  const sensor = lensProjection(profile('moth'),16/9);
  close(crop.sy/sensor.sy,.75);
  close(crop.sx,sensor.sx);
  close(crop.fitX,1);
  close(full.fitY,1);
  const direct=lensProjection(profile('moth',{strength:0}),4/3);
  assert.equal(direct.k,1);
  close(direct.sx,Math.tan(69/degrees));
  close(radial(direct,direct.sx*.45),Math.atan(direct.sx*.45));
  assert.equal(lensProfile({id:'moth26'}),null);
});

test('TrueLens · наклон от опоры применяется один раз, сдвиг V05 и метки ворот', () => {
  const optics = {id:'moth',tilt:37,hfov:138};
  const cfg = {camera:{fpvTilt:30,fpvFov:105,speedFov:10},
    physics:{spec:{id:'moth26',hangar:{enabled:true,guard:true,optics}}}};
  const group = new Group();
  const rig = new CameraRig(cfg,group,null,1,17);
  rig.resize(16/9);
  rig.update(.1,{speed:35,hangar:{issues:[{id:'V05'}]}});
  close(rig.fpv.rotation.x*degrees,24);
  rig.update(.1,{speed:0,hangar:{issues:[]}});
  close(rig.fpv.rotation.x*degrees,37);
  const p = rig.fpv;
  group.updateMatrixWorld(true);
  for (const x of [-1,-.35,0,.4,1]) {
    const t=radial(p.lens,x*p.lens.sx);
    const v=new Vector3(Math.sin(t),0,-Math.cos(t)).applyMatrix4(p.matrixWorld);
    p.projectLens(v);
    close(v.x,x*.75);
    close(v.y,0);
  }
  rig.setLens('tilt',49);
  rig.setLens('hfov',115);
  close(rig.fpv.rotation.x*degrees,49);
  assert.equal(optics.hfov,138);
  assert.equal(optics.tilt,37);
  assert.equal(cfg.camera.fpvTilt,30);
  rig.cycle();
  assert.equal(rig.active.projectLens,undefined);
});

test('Старая сборка · исходный FOV и настройка наклона не меняются', () => {
  const cfg = {camera:{fpvTilt:20,fpvFov:95,speedFov:12},physics:{spec:{id:'void'}}};
  const rig = new CameraRig(cfg,new Group(),null,1,7);
  rig.resize(16/9);
  close(rig.fpv.rotation.x*degrees,27);
  rig.update(.1,{speed:38});
  assert(rig.fpv.fov>95);
  assert.equal(rig.fpv.lens,undefined);
});

