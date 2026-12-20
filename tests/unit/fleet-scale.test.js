import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { DroneModel } from '../../src/drone/DroneModel.js';
import { findDrone } from '../../src/fleet/catalog.js';
import { droneSpec } from '../../src/fleet/specs.js';

test('Класс дрона · диагональ моторов, винты и размеры в метрах', () => {
  const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-6, `${a} vs ${b}`);
  const sizes = new Map();
  for (const [id,mm,inches] of [
    ['moth26',75,null], ['pyro',130,3], ['void',200,5], ['type-r',200,5], ['vader',330,7],
  ]) {
    const spec = droneSpec(id);
    assert.equal(findDrone(id).mm,mm);
    assert.equal(spec.mm,mm);
    assert.equal(spec.propIn,inches);
    const model = new DroneModel({},id);
    const centers = model.props.map(p => p.getWorldPosition(new Vector3()));
    const diameter = (inches ? inches*25.4 : 40)/1000;
    for (const [i,disc] of model.props.entries()) {
      near(centers[i].distanceTo(centers[3-i]),mm/1000);
      const scale = disc.getWorldScale(new Vector3()).x;
      near(disc.geometry.parameters.radius*2*scale,diameter);
      const edge = model.blades[i].children[0].geometry.attributes.position;
      let r=0;
      for (let j=0;j<edge.count;j++) r=Math.max(r,Math.hypot(edge.getX(j),edge.getZ(j)));
      near(r*2*scale,diameter);
      for (const [j,other] of centers.entries()) {
        if (j!==i) assert.ok(centers[i].distanceTo(other)>diameter);
      }
    }
    const size = new Box3().setFromObject(model.body,true).getSize(new Vector3());
    sizes.set(id,size.x);
  }
  assert.ok(sizes.get('moth26')<sizes.get('pyro'));
  for (const racer of ['void','type-r']) {
    assert.ok(sizes.get('pyro')<sizes.get(racer));
    assert.ok(sizes.get(racer)<sizes.get('vader'));
  }
  assert.equal(findDrone('solovey').mm,0);
});
