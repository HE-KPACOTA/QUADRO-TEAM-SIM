import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atlasChoice, atlasPads, isAtlas, atlasSpawn } from '../../src/atlas/entry.js';
import { encodeWorld, makeFrame } from '../../src/betaflight/world.js';
import { sitesFor, raceSite } from '../../src/flight/raceSites.js';
import { hitCar } from '../../src/atlas/contact.js';
import { carPoses } from '../../src/atlas/driftPath.js';

test('Atlas · only trusted site selections may start a stock map', () => {
  for (const [type,n] of [['zabroshka',5],['drift',4]]) {
    assert.equal(atlasPads(type).length,n);
    assert.deepEqual(sitesFor(type),[]);
    assert.throws(()=>raceSite(type,'luz-main-200',200));
    for (const p of atlasPads(type)) {
      const doc=atlasChoice(type,p.id);
      assert.ok(isAtlas(doc));
      assert.ok(Object.isFrozen(doc));
      const file=JSON.parse(JSON.stringify(doc));
      assert.ok(!isAtlas(file));
      assert.throws(()=>atlasSpawn(file));
      assert.deepEqual(atlasSpawn(doc),{x:p.x,z:p.z,ground:p.ground,yaw:p.yaw});
    }
  }
  assert.throws(()=>atlasChoice('drift','tower'));
  assert.throws(()=>atlasChoice('savok'));
  assert.throws(()=>atlasChoice('__proto__'));
  assert.equal(sitesFor('luzhniki').length,12);
});

test('Atlas · basement and tower share one basement-safe collision mesh after reset',()=>{
  const world={terrain:{physicsFloor:-6,getHeight:()=>0},colliders:[
    {x:98,y:-3.8,z:73,hx:4,hy:.2,hz:4}
  ]};
  for (const [id,y,reuse] of [['basement',-3.6,false],['tower',34,true]]) {
    const p=atlasSpawn(atlasChoice('zabroshka',id));
    const data=encodeWorld(world,p,reuse);
    assert.equal(data.groundOffset,y+6);
    assert.equal(data.boxes?.length,reuse?undefined:1);
    const frame=makeFrame(p,data.groundOffset);
    assert.ok(Math.abs(frame.position({x:0,y:0,z:-data.groundOffset}).y-y)<1e-6);
  }
});

test('Drift · swept contacts catch a moving car or crossing quad but allow a roof pass',()=>{
  for (const t of [0,5,11,16,19]) {
    for (const {x,z,yaw} of carPoses(t)) {
      const at=(l,y=.8)=>({x:x+l*Math.sin(yaw),y,z:z+l*Math.cos(yaw)});
      assert.ok(hitCar(at(-4),at(4),t,t+.005,.12));
      assert.ok(!hitCar(at(-4,1.8),at(4,1.8),t,t+.005,.12));
      assert.ok(!hitCar(at(3),at(3),t,t,.12));
      assert.ok(hitCar(at(0),at(0),t-.24,t+.24,.12));
    }
  }
});
