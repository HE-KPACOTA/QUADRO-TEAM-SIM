import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worldBoxes } from '../../map-editor/src/model.js';
import { worldSteps, issue } from '../../map-editor/src/race/course.js';
import { RaceTimer } from '../../map-editor/src/race/timer.js';
import { boxes } from '../../map-editor/src/race/shapes.js';
import { droneSpec } from '../../src/fleet/specs.js';
import { makeCity } from '../../src/savok/world.js';
import { pads } from '../../src/savok/plan.js';
import { courses } from '../../src/savok/courses.js';

// Do not rasterise the canvases in Node. Generate exactly the same solid
// geometry (including fences, furniture, vehicles and trees) as in the game.
function cityGeometry() {
  const prior = globalThis.document;
  try {
    globalThis.document = {createElement:() => {
      const canvas = {getContext:() => context};
      const noop = () => context;
      const context = new Proxy({canvas, getImageData:() => ({data:[]})}, {
        get:(target,key) => target[key] ?? noop,
      });
      return canvas;
    }};
    const {terrain,colliders,outside} = makeCity();
    return {terrain,colliders,outside};
  } finally {
    if (prior === undefined) delete globalThis.document;
    else globalThis.document = prior;
  }
}

// Separating axes of two boxes with yaw only. Touching ground is allowed.
function separate(a,b) {
  const dx = a.x-b.x, dz = a.z-b.z;
  const c = Math.abs(a.c*b.c+a.s*b.s), s = Math.abs(a.s*b.c-a.c*b.s);
  return Math.abs(a.y-b.y)+1e-6 >= a.hy+b.hy ||
    Math.abs(dx*a.c-dz*a.s) >= a.hx+c*b.hx+s*b.hz ||
    Math.abs(dx*a.s+dz*a.c) >= a.hz+c*b.hz+s*b.hx ||
    Math.abs(dx*b.c-dz*b.s) >= b.hx+c*a.hx+s*a.hz ||
    Math.abs(dx*b.s+dz*b.c) >= b.hz+c*a.hz+s*a.hx;
}

// Parametric segment vs expanded box. Conservative at corners and continuous
// along the entire racing line, so even thin GLB panels cannot be skipped.
function hits(a,b,box,r) {
  let lo=0, hi=1;
  function slab(start,delta,h) {
    if (Math.abs(delta)<1e-9) return Math.abs(start)<=h;
    const u=(-h-start)/delta, v=(h-start)/delta;
    lo = Math.max(lo,Math.min(u,v));
    hi = Math.min(hi,Math.max(u,v));
    return lo<=hi;
  }
  const dx=a[0]-box.x, dz=a[2]-box.z, vx=b[0]-a[0], vz=b[2]-a[2];
  return slab(dx*box.c-dz*box.s,vx*box.c-vz*box.s,box.hx+r) &&
    slab(dx*box.s+dz*box.c,vx*box.s+vz*box.c,box.hz+r) &&
    slab(a[1]-box.y,b[1]-a[1],box.hy+r);
}

const city = cityGeometry();
const specs = ['moth26','pyro','void','vader'].map(droneSpec);
const frames = doc => doc.list.flatMap(o=>worldBoxes(o,o.y,boxes(o.type)));
const position = ([x,y,z]) => ({x,y,z});
const label = b => b.id ?? [b.x,b.y,b.z].join(',');

test('Савок · стадион и два городских заезда на каждый из четырёх классов', () => {
  assert.equal(new Set(courses.map(c=>c.id)).size,12);
  for (const {mm} of specs) {
    const group = courses.filter(c => c.mm===mm);
    assert.equal(group.length,3);
    assert.equal(group.filter(c=>c.stadium).length,1);
    assert.equal(new Set(group.map(c=>c.pad)).size,3);
  }
  const pro = courses.find(c=>c.stadium && c.mm===200);
  assert.ok(pro.doc.race.points.length>=18);
  const ladder = pro.doc.race.points[0];
  assert.ok(pro.doc.race.points.some(p=>p.id===ladder.id && p.slot===2 && p.reverse));
});

for (const {id,doc,mm,spawn,pad} of courses) {
  test('Савок · '+id+' · проходимость, створы и финиш', () => {
    const {radius} = specs.find(spec => spec.mm===mm);
    const steps = worldSteps(doc,city.terrain);
    assert.equal(issue(doc,steps,radius),'');
    assert.ok(pads.some(p=>p.id===pad));
    const local = courses.filter(c=>c.mm===mm).flatMap(c=>frames(c.doc));
    const walls = [...city.colliders,...local];
    const conflicts = new Set();
    for (const frame of frames(doc)) {
      for (const wall of walls) {
        if (wall.id!==frame.id && !separate(wall,frame)) conflicts.add(frame.id+' intersects '+label(wall));
      }
      for (const p of pads) {
        if (hits([p.x,0,p.z],[p.x,4,p.z],frame,radius)) conflicts.add(frame.id+' blocks '+p.id);
      }
    }
    const timer = new RaceTimer(steps,radius,{countdown:3});
    let a = [spawn.x,spawn.ground+radius+.002,spawn.z];
    timer.sample(position(a),3);
    const finish = steps.at(-1);
    const runout = finish.center.map((v,i)=>v+finish.normal[i]*Math.min(7,3*finish.w));
    for (const [i,b] of [...steps.map(s=>s.center),runout].entries()) {
      const length = Math.hypot(...b.map((v,j)=>v-a[j]));
      assert.ok(length>1.5 && !city.outside(position(b)));
      for (const wall of walls) {
        if (hits(a,b,wall,radius)) conflicts.add('leg '+i+' hits '+label(wall));
      }
      timer.sample(position(b),length/6);
      if (timer.index!==Math.min(i+1,steps.length)) conflicts.add('leg '+i+' missed');
      a=b;
    }
    assert.deepEqual([...conflicts],[]);
    assert.equal(timer.message,'finish');
    assert.equal(timer.splits.length,steps.length);
  });
}
