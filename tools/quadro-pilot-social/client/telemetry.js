import { buildHash, courseHash } from './projects-hash.js';

// Best effort only. Never block the simulation on the network, storage or hash API.
// Entries are scoped to a confirmed user. Retries never submit for a different account.
let owner=null;
const pending=new Set();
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
      body:JSON.stringify({cmd:'logs.record',b:{...row,deferred:replay}})});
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
  void flush(owner);
}
function getMap(world,trials){
  if(trials?.tracks?.length) return trials.tracks[0].venue==='luzhniki'?'luzhniki':'savok';
  const name=world.doc?.name;
  return name==='Савок'?'savok':name==='Лужники'?'luzhniki':String(name||'Тренировка').slice(0,120);
}
const ms=n=>Math.max(0,Math.round(n*1000));
export function pilotLogger({quad,world,droneId,assembly,trials,timer}) {
  let current=null,done=null,disabled=false;
  const localId=assembly?.spec?.buildKey;
  const map=getMap(world,trials);
  let hash='';
  if(localId&&owner)void buildHash(assembly.build).then(x=>{hash=x;}).catch(()=>{});
  function end(outcome='abort') {
    if(!current)return;
    const c=current;
    current=null;
    if(c.race)done=c.race;
    const durationMs=ms(c.last-c.start);
    if(!durationMs || (!c.flew&&outcome!=='crash'&&outcome!=='finish'))return;
    if(outcome==='land'&&c.race)outcome='abort';
    const meta=c.meta;
    const courseId=c.track?.id||(meta.courseHash||'');
    const splits=c.race?.splits.map(ms)||[];
    void submit({...meta,courseId,durationMs,outcome,timeMs:outcome==='finish'?ms(c.race.elapsed):0,
      maxKmh:Math.round(c.speed*3.6),meters:Math.round(c.meters),splits,touches:c.touches,
      buildHash:hash,gateCount:c.race?.steps.length||0});
  }
  function guard(task) {
    // An incompatible optional telemetry hook must never interrupt a game frame.
    if(!disabled)try { task(); } catch { disabled=true;current=null; }
  }
  function step(link) {
    if(!owner)return;
    if(current&&owner!==current.meta.pilot)current=null;
    if(link.error) {end();return;}
    if(!link.ready||link.config)return;
    const race=timer();
    if(race?.counting||race&&race===done)return;
    const {x,y,z}=quad.pos,t=quad.time;
    if(!current){
      if(!quad.armed||quad.crashed)return;
      const track=race&&trials?.active,doc=track?.doc||world.doc;
      const meta={pilot:owner,id:crypto.randomUUID(),model:droneId,mm:quad.spec?.mm||0,map,
        localId,name:String(assembly?.build?.name||'').trim().slice(0,120),customMap:!!(world.doc?.heights||world.doc?.race)&&!trials,
        courseName:race?String(track?.name||doc?.name||'Авторская трасса').slice(0,120):''};
      current={meta,race,track,x,y,z,start:t,last:t,meters:0,speed:0,touches:0,contact:-Infinity,flew:false};
      if(race&&doc) void courseHash(doc).then(value=>{meta.courseHash=value;}).catch(()=>{});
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
  const reset=()=>guard(()=>{end();done=null;});
  window.addEventListener('pagehide',reset);
  window.addEventListener('online',()=>void flush(owner));
  return {sample:link=>guard(()=>step(link)),reset};
}
