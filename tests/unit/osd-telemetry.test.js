import { test } from 'node:test';
import assert from 'node:assert/strict';
import { example, sample, readings } from '../../src/osd/telemetry.js';

const profile = {
  pilot: 'QUADRO', units: 'metric', timers: [
    {source: 'flight', prec: 0, alarm: 0},
    {source: 'session', prec: 2, alarm: 0},
  ], limits: {voltage: 14, alt: 120, speed: 150},
};
function state() {
  const quad = {pos:{x:1,y:2,z:5},quat:{x:0,y:0,z:0,w:1},speed:0,vel:{y:0},
    flightTime:0,time:0,armed:false,mode:'angle',altitude:.12,motor:0};
  const input = {sticks:{throttle:0},gamepad:{connected:false}};
  const track = {};
  return {quad,input,update: () => sample(quad,input,'fpv',track)};
}
const near = (x,y) => assert.ok(Math.abs(x-y)<1e-8, x + ' != ' + y);

test('OSD preview exposes the same twenty-one fields as the simulator', () => {
  const {values:v, alarms, roll, pitch} = readings(example,profile,'ru');
  assert.equal(alarms.size,0);
  assert.equal(v.speed,'86 км/ч');
  assert.equal(v.alt,'12,4 м');
  assert.equal(v.mode,'ACRO');
  assert.equal(v.voltage,'15,6 В');
  assert.equal(v.cell,'3,90 В');
  assert.equal(v.timer1,'01:24');
  assert.equal(v.timer2,'02:42,80');
  assert.equal(v.heading,'074°');
  assert.equal(v.pilot,'QUADRO');
  assert.equal(v.state,'ARMED');
  assert.equal(v.warning,'');
  assert.equal(roll,-10);
  assert.equal(pitch,-18);
  const live = readings(state().update(),profile,'ru');
  assert.equal(Object.keys(v).length,21);
  assert.deepEqual(Object.keys(live.values),Object.keys(v));
  assert.equal(live.values.speed,'0 км/ч');
  assert.equal(live.values.mode,'ANGLE');
  assert.equal(live.values.device,'КЛАВИАТУРА');
  assert.equal(live.values.battery,'100%');
});

test('Distances, peak speed and arming duration follow flight, pause, re-arm and reset', () => {
  const {quad:q,update} = state();
  update();
  Object.assign(q,{armed:true, time:2, flightTime:.97, speed:7,pos:{x:4,y:14,z:9}});
  const s=update();
  near(s.home,5);
  near(s.distance,13);
  near(s.maxSpeed,7);
  near(s.armed,.97);
  assert.deepEqual(s,update());
  q.armed=false;
  q.time=9;
  near(update().armed,.97);
  Object.assign(q,{armed:true,speed:5,flightTime:1.55,time:10});
  const t=update();
  near(t.armed,.58);
  near(t.flight,1.55);
  near(t.maxSpeed,7);
  near(t.session,10);
  const timers=[{source:'armed',prec:1,alarm:0},{source:'flight',prec:2,alarm:1.55}];
  const r=readings(t,{...profile,timers},'en');
  assert.equal(r.values.timer1,'00:00.5');
  assert.equal(r.values.timer2,'00:01.55');
  assert.equal(r.values.warning,'TIMER 2');
  Object.assign(q,{armed:false,time:12,flightTime:0,pos:{x:-35,y:1,z:30},speed:0});
  const reset=update();
  for (const k of ['maxSpeed','distance','home','flight','armed']) near(reset[k],0);
  near(reset.session,12);
  Object.assign(q,{armed:true,time:13,flightTime:1,speed:6,pos:{x:-35,y:1,z:36}});
  near(update().home,6);
  q.osdReset=1;
  q.pos.x=-150;
  near(update().distance,0);
});

test('Clock truncation, units, charge and alarms are independent', () => {
  const p={...profile,units:'imperial',limits:{alt:12,speed:85,voltage:15.7},
    timers:[{source:'flight',prec:2,alarm:59.9},{source:'session',prec:0,alarm:600}]};
  const r=readings({...example,flight:59.999},p,'en');
  assert.equal(r.values.timer1,'00:59.99');
  assert.equal(r.values.alt,'40.7 ft');
  assert.equal(r.values.speed,'53 mph');
  assert.equal(r.values.vario,'7.5 ft/s');
  assert.equal(r.values.warning,'LOW VOLTAGE');
  assert.deepEqual(r.alarms,new Set(['alt','speed','voltage','cell','battery','timer1','warning']));
  assert.equal(readings({...example,flight:59.99999999999},p,'en').values.timer1,'01:00.00');
  const muted = readings({...example,speed:500,alt:5000,voltage:13.6},{...profile,limits:{alt:0,speed:0,voltage:0}},'be');
  assert.equal(muted.alarms.size,0);
  assert.equal(muted.values.voltage,'13,6 В');
  assert.equal(muted.values.speed,'1800 км/г');
  const {quad:q,update}=state();
  q.flightTime=120;
  const resting=update();
  q.motor=1;
  near(update().voltage,resting.voltage-.9);
  near(update().battery,resting.battery);
  q.flightTime=2000;
  near(update().battery,0);
  near(update().voltage,13.6);
});

test('Angles match simulation frame and headings wrap', () => {
  const {quad:q,update} = state();
  const c=Math.SQRT1_2;
  for (const [x,y,z,w,heading,pitch,roll] of [
    [0,0,0,1,0,0,0],[0,-c,0,c,90,0,0],[0,c,0,c,270,0,0],
    [0,0,-.5,Math.sqrt(.75),0,0,60],[.5,0,0,Math.sqrt(.75),0,60,0],
    [-c,0,0,c,0,-90,0],
  ]) {
    q.quat={x,y,z,w};
    const s=update();
    near(s.heading,heading);
    near(s.roll,roll);
    near(s.pitch,pitch);
  }
  assert.equal(readings({...example,heading:359.95},profile,'ru').values.heading,'000°');
});

test('Active input, low throttle and crash warnings override lower-priority limits', () => {
  const {quad:q,input,update}=state();
  input.warn='THROTTLE HIGH';
  input.gamepad={connected:true,name:'TX16S (Vendor: xxx)'};
  input.sticks.throttle=.375;
  q.flightTime=400;
  const live=readings(update(),profile,'ru');
  assert.equal(live.values.device,'TX16S');
  assert.equal(live.values.throttle,'38%');
  assert.equal(live.values.warning,'СБРОСЬ ГАЗ');
  assert.ok(live.alarms.has('voltage'));
  q.crashed=true;
  const crashed=readings(update(),profile,'en');
  assert.equal(crashed.values.warning,'CRASH (R)');
  assert.ok(crashed.alarms.has('state'));
});
