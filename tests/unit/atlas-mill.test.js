import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Raycaster, Vector3 } from 'three';
import { buildMill } from '../../src/atlas/mill.js';
import { millPads } from '../../src/atlas/millPads.js';
import { collideSphere } from '../../src/physics/collision.js';

test('Заброшка · опоры, проходимые проёмы, насосная и подъём по рампе', () => {
  const group = new Group();
  const colliders = [];
  const art = buildMill(group, (x, y, z, w, h, d, yaw) => {
    assert.ok([x,y,z,w,h,d,yaw].every(Number.isFinite));
    assert.ok(Math.min(w,h,d) >= .001);
    colliders.push({ x, y, z, hx:w/2, hy:h/2, hz:d/2, yaw, c:Math.cos(yaw), s:Math.sin(yaw) });
  }, 'high');
  const terrain = { getHeight: () => -6 };
  const hit = (x,y,z,r=.22) => collideSphere({ x,y,z }, r, terrain, colliders).length > 0;
  const clear = (x,y,z) => assert.ok(!hit(x,y,z), 'Blocked at '+[x,y,z].join(', '));
  const size = colliders.length;
  assert.ok(size > 3000 && size < 13000);
  assert.deepEqual(millPads.map(p => p.id), ['yard','hall','basement','roof','tower']);
  for (const {x,z,ground} of millPads) {
    assert.ok(hit(x,ground+.12,z));
    for (let h=.25; h<1.78; h+=.1) clear(x,ground+h,z);
  }
  for (let z=43; z<=74; z+=.2) clear(47.375,7.36,z);
  for (let x=32; x<=138; x+=.4) clear(x,1.35,57.8);
  for (let y=-3; y<=16; y+=.1) clear(83,y,39);
  for (let y=.5; y<=35; y+=.25) clear(100.2,y,90.4);
  for (let y=1; y<=14; y+=.1) clear(67.75,y,86.5);
  for (let z=39; z<=73; z+=.2) clear(82,-2,z);
  for (let x=82; x<=116; x+=.2) clear(x,-2,73);
  for (let z=73; z<=86; z+=.2) clear(115,-2,z);
  for (let x=115; x<=143; x+=.2) {
    const grade = Math.max(-3.6, Math.min(0,(x-142)*3.6/19));
    clear(x,grade+.77,86);
    assert.ok(hit(x,grade+.08,86), 'Missing ramp at x='+x);
  }
  assert.ok(hit(70,7.94,86.5), 'Missing boiler roof');
  assert.ok(hit(44.3,1.5,53.5), 'Missing gallery support');
  assert.ok(hit(81,-3.49,65), 'Missing service floor');
  const down = new Vector3(0,-1,0);
  for (const [x,z,floor] of [[83,39,-3.6],[67.75,86.5,0],[100.2,90.4,0]]) {
    const ray = new Raycaster(new Vector3(x,38,z),down);
    const hits = ray.intersectObject(group).filter(h => !/puddle|contact/.test(h.object.name));
    assert.ok(Math.abs(hits[0].point.y-floor) < .05, 'Geometry occludes shaft '+[x,z]);
  }
  art.setQuality('low');
  assert.equal(colliders.length,size);
  art.setQuality('high');
  assert.equal(colliders.length,size);
});
