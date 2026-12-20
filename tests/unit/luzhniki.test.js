import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stadiumChoice, isStadium, stadiumPoint, getPad, pads } from '../../src/luzhniki/entry.js';
import { isSavok } from '../../src/savok/entry.js';
import { makeStadium } from '../../src/luzhniki/world.js';
import { config } from '../../src/config.js';
import { collideSphere } from '../../src/physics/collision.js';

// Geometry tests do not need rasterized pixels. Keep the actual Three geometry,
// transforms and collision code, substituting only the Canvas2D paint surface.
function arena(point) {
  const prior = globalThis.document;
  try {
    globalThis.document = {
      createElement(tag) {
        assert.equal(tag,'canvas');
        const canvas = {};
        const gradient = () => ({addColorStop(){}});
        const data = () => ({data:new Uint8ClampedArray(0)});
        const ctx = new Proxy({
          canvas, createLinearGradient:gradient, createRadialGradient:gradient,
          getImageData:data, createImageData:data,
        },{get:(obj,key)=>obj[key] ?? (()=>{})});
        canvas.getContext = () => ctx;
        return canvas;
      },
    };
    return makeStadium(point,config);
  } finally {
    if (prior===undefined) delete globalThis.document;
    else globalThis.document=prior;
  }
}

test('Лужники · только встроенная карта и свободный полёт', () => {
  const doc = stadiumChoice('field');
  assert.equal(isStadium(doc),true);
  assert.equal(isSavok(doc),false);
  assert.equal(isStadium(JSON.parse(JSON.stringify(doc))),false);
  assert.equal(isStadium({name:'Лужники',point:'field'}),false);
  assert.throws(()=>stadiumChoice('__proto__'));
  assert.throws(()=>getPad('oval'));
  assert.throws(()=>stadiumPoint(doc,true),/Free flight/);
});

test('Лужники · стабильная геометрия, границы и проходимость', () => {
  const world = arena('balcony');
  assert.deepEqual(world.spawn,pads.balcony);
  const {colliders,terrain} = world;
  const seats = world.scenery.group.children.filter(m=>m.name.startsWith('Лужники / кресла'));
  assert.equal(seats.reduce((n,m)=>n+m.count,0),81000);
  assert.ok(colliders.length>1000 && colliders.length<32000);
  assert.deepEqual(arena('corner').colliders,colliders);
  assert.equal(world.outside({x:162,y:0,z:-160}),false);
  assert.equal(world.outside({x:326,y:80,z:0}),true);
  assert.equal(world.outside({x:0,y:251,z:0}),true);
  const hit = (x,y,z,r=.16) => collideSphere({x,y,z},r,terrain,colliders).length>0;
  for (const {x,z,ground} of Object.values(pads)) {
    assert.ok(hit(x,ground+.12,z));
    for (let h=.25;h<=1.75;h+=.125) assert.ok(!hit(x,ground+h,z,.23),[x,h,z].join(','));
  }
  for (let z=66.5;z>40;z-=.25) assert.ok(!hit(0,16.5,z),'balcony exit');
  for (let y=1;y<=65;y+=.5) {
    for (const [x,z] of [[0,0],[-40,0],[48,28]]) assert.ok(!hit(x,y,z),'skylight');
  }
  for (const sign of [-1,1]) {
    assert.ok(!hit(52.5*sign,1,0));
    assert.ok(hit(52.5*sign,1,3.66));
    assert.ok(hit(52.5*sign,2.44,0));
    assert.ok(hit(54.65*sign,1,0));
    assert.ok(hit(80*sign,5,0),'lower deck');
    assert.ok(hit(0,15,69.2*sign),'suites');
  }
  for (let i=0;i<36;i++) {
    const t=i*Math.PI/18;
    const through = (rx,rz,a,b) => {
      for (let y=a;y<=b;y+=.5) if (hit(rx*Math.cos(t),y,rz*Math.sin(t))) return true;
      return false;
    };
    assert.ok(through(114,89,31,51),'roof span');
    assert.ok(!through(72,47,38,53),'clear opening');
    assert.ok(!through(164,142,8,33),'clear flight around the columns');
  }
});
