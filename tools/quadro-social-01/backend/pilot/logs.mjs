import { assert, blocked, str } from './common.mjs';
import { applyFlight, win } from './events.mjs';

const models={'type-r':[200,'TYPE-R'],void:[200,'VOID'],pyro:[130,'PYRO'],vader:[330,'VADER'],moth26:[75,'MOTH26'],solovey:[0,'Соловей']};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hash=/^[a-f0-9]{64}$/;
function num(n,max,min=0) {
  assert(Number.isSafeInteger(n)&&n>=min&&n<=max,'Недопустимое значение в телеметрии.');
  return n;
}
export function shareable(s,f) {
  if(!f || f.deferred || (f.eventId && (!s.events[f.eventId]||s.events[f.eventId].hidden))) return false;
  if(f.custom) {
    const p=s.projects[f.droneId];
    if(!p||p.archived||p.owner!==f.user||!['view','copy'].includes(p.visibility)||p.version!==f.version||!f.synced) return false;
  }
  return !f.customMap;
}
export async function act(ctx,cmd,b) {
  const {s,uid,now}=ctx;
  assert(cmd==='logs.record'&&uid&&uid===b?.pilot,'Не удалось подтвердить пилота вылета.');
  assert(typeof b.id==='string' && uuid.test(b.id),'Проверьте идентификатор вылета.');
  if(s.flights[b.id]) {
    assert(s.flights[b.id].user===uid,'Вылет не принадлежит пилоту.');
    return {id:b.id,duplicate:true};
  }
  assert(typeof b.model==='string' && Object.hasOwn(models,b.model),'Неизвестная модель дрона.');
  const model=b.model;
  const [stockMm,stockName]=models[model];
  const custom=!!b.localId;
  let droneId='stock-'+model, name=stockName, version=1, mm=stockMm,synced=true;
  if(custom) {
    assert(typeof b.localId==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(b.localId),'Неизвестная сборка.');
    const project=Object.values(s.projects).find(p=>p.kind==='drone'&&p.owner===uid&&p.localId===b.localId&&p.model===model);
    synced=!!(project && hash.test(b.buildHash) && project.buildHash===b.buildHash);
    droneId=project?.id || 'local-'+b.localId;
    mm=synced ? project.mm : num(b.mm,10000);
    name=synced ? project.name : str(b.name||stockName,120);
    version=synced ? project.version : num(b.version||1,10000000,1);
  }
  const outcome=b.outcome;
  assert(['abort','crash','land','finish'].includes(outcome),'Неизвестная причина завершения.');
  const gateCount=num(b.gateCount,2048);
  const completed=outcome==='finish';
  const timeMs=completed?num(b.timeMs,86400000,1):0;
  const durationMs=num(b.durationMs,86400000,1);
  const meters=num(b.meters,10000000);
  const maxKmh=num(b.maxKmh,3000);
  const touches=num(b.touches||0,1000000);
  assert(Array.isArray(b.splits)&&b.splits.length<=gateCount,'Некорректное число ворот.');
  const splits=b.splits.map(x=>num(x,86400000));
  assert(splits.every((v,i)=>!i||v>splits[i-1]),'Проверьте порядок прохождения ворот.');
  if(completed) assert(gateCount>=2&&splits.length===gateCount&&timeMs===splits.at(-1),'Трасса пройдена не полностью.');
  if(!completed) assert(!gateCount||splits.length<gateCount,'Неоднозначный статус финиша.');
  if(gateCount) assert(outcome!=='land','Незавершённый заезд.');
  const courseHash=gateCount&&typeof b.courseHash==='string'&&hash.test(b.courseHash) ? b.courseHash : '';
  const courseId=gateCount?str(b.courseId||courseHash||'unverified',100):'';
  const customMap=!!b.customMap;
  const f={
    id:b.id,user:uid,droneId,model,mm,name,version,custom,synced,customMap,
    map:str(b.map,120),courseId,courseName:gateCount?str(b.courseName,120):'',
    at:now,durationMs,timeMs,meters,maxKmh,outcome,gateCount,splits,touches,
    clean:completed&&touches===0,courseHash,eventId:null,teamId:null,
    localVer:!synced&&typeof b.buildHash==='string'&&hash.test(b.buildHash)?b.buildHash.slice(0,8):'',
    deferred:b.deferred===true
  };
  // Only live attempts are eligible for events. Offline uploads are training records.
  if(gateCount && courseHash && !f.deferred && synced) await applyFlight(ctx,f);
  s.flights[f.id]=f;
  return {id:f.id,eventId:f.eventId};
}
const blank=()=>({flights:0,seconds:0,meters:0,maxKmh:0,races:0,finishes:0,crashes:0,clean:0,
  wins:0,soloWins:0,teamWins:0,landings:0,aborts:0,raceSeconds:0,touches:0});
function add(t,f) {
  t.flights++;
  t.seconds+=f.durationMs/1000;
  t.meters+=f.meters;
  t.maxKmh=Math.max(t.maxKmh,f.maxKmh);
  t.touches+=f.touches;
  if(f.gateCount){t.races++; t.raceSeconds+=f.durationMs/1000;}
  if(f.outcome==='finish')t.finishes++;
  if(f.outcome==='abort')t.aborts++;
  if(f.outcome==='land')t.landings++;
  if(f.outcome==='crash')t.crashes++;
  if(f.clean)t.clean++;
  if(f.won){t.wins++;t[f.teamId?'teamWins':'soloWins']++;}
  return t;
}
export const stats=rows=>rows.reduce(add,blank());
export function view(ctx) {
  const {s,uid}=ctx, flights=[], totals={}, droneStats={},publicTotals={},publicDroneStats={};
  for(const u of Object.values(s.users)){
    if(uid!==u.id && (u.privacy?.stats===false||uid&&blocked(s,uid,u.id)))continue;
    totals[u.id]=blank();
    if(u.privacy?.stats!==false)publicTotals[u.id]=blank();
  }
  for(const f of Object.values(s.flights)){
    const mine=uid===f.user;
    const visible=!!publicTotals[f.user]&&shareable(s,f);
    if(!mine&&!visible) continue;
    const row={...f,seconds:f.durationMs/1000,shareable:shareable(s,f),won:!!(f.eventId&&f.outcome==='finish'&&win(ctx,f))};
    if(mine)flights.push(row);
    add(totals[f.user],row);
    if(mine||f.custom)add(droneStats[f.droneId]??=blank(),row);
    if(visible){
      add(publicTotals[f.user],row);
      if(f.custom)add(publicDroneStats[f.droneId]??=blank(),row);
    }
  }
  return {flights:flights.sort((a,b)=>b.at-a.at),totals,droneStats,publicTotals,publicDroneStats};
}
