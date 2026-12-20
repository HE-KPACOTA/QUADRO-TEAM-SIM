import { buildHash, courseHash } from './projects-hash.js';

// Best effort only. Never block the simulation on the network, storage or hash API.
// Entries are scoped to a confirmed user. Retries never submit for a different account.
let owner=null,session=0;
const pending=new Set();
const inFlight=new Set();
const bucket=uid=>'quadro.social.flight.1.'+uid;
function queue(uid) {
  try {
    const rows=JSON.parse(localStorage.getItem(bucket(uid))||'[]');
    return Array.isArray(rows)?rows.filter(r=>r?.pilot===uid).slice(-80):[];
  } catch {return [];}
}
function put(row,remove=false) {
  try {
    const next=queue(row.pilot).filter(i=>i.id!==row.id);
    if(!remove) next.push(row);
    if(next.length) localStorage.setItem(bucket(row.pilot),JSON.stringify(next.slice(-80)));
    else localStorage.removeItem(bucket(row.pilot));
  } catch { /* Private browsing may disable persistence. */ }
}
async function submit(row,replay=false) {
  if(!replay)put(row);
  if(owner!==row.pilot||pending.has(row.id))return;
  pending.add(row.id);
  try {
    const response=await fetch('/api/social/pilot',{method:'POST',credentials:'same-origin',redirect:'error',
      headers:{'content-type':'application/json'},keepalive:true,
      body:JSON.stringify({cmd:'logs.record',b:{...row,_pilot:row.pilot,deferred:replay||row.deferred===true}})});
    if(response.ok && (await response.json()).result?.id===row.id) put(row,true);
    else if(response.status===400)put(row,true);
  } catch { /* Stay queued. */ }
  finally { pending.delete(row.id); }
}
async function flush(uid){
  if(!uid)return;
  for(const row of queue(uid)) {
    if(owner!==uid)break;
    await submit(row,true);
  }
}
export function bindPilot(idOrNull){
  if(owner===idOrNull)return;
  owner=idOrNull||null;
  session++;
  // End the previous pilot's attempt before any new frames or timer resets.
  // submit() will only queue it while the old account is signed out.
  for(const detach of inFlight)detach();
  void flush(owner);
}
function getMap(world,trials){
  if(trials?.tracks?.length) return trials.tracks[0].venue==='luzhniki'?'luzhniki':'savok';
  const name=world.doc?.name;
  return name==='Савок'?'savok':name==='Лужники'?'luzhniki':String(name||'Тренировка').slice(0,120);
}
const ms=n=>Math.max(0,Math.round(n*1000));
async function identify(hash,value) {
  // A missing Web Crypto API must not disable later flight records.
  try {return await hash(value);} catch {return '';}
}
export function pilotLogger({quad,world,droneId,assembly,trials,timer}) {
  let current=null,done=null,disabled=false,waitForDisarm=false;
  const map=getMap(world,trials);
  const detach=()=>guard(()=>{waitForDisarm=true;end();});
  function end(outcome='abort') {
    if(!current)return;
    const c=current;
    current=null;
    inFlight.delete(detach);
    if(c.race)done=c.race;
    const durationMs=ms(c.last-c.start);
    if(!durationMs || (!c.flew&&outcome!=='crash'&&outcome!=='finish'))return;
    if(outcome==='land'&&c.race)outcome='abort';
    // Snapshot the mutable timer now. Only delivery may wait for the digests.
    const row={...c.meta,courseId:c.track?.id||'',durationMs,outcome,
      timeMs:outcome==='finish'?ms(c.race.elapsed):0,maxKmh:Math.round(c.speed*3.6),
      meters:Math.round(c.meters),splits:c.race?.splits.map(ms)||[],touches:c.touches,
      gateCount:c.race?.steps.length||0};
    const save=()=>{
      row.buildHash=c.buildHash;
      row.courseHash=c.courseHash;
      row.courseId ||= row.courseHash;
      // Signing back into the same account does not restore a live race.
      row.deferred=c.session!==session;
      void submit(row);
    };
    // Preserve synchronous persistence on pagehide for already resolved flights.
    if(c.identifying)void c.identifying.then(save);
    else save();
  }
  function guard(task) {
    // An incompatible optional telemetry hook must never interrupt a game frame.
    if(!disabled)try { task(); } catch { disabled=true;current=null;inFlight.delete(detach); }
  }
  function step(link) {
    if(!quad.armed)waitForDisarm=false;
    if(!owner||waitForDisarm)return;
    if(link.error) {end();return;}
    if(!link.ready||link.config)return;
    const race=timer();
    if(race?.counting||race&&race===done)return;
    const {x,y,z}=quad.pos,t=quad.time;
    if(!current){
      if(!quad.armed||quad.crashed)return;
      const track=race&&trials?.active,doc=track?.doc||world.doc;
      const localId=assembly?.spec?.buildKey;
      const meta={pilot:owner,id:crypto.randomUUID(),model:droneId,mm:quad.spec?.mm||0,map,
        localId,name:String(assembly?.build?.name||'').trim().slice(0,120),customMap:!!(world.doc?.heights||world.doc?.race)&&!trials,
        courseName:race?String(track?.name||doc?.name||'Авторская трасса').slice(0,120):''};
      current={meta,session,race,track,x,y,z,start:t,last:t,meters:0,speed:0,touches:0,contact:-Infinity,flew:false};
      inFlight.add(detach);
      const flight=current;
      flight.buildHash=flight.courseHash='';
      if(localId||race&&doc){
        flight.identifying=Promise.all([
          localId?identify(buildHash,assembly.build):'',
          race&&doc?identify(courseHash,doc):'',
        ]).then(([build,course])=>{
          flight.buildHash=build;
          flight.courseHash=course;
          flight.identifying=null;
        });
      }
    }
    const c=current;
    if(c.race!==race||t<c.last){end();return;}
    if(t>c.last){
      c.meters+=Math.hypot(x-c.x,y-c.y,z-c.z);
      c.x=x;c.y=y;c.z=z;c.last=t;
      c.speed=Math.max(c.speed,quad.speed);
      if(!quad.onGround&&(quad.speed>.15||c.meters>.1))c.flew=true;
    }
    if(quad.justCrashed&&t-c.contact>.3){c.touches++;c.contact=t;}
    if(quad.crashed) end('crash');
    else if(race?.steps.length && race.index===race.steps.length)end('finish');
    else if(!quad.armed&&quad.onGround)end(t-c.contact<=1?'crash':'land');
  }
  const reset=()=>guard(()=>{end();done=null;waitForDisarm=false;});
  window.addEventListener('pagehide',reset);
  window.addEventListener('online',()=>void flush(owner));
  return {sample:link=>guard(()=>step(link)),reset};
}
