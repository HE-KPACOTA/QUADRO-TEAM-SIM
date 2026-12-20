import test from 'node:test'
import assert from 'node:assert/strict'
import { blocked, worldBoxes } from '../src/model.js'
import { parts } from '../src/race/parts.js'
import { boxes, openings } from '../src/race/shapes.js'
import { RaceTimer } from '../src/race/timer.js'

const origin = { x: 0, z: 0, k: 1, yaw: 0 }
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' ≠ ' + b)
function point(gate, along, across = 0) {
  const [x,y,z] = gate.center.map((v,i) => v + along * gate.normal[i] + across * gate.right[i])
  return {x,y,z}
}

test('Коллизии 42 моделей и проверка направления в 41 проёме', () => {
  assert.equal(new Set(parts.map(p => p.type)).size, 42)
  let count = 0
  for (const {type, nominalW, nominalH} of parts) {
    const n = parseInt(type, 10)
    const expected = n >= 18 && n <= 27 ? 0 : [2,10,16].includes(n) ? 2 : [3,11,12].includes(n) ? 3 : 1
    const gates = openings(type)
    const colliders = worldBoxes(origin, 0, boxes(type))
    assert.equal(gates.length, expected, type)
    assert.ok(colliders.length > 0, type)
    for (const b of colliders) {
      assert.ok([b.x,b.y,b.z,b.hx,b.hy,b.hz,b.yaw].every(Number.isFinite), type)
      assert.ok(Math.min(b.hx,b.hy,b.hz) > 0, type)
    }
    for (const [i,g] of gates.entries()) {
      count++
      assert.equal(g.w, nominalW, type)
      assert.equal(g.h, n === 12 && i === 2 ? Infinity : nominalH, type)
      near(Math.hypot(...g.normal), 1)
      near(Math.hypot(...g.right), 1)
      near(g.normal.reduce((sum,v,j) => sum + v*g.right[j], 0), 0)
      if (i && n !== 16) assert.ok(g.center[1] > gates[i-1].center[1], type)
      for (const along of [-.3, 0, .3]) assert.equal(blocked(point(g,along), colliders, .16), false, type)
      for (const sign of [-1,1]) assert.equal(blocked(point(g,0,sign*g.w/2), colliders, .16), true, type)
      const timer = new RaceTimer([g])
      timer.reset(point(g,.3))
      timer.sample(point(g,-.3), .05)
      assert.equal(timer.message, 'reverse', type)
      timer.sample(point(g,.3), .05)
      assert.equal(timer.index, 1, type)
    }
  }
  assert.equal(count, 41)
  assert.deepEqual(boxes('01-unknown'), [])
  assert.deepEqual(openings('01-unknown'), [])
})

test('У Dive и Launch разные наклоны, маршрут Offset 90 начинается с башни', () => {
  const [dive] = openings('13-champ-dive')
  near(dive.center[1], 4.1148)
  near(dive.normal[1], -Math.sqrt(.91))
  near(dive.normal[2], .3)
  const [launch] = openings('14-champ-launch')
  near(launch.center[1], 4.572)
  assert.deepEqual(launch.normal, [0,1,0])
  const [upper,lower] = openings('16-champ-offset90')
  assert.deepEqual(upper.normal, [-1,0,0])
  assert.deepEqual(lower.normal, [0,0,1])
  near(upper.center[0], 1.524)
  near(upper.center[1], 3.3528)
  near(lower.center[2], 1.524)
  near(lower.center[1], .9144)
})

test('У верхнего яруса без перекладины проверяется только нижний край по высоте', () => {
  const top = openings('12-champ-topless')[2]
  near(top.bottom, 4.8768)
  const timer = new RaceTimer([top])
  for (const [y, expected] of [[top.bottom + .15,0], [top.bottom + .17,1], [20,1]]) {
    timer.reset({x:0, y, z:1})
    timer.sample({x:0, y, z:-1}, .1)
    assert.equal(timer.index, expected)
  }
})

test('Барьер GQ остаётся на своей стороне после поворота, переноса и масштабирования', () => {
  const placement = { x: 8, z: 5, yaw: 90, k: 2 }
  for (const [type,side] of [['41-gq-combo-right',1], ['42-gq-combo-left',-1]]) {
    const solids = worldBoxes(placement, 3, boxes(type))
    const hit = dz => blocked({x:8, y:4, z:5 + dz}, solids, .16)
    assert.equal(hit(-6*side), true)
    assert.equal(hit(6*side), false)
    assert.equal(hit(0), false)
  }
})
