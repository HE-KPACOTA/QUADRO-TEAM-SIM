import { randomUUID } from 'node:crypto';
import { assert, Rejection, str, notice, blocked, image } from './common.mjs';
import { teamNote } from './chat.mjs';

const list = obj => Object.values(obj || {});
const byId = (obj, key) => typeof key === 'string' && Object.hasOwn(obj, key) ? obj[key] : undefined;
const manage = (t,id) => ['manager','owner'].includes(byId(t.members,id)?.role);
const optional = (v,limit) => str(v ?? '',limit,0);
const lower = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const owner = t => Object.keys(t.members).find(k=>t.members[k].role==='owner');
const fresh = () => ({
  pattern:0,base:'#121725',accent:'#fa203c',ink:'#f6f8ff',title:'',sponsor:'QUADRO.TEAM',logo:true,size:40,logoSrc:'',
  badgePos:'right',sponsorSide:'both',sleeve:'',digits:{},nicks:{},version:0
});
function validateKit(t,c,now) {
  assert(c && typeof c==='object' && c.version===t.kit.version,'Обновите форму, на сервере новая версия.');
  const result=fresh();
  assert(Number.isInteger(c.pattern) && c.pattern>=0 && c.pattern<=4,'Выберите рисунок.');
  result.pattern=c.pattern;
  for(const key of ['ink','base','accent']){
    assert(typeof c[key]==='string' && /^#[\da-f]{6}$/i.test(c[key]),'Неверный цвет.');
    result[key]=c[key];
  }
  for(const [k,n] of [['title',22],['sleeve',8],['sponsor',24]]) result[k]=optional(c[k],n);
  assert(['left','center','right'].includes(c.badgePos) && ['front','back','both'].includes(c.sponsorSide),'Неверное положение надписи или лого.');
  const size=Number(c.size);
  assert(Number.isInteger(size) && size>=26 && size<=58,'Недопустимый размер эмблемы.');
  Object.assign(result,{logo:c.logo===true,logoSrc:image(c.logoSrc||''),size,badgePos:c.badgePos,sponsorSide:c.sponsorSide});
  const taken=new Set();
  for(const id of Object.keys(t.members)){
    const n=c.digits?.[id];
    assert(typeof n==='string' && /^\d{1,3}$/.test(n) && +n>0,'Нужен номер от 1 до 999 для каждого пилота.');
    assert(!taken.has(+n),'Повторяется номер '+n+'. Выберите другой номер.');
    taken.add(+n);
    result.digits[id]=n;
    result.nicks[id]=optional(c.nicks?.[id],14);
  }
  result.savedAt=now;
  result.version=t.kit.version+1;
  return result;
}
function identity(s,b,id) {
  const name=str(b.name,46,2),tag=str(b.tag,8,2).toUpperCase();
  assert(/^[А-ЯЁA-Z0-9_-]{2,8}$/u.test(tag),'Тег состоит из 2–8 букв, цифр, дефисов или подчёркиваний.');
  assert(!list(s.teams).some(t=>t.id!==id && (lower(name)===lower(t.name) || tag===t.tag)),'Название или тег уже заняты.',409);
  return {name,tag,logo:image(b.logo||''),slogan:optional(b.slogan,110),open:b.open!==false};
}
function add(t,user,role,now) {
  assert(!t.members[user.id] && Object.keys(t.members).length<64,'Состав уже заполнен или пилот уже в команде.');
  let n=Number(user.number);
  if(!Number.isInteger(n) || n<1 || n>999)n=1;
  const taken=new Set(list(t.kit.digits).map(Number));
  while(taken.has(n)) n=n%999+1;
  t.kit.digits[user.id]=String(n).padStart(2,'0');
  t.members[user.id]={role,joined:now};
  if(!user.activeTeam || role==='owner') user.activeTeam=t.id;
}
function canSeeRequest(t,id,r){
  return id===r.user || (r.kind==='transfer' ? id===owner(t) : manage(t,id));
}
export function view({s,uid}) {
  const teams=Object.fromEntries(list(s.teams).map(t=>{
    const {actions,kitHistory,...common}=t;
    return [t.id,manage(t,uid)?t:common];
  }));
  const teamRequests=list(s.teamRequests).filter(r=>uid && canSeeRequest(s.teams[r.team],uid,r));
  const teamNews=list(s.news).filter(p=>p.team && s.teams[p.team] && (!p.private || s.teams[p.team].members[uid]))
    .sort((a,b)=>Number(b.pin)-Number(a.pin)||b.at-a.at)
    .map(({likes,...p})=>({...p,count:likes.length,liked:likes.includes(uid)}));
  return {teams,teamRequests,teamNews};
}
export async function act(ctx,cmd,b) {
  const {s,uid,me,now}=ctx;
  assert(uid && me,'Войдите в профиль.');
  const requests=s.teamRequests??={};
  if(cmd==='teams.create'){
    assert(list(s.teams).filter(t=>t.members[uid]?.role==='owner').length<8,'У вас уже восемь команд.');
    const t={id:randomUUID(),...identity(s,b),members:{},actions:[],kit:fresh(),kitHistory:[],created:now};
    add(t,me,'owner',now);
    t.actions.push({by:uid,title:'Создана команда',at:now});
    s.teams[t.id]=t;
    return {id:t.id};
  }
  const r=byId(requests,b.id), t=byId(s.teams,b.team??r?.team);
  assert(t,'Команда не найдена.');
  const tid=t.id,member=t.members[uid],manager=manage(t,uid),own=member?.role==='owner',user=byId(s.users,b.user);
  const audit=title=>{t.actions.unshift({by:uid,title,at:now});t.actions.length=Math.min(100,t.actions.length)};
  const admins=text=>Object.keys(t.members).forEach(id=>{if(id!==uid && manage(t,id))notice(s,id,text,'teams',tid)});
  const check=()=>assert(manager,'Доступно только владельцу и менеджерам.');
  const clear=id=>{for(const pending of list(requests)) if(pending.team===tid && pending.user===id)delete requests[pending.id]};
  function request(kind,person) {
    assert(!list(requests).some(e=>e.team===tid && (e.user===person || (kind==='transfer' && e.kind==='transfer'))),'Заявка или приглашение уже есть.');
    const id=randomUUID();
    requests[id]={id,team:tid,kind,user:person,from:uid,at:now};
    return {id};
  }
  if(cmd==='teams.apply'){
    assert(!member && t.open && !blocked(s,uid,owner(t)),'Набор закрыт или вы уже в команде.');
    const answer=request('apply',uid);
    admins('Заявка в '+t.name+' от '+me.name);
    return answer;
  }
  if(cmd==='teams.invite' || cmd==='teams.transfer'){
    check();
    const transfer=cmd==='teams.transfer';
    assert(user && user.id!==uid && !blocked(s,uid,user.id),'Пилот недоступен.');
    if(transfer)assert(own && t.members[user.id],'Владение передаёт только владелец участнику команды.');
    else assert(!t.members[user.id],'Пилот уже состоит в команде.');
    const answer=request(transfer?'transfer':'invite',user.id);
    audit((transfer?'Запрос передачи владения · ':'Приглашение · ')+user.name);
    notice(s,user.id,(transfer?'Вам предлагают возглавить команду ':'Приглашаем в команду ')+t.name,'teams',tid);
    return answer;
  }
  if(cmd==='teams.accept'||cmd==='teams.decline'){
    assert(r && r.team===tid && canSeeRequest(t,uid,r),'Заявка недоступна.');
    const target=s.users[r.user],apply=r.kind==='apply',transfer=r.kind==='transfer';
    if(cmd==='teams.decline'){
      delete requests[r.id];
      const other=uid===r.user?r.from:r.user;
      if(other!==uid)notice(s,other,'Запрос закрыт · '+t.name,'teams',tid);
      if(manager)audit('Запрос закрыт · '+target.name);
      return;
    }
    assert(apply ? manager : r.user===uid,'Только получатель может принять приглашение.');
    assert(!blocked(s,r.user,apply?uid:r.from),'Запрос недоступен.');
    if(transfer){
      assert(member && t.members[r.from]?.role==='owner','Передача недоступна.');
      t.members[r.from].role='manager';
      member.role='owner';
      audit('Владелец · '+target.name);
      admins('Новый владелец · '+target.name+' · '+t.name);
    }else{
      assert(apply || manage(t,r.from),'Автор приглашения больше не управляет командой.');
      add(t,target,'pilot',now);
      audit('Принят пилот · '+target.name);
      notice(s,target.id,'Вы в составе · '+t.name,'teams',tid);
      admins('В составе '+t.name+' теперь '+target.name);
    }
    clear(r.user);
    return {id:tid};
  }
  if(cmd==='teams.active'){
    assert(member,'Сначала вступите в команду.');
    me.activeTeam=tid;
    return;
  }
  if(cmd==='teams.leave'||cmd==='teams.remove'){
    const id=cmd==='teams.leave'?uid:b.user;
    const target=byId(t.members,id);
    assert(target && target.role!=='owner','Владелец должен сначала передать команду.');
    if(id!==uid)assert(own || (manager && target.role==='pilot'),'Недостаточно прав для исключения.');
    assert(!list(s.entries).some(e=>e.teamId===tid && e.roster?.includes(id) && !s.events[e.eventId]?.cancelled && s.events[e.eventId]?.end>now),'Пилот в составе на предстоящую или текущую гонку. Снимите заявку или дождитесь окончания.');
    clear(id);
    for(const req of list(requests))if(req.team===tid && req.from===id)delete requests[req.id];
    delete t.members[id];
    delete t.kit.digits[id];
    delete t.kit.nicks[id];
    if(s.users[id].activeTeam===tid)s.users[id].activeTeam=list(s.teams).find(x=>x.members[id])?.id || '';
    audit('Покинул состав · '+s.users[id].name);
    if(id!==uid)notice(s,id,'Вы исключены из команды '+t.name,'teams',tid);
    return;
  }
  if(cmd==='teams.role'){
    assert(own && user && uid!==user.id && t.members[user.id] && ['manager','pilot'].includes(b.role),'Только владелец меняет роли участников.');
    t.members[user.id].role=b.role;
    if(b.role==='pilot')for(const req of list(requests))if(req.team===tid && req.from===user.id)delete requests[req.id];
    const label=b.role==='manager'?'Менеджер':'Пилот';
    audit(label+' · '+user.name);
    notice(s,user.id,t.name+' · ваша роль — '+label,'teams',tid);
    return;
  }
  const p=byId(s.news,b.post);
  if(cmd==='teams.like'){
    assert(p && p.team===tid && (!p.private || member),'Запись недоступна.');
    p.likes=p.likes.includes(uid)?p.likes.filter(id=>id!==uid):[...p.likes,uid];
    return;
  }
  check();
  if(cmd==='teams.settings'){
    Object.assign(t,identity(s,b,tid));
    audit('Изменены настройки команды');
    return;
  }
  if(cmd==='teams.kit'){
    const kit=validateKit(t,b.kit,now);
    t.kitHistory=[t.kit,...t.kitHistory].slice(0,8);
    t.kit=kit;
    const id=randomUUID(),title='Новая форма · версия '+kit.version;
    s.news[id]={id,team:tid,at:now,title,body:'Обновили форму состава. Проверьте свой номер и надпись на спине.',author:uid,private:true,kitVersion:kit.version,likes:[],pin:false};
    audit(title);
    teamNote(ctx,tid,title,'kit');
    return {version:kit.version};
  }
  if(cmd==='teams.post'){
    const id=randomUUID(),title=str(b.title,100),body=str(b.body,2400);
    const race=byId(s.events,b.race);
    if(b.race)assert(race && !race.hidden,'Выберите открытую гонку.');
    s.news[id]={id,team:tid,at:now,title,body,author:uid,private:b.private!==false,photo:image(b.photo||''),race:race?.id||'',likes:[],pin:false};
    audit('Опубликовано · '+title);
    teamNote(ctx,tid,'Новости · '+title);
    return {id};
  }
  if(cmd==='teams.pin'||cmd==='teams.deletePost'){
    assert(p && p.team===tid,'Запись недоступна.');
    if(cmd==='teams.pin'){
      const pin=!p.pin;
      for(const post of list(s.news)) if(post.team===tid)post.pin=false;
      p.pin=pin;
      audit((pin?'Закреплено · ':'Снято закрепление · ')+p.title);
    } else {
      delete s.news[p.id];
      audit('Запись удалена · '+p.title);
    }
    return;
  }
  throw new Rejection('Неизвестная команда управления.');
}
