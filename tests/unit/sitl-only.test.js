import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FlightState } from '../../src/betaflight/state.js';
import { FlightLink } from '../../src/betaflight/flight.js';
import { Radio } from '../../src/betaflight/pilot.js';

test('SITL · no integrator or local arming path on the game vehicle', () => {
  const script = readFileSync(new URL('../../src/main.js',import.meta.url), 'utf8');
  assert.doesNotMatch(script, /physics\/Quad|\.step\(|tuneForFlight|new HUD|advanceBattery/);
  assert.match(script,/const link = new FlightLink\(/);
  const state = new FlightState({physics:{colliderRadius:.1},defaultMode:'hover'}, {getHeight:()=>0});
  assert.equal(state.mode,'angle');
  for (const name of ['step','advanceBattery','arm','setTune']) assert.equal(name in state,false);
  state.reset(1,2,3,90);
  assert.equal(state.altitude,3.1);
  assert.equal(state.battery.empty,true);
  assert.equal(new Radio(state).arm(),false);
  state.armed = true;
  state.motor = .8;
  state.vel.y = 5;
  state.fc = {};
  const link = Object.assign(Object.create(FlightLink.prototype), {
    ready:true,quad:state,radio:new Radio(state),state:state.fc,
    socket:{close(){}},osd:{reset(){}},banner:{style:{},setAttribute(){}},
  });
  const previous = globalThis.document;
  try {
    globalThis.document = {documentElement:{lang:'ru'}};
    link.fail('offline');
    link.fail('late');
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
  assert.equal(link.error,'offline');
  assert.equal(link.ready,false);
  assert.equal(state.armed,false);
  assert.equal(state.motor,0);
  assert.equal(state.speed,0);
  assert.equal(state.fc,null);
  assert.equal(link.radio.arm(),false);
});
