import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DigitalReceiver, videoDamage } from '../../src/betaflight/videoReceiver.js';
import { VideoShadow } from '../../src/betaflight/videoShadow.js';
import { FirmwareOsd } from '../../src/betaflight/osd.js';
import { FacadeEcho } from '../../src/betaflight/echo.js';

const pilot = {x:0, y:1.7, z:0};
const wall = {x:0, y:5, z:-45, hx:10, hy:5, hz:4};
const signal = snrDb => ({present:true, snrDb});
const at = (z, x = 0, y = 3) => ({x,y,z});

test('OFS trace · no flash from the 20 ms notch at 500 m', () => {
  // 27 consecutive virtual samples, 20 ms apart, VOID / seed 42, launch
  // at [500,0,-3] NED in a flat scene. ELRS LQ was 100 throughout this trace.
  const trace = [16.8,17.1,16.1,16.9,15.1,14,15,16,15.3,12.6,13.3,7.6,12.8,
    13.7,11.8,13.1,10.8,14.9,16.4,17,14.5,11,14.1,10.8,14.8,10.1,15.1];
  const d = new DigitalReceiver();
  let prev;
  for (const [i,s] of trace.entries()) {
    const {lost,damage} = d.sample(signal(s), i/50);
    assert.equal(lost,false);
    assert.ok(damage > 0 && damage < .65);
    if (i) assert.ok(Math.abs(damage-prev) < .07);
    prev = damage;
  }
});

test('open air · gradual over distance even in steady state, not just a timer', () => {
  // Side-on, omni selected. Separate OFS reference samples at 0.10 s,
  // linearly interpolated between points for a repeatable synthetic traverse.
  const anchors = [[100,24.01],[150,21.36],[200,17.85],[300,15.78],
    [400,13.52],[500,11.39],[600,9.56],[700,8],[800,6.66],[900,5.49],
    [1000,4.46],[1200,3.34],[1500,1.25]];
  assert.equal(videoDamage(24.01),0);
  assert.ok(videoDamage(17.85) > .1 && videoDamage(17.85) < .25);
  assert.ok(videoDamage(11.39) > .5 && videoDamage(11.39) < .65);
  assert.ok(videoDamage(6.66) > .8);
  for (const speed of [5, 25, 50]) {
    const rx = new DigitalReceiver();
    let j = 0, prev = 0, light, heavy, black;
    for (let i=0; i<=1400*50/speed; i++) {
      const m = 100+i*speed/50;
      while (anchors[j+1][0] < m) j++;
      const [x,a] = anchors[j], [y,b] = anchors[j+1];
      const out = rx.sample(signal(a+(b-a)*(m-x)/(y-x)), i/50);
      if (out.damage > .1) light ??= m;
      if (out.damage > .8) heavy ??= m;
      if (out.lost) { black = m; break; }
      assert.ok(out.damage >= prev-1e-8 && out.damage-prev < .01);
      prev = out.damage;
    }
    assert.ok(heavy-light > 450);
    assert.ok(black-heavy > 300);
  }
});

test('only actual obstruction on the finite 3D segment selects the short response', () => {
  const sh = new VideoShadow([wall, {...wall,x:26}, {...wall,x:45}, {...wall,x:76}]);
  assert.ok(sh.between(pilot,at(-300)));
  assert.ok(!sh.between(pilot,at(-39))); // in front of wall
  assert.ok(!sh.between(pilot,at(-50,0,20))); // over roof
  assert.ok(!sh.between(pilot,at(-50,-18))); // beside wall
  assert.ok(!sh.between(pilot,at(60)));
  assert.ok(!sh.between(null,at(-70)));
  assert.ok(!new VideoShadow([{...wall,hz:.045}]).between(pilot,at(-300)));
  const rotated = new VideoShadow([{...wall,hz:.1,yaw:Math.PI/4}]);
  assert.ok(rotated.between(pilot,at(-80)));
  assert.ok(!rotated.between(at(0,6),at(-44,6))); // AABB hit, misses oriented wall
});

test('real OSD sampling · dark within 200 ms behind a building, no forced loss behind cover', () => {
  const osd = Object.create(FirmwareOsd.prototype);
  osd.digital = new DigitalReceiver();
  osd.shadow = new VideoShadow([wall]);
  osd.facades = new FacadeEcho([wall]);
  osd.facades.reset({x:0,z:0});
  function step(i,snrDb,pos) {
    osd.sample({video:signal(snrDb),timeS:i/50, vtx:{freqMhz:5658}},pos);
    return osd.link;
  }
  for (let i=0;i<20;i++) assert.equal(step(i,19.51,at(-300)).lost,false);
  assert.equal(step(20,-.99,at(-300)).lost,false);
  for (let i=21;i<30;i++) step(i,-.99,at(-300));
  assert.equal(osd.link.lost,true);
  for (let i=30;i<42;i++) step(i,19.51,at(-300,-100));
  assert.equal(osd.link.lost,false);
  osd.facades.reset({x:-130,z:0}); // same aircraft, new launch site
  for (let i=42;i<52;i++) assert.equal(step(i,-.99,at(-300)).lost,false);
});

test('video independent of radio · isolated fades, pause, recovery and replay', () => {
  for (const hz of [25,50,60,120]) {
    const rx = new DigitalReceiver();
    const sample = (i,s) => rx.sample({...signal(s),linkUp:false},i/hz);
    sample(0,20);
    const hold = sample(1,-40);
    for (let i=0; i<500; i++) assert.deepEqual(sample(1,-40),hold);
    assert.ok(!hold.lost && hold.damage < .28);
    let at;
    for (let i=2; i<hz*2; i++) if (sample(i,-40).lost) at ??= i/hz;
    assert.ok(at >= .85 && at <= 1.1);
    assert.equal(sample(hz*2,4.9).lost,true);
    for (let i=1;i<=hz;i++) sample(2*hz+i,18);
    assert.equal(sample(3*hz,18).lost,false);
    assert.deepEqual(sample(0,30),{lost:false,damage:0});
    assert.equal(rx.sample({present:false,snrDb:30},1).lost,true);
  }
});

test('isolated peaks cannot hold lock in a deep fade or prevent reacquisition', () => {
  for (const hz of [25,50,120,240]) {
    const rx = new DigitalReceiver();
    let out = rx.sample(signal(25),0);
    for (let i=1;i<=2*hz;i++) {
      out = rx.sample(signal(i%Math.round(hz/4) === 0 ? 6 : -4),i/hz);
    }
    assert.equal(out.lost,true);
    for (let i=1;i<=hz;i++) out = rx.sample(signal(i%5 === 0 ? 4.5 : 22.5),2+i/hz);
    assert.equal(out.lost,false);
  }
});

test('exit from a partial shadow clears quickly regardless of sample cadence', () => {
  for (const hz of [25,50,120,240]) {
    const rx = new DigitalReceiver();
    rx.sample(signal(7),0,0,true);
    let out;
    for (let i=1;i<=Math.ceil(hz*.2);i++) out = rx.sample(signal(25),i/hz);
    assert.ok(!out.lost && out.damage < .02);
  }
});
