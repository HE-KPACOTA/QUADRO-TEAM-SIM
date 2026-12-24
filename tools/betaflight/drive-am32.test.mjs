import test from 'node:test';
import assert from 'node:assert/strict';
import { driveFrame, runAM32 } from './drive-am32.mjs';
import { nativePaths } from './paths.mjs';
import { aero } from './drive-aero.mjs';

const binary = process.env.QUADRO_DRIVE_TEST_BINARY || nativePaths().am32;
const defaults = {timing:26,pwm:24,start:100,brake:10};
const motors = [defaults,defaults,defaults,{...defaults,timing:18,pwm:32}];
const kQ = [0,1,2,1].map(i=>aero[i].kQ);
const setup = {binary,motors,kQ};

test('AM32 · DShot300, inverted CRC, throttle domain and invalid EEPROM', async () => {
  for (const command of [0,48,520,1040,2047]) {
    const w=driveFrame(command);
    assert.equal(w>>5,command);
    assert.equal((w ^ w>>4 ^ w>>8 ^ w>>12)&15,15);
  }
  for (const invalid of [-1,1,47,2048,200.5,NaN]) assert.throws(()=>driveFrame(invalid));
  await assert.rejects(runAM32({...setup, kQ:[0,0]}), /нагрузка/);
  await assert.rejects(runAM32({...setup, motors:[...motors.slice(0,3),{...defaults,timing:43}]}), /ESC/);
  await assert.rejects(runAM32({...setup, signal:AbortSignal.abort()}), {name:'AbortError'});
});

test('AM32 · abort stops the host process and closes its recording', async () => {
  const c = new AbortController();
  await assert.rejects(runAM32({...setup, signal:c.signal, onProgress:()=>c.abort()}), {name:'AbortError'});
});

test('AM32 · four native ESCs, CCBlade load and independent fixed PWM', async () => {
  const data = await runAM32(setup);
  assert.equal(data.length,4);
  const rpm = data.map(m=>m.points[525][1]);
  for (const trace of data) {
    assert.equal(trace.points.length,865);
    assert.ok(trace.replies>1000);
    assert.deepEqual(trace.loss,[]);
    const point = trace.points[525];
    assert.equal(point[0],5.25);
    assert.equal(point[4],1040);
    assert.ok(point[1] > 4200 && point[1] < 6800);
    assert.ok(point[2] > 10 && point[2] < 12.4);
    assert.ok(point[3] > 0.1 && point[3] < 4);
    assert.ok(Math.abs(trace.points.at(-1)[1]) < 100);
    assert.equal(trace.points.at(-1)[4],0);
  }
  assert.ok(rpm[0]>rpm[1] && rpm[1]>rpm[2], 'higher load must decrease RPM');
  assert.ok(Math.abs(rpm[3]-rpm[1])>20, 'changed tuning must affect the motor');
  console.log('AM32 · 5.25 s · RPM',rpm,'BDShot',data.map(m=>m.replies));
  assert.ok(JSON.stringify(data).length < 150*1024);
});
