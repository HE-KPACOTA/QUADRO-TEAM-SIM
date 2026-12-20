import { test } from 'node:test';
import assert from 'node:assert/strict';
import { droneSpec } from '../../src/fleet/specs.js';
import { prepareTracks } from '../../src/savok/raceMarks.js';
import { Trials, approach, bestTime, stamp } from '../../src/savok/trials.js';

const terrain = { getHeight: () => 0 };
const all = ['void','vader','moth26','pyro'].flatMap(id => {
  const { mm, radius } = droneSpec(id);
  return prepareTracks(terrain, mm, radius);
});
const point = ([x,y,z]) => ({x,y,z});
const pilot = p => ({pos:p,crashed:false,battery:{empty:false}});

test('Савок · класс проверяется повторно при входе, у любой точки маршрута', () => {
  for (const id of ['void','type-r','vader','moth26','pyro','solovey']) {
    const s = droneSpec(id);
    const trials = new Trials(all,s);
    assert.equal(trials.tracks.length, s.mm ? 3 : 0);
    for (const route of all) {
      const centre = point(route.steps[3].center);
      const quad = pilot(centre);
      assert.equal(approach([route],s.mm,centre),route.mm === s.mm ? route : null);
      if (s.mm !== route.mm) continue;
      assert.equal(trials.invitation(quad),route);
      quad.pos.y += 80;
      assert.equal(trials.join(quad),false);
      quad.pos.y -= 80;
      quad.crashed = true;
      assert.equal(trials.join(quad),false);
      quad.crashed = false;
      quad.battery.empty = true;
      assert.equal(trials.join(quad),false);
      quad.battery.empty = false;
      assert.ok(trials.join(quad));
      assert.equal(trials.timer.radius,s.radius);
      assert.equal(trials.timer.countdown,3);
      assert.equal(trials.join(quad),false);
      assert.equal(trials.active,route);
      trials.leave();
      assert.equal(trials.timer,null);
    }
  }
});

test('Савок · указатель не разрешает старт издалека', () => {
  const trials = new Trials(all,droneSpec('moth26'));
  const pilotAtCentre = pilot({x:56,y:.1,z:-83});
  trials.cycle();
  assert.ok(trials.target.stadium);
  trials.cycle();
  assert.equal(trials.join(pilotAtCentre),false);
  trials.cycle();
  trials.cycle();
  assert.equal(trials.target,null);
  assert.ok(trials.join(pilotAtCentre));
});

test('Савок · зачёт только на финише, хранится лучший результат каждой трассы', t => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis,'localStorage',descriptor);
    else delete globalThis.localStorage;
  });
  const saved = new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k),
  }});
  const trials = new Trials(all,droneSpec('void'));
  const atStart = pilot({x:56,y:.2,z:-83});
  function finish(delta) {
    assert.ok(trials.join(atStart));
    const { timer, active } = trials;
    timer.reset(atStart.pos);
    timer.sample(atStart.pos,3);
    const size = saved.size;
    for (const step of active.steps) {
      assert.equal(saved.size,size);
      assert.equal(trials.result,null);
      timer.sample(point(step.center),delta);
      trials.update();
    }
    const result = trials.result;
    trials.leave();
    return result;
  }
  assert.equal(stamp(finish(3).best),'01:03.000');
  assert.equal(saved.size,1);
  assert.equal(bestTime(trials.tracks[1]),null);
  assert.equal(finish(4).improved,false);
  assert.equal(bestTime(trials.tracks[0]),63);
  assert.equal(finish(2).best,42);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('disabled');}});
  assert.equal(finish(1).saved,false);
  assert.equal(stamp(59.9998),'01:00.000');
});
