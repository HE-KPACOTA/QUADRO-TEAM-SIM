import {test} from 'node:test';
import assert from 'node:assert/strict';
import {preview} from '../../src/pilot/tuneImport.js';
import {normalize} from '../../src/tune/profiles.js';
test('Pilot bank import · selected profile, exact preview and separate originals',()=>{
  const old=normalize({active:0}), next=normalize({active:1});
  next.profiles[1].pid.roll.p=98;
  const one=preview(old,next,'2');
  assert.equal(one.target.profiles[2].pid.roll.p,98);
  assert.deepEqual(one.target.profiles.slice(0,2),old.profiles.slice(0,2));
  assert.equal(one.target.active,0);
  assert.notEqual(old.profiles[2].pid.roll.p,98);
  assert.ok(one.rows.some(([key,,value])=>key.includes('roll · p') && value==='98'));
  assert.deepEqual(preview(old,next,'all').target,next);
  assert.throws(()=>preview(old,next,''));
});
