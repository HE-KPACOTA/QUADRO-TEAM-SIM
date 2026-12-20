'use strict';
// Run next to src/clearance.js or in its tests/ subdirectory.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const dir=['src','../src'].map(s=>path.resolve(__dirname,s)).find(d=>fs.existsSync(path.join(d,'clearance.js')));
const source=fs.readFileSync(path.join(dir,'clearance.js'),'utf8');
const {check}=Function(source+';return fitClearance')();
const box=(x,y,z)=>{
  const pts=Array.from({length:8},(_,n)=>[(n&1?1:-1)*x/2,(n&2?1:-1)*y/2,(n&4?1:-1)*z/2]);
  return new Float32Array([0,2,1,1,2,3,4,5,6,6,5,7,0,1,4,4,1,5,2,6,3,3,6,7,0,4,2,2,4,6,1,3,5,5,3,7].flatMap(i=>pts[i]));
};
const rect=(x,y=x)=>[[-x,-y],[-x,y],[x,y],[x,-y]];
const base={x:0,y:0,z:0,angle:0,t:2,part:{outer:rect(10),holes:[rect(3)]},id:'PL'};
const part={id:'A',x:0,y:0,z:1};
const solid=box(4,4,4), floor={items:[base]}, air={items:[],hardware:[]};
const okay=result=>assert.deepEqual(result.block,[]);
const fails=(result,re)=>assert.match(result.block.join('\n'),re);
okay(check(floor,part,solid)); // passes the open slot
okay(check(floor,{...part,x:6,z:4},solid)); // rests on upper surface
assert.deepEqual(check(floor,{...part,x:6,z:5},solid,[],1).warn,[]); // spacer
assert.ok(check(floor,{...part,x:6,z:6},solid).warn.length); // unsupported
fails(check(floor,{...part,x:6},solid),/PL/);
const tilted={items:[{...base,tilt:90,part:{outer:rect(10)}}]};
fails(check(tilted,part,solid),/PL/);
okay(check(tilted,{...part,x:-3},solid));
const rotated={items:[{...base,angle:90,flip:true,part:{outer:rect(10),holes:[rect(3).map(([x,y])=>[x+5,y])]}}]};
okay(check(rotated,{...part,y:-5},solid));
fails(check(rotated,{...part,y:5},solid),/PL/);
const stand={hardware:[{x:0,y:0,z:0,len:10,size:3,id:'S1'}]};
fails(check(stand,{...part,z:4},solid),/S1/);
okay(check(stand,{...part,x:7,z:4},solid));
const other=[{part:{...part,id:'B'},positions:solid}];
fails(check(air,part,solid,other),/B/);
okay(check(air,{...part,x:4},solid,other));
okay(check(air,{...part,x:3.5,rz:90},box(7,1,3),other));
fails(check(air,{...part,x:3.5},box(7,1,3),other),/B/);
okay(check(air,part,solid,[{part,positions:solid}])); // updating itself
const oneFace=solid.subarray(6*3);
assert.ok(check(floor,{...part,x:6},oneFace).warn.length);
assert.ok(check(floor,part,new Float32Array(9*260001)).warn.length);
assert.ok(check(floor,{...part,y:NaN},solid).block.length);
assert.ok(check(floor,part,null).block.length);
if(fs.existsSync(path.join(dir,'sample.js'))){
  const qA={},Q4={};
  const sample=Function('qA','Q4',fs.readFileSync(path.join(dir,'sample.js'),'utf8')+';return fitSample')(qA,Q4);
  const bytes=Buffer.from(qA[sample.id].b64,'base64');
  const vertices=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
  const posts={hardware:[-15.25,15.25].map((x,i)=>({x,y:-28.25,z:10.5,len:22,size:3,id:'S'+(i+3),above:2,below:2.5}))};
  const sleeve={...part,y:-28.25-sample.a.y,z:10.5-sample.a.z};
  okay(check(posts,sleeve,vertices));
  fails(check(posts,{...sleeve,x:4},vertices),/S[34]/);
}
console.log('clearance: OK');
