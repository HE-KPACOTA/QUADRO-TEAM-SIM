import test from 'node:test';
import assert from 'node:assert/strict';
import {createState, boards, soc, run, watts, tick, problem, programs} from '../../src/hangar/energy/model.js';
import {readState} from '../../src/hangar/energy/store.js';

function plug(db,slot,i=0,kind='charge'){
  const id=db.mount[slot], p=db.packs[id];
  delete db.mount[slot];
  const c=Object.assign(db.channels[i],{id,kind,state:'run',n:p.n,bal:p.n>1,rate:1.5});
  return {p,c};
}
test('Energy Lab · two 6S channels share a 40 W input, pause releases the budget',()=>{
  const db=createState();
  const a=plug(db,'void'),b=plug(db,'vader',1);
  assert.deepEqual(watts(db),[20,20]);
  tick(db,30);
  a.c.state='pause';
  const before=structuredClone(a.p.cells);
  assert.deepEqual(watts(db),[0,28]);
  tick(db,30);
  assert.deepEqual(a.p.cells,before);
  assert.equal(b.c.time,60);
  assert.doesNotThrow(()=>readState(JSON.stringify(db)));
  db.mount.void=a.p.id;
  assert.throws(()=>readState(JSON.stringify(db)));
});
test('Energy Lab · every compatible pack finishes all applicable programs',()=>{
  for(const slot of Object.keys(boards))for(const kind of Object.keys(programs)){
    const db=createState(),{p,c}=plug(db,slot,0,kind);
    if(slot==='moth26'&&kind==='balance'){
      assert.ok(problem(db,c));
      tick(db,20);
      assert.equal(c.state,'pause');
      continue;
    }
    assert.equal(problem(db,c),'');
    tick(db,36000);
    assert.equal(c.state,'done',slot+' '+kind);
    assert.ok(Math.abs(soc(p)-(kind==='store'?.5:kind==='drain'?.15:1))<.012);
    assert.doesNotThrow(()=>readState(JSON.stringify(db)));
  }
});
test('Energy Lab · incompatible or unsafe programs consume no charge',()=>{
  for(const override of [{n:4},{chem:'LiHV'},{bal:false},{cable:false}]){
    const db=createState(),{p,c}=plug(db,'pyro');
    const before=soc(p);
    Object.assign(c,override);
    tick(db,10);
    assert.equal(c.state,'pause');
    assert.equal(soc(p),before);
  }
  for(const id of ['QT-032','QT-017']){
    const db=createState();
    db.mount.pyro=id;
    const {c}=plug(db,'pyro');
    assert.ok(problem(db,c));
  }
});
test('Energy Lab · repeatable 30-second reference load, weak cell 3, no debit',()=>{
  const db=createState(),opt={mass:0,ct:0,cp:0,gain:1.75};
  const before=structuredClone(db);
  const a=run(db.packs['QT-042'],opt), b=run(db.packs['QT-031'],opt);
  assert.equal(a.jmin,2);
  assert.equal(a.ended,30);
  assert.ok(a.wmin<b.wmin);
  assert.deepEqual(a,run(db.packs['QT-042'],opt));
  assert.deepEqual(db,before);
});
