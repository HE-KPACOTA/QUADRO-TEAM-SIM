const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const src = fs.existsSync(path.join(__dirname,'src','geo.js')) ? path.join(__dirname,'src') : path.join(__dirname,'..','src')
const g = Function(fs.readFileSync(path.join(src,'geo.js'),'utf8') + '\nreturn fitGeo;')()
const eq = (a,b,tol=1e-5)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<tol,'got '+a+', expected '+b)
const near = (a,b,tol)=>['x','y','z'].forEach(k=>eq(a[k],b[k],tol))
const circle=(x,y,r,n=32)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),y+r*Math.sin(i*2*Math.PI/n)])
const frame={
 hardware:[{id:'S3',size:'M3',x:15.25,y:-28.25,z:10.5,len:22},{id:'S4',size:3,x:-15.25,y:-28.25,z:10.5,len:22},{id:'B',x:2,y:3,len:0,z:10.5}],
 items:[{id:'7-1',part:{id:'7',holes:[circle(-56.659,-10,1.5),circle(-56.659,10,1.5)]},name:'Палуба',angle:90,y:-.4,t:2.5,z:8}]
}
const [post,deck]=g.pairs(frame)
const mount=[{x:-10,y:7.58,z:-15.2,diameter:3},{x:10,y:7.58,z:-15.2,diameter:3}]
test('targets use actual support heights, flipped profiles and stable IDs',()=>{
 const tp=g.targets(frame)
 assert.equal(tp.length,4)
 assert.equal(post.id,'S4__S3')
 assert.equal(post.a.z,10.5)
 assert.equal(post.b.top,32.5)
 eq(post.a.outerDiameter,6.9282)
 assert.equal(deck.a.plate,'7-1')
 near(deck.a,{x:-10,y:-57.059,z:10.5})
 assert.equal(deck.pitch,20)
 assert.equal(post.pitch,30.5)
 const twin=structuredClone(frame)
 twin.items.push({...twin.items[0],z:16,id:'7-2'})
 const pts=g.targets(twin)
 assert.equal(pts.length,6)
 assert.equal(pts[4].z,18.5)
 assert.notEqual(pts[4].id,pts[2].id)
 twin.items[1].flip=true
 near(g.targets(twin)[4],{x:10,y:56.259,z:18.5})
 twin.items[1].tilt=90
 assert.equal(g.targets(twin).length,4)
})
test('unmatched pitch, blocked hardware and narrow sleeves are rejected',()=>{
 const q=g.solve(...mount,post)
 assert.equal(q.ok,false)
 eq(q.delta,10.5)
 assert.equal(q.pose,null)
 assert.equal(g.solve({x:-15.25,y:0,z:0,diameter:5},{x:15.25,y:0,z:0,diameter:5},post).ok,false)
 assert.equal(g.solve([-15.25,0,0],[15.25,0,0],post,{offset:22.1}).ok,false)
 const blocked=structuredClone(frame)
 blocked.hardware.push({id:'B0',x:10,y:-57.059,len:0,z:10.5,below:2.5})
 assert.equal(g.pairs(blocked).length,1)
})
test('face normal, deck plane, 180 degree flip, vertical and oblique references',()=>{
 const sol=g.solve(...mount,deck,{offset:1})
 assert.ok(sol.ok)
 near(sol.pose,{x:0,y:-64.639,z:26.7})
 const rot=g.solve(...mount,deck,{flip:true})
 near(g.transform(rot.pose,mount[1]),deck.a)
 near(g.transform(rot.pose,mount[0]),deck.b)
 const side=g.solve([0,-10,4],[0,10,4],deck,{normal:[1,0,0]})
 assert.ok(side.ok)
 near(g.transform(side.pose,[0,-10,4]),deck.a)
 near(g.transform(side.pose,[0,10,4]),deck.b)
 near(g.transform(side.pose,[1,10,4]),{...deck.b,z:11.5})
 const skew=g.solve([0,0,0],[0,12,16],deck,{normal:[2,4,-3]})
 assert.ok(skew.ok)
 near(g.transform(skew.pose,[0,12,16]),deck.b)
})
test('invalid input cannot yield an installable pose',()=>{
 for(const bad of [null,NaN,Infinity,'',{},[Infinity,0,0]])assert.equal(g.solve(bad,mount[1],deck).ok,false)
 assert.equal(g.solve(mount[0],mount[0],deck).ok,false)
 assert.equal(g.solve(...mount,deck,{normal:[0,0,0]}).ok,false)
 assert.equal(g.solve(...mount,deck,{offset:NaN}).ok,false)
 assert.equal(g.solve(...mount,deck,{tolerance:Infinity}).ok,false)
 assert.deepEqual(g.detect(new Float32Array([0,1,2])),[])
 assert.deepEqual(g.detect(Array(9).fill(NaN)),[])
})
test('world/local roundtrip and accessory rotation preserve the relative mount',()=>{
 const zero={x:100,y:-30,z:21},acc={x:8,y:0,z:1,rx:0,ry:90,rz:0}
 const turned={x:109,y:10,z:-5,rx:0,ry:0,rz:90}
 const child=g.moveAccessory(zero,turned,acc)
 near(child,{x:0,y:8,z:1})
 near(g.transform(child,[0,0,1]),{x:0,y:9,z:1})
 for(const ry of [-90,-59,0,27,90]){
   const pose={x:3,y:-11,z:5,rx:-42,ry,rz:85}
   const probe={x:7,y:8,z:-12}
   near(g.inverse(pose,g.transform(pose,probe)),probe)
   const ac=g.moveAccessory(pose,zero,g.moveAccessory(zero,pose,acc))
   near(g.transform(ac,probe),g.transform(acc,probe))
 }
})
test('recognise real cylindrical through-holes, not a closed cap',()=>{
 const tin=path.join(src,'sample.js')
 const b=Buffer.from(fs.readFileSync(tin,'utf8').match(/b64:\s*['"]([^'"]+)/)[1],'base64')
 const v=new Float32Array(b.buffer,b.byteOffset,b.byteLength/4)
 const holes=g.detect(v)
 assert.equal(holes.length,1)
 const {a,b:end,pitch,normal}=holes[0]
 eq(pitch,30.5)
 eq(a.diameter,7.3)
 const result=g.solve(a,end,post,{normal})
 assert.ok(result.ok)
 near(g.transform(result.pose,a),post.a)
 const capped=new Float32Array(v.length+9)
 capped.set(v);capped.set([-20,0,-7.55,-10,0,-7.55,-15,12,-7.55],v.length)
 assert.deepEqual(g.detect(capped),[])
})
