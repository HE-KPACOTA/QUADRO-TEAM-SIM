import {randomUUID} from 'node:crypto';
import {assert, str, notice, blocked} from './common.mjs';
import {courses} from './courses.mjs';

const day=86400000, version='sitl-1', classes=[75,130,200,330];
const modelClass={moth26:75,pyro:130,void:200,'type-r':200,vader:330};
const dict=(o,k)=>typeof k==='string' && Object.hasOwn(o||{},k)?o[k]:null;
const vals=o=>Object.values(o||{});
const manager=(team,id)=>['owner','manager'].includes(dict(team?.members,id)?.role);
const scoreFor=p=>[25,18,15,12,10,8,6,4,2,1][p-1]||0;
const rows=(s,e)=>vals(s.entries).filter(r=>r.eventId===e.id);
const rosterMember=(s,e,uid)=>rows(s,e).find(r=>r.roster.includes(uid));
const active=(e,now)=>!e.cancelled && now<e.end;
const notify=(ctx,userId,e,msg)=>notice(ctx.s,userId,e.title+' · '+msg,'events',e.id);

export function canViewEvent(s,id,uid) {
  const e=dict(s.events,id);
  if(!e)return false;
  return !e.hidden||!!uid&&(e.owner===uid||!!rosterMember(s,e,uid)||(e.team?
    e.invited.some(tid=>!!dict(s.teams[tid]?.members,uid)):e.invited.includes(uid)));
}
function resolveCourse(s,uid,b) {
  const c=dict(courses,b.courseId);
  if(c)return c;
  const p=dict(s.projects,b.courseId);
  assert(p&&!p.archived&&p.kind==='track'&&p.visibility==='copy'&&p.owner===uid&&p.courseHash&&classes.includes(p.mm),'Выберите штатную трассу или собственную трассу, открытую для копирования.');
  return {id:p.courseHash,hash:p.courseHash,mm:p.mm,name:p.name,projectId:p.id,projectVersion:p.version,map:'custom',count:p.gates};
}
function publish(ctx,b){
  const {s,uid,now}=ctx,c=resolveCourse(s,uid,b);
  const title=str(b.title,72,2);
  assert(typeof b.team==='boolean'&&typeof b.hidden==='boolean','Укажите формат и доступ.');
  const model=b.model||'';
  assert(!model||dict(modelClass,model)===c.mm,'Модель не соответствует классу.');
  const periodError='Укажите начало и конец гонки. Длительность до 93 дней.';
  assert(Number.isSafeInteger(b.start)&&Number.isSafeInteger(b.end),periodError);
  const start=Math.max(now,b.start);
  assert(b.start>=now-day&&start<now+366*day&&b.end>start&&b.end-start<=93*day,periodError);
  const invited=[];
  if(b.hidden){
    assert(Array.isArray(b.invited)&&b.invited.length>0&&b.invited.length<=64,'Выберите от 1 до 64 приглашённых.');
    for(const id of new Set(b.invited)){
      assert(b.team?dict(s.teams,id):dict(s.users,id)&&!blocked(s,uid,id),'Участник приглашения недоступен.');
      invited.push(id);
    }
  }
  assert(vals(s.events).filter(e=>e.owner===uid&&active(e,now)).length<40,'Уже опубликовано 40 активных событий.');
  const e={id:randomUUID(),title,owner:uid,mm:c.mm,courseId:c.id,courseHash:c.hash,gateCount:c.count,courseName:c.name,projectId:c.projectId||null,projectVersion:c.projectVersion||null,map:c.map,model,hidden:b.hidden,team:b.team,start,end:b.end,created:now,invited,version,cancelled:false};
  s.events[e.id]=e;
  for(const id of invited){
    const members=b.team?Object.keys(s.teams[id].members).filter(m=>manager(s.teams[id],m)):[id];
    for(const m of members)if(m!==uid&&!blocked(s,m,uid))notify(ctx,m,e,'Приглашение на гонку');
  }
  return {id:e.id};
}
function enter(ctx,e,b){
  const {s,uid,now}=ctx;
  let roster=[uid],team=null;
  if(e.team){
    team=dict(s.teams,b.teamId);
    assert(team&&manager(team,uid),'Команду заявляет владелец или менеджер.');
    assert(Array.isArray(b.roster)&&b.roster.length===3&&new Set(b.roster).size===3&&b.roster.every(u=>dict(team.members,u)&&dict(s.users,u)),'Нужны три разных пилота из состава команды.');
    roster=[...b.roster];
    assert(!rows(s,e).some(r=>r.teamId===team.id),'Команда уже подала заявку.');
  }
  assert(!e.hidden||e.invited.includes(team?.id||uid),'Для участия нужно приглашение.');
  for(const other of vals(s.entries)){
    const o=s.events[other.eventId];
    if(!o||o.cancelled||o.courseHash!==e.courseHash||o.end<=e.start||e.end<=o.start)continue;
    assert(!roster.some(u=>other.roster.includes(u)),'Этот пилот уже заявлен на ту же трассу в пересекающееся время.');
  }
  const r={id:randomUUID(),eventId:e.id,roster,teamId:team?.id||null,teamName:team?.name||'',kitVersion:team?.kit?.version||0,submittedBy:uid,
    confirmed:roster.includes(uid)?[uid]:[],readyAt:team?null:now,locked:false,tries:0,best:{}};
  s.entries[r.id]=r;
  for(const u of roster)if(u!==uid)notify(ctx,u,e,'Подтвердите участие в составе '+team.name);
  return {id:r.id};
}
export async function act(ctx,cmd,b){
  const {s,uid,now}=ctx;
  assert(uid&&dict(s.users,uid),'Войдите в профиль.');
  if(cmd==='events.create')return publish(ctx,b);
  const e=dict(s.events,b.id);
  assert(e&&canViewEvent(s,b.id,uid),'Гонка недоступна.');
  assert(active(e,now),'Гонка завершена или отменена.');
  if(cmd==='events.cancel'){
    assert(e.owner===uid&&now<e.start,'Отменить гонку может автор до старта.');
    e.cancelled=true;
    for(const r of rows(s,e))for(const u of r.roster)notify(ctx,u,e,'Организатор отменил гонку');
    return {id:e.id};
  }
  if(cmd==='events.join')return enter(ctx,e,b);
  const row=b.entryId?dict(s.entries,b.entryId):rosterMember(s,e,uid);
  assert(row?.eventId===e.id&&!row.locked,'Заявка отсутствует или уже зафиксирована первой попыткой.');
  if(cmd==='events.confirm'){
    assert(e.team&&row.roster.includes(uid)&&dict(s.teams[row.teamId]?.members,uid)&&!row.confirmed.includes(uid),'Подтверждение недоступно.');
    row.confirmed.push(uid);
    if(row.confirmed.length===3){
      row.readyAt=now;
      for(const u of row.roster)notify(ctx,u,e,'Весь состав подтвердил участие');
    }
    return {id:row.id};
  }
  assert(cmd==='events.leave'&&(row.roster.includes(uid)||manager(s.teams[row.teamId],uid)),'Нет права снять заявку.');
  delete s.entries[row.id];
  for(const u of new Set([...row.roster,row.submittedBy]))if(u!==uid)notify(ctx,u,e,'Заявка снята, можно заявить новый состав');
  return {id:row.id};
}
function finish(f,c){
  return f.outcome==='finish'&&Number.isSafeInteger(f.timeMs)&&f.timeMs>0&&
    (!c||f.gateCount===c.count)&&f.gateCount>=3&&Array.isArray(f.splits)&&f.splits.length===f.gateCount&&
    f.splits.at(-1)===f.timeMs&&f.splits.every((v,i)=>Number.isSafeInteger(v)&&(i?v>f.splits[i-1]:v>=0));
}
export function applyFlight(ctx,f){
  const {s,uid,now}=ctx;
  delete f.eventId;
  delete f.teamId;
  f.rule=version;
  const c=dict(courses,f.courseId);
  if(!f.courseId||f.user!==uid||!uid||!f.courseHash)return;
  for(const r of vals(s.entries)){
    const e=s.events[r.eventId];
    if(!e||!active(e,now)||!r.readyAt||now<e.start||!r.roster.includes(uid)||e.version!==version)continue;
    if(e.courseId!==f.courseId||e.mm!==f.mm||e.courseHash!==f.courseHash||e.model&&e.model!==f.model)continue;
    if(e.gateCount!==f.gateCount)continue;
    if(!e.projectId&&(!c||e.map!==f.map||c.hash!==e.courseHash))continue;
    if(f.outcome==='finish'&&now-f.timeMs<Math.max(e.start,r.readyAt))continue;
    f.eventId=e.id;
    f.teamId=r.teamId;
    r.locked=true;
    r.tries++;
    if(finish(f,c)&&(!r.best[uid]||r.best[uid].ms>f.timeMs)){
      r.best[uid]={ms:f.timeMs,flightId:f.id};
      notify(ctx,uid,e,'Личный результат улучшен');
    }
    return;
  }
}
function sum(r){return r.roster.every(u=>r.best[u])?r.roster.reduce((n,u)=>n+r.best[u].ms,0):null;}
export function win(ctx,f){
  const e=dict(ctx.s.events,f.eventId);
  if(!e||e.cancelled||ctx.now<e.end)return false;
  const row=rosterMember(ctx.s,e,f.user);
  const time=row&&sum(row);
  return !!time&&row.best[f.user]?.flightId===f.id&&!rows(ctx.s,e).some(r=>(sum(r)??Infinity)<time);
}

function rank(list,key,ascending=false){
  list.sort((a,b)=>(a[key]-b[key])*(ascending?1:-1));
  let last;
  for(let i=0;i<list.length;i++){
    const row=list[i];
    if(!i||row[key]!==list[i-1][key])last=i+1;
    row.place=last;
  }
  return list;
}
const month=n=>new Date(n).toISOString().slice(0,7);
function ratings(ctx){
  const {s,uid,now}=ctx,period=month(now),scores=new Map();
  for(const f of vals(s.flights)){
    const c=dict(courses,f.courseId),u=dict(s.users,f.user);
    if(!c||!u||u.privacy?.stats===false||blocked(s,uid,u.id)||s.events[f.eventId]?.hidden||month(f.at)!==period)continue;
    if(f.rule!==version||f.map!==c.map||f.mm!==c.mm||f.courseHash!==c.hash||!finish(f,c))continue;
    const reg=f.custom?'custom':'stock',key=[u.id,reg,c.mm].join(':');
    if(!scores.has(key))scores.set(key,{user:u.id,mm:c.mm,reg,tries:0,clean:0,days:new Set(),tracks:{}});
    const p=scores.get(key);
    p.tries++;
    if(f.clean)p.clean++;
    p.days.add(c.id+'|'+Math.floor(f.at/day));
    if(!p.tracks[c.id]||p.tracks[c.id].ms>f.timeMs)p.tracks[c.id]={courseId:c.id,ms:f.timeMs,points:c.ref*1000/f.timeMs,model:f.custom?'custom':f.model};
  }
  const pilots=[];
  for(const {days,tracks,...rest} of scores.values()){
    const results=vals(tracks).sort((a,b)=>b.points-a.points);
    const base=results.slice(0,4).reduce((n,r)=>n+r.points,0);
    const n=days.size,k=1+Math.min(n,20)*.0025;
    pilots.push({...rest,results,n,base,k,score:Math.round(base*k)});
  }
  return {period,pilots};
}
function teamLeague(period,events,entries,now){
  const teams=new Map();
  for(const e of vals(events)){
    if(!e.team||e.hidden||e.projectId||e.cancelled||e.start>now||month(e.end)!==period)continue;
    const line=e.board.map(id=>entries[id]);
    const qualifying=line.filter(r=>r.place).length>=2;
    for(const r of line){
      const team=r.teamId;
      if(!teams.has(team))teams.set(team,{teamId:team,name:r.teamName,starts:0,finishes:0,wins:0,stages:[],counts:{},final:{}});
      const t=teams.get(team);
      const points=qualifying?scoreFor(r.place):0;
      t.starts++;
      if(r.place)t.finishes++;
      if(r.place===1&&now>=e.end)t.wins++;
      t.counts[e.courseId]=Math.max(t.counts[e.courseId]||0,points);
      if(now>=e.end)t.final[e.courseId]=Math.max(t.final[e.courseId]||0,points);
      t.stages.push({eventId:e.id,entryId:r.id,points});
    }
  }
  const total=o=>vals(o).reduce((n,p)=>n+p,0);
  return rank([...teams.values()].map(({counts,final,...t})=>({...t,score:total(final),forecast:total(counts)})),'score');
}
export function view(ctx){
  const {uid,s,now}=ctx,events={},entries={};
  for(const e of vals(s.events)){
    if(!canViewEvent(s,e.id,uid))continue;
    const list=rows(s,e).map(r=>({
      id:r.id,eventId:e.id,teamId:r.teamId,teamName:r.teamName,kitVersion:r.kitVersion,roster:r.roster,locked:r.locked,
      confirmed:r.confirmed,tries:r.tries,readyAt:r.readyAt,ms:sum(r),times:r.roster.map(u=>r.best[u]?.ms||0),place:null
    }));
    const ordered=rank(list.filter(r=>r.ms),'ms',true).concat(list.filter(r=>!r.ms));
    for(const row of ordered)entries[row.id]=row;
    const invited=e.owner===uid?e.invited:e.invited.filter(id=>e.team?!!dict(s.teams[id]?.members,uid):id===uid);
    events[e.id]={...e,invited,board:ordered.map(r=>r.id)};
  }
  const raceRatings=ratings(ctx);
  return {courses,events,entries,raceRatings,league:teamLeague(raceRatings.period,events,entries,now)};
}
