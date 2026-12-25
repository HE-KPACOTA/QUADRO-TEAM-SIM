import test from 'node:test';
import { strict as check } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { act, view } from '../backend/logs.mjs';
import { act as event } from '../backend/events.mjs';
import { courses } from '../backend/courses.mjs';
import { pilotLogger,bindPilot } from '../client/telemetry.js';
import { render } from '../client/logs.js';
import { flightChanges } from '../logs-hooks.mjs';
import { mkdtempSync,writeFileSync,mkdirSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import {tmpdir} from 'node:os';

function fresh(){
 const me={id:'a',name:'Pilot',privacy:{stats:true}};
 const s={users:{a:me,b:{id:'b',privacy:{stats:true}}},projects:{},blocks:{},flights:{},entries:{},events:{},notices:{}};
 return {me,s,now:Date.now(),uid:'a'};
}
const base=()=>({id:randomUUID(),pilot:'a',model:'void',map:'savok',durationMs:150000,meters:1100,maxKmh:133,outcome:'land',gateCount:0,splits:[]});
function race(){
 const c=courses['oval-200'];
 return {...base(),courseName:c.name,courseId:c.id,courseHash:c.hash,gateCount:c.count,splits:Array.from({length:c.count},(_,i)=>(i+1)*2000),timeMs:c.count*2000,outcome:'finish'};
}
test('Flight ledger validates owner, records crashes and deduplicates replayed IDs',async()=>{
 const ctx=fresh(),b={...base(),outcome:'crash'};
 await check.rejects(act(ctx,'logs.record',{...b,pilot:'b'}));
 await act(ctx,'logs.record',b);
 check.equal((await act(ctx,'logs.record',b)).duplicate,true);
 check.equal(view(ctx).droneStats['stock-void'].crashes,1);
 check.equal(view(ctx).totals.a.seconds,150);
 const pub=view({...ctx,uid:'b'});
 check.equal(pub.flights.length,0);
 check.equal(pub.totals.a.flights,1);
 check.equal(pub.droneStats['stock-void'],undefined);
 ctx.me.privacy.stats=false;
 check.equal(view({...ctx,uid:'b'}).totals.a,undefined);
});
test('Custom assembly visibility and version follow authenticated project',async()=>{
 const ctx=fresh(),key='workshop-entry',h='3'.repeat(64);
 const p=ctx.s.projects.c={id:'c',name:'Sprint',kind:'drone',mm:200,owner:'a',localId:key,model:'void',version:7,buildHash:h,visibility:'private'};
 await act(ctx,'logs.record',{...base(),localId:key,mm:330,buildHash:h});
 const mine=view(ctx);check.equal(mine.flights[0].version,7);check.equal(mine.flights[0].mm,200);
 check.equal(view({...ctx,uid:'b'}).droneStats.c,undefined);
 p.visibility='view';
 check.equal(view({...ctx,uid:'b'}).droneStats.c.flights,1);
 p.archived=true;
 check.equal(view({...ctx,uid:'b'}).droneStats.c,undefined);
});
test('Only a complete live attempt enters a competition, a final victory counts once',async()=>{
 const ctx=fresh(),r=race();
 const e=await event(ctx,'events.create',{title:'Race',team:false,hidden:true,invited:['a'],courseId:r.courseId,start:ctx.now,end:ctx.now+600000});
 await event(ctx,'events.join',e);
 ctx.now+=300000;
 await check.rejects(act(ctx,'logs.record',{...r,splits:[1,2]}));
 await act(ctx,'logs.record',{...race(),deferred:true});
 check.equal(view(ctx).flights[0].eventId,null);
 await act(ctx,'logs.record',r);
 await act(ctx,'logs.record',race());
 check.equal(view(ctx).totals.a.wins,0);
 ctx.now+=400000;
 check.equal(view(ctx).totals.a.wins,1);
 check.equal(view({...ctx,uid:'b'}).totals.a.flights,0);
});
test('Telemetry observes simulation time, gate sequence and reset without duplicate starts',async t=>{
 const events={},requests=[];
 const sent=Promise.withResolvers();
 const prev=[globalThis.window,globalThis.fetch];
 globalThis.window={addEventListener:(k,fn)=>{events[k]=fn;}};
 globalThis.fetch=async(url,{body})=>{
  const {b}=JSON.parse(body);
  requests.push(b);
  sent.resolve();
  return {ok:true,json:async()=>({result:{id:b.id}})};
 };
 t.after(()=>{bindPilot(null);[globalThis.window,globalThis.fetch]=prev;});
 bindPilot('a');
 const q={time:1,armed:true,onGround:false,pos:{x:0,y:0,z:0},speed:2,spec:{mm:200}};
 const timer={index:0,splits:[],steps:[{},{}],elapsed:0};
 const track={id:'test',name:'Test',doc:{list:[{id:1},{id:2}],race:{start:{id:1},points:[],finish:{id:2}}}};
 const args={quad:q,world:{doc:{name:'Савок'}},droneId:'void',timer:()=>timer,trials:{active:track}};
 const book=pilotLogger(args);
 const sample=()=>book.sample({ready:true});
 sample();sample();
 q.pos.x=3;q.pos.y=4;q.time=3;
 Object.assign(timer,{index:2,splits:[1,2],elapsed:2});
 sample();sample();events.pagehide();
 // The logger can finish the course digest after pagehide. Wait for the
 // observed request, not for an assumed duration of the crypto worker.
 const timeout=setTimeout(()=>sent.reject(Error('Telemetry request missing')),5000);
 try {await sent.promise;} finally {clearTimeout(timeout);}
 await new Promise(resolve=>setImmediate(resolve));
 check.equal(requests.length,1);check.equal(requests[0].timeMs,2000);
 check.equal(requests[0].durationMs,2000);check.equal(requests[0].meters,5);
 check.equal(requests[0].outcome,'finish');
 check.equal(requests[0].courseHash.length,64);
 await act(fresh(),'logs.record',requests[0]);
});
test('Source hook is idempotent and fails closed if a flight anchor is missing',t=>{
 const path=mkdtempSync(join(tmpdir(),'pilot-log-test-'));
 t.after(()=>rmSync(path,{recursive:true,force:true}));
 mkdirSync(join(path,'src'));
 const file=join(path,'src/main.js');
 writeFileSync(file,'export function startFlight(');
 check.throws(()=>flightChanges(path));
 writeFileSync(file,'export function startFlight(\n  let prevArmed = false;\n    quad.reset(x, z, ground, yaw);\n        trials.leave();\n    if (link.error) {');
 const first=flightChanges(path);
 writeFileSync(file,first['src/main.js']);
 check.deepEqual(flightChanges(path),first);
});
test('Journal renders the current filter and escapes map titles',async()=>{
 const ctx=fresh();
 await act(ctx,'logs.record',{...base(),map:'<b>test</b>'});
 const ui={state:{...view(ctx),me:ctx.me,projects:{}},esc:t=>String(t).replaceAll('<','&lt;'),btn:()=>''};
 const page=render(ui,'log','stock-void');
 check.ok(page.includes('Статистика дрона'));
 check.ok(!page.includes('<b>test</b>'));
});
