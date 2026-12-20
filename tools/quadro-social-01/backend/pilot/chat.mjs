import {shareable} from './logs.mjs';
import {randomUUID} from 'node:crypto';
import {assert, str, notice, blocked, friends} from './common.mjs';

// Each command is executed in the profile transaction. The member list of a
// group is always taken from the team itself, never from a cached roster.
const pair=(a,b)=>[a,b].sort().join(':');
const own=(o,k)=>o && typeof k==='string' && Object.hasOwn(o,k) ? o[k] : undefined;
const recent=100;
function budget(ctx,key,max,span) {
  const limits=ctx.s.chatLimits??={};
  const k=key+':'+ctx.uid;
  const times=(limits[k]||[]).filter(t=>t>ctx.now-span);
  assert(times.length<max,'Слишком часто. Повторите немного позже.',429);
  limits[k]=[...times,ctx.now];
}
function peer(ctx,id) {
  const u=own(ctx.s.users,id);
  assert(u&&u.id===id&&id!==ctx.uid,'Пилот не найден.');
  return u;
}
function allowed(s,from,to) {
  if(blocked(s,from,to)) return false;
  const rule=s.users[to]?.privacy?.messages||'all';
  return rule==='all' || (rule==='friends' && friends(s,from,to));
}
function locate(ctx,id) {
  const {s,uid}=ctx;
  let key,team;
  if(typeof id==='string' && id.startsWith('team:')) {
    team=own(s.teams,id.slice(5));
    assert(team?.members?.[uid],'Чат доступен только участникам команды.');
    key=id;
  } else {
    peer(ctx,id);
    key='dm:'+pair(uid,id);
  }
  return {key,team,t:own(s.chats,key)};
}
const empty=people=>({people,items:[],seq:0,reads:{},muted:{}});
function append(ctx,t,content) {
  const msg={...content,id:randomUUID(),at:ctx.now,from:ctx.uid,seq:++t.seq};
  t.items.push(msg);
  t.reads[ctx.uid]=t.seq;
  return msg;
}
export function teamNote(ctx,teamId,plainText,page='teams') {
  const team=own(ctx.s.teams,teamId);
  if(!team?.members?.[ctx.uid]) return;
  const t=ctx.s.chats['team:'+teamId]??=empty([]);
  append(ctx,t,{text:str(plainText.slice(0,500),500),note:page==='kit'?'kit':'teams'});
}
function messageFrom(ctx,m) {
  if(!m || m.deleted || (ctx.uid!==m.from && blocked(ctx.s,ctx.uid,m.from))) return false;
  return true;
}
function cardFor(s,m) {
  if(!m.card) return;
  const {type,id}=m.card;
  if(type==='project') {
    const p=own(s.projects,id);
    if(p&&['view','copy'].includes(p.visibility)&&p.owner===m.from&&!p.deleted&&!p.archived)
      return {type,id,name:p.name,kind:p.kind,mm:p.mm,version:p.version};
  }
  if(type==='event'||type==='challenge') {
    const e=own(s.events,id);
    // Private duels can only be sent by the dedicated creator to the two
    // named pilots in their DM, never by posting an arbitrary event ID.
    if(e&&(type==='challenge'||!e.hidden)) return {type,id,name:e.title,mm:e.mm,end:e.end,cancelled:!!e.cancelled};
  }
  if(type==='flight') {
    const f=own(s.flights,id);
    if(f&&f.user===m.from&&shareable(s,f))
      return {type,id,name:f.name,version:f.version,mm:f.mm,course:f.courseName,map:f.map,
        timeMs:f.timeMs,durationMs:f.durationMs,outcome:f.outcome,meters:f.meters};
  }
  return {type:'gone'};
}
function present(ctx,t,m) {
  const {id,from,seq,at}=m;
  if(!messageFrom(ctx,m)) return {id,seq,at,removed:true};
  const ref=m.reply&&t.items.find(o=>o.id===m.reply);
  return {id,from,seq,at,text:m.text,note:m.note,edited:m.edited,card:cardFor(ctx.s,m),
    reply:messageFrom(ctx,ref)?{from:ref.from,text:ref.text?.slice(0,140)||'Вложение'}:undefined};
}
function preview(ctx,id,t,team) {
  const {s,uid}=ctx;
  const locked=!team&&!allowed(s,uid,id);
  const hidden=!team&&blocked(s,uid,id);
  const muted=!!t.muted[uid];
  const unread=hidden ? 0 : t.items.reduce((n,m)=>n+Number(m.from!==uid&&m.seq>(t.reads[uid]||0)&&messageFrom(ctx,m)),0);
  return {id,unread,muted,locked,receipt:team?0:t.reads[id]||0,
    request:!team&&t.waiting&&!friends(s,uid,id)?(t.waiting===uid?'in':'out'):'',
    seq:t.seq,total:t.items.length,messages:t.items.slice(-recent).map(m=>present(ctx,t,m))};
}
export function view(ctx) {
  const out={friends:{},blocked:[],chats:{},chatUnread:0,chatClosed:[]};
  const {s,uid}=ctx;
  if(!uid)return out;
  for(const id of Object.keys(s.users)) {
    if(id===uid) continue;
    if(s.blocks[uid+':'+id]) out.blocked.push(id);
    if(!allowed(s,uid,id)) out.chatClosed.push(id);
    const f=s.friends[pair(uid,id)];
    if(f&&!blocked(s,id,uid)) out.friends[id]=f.accepted?'friend':f.from===uid?'out':'in';
    const t=s.chats['dm:'+pair(uid,id)];
    if(t) out.chats[id]=preview(ctx,id,t);
  }
  for(const team of Object.values(s.teams)) {
    if(!team.members[uid])continue;
    const id='team:'+team.id;
    out.chats[id]=preview(ctx,id,s.chats[id]||empty([]),team);
  }
  for(const t of Object.values(out.chats)) if(!t.muted)out.chatUnread+=t.unread;
  return out;
}

export async function act(ctx,cmd,b) {
  const {s,uid,now}=ctx;
  assert(uid&&own(s.users,uid),'Войдите в профиль.');
  const id=str(b.id,100);
  if(['chat.friend','chat.unfriend','chat.block','chat.unblock','chat.report'].includes(cmd)) {
    peer(ctx,id);
    const key=pair(uid,id),f=s.friends[key];
    if(cmd==='chat.report'){
      budget(ctx,'reports',5,3600000);
      const report={id:randomUUID(),by:uid,target:id,at:now,reason:str(b.reason,400,4)};
      (s.chatReports??={})[report.id]=report;
      return;
    }
    if(cmd==='chat.block'){
      s.blocks[uid+':'+id]=true;
      delete s.friends[key];
      const t=s.chats['dm:'+key];
      if(t){t.reads[uid]=t.seq;t.waiting=id;}
      return;
    }
    if(cmd==='chat.unblock'){delete s.blocks[uid+':'+id];return;}
    if(cmd==='chat.unfriend'){delete s.friends[key];return;}
    assert(!blocked(s,id,uid),'Приглашение недоступно.');
    if(f) {
      assert(!f.accepted && f.to===uid,'Запрос уже обработан.');
      f.accepted=true;
      const t=s.chats['dm:'+key];
      if(t)t.waiting=null;
      notice(s,id,ctx.me.name+' принимает вашу заявку в друзья','home',uid);
    } else {
      budget(ctx,'friends',25,60000);
      s.friends[key]={from:uid,to:id,accepted:false,at:now};
      notice(s,id,ctx.me.name+' хочет добавить вас в друзья','people','requests');
    }
    return;
  }
  const {team,key,t:prior}=locate(ctx,id);
  const t=prior||empty(team?[]:[uid,id]);
  if(cmd==='chat.history'){
    const before=Number(b.before);
    assert(Number.isSafeInteger(before)&&before>0,'Неверный номер записи.');
    return {messages:t.items.filter(m=>m.seq<before).slice(-recent).map(m=>present(ctx,t,m))};
  }
  if(cmd==='chat.read'){
    const through=Number(b.seq);
    assert(Number.isSafeInteger(through)&&through>=0&&through<=t.seq,'История сообщений изменилась.');
    if(prior)t.reads[uid]=Math.max(t.reads[uid]||0,through);
    return;
  }
  if(cmd==='chat.mute') {
    t.muted[uid]=!t.muted[uid];
    s.chats[key]=t;
    return;
  }
  if(cmd==='chat.remove'||cmd==='chat.edit') {
    const m=t.items.find(m=>m.id===b.message);
    const manage=team&&['owner','manager'].includes(team.members[uid].role);
    assert(m&&!m.deleted&&!m.note&&(m.from===uid||manage&&cmd==='chat.remove'),'Изменить сообщение нельзя.');
    if(cmd==='chat.remove'){
      m.deleted=true;m.text='';delete m.card;delete m.reply;
    } else {
      assert(!m.card&&(team||allowed(s,uid,id)),'Редактирование недоступно.');
      m.text=str(b.text,1200);m.edited=now;
    }
    return;
  }
  assert(team||allowed(s,uid,id),'Пилот ограничил сообщения.');
  if(cmd==='chat.accept') {
    assert(!team&&t.waiting===uid,'Запрос уже обработан.');
    t.waiting=null;
    return;
  }
  assert(cmd==='chat.send'||cmd==='chat.challenge','Неизвестная команда чата.');
  if(!team&&!friends(s,id,uid)) {
    assert(!t.waiting,'Сначала подтвердите запрос на общение.');
    if(!t.seq){
      assert(!b.card&&cmd!=='chat.challenge','Первым сообщением отправьте текстовый запрос на общение.');
      t.waiting=id;
    }
  }
  budget(ctx,'send',35,60000);
  const m={text:b.text?str(b.text,1200):''};
  if(b.reply){
    const ref=t.items.find(msg=>msg.id===b.reply);
    assert(messageFrom(ctx,ref),'Исходное сообщение недоступно.');
    m.reply=ref.id;
  }
  if(cmd==='chat.challenge'){
    assert(!team,'Вызов отправляется пилоту.');
    const {act:createEvent}=await import('./events.mjs');
    const challenge=await createEvent(ctx,'events.create',{title:'Дуэль · '+ctx.me.name.slice(0,20)+' / '+s.users[id].name.slice(0,20),
      courseId:str(b.course,150),team:false,hidden:true,start:now,end:now+86400000,invited:[uid,id]});
    assert(challenge?.id,'Не удалось создать дуэль.');
    m.card={type:'challenge',id:challenge.id};
  } else if(b.card){
    const type=b.card.type;
    assert(['project','event','flight'].includes(type),'Вложение недоступно.');
    m.card={type,id:str(b.card.id,150)};
    if(type==='flight') {
      const f=own(s.flights,m.card.id);
      assert(f&&f.user===uid&&shareable(s,f),'Этот вылет закрыт.');
    }
    assert(cardFor(s,{...m,from:uid}).type!=='gone','Материал закрыт или удалён.');
  }
  assert(m.text||m.card,'Введите сообщение.');
  const posted=append(ctx,t,m);
  s.chats[key]=t;
  if(!team&&!t.muted[id]&&t.waiting===id)notice(s,id,'Запрос на общение от '+ctx.me.name,'chat',uid);
  return {id:posted.id,eventId:m.card?.type==='challenge'?m.card.id:undefined};
}

