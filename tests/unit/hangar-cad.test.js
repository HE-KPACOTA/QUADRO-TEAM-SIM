import { test } from 'node:test';
import assert from 'node:assert/strict';
import { init, stats } from '../../src/workshop/data.js';
import { fittings } from '../../src/workshop/engineering.js';
import { sync } from '../../src/workshop/net.js';
import { frameData, cutCard, classFromSpan } from '../../src/workshop/cut-frame.js';
import { packFlightBuild, validateFlightBuild } from '../../src/workshop/contract.js';
import { assembleDrone } from '../../src/workshop/assembled.js';

function fixture() {
  const b={...init('vader'), layout:{fcYaw:0,tilt:9,batteryZ:0}};
  const f=frameData({
    id:'cut-a',name:'Pilot’s carbon',mm:320,mass:154,
    items:[{
      part:{outer:[[-124,-140],[124,-140],[124,140],[-124,140]],holes:[[[1,2],[4,2],[4,9],[1,9]]]},
      name:'A',x:0,y:0,z:0,t:4,
    }],
    hardware:[{len:22,size:3,x:7,y:0,z:4}],
    motors:[[96,-128],[96,128],[-96,-128],[-96,128]],
    plastics:[
      {id:'P1',name:'Holder',model:'test',mass:2.79,attachment:'camera',y:64,z:22,accessory:{x:1,y:2,z:5,rx:37,rz:180}},
      {id:'P2',name:'Antenna',model:'test',mass:2.81,attachment:'antenna',y:-64,z:22},
      {id:'P3',name:'Lamp',model:'test',mass:1.04,attachment:'led',y:-72,z:22},
    ],
  });
  b.cutFrame=f;
  b.real.frame=cutCard(f);
  b.led.type='rear';
  b.trim.canopy=b.trim.mount=true;
  sync(b);
  return b;
}
const packet=b=>JSON.parse(JSON.stringify(packFlightBuild(b,'test-lab')));

test('Рама DXF · в SITL идут только размеры, оси, масса и тип креплений',()=>{
  const b=fixture(), wire=packet(b), spec=validateFlightBuild(b.id,wire);
  assert.deepEqual(wire.cad,{motors:b.cutFrame.motors,parts:[[2.79,1],[2.81,2],[1.04,3]]});
  assert.doesNotMatch(JSON.stringify(wire),/outer|Holder|holes|P1|Pilot|hardware|test\.stl/);
  assert.equal(spec.massG,stats(b).mass);
  assert.equal(spec.wheelbase,320);
  assert.deepEqual(spec.motorAxes,[[-.128,.096,0],[.128,.096,0],[-.128,-.096,0],[.128,-.096,0]]);
  assert.equal(spec.mm,330);
  assert.deepEqual(fittings(b).map(([k])=>k),['led','print-fdm-P1','print-fdm-P2','print-fdm-P3']);
  assert.equal(spec.cells,6);
  assert.equal(spec.capacityMah,2300);
  assert.ok(JSON.stringify(wire).length<5000);
  assert.deepEqual([70.5,75,79.5,79.51,128,200,250,320].map(classFromSpan),[75,75,75,0,130,200,0,330]);
});

test('Рама DXF · подмена класса, зазоров или обвеса не допускается',()=>{
  const b=fixture();
  for (const edit of [
    p=>p.real.frame.wheelbase=200,
    p=>p.real.frame.maxProp=250,
    p=>p.cad.motors[0]=p.cad.motors[1],
    p=>p.cad.motors[0][1]=NaN,
    p=>p.cad.parts[1][0]=-1,
    p=>p.cad.parts[1][0]=Infinity,
    p=>p.cad.parts[1][1]=1,
    p=>p.cad.parts.push([1,4]),
    p=>p.cad.parts=Array(257).fill([1,0]),
    p=>p.cad.raw='mesh',
    p=>p.hangar={enabled:true},
  ]) {
    const p=packet(b);
    edit(p);
    assert.throws(()=>validateFlightBuild(b.id,p),RangeError);
  }
  b.real.frame.cutId='missing';
  assert.throws(()=>packet(b),RangeError);
});

test('FDM · зажим, камера и винты в полёте занимают места, назначенные на столе', t=>{
  const original=globalThis.printGeometry;
  t.after(()=>{if(original===undefined)delete globalThis.printGeometry;else globalThis.printGeometry=original;});
  let calls=0;
  globalThis.printGeometry=id=>{
    assert.equal(id,'test');
    calls++;
    return Float32Array.of(0,0,0, 3,0,0, 0,4,0);
  };
  const b=fixture(), m=assembleDrone(b);
  assert.ok(m.body.getObjectByName('FDM · Holder'));
  assert.equal(m.body.getObjectByName('FDM · Lamp').geometry,m.body.getObjectByName('FDM · Antenna').geometry);
  assert.equal(calls,1);
  assert.deepEqual(m.blades.map(o=>[o.position.x,o.position.z]),b.cutFrame.motors.map(([x,y])=>[x/1000,-y/1000]));
  const cam=m.body.getObjectByName('cam');
  assert.equal(cam.position.x,.001);
  assert.equal(cam.position.z,-.066);
  assert.equal(cam.position.y,.014);
});
