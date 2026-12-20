import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, Quaternion } from 'three';
import { controls, local, modelId, mspPort, neutral } from '../../tools/betaflight/contract.mjs';
import { ArmWindow } from '../../tools/betaflight/arm-window.mjs';
import { Radio, applySample } from '../../src/betaflight/pilot.js';
import { FlightLink } from '../../src/betaflight/flight.js';
import { makeFrame } from '../../src/betaflight/world.js';
import { recordKey } from '../../src/savok/trials.js';
import { fleet } from '../../src/fleet/catalog.js';

const sticks = { roll: .3, pitch: -.4, yaw: .45, throttle: 0 };
const rc = (connected = true, armLevel = false) => ({
  gamepad: { connected, name: 'TX16S', armLevel }, sticks,
});
const frame = makeFrame({ x: 10, z: 25, ground: 6, yaw: 90 }, 3);
function drone() {
  return {
    pos: new Vector3(), vel: new Vector3(), omega: new Vector3(), quat: new Quaternion(),
    time: 4.5, flightTime: 0, armed: false, crashed: false, mode: 'angle',
    get speed() { return this.vel.length(); },
    battery: {
      capacityMah: 1400, usedMah: 0, fraction: 1,
      get empty() { return this.fraction <= 0; },
    },
  };
}

function snapshot(timeS) {
  return {
    timeS, positionNedM: { x: 5, y: 1, z: -6 }, velocityNedMps: { x: 1, y: 2, z: -3 },
    attitude: { w: 1, x: 0, y: 0, z: 0 }, rateFrdRadps: { x: 2, y: -3, z: 4 },
    motorCmd: [.2, .5, .4, .5], batteryVoltageV: 24.7, batteryCurrentA: 14.4,
    fcTelemetry: { batteryMah: 0, telemetryAgeS: .01, flightMode: 'ANGL' },
    radio: { linkUp: true, lqPct: 100 },
  };
}

test('SITL bridge admits only a loopback peer, local host and matching socket origin', () => {
  function request(host, origin, remoteAddress = '127.0.0.1') {
    return { headers: { host, origin }, socket: { remoteAddress, localPort: 5173 } };
  }
  for (const host of ['localhost:5173', '127.0.0.1:5173', '[::1]:5173']) {
    assert.equal(local(request(host, 'http://' + host), true), true);
    assert.equal(local(request(host), true), false);
    assert.equal(local(request(host)), true);
    assert.equal(local(request(host, 'http://' + host, '192.168.0.2'), true), false);
    assert.equal(local(request(host, 'https://other.invalid'), true), false);
    assert.equal(local(request(host, 'null'), true), false);
  }
  for (const host of ['localhost:8080', '127.0.0.1.example:5173', '0.0.0.0:5173']) {
    assert.equal(local(request(host, 'http://' + host), true), false);
  }
});

test('SITL bridge restricts model IDs and reads the actual MSP port from LoadReply', () => {
  for (const { id } of fleet) assert.equal(modelId(id), id);
  for (const id of ['void.toml', '../pyro', null, ['void'], '__proto__']) assert.throws(() => modelId(id));
  assert.equal(mspPort('tcp://127.0.0.1:5861'), 5861);
  for (const endpoint of ['', 'tcp://localhost:5761', 'tcp://1.2.3.4:5761', 'tcp://127.0.0.1:65536',
    'tcp://127.0.0.1:0', 'tcp://127.0.0.1:5761/path', 'ws://127.0.0.1:5761']) {
    assert.throws(() => mspPort(endpoint));
  }
});

test('SITL pilot maps AUX1/2 without accepting arbitrary channels, non-finite or out-of-range values', () => {
  assert.deepEqual(controls({ ...sticks, arm: true, angle: true, aux: [0, 0, 1, 1] }),
    { ...sticks, aux: [1, 1, -1, -1] });
  assert.deepEqual(controls({ ...sticks, arm: 'true', angle: 1 }), { ...sticks, aux: [-1, -1, -1, -1] });
  assert.deepEqual(controls(neutral()), neutral());
  for (const field of Object.keys(sticks)) {
    for (const invalid of [NaN, Infinity, -Infinity, '0', null, -1.01, 1.01, undefined]) {
      assert.throws(() => controls({ ...sticks, [field]: invalid }));
    }
  }
  assert.throws(() => controls({ ...sticks, throttle: -.01 }));
});

test('SITL pilot requests ARM without mutating FC state and cancels an unacknowledged request', () => {
  const quad = drone(), tx = new Radio(quad);
  assert.equal(tx.arm(), false);
  tx.ready = true;
  tx.sample(rc(), false);
  assert.equal(tx.arm(), true);
  assert.equal(quad.armed, false);
  assert.deepEqual(controls(tx.sample(rc(), false)).aux, [1, 1, -1, -1]);
  tx.mode = 'acro';
  assert.equal(tx.sample(rc(), false).angle, false);
  quad.time += 5; // the FC never confirmed the arm request past the 4 s latch
  assert.equal(tx.sample(rc(), false).arm, false);
  quad.crashed = true;
  assert.equal(tx.arm(), false);
  quad.crashed = false;
  quad.battery.fraction = 0;
  assert.equal(tx.arm(), false);
});

test('SITL pause preserves the radio, USB removal loses it and reconnection with CH5 high cannot arm', () => {
  const quad = drone(), tx = new Radio(quad);
  tx.ready = true;
  tx.sample(rc(), false);
  assert.equal(tx.arm(), true);
  quad.armed = true;
  const paused = tx.sample(rc(true, true), true);
  assert.equal(paused.paused, true);
  assert.equal(paused.loss, false);
  const lost = tx.sample(rc(false), false);
  assert.equal(lost.loss, true);
  assert.equal(lost.arm, false);
  assert.equal(tx.arm(), false);
  assert.equal(tx.sample(rc(true, true), false).loss, false);
  assert.equal(tx.arm(), false);
  tx.sample(rc(), false);
  assert.equal(tx.arm(), true);
  tx.reset();
  assert.equal(tx.ready, false);
  assert.equal(tx.armed, false);
});

test('SITL applies FC samples in the pad frame, preserves Three objects and integrates charge once', () => {
  const quad = drone();
  const { pos, vel, omega, quat } = quad;
  applySample(quad, snapshot(5), frame, .5);
  assert.ok(quad.pos === pos && quad.vel === vel && quad.omega === omega && quad.quat === quat);
  assert.ok(pos.distanceTo(new Vector3(5, 9, 24)) < 1e-8);
  assert.ok(vel.distanceTo(new Vector3(-1, 3, -2)) < 1e-8);
  assert.deepEqual(omega.toArray(), [-3, -4, -2]);
  assert.ok(new Vector3(0, 0, -1).applyQuaternion(quat).distanceTo(new Vector3(-1, 0, 0)) < 1e-8);
  assert.equal(quad.armed, true);
  assert.equal(quad.motor, .4);
  assert.equal(quad.time, 5);
  assert.equal(quad.flightTime, .5);
  assert.equal(quad.battery.usedMah, 2);
  assert.equal(quad.battery.current, 14.4);
  assert.equal(quad.battery.voltage, 24.7);
  const next = snapshot(5.5);
  next.fcTelemetry.batteryMah = 5;
  applySample(quad, next, frame, .5);
  assert.equal(quad.battery.usedMah, 5);
  assert.equal(quad.battery.fraction, 1 - 5 / 1400);
  const stop = { ...snapshot(6), batteryCurrentA: 0, motorCmd: [0, 0, 0, 0], fcTelemetry: null };
  applySample(quad, stop, frame, .5);
  assert.equal(quad.armed, false);
  assert.equal(quad.flightTime, 1);
  assert.equal(quad.battery.usedMah, 5);
  applySample(quad, { ...snapshot(6.5), batteryCurrentA: 20 }, frame, 300);
  assert.equal(quad.battery.fraction, 0);
  assert.equal(quad.battery.empty, true);
});

test('SITL race samples use monotonic simulation time, ignoring duplicate and stale states', () => {
  const quad = drone(), samples = [], pictures = [];
  const link = Object.assign(Object.create(FlightLink.prototype), {
    ready: true, quad, radio: new Radio(quad), world: {}, basis: frame, state: snapshot(4.5),
    timer: () => ({ sample: (_pos, dt) => samples.push(dt) }),
    osd: { sample: (state, pos) => { assert.equal(pos, quad.pos); pictures.push(state.timeS); } },
  });
  for (const t of [4.5, 4.75, 4.75, 4.25, 5.25]) link.receive('state', snapshot(t));
  assert.deepEqual(samples, [.25, .5]);
  assert.deepEqual(pictures, [4.75, 5.25]);
  assert.equal(quad.time, 5.25);
  assert.equal(quad.flightTime, .75);
});

test('Savok keeps the Classic time-trial key, splits SITL by course and class', () => {
  const classic = { id: 'stadium', mm: 200 };
  const sitl = { ...classic, sitl: true };
  assert.equal(recordKey(classic), 'quadro.savok.tt.v1.200.stadium');
  assert.equal(new Set([classic, sitl, { ...sitl, id: 'courtyard' }, { ...sitl, mm: 75 }].map(recordKey)).size, 4);
});


test('SITL · only fresh server samples can expire ARM during browser backlog', () => {
  const quad = drone(), tx = new Radio(quad);
  const a = new ArmWindow();
  tx.ready = tx.bridgeConfirmsArm = true;
  tx.sample(rc(),false);
  assert.equal(tx.arm(),true);
  const first = tx.sample(rc(),false);
  a.control(first.arm, first.armId);
  assert.equal(a.observe(12.4, false),null);
  // Renderer catches up to old pre-ARM samples. They must not cancel P.
  quad.time += 2.8;
  assert.equal(tx.sample(rc(),false).arm,true);
  assert.equal(a.observe(12.45,true),null);
  assert.equal(a.observe(14,true),null);
  assert.equal(a.observe(14.1,false),first.armId);
  const link = Object.assign(Object.create(FlightLink.prototype),{quad,radio:tx});
  link.receive('armRejected',first.armId);
  assert.equal(tx.sample(rc(),false).arm,false);
  assert.equal(tx.arm(),true);
  link.receive('armRejected',first.armId);
  assert.equal(tx.sample(rc(),false).arm,true);
});

test('SITL · repeated high samples do not renew the 1.2 s ARM deadline', () => {
  const a = new ArmWindow();
  a.control(true,9);
  assert.equal(a.observe(5,false),null);
  a.control(true,9);
  assert.equal(a.observe(6.19,false),null);
  assert.equal(a.observe(6.21,false),9);
  assert.equal(a.observe(6.33,false),null);
  a.control(true,10);
  assert.equal(a.observe(7,false),null);
  a.control(false,10);
  assert.equal(a.observe(9,false),null);
});
