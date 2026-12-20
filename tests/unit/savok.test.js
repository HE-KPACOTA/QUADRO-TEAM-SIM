import { junctions, schoolCrossings } from '../../src/savok/paint.js';
import { bendPoint } from '../../src/savok/bend.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSavok, savokChoice, cityPoint } from '../../src/savok/entry.js';
import { buildings, roads, pads, bounds, sites, shops, paths, lanes } from '../../src/savok/plan.js';
import { landscape, roadBox, overlaps } from '../../src/savok/life.js';

test('Савок · только встроенная карта, запрет гонки на уровне сессии', async () => {
  const doc = savokChoice('bash');
  assert.equal(isSavok(doc), true);
  assert.equal(isSavok({name:'Савок',point:'bash',builtin:true}), false);
  assert.equal(isSavok(JSON.parse(JSON.stringify(doc))), false);
  assert.throws(()=>cityPoint(doc,true), /Free flight only/);
});

test('Савок · опорные высоты, четыре стороны квартала, коридоры улиц', () => {
  const anchor = buildings.filter(b=>b.street==='Башиловская' && ['7','9'].includes(b.label));
  assert.equal(anchor.length,2);
  assert.deepEqual(anchor.map(b=>b.h),[18,18]);
  assert.ok(anchor[0].z>anchor[1].z);
  for(const name of ['Башиловская','Писцовая','Полтавская','2-я Квесисская','3-я Бебеля']) {
    assert.ok(roads.some(r=>r.name===name));
  }
  for(const b of buildings) {
    assert.ok(b.h>0 && b.w>0 && b.d>0 && b.floors>0);
    for(const r of roads) assert.ok(!overlaps(roadBox(r), b.x,b.z,b.w,b.d),
      [r.name,r.c,b.x,b.z,b.label].join(' · '));
  }
});

test('Савок · воспроизводимость посадок и парковки, высота деревьев и девять стартов', () => {
  const exclude=[{x:59,z:-83,w:90,d:136}];
  const a=landscape(exclude);
  assert.deepEqual(a,landscape(exclude));
  assert.equal(a.trees.some(t=>t.x<0 && t.x> -18 && t.z>140 && t.z<244 && t.h>18),true);
  assert.equal(new Set(pads.map(p=>p.id)).size,9);
  for(const {x,z} of pads) {
    assert.ok(x>bounds.minX && x<bounds.maxX && z>bounds.minZ && z<bounds.maxZ);
    assert.ok(!buildings.some(b=>overlaps(b,x,z,2,2)));
    assert.ok(!a.trees.some(t=>Math.hypot(t.x-x,t.z-z)<2));
    assert.ok(!a.cars.some(c=>Math.hypot(c.x-x,c.z-z)<3.5));
  }
});

test('Савок · въезд между торцами, поворот к площадке и раздельная парковка', () => {
  const {cars,trees}=landscape([]);
  const get=label=>buildings.find(b=>b.label===label && b.street==='Башиловская');
  const yard=roads.find(r=>r.name==='3-я Бебеля');
  const p=pads.find(s=>s.id==='court');
  assert.equal(p.x,yard.c);
  assert.ok(p.z>yard.from && p.z<128);
  assert.ok(get('11').z+get('11').d/2<yard.from-2.5);
  assert.ok(get('9').z-get('9').d/2>yard.from+2.5);
  const house=buildings.find(b=>b.label==='34' && b.street===yard.name);
  assert.ok(house.x+house.w/2<yard.c-10 && house.front==='E');
  assert.equal(get('12').kind,'market');
  assert.ok(trees.some(t=>t.kind==='willow' && t.x>p.x && t.x<-34));
  assert.ok(cars.some(c=>c.type==='taxi' && c.x>-23 && c.x<-10 && c.z>124 && c.z<129));
  for (const c of cars) {
    const across=Math.abs(Math.sin(c.yaw))>.5;
    const w=across?4.7:1.98,d=across?1.98:4.7;
    for(const lane of [{x:-25.5,z:123,w:35,d:3.8},{x:-43,z:182,w:3.9,d:118}])
      assert.ok(!overlaps(lane,c.x,c.z,w,d),JSON.stringify(c));
  }
});

test('Савок · десять современных улиц, примыкания и тупики',()=>{
  const find=name=>roads.find(r=>r.name===name);
  for(const name of ['Башиловская','Вятская','Писцовая','Полтавская','1-я Бебеля','2-я Бебеля',
    '3-я Бебеля','1-я Квесисская','2-я Квесисская','4-й Вятский переулок']) {
    assert.ok(find(name),name);
    assert.ok(buildings.some(b=>b.label && b.street===name),name);
  }
  for(const n of [1,2,3])assert.ok(!find(n+'-й Вятский переулок'));
  const kv=find('1-я Квесисская'),kv2=find('2-я Квесисская'),pis=find('Писцовая');
  assert.ok(kv.from>find('Петровско-Разумовский проезд').c && kv.to<find('Бутырская').c);
  assert.equal(pis.to,find('Вятская').c);
  assert.equal(find('Полтавская').from,find('4-й Вятский переулок').c);
  const links=junctions(kv2,roads).filter(q=>q.other.name.endsWith('Бебеля'));
  assert.equal(new Set(links.map(q=>q.other.c)).size,3);
  assert.equal(find('1-я Бебеля').from,kv2.c);
  assert.equal(find('2-я Бебеля').to,kv2.c);
  for(const r of roads)if(r.walks.length)
    assert.deepEqual(schoolCrossings(r,junctions(r,roads)),r.walks);
});

test('Савок · непрерывность изгиба, свободный коридор между домами',()=>{
  const ends=roads.filter(r=>r.name==='Башиловская');
  const p=bendPoint(0), q=bendPoint(1);
  assert.deepEqual([p.x,p.z,q.x,q.z],[ends[0].c,ends[0].from,ends[1].c,ends[1].to]);
  let last=p,len=0;
  for(let i=1;i<=200;i++) {
    const {x,z,nx,nz}=bendPoint(i/200);
    assert.ok(z<last.z);
    assert.ok(Math.abs(Math.hypot(nx,nz)-1)<1e-6);
    len+=Math.hypot(last.x-x,last.z-z);last={x,z};
    assert.ok(!buildings.some(b=>overlaps(b,x,z,19,19)));
  }
  assert.ok(len>135 && len<164);
});

test('Савок · каждый двор имеет свой участок и связь, каждая вывеска — стену',()=>{
  assert.equal(sites.length,62);
  assert.equal(new Set(sites.map(s=>s.id)).size,sites.length);
  for(const [i,s] of sites.entries()) {
    assert.ok(s.linked && s.w>=13 && s.d>=13,s.id);
    for(const obj of [...buildings,...roads.map(r=>roadBox(r)),...sites.slice(0,i)])
      assert.ok(!overlaps(obj,s.x,s.z,s.w,s.d),s.id);
    assert.ok([...paths,...lanes].some(([x,z,w,d])=>overlaps(s,x,z,w+1,d+1)),s.id);
  }
  assert.equal(shops.filter(s=>s.kind==='school').length,7);
  assert.equal(shops.filter(s=>s.kind!=='school').length,42);
  for(const s of shops) {
    const b=buildings.find(o=>s.x===o.x&&s.z===o.z);
    assert.ok(b&&s.text&&['E','S','N','W'].includes(s.side),s.text);
    if(s.width)assert.ok(Math.abs(s.offset)+s.width*.5<=('EW'.includes(s.side)?b.d:b.w)*.5,s.text);
  }
});
