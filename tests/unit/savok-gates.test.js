import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { droneSpec } from '../../src/fleet/specs.js';
import { prepareTracks } from '../../src/savok/raceMarks.js';
import { worldSteps } from '../../map-editor/src/race/course.js';
import { parts } from '../../map-editor/src/race/parts.js';

const terrain = { getHeight: () => 0 };
const byType = new Set(parts.map(part => part.type));

test('Савок · неподходящий класс не добавляет ворот, проём проверяется до загрузки GLB', () => {
  for (const mm of [null, undefined, '200', 123, droneSpec('solovey').mm]) {
    assert.deepEqual(prepareTracks(terrain, mm, .16), []);
  }
  assert.throws(() => prepareTracks(terrain, 75, 2), /Проём/);
});

for (const id of ['moth26', 'pyro', 'void', 'vader']) {
  const { mm, radius } = droneSpec(id);
  test('Савок · разметка старта и выделение нужного проёма, '+mm+' мм', () => {
    const tracks = prepareTracks(terrain, mm, radius);
    assert.equal(tracks.filter(track => track.stadium).length, 1);
    assert.ok(tracks.filter(track => !track.stadium).length >= 2);
    for (const track of tracks) {
      const { group, steps, doc, highlight, spawn } = track;
      assert.equal(track.mm, mm);
      assert.deepEqual(steps, worldSteps(doc, terrain));
      assert.ok(doc.list.every(item => byType.has(item.type)));
      const flag = group.getObjectByName('Савок / стартовый флаг');
      const focus = group.getObjectByName('Савок / цель');
      const line = group.getObjectByName('Савок / линия старта');
      const [x,y,z] = steps[0].center;
      assert.ok(flag.visible && !focus.visible);
      assert.ok(flag.position.y > y+steps[0].h/2);
      assert.ok(line.position.y > spawn.ground && line.position.y < spawn.ground+.025);
      assert.equal(line.position.x, x);
      assert.equal(line.position.z, z);
      const dir = new Vector3(0,1,0).applyQuaternion(line.quaternion);
      assert.ok(dir.dot(new Vector3(x-spawn.x,0,z-spawn.z).normalize()) > .99999);
      for (const [i, step] of steps.entries()) {
        highlight(i);
        assert.ok(!flag.visible && focus.visible);
        assert.deepEqual(focus.position.toArray(), step.center);
        assert.equal(focus.scale.x, step.w);
        assert.ok(Number.isFinite(focus.scale.y) && focus.scale.y > 0);
        const facing = new Vector3(0,0,-1).applyQuaternion(focus.quaternion);
        assert.ok(facing.distanceTo(new Vector3(...step.normal)) < 1e-6);
        if (step.normal[1] === 0) assert.ok(new Vector3(0,1,0).applyQuaternion(focus.quaternion).y > .99999);
        assert.equal(focus.material.color.r > focus.material.color.g, step.role === 'finish');
      }
      highlight(steps.length);
      assert.ok(!flag.visible && !focus.visible);
      highlight(null);
      assert.ok(flag.visible && !focus.visible);
    }
  });
}
