import { test } from 'node:test';
import assert from 'node:assert/strict';
import { worldBoxes } from '../../map-editor/src/model.js';
import { boxes } from '../../map-editor/src/race/shapes.js';
import { RaceTimer } from '../../map-editor/src/race/timer.js';
import { worldSteps, issue } from '../../map-editor/src/race/course.js';
import { config } from '../../src/config.js';
import { makeStadium } from '../../src/luzhniki/world.js';
import { pads } from '../../src/luzhniki/entry.js';
import { droneSpec } from '../../src/fleet/specs.js';
import { prepareTracks } from '../../src/savok/raceMarks.js';
import { Trials, recordKey } from '../../src/savok/trials.js';
import { raceSite, sitesFor, positionAtStart } from '../../src/flight/raceSites.js';
import { selection } from '../../src/flight/raceMenu.js';
import { courts } from '../../src/luzhniki/courts.js';
import { encodeWorld } from '../../src/betaflight/world.js';

// Geometry tests do not need rasterized pixels. Keep the actual Three geometry,
// transforms and collision code, substituting only the Canvas2D paint surface.
function arena(point) {
  const prior = globalThis.document;
  try {
    globalThis.document = {
      createElement(tag) {
        assert.equal(tag,'canvas');
        const canvas = {};
        const gradient = () => ({addColorStop(){}});
        const data = () => ({data:new Uint8ClampedArray(0)});
        const ctx = new Proxy({
          canvas, createLinearGradient:gradient, createRadialGradient:gradient,
          getImageData:data, createImageData:data,
        },{get:(obj,key)=>obj[key] ?? (()=>{})});
        canvas.getContext = () => ctx;
        return canvas;
      },
    };
    return makeStadium(point,config);
  } finally {
    if (prior===undefined) delete globalThis.document;
    else globalThis.document=prior;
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

const specs = ['moth26','pyro','void','vader'].map(droneSpec);
const frames = doc => doc.list.flatMap(o=>worldBoxes(o,o.y,boxes(o.type)));
const position = ([x,y,z]) => ({x,y,z});
const label = b => b.id ?? [b.x,b.y,b.z].join(',');

const world = arena('field');
const courses = sitesFor('luzhniki');
test('Стадионы · три трассы на класс и отдельные площадки на восьми полях', () => {
  assert.equal(courses.length,12);
  for (const {mm} of specs) {
    const group = courses.filter(c=>c.mm===mm);
    assert.equal(group.length,3);
    assert.equal(group.filter(c=>c.stadium).length,1);
  }
  assert.equal(courts.length,8);
  for (const [x,z] of courts) {
    const tracks = courses.filter(c=>Math.abs(c.spawn.x-x)<35 && Math.abs(c.spawn.z-z)<24);
    assert.equal(tracks.length,1);
    assert.ok(!tracks[0].stadium);
    for (const gate of tracks[0].doc.list) {
      assert.ok(Math.abs(gate.x-x)<=34 && Math.abs(gate.z-z)<=23);
    }
  }
});

test('Все 12 стартов Лужников · точка, направление, класс, приглашение и независимые рекорды', () => {
  const keys = new Set();
  for (const type of ['luzhniki']) {
    const sites = sitesFor(type);
    assert.equal(sites.length,12);
    for (const spec of [...specs,droneSpec('type-r'),droneSpec('solovey')]) {
      const tracks = prepareTracks(world.terrain,spec.mm,spec.radius,sites);
      assert.equal(tracks.length,spec.mm ? 3 : 0);
      const trials = new Trials(tracks,spec);
      for (const site of sites) {
        assert.equal(selection(type,'race:'+site.id),site);
        if (site.mm!==spec.mm) {
          assert.throws(()=>raceSite(type,site.id,spec.mm),RangeError);
          continue;
        }
        const start = raceSite(type,site.id,spec.mm);
        const sample = {doc:{list:[{type:'pad'}]},colliders:[],terrain:world.terrain};
        positionAtStart(sample,start);
        assert.deepEqual(sample.spawn,site.spawn);
        const {x,z,ground,yaw} = start.spawn;
        assert.deepEqual(sample.doc.list[0],{type:'pad',x,z,y:ground,yaw});
        assert.deepEqual(encodeWorld(sample,sample.spawn).spawn,[x,ground,z,yaw]);
        const quad = {pos:{x,y:ground+spec.radius,z},crashed:false,battery:{empty:false}};
        const track = trials.invitation(quad);
        assert.equal(track.id,site.id);
        const [gx,,gz] = track.steps[0].center;
        const a = yaw*Math.PI/180;
        assert.ok(Math.abs((gx-x)*Math.cos(a)-(gz-z)*Math.sin(a))<1e-6);
        assert.ok((gx-x)*Math.sin(a)+(gz-z)*Math.cos(a)<0);
        const key = recordKey({...track,sitl:true});
        assert.ok(key.startsWith('quadro.'+type+'.sitl.tt.v1.'));
        keys.add(key);
        assert.ok(trials.join(quad));
        assert.equal(trials.active.id,site.id);
        assert.equal(trials.timer.countdown,3);
        trials.leave();
        quad.pos.y+=90;
        assert.ok(!trials.join(quad));
      }
    }
  }
  assert.equal(keys.size,12);
  for (const id of ['zabroshka','drift']) assert.deepEqual(sitesFor(id),[]);
  assert.throws(()=>sitesFor('savok'),RangeError);
  assert.throws(()=>raceSite('savok','luz-main-200',200));
  assert.throws(()=>raceSite('luzhniki','factory',200));
  assert.throws(()=>raceSite('file','factory',200));
});

for (const {id,doc,mm,spawn,pad} of courses) {
  test('Лужники · '+id+' · проходимость, створы и финиш', () => {
    const {radius} = specs.find(spec => spec.mm===mm);
    const steps = worldSteps(doc,world.terrain);
    assert.equal(issue(doc,steps,radius),'');
    assert.ok(Object.hasOwn(pads,pad));
    assert.ok(steps.length>=15);
    const local = courses.filter(c=>c.mm===mm).flatMap(c=>frames(c.doc));
    const walls = [...world.colliders,...local];
    assert.ok(walls.length*12<=400000,'SITL triangle budget');
    const conflicts = new Set();
    for (const frame of frames(doc)) {
      for (const wall of walls) {
        if (wall.id!==frame.id && !separate(wall,frame)) conflicts.add(frame.id+' intersects '+label(wall));
      }
      for (const p of Object.values(pads)) {
        if (hits([p.x,p.ground,p.z],[p.x,p.ground+4,p.z],frame,radius)) conflicts.add(frame.id+' blocks '+p.id);
      }
    }
    const timer = new RaceTimer(steps,radius,{countdown:3});
    let a = [spawn.x,spawn.ground+radius+.002,spawn.z];
    timer.sample(position(a),3);
    const finish = steps.at(-1);
    const runout = finish.center.map((v,i)=>v+finish.normal[i]*Math.min(7,3*finish.w));
    for (const [i,b] of [...steps.map(s=>s.center),runout].entries()) {
      const length = Math.hypot(...b.map((v,j)=>v-a[j]));
      assert.ok(length>1.5 && !world.outside(position(b)));
      for (const wall of walls) {
        if (hits(a,b,wall,radius+.08)) conflicts.add('leg '+i+' hits '+label(wall));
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
