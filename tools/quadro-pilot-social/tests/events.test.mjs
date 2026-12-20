import test from 'node:test';
import assert from 'node:assert/strict';
import {act,view,applyFlight,win,canViewEvent} from '../backend/events.mjs';
import {courses} from '../backend/courses.mjs';

function fixture(){
  const s={users:{},projects:{},entries:{},teams:{},flights:{},events:{}};
  const epoch=Date.UTC(2026,1,1);
  for(const id of 'abcdefg')s.users[id]={id,privacy:{stats:true}};
  for(const [id,ids] of [['i','abc'],['j','def']]){
    s.teams[id]={id,name:id,kit:{version:2},members:Object.fromEntries([...ids].map((u,i)=>[u,{role:i?'pilot':'owner'}]))};
  }
  const who=(uid,dt=0)=>({s,uid,me:s.users[uid],now:epoch+dt});
  const create=(extra={})=>act(who('a'),'events.create',{title:'Sprint',courseId:'oval-200',start:epoch,end:epoch+300000,team:false,hidden:false,...extra});
  function run(uid,ms=50000,props={},delta=120000){
    const c=courses['oval-200'];
    const f={id:'f'+Object.keys(s.flights).length,user:uid,mm:200,model:'void',courseId:c.id,courseHash:c.hash,gateCount:c.count,at:epoch+delta,map:'savok',timeMs:ms,
      outcome:'finish',splits:Array.from({length:c.count},(_,i)=>Math.round(i*ms/(c.count-1))),...props};
    applyFlight(who(uid,delta),f);
    s.flights[f.id]=f;
    return f;
  }
  return {s,epoch,who,create,run};
}
test('private challenge, time bounds, class / route mismatch and locked withdrawal',async()=>{
  const {s,who,create,run}=fixture();
  const {id}=await create({hidden:true,invited:['a','b'],model:'void'});
  assert(!canViewEvent(s,id,'c'));
  assert(!view(who(null)).events[id]);
  await assert.rejects(act(who('c'),'events.join',{id}));
  await act(who('a'),'events.join',{id});
  await assert.rejects(act(who('a'),'events.join',{id}));
  for(const props of [{model:'type-r'},{mm:75},{courseHash:'bad'},{map:'luzhniki'}])assert(!run('a',50000,props).eventId);
  assert(!run('a',50000,{},20000).eventId);
  assert(!run('a',50000,{},300000).eventId);
  const old=run('a'),best=run('a',41000);
  assert.equal(best.eventId,id);
  await assert.rejects(act(who('a'),'events.leave',{id}));
  assert(!win(who('a',299999),best));
  assert(win(who('a',300000),best));
  assert(!win(who('a',300000),old));
  assert(!view(who('a',300000)).raceRatings.pilots.some(p=>p.results.some(r=>r.ms===41000)));
});
test('three confirmations, frozen team kit, missing result, tied places and points',async()=>{
  const {who,create,run}=fixture();
  const {id}=await create({team:true});
  await assert.rejects(act(who('b'),'events.join',{id,teamId:'i',roster:['a','b','c']}));
  for(const [teamId,roster] of [['i',[...'abc']],['j',[...'def']]]){
    await act(who(roster[0]),'events.join',{id,teamId,roster});
    assert(!run(roster[0]).eventId);
    for(const pilot of roster.slice(1))await act(who(pilot),'events.confirm',{id});
  }
  for(const u of 'abcde')run(u);
  assert.equal(view(who('a',180000)).league[0].forecast,0);
  const final=run('f');
  const current=view(who('b',200000));
  assert.equal(current.league[0].forecast,25);
  assert.equal(current.league[0].score,0);
  const closed=view(who('b',310000));
  assert.equal(closed.league[1].score,25);
  assert(Object.values(closed.entries).every(r=>r.place===1&&r.ms===150000&&r.kitVersion===2));
  assert(win(who('f',310000),final));
});
test('standard and custom races are separated, repeats count once per UTC day and track',()=>{
  const {run,who}=fixture();
  run('a'); run('a',45000); run('a',60000,{custom:true});
  const pilots=view(who('b',200000)).raceRatings.pilots;
  assert.equal(pilots.length,2);
  assert.equal(pilots[0].n,1);
  assert.equal(pilots[0].results[0].ms,45000);
  assert.equal(pilots[1].reg,'custom');
  assert.equal(Object.keys(courses).length,24);
});
test('cancel only by author before start, reject cross-class model, guard unknown ids',async()=>{
  const {who,create,epoch}=fixture();
  await assert.rejects(create({courseId:'__proto__'}));
  await assert.rejects(create({model:'vader'}));
  const {id}=await create({start:epoch+60000});
  await assert.rejects(act(who('b'),'events.cancel',{id}));
  await act(who('a'),'events.cancel',{id});
  await assert.rejects(act(who('b'),'events.join',{id}));
});
test('author track remains tied to the published course geometry and gate count',async()=>{
  const {s,who,create,run}=fixture();
  s.projects.route={id:'route',owner:'a',kind:'track',visibility:'copy',mm:200,courseHash:'own-hash',gates:21,version:2,name:'Track'};
  const {id}=await create({courseId:'route'});
  await act(who('b'),'events.join',{id});
  const route={courseId:'own-hash',courseHash:'own-hash',map:'custom'};
  assert(!run('b',65000,{...route,gateCount:20}).eventId);
  assert(!run('b',65000,{...route,courseHash:'changed'}).eventId);
  assert.equal(run('b',65000,route).eventId,id);
  assert.equal(view(who('b',140000)).raceRatings.pilots.length,0);
});
