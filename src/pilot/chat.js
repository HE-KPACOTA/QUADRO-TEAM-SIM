// QUADRO • pilot directory and mailbox
let owner, tab='all', query='', filter='all', search='', selected='',onlyUnread=false,
    drafts={}, replies={}, pages=[],activeShare=null, calling=false;
const vals=o=>Object.values(o||{});
const norm=s=>String(s||'').trim().toLowerCase().replace(/^@/,'');
const nick=u=>u?.name||u?.handle||'Пилот';
const tstamp=ms=>new Date(ms).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
const day=ms=>new Date(ms).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'});
const types={event:'Гонка',challenge:'Дуэль · 24 часа',project:'Проект',flight:'Вылет'};
const teamId=id=>id?.startsWith('team:')?id.slice(5):'';
const jump=(ui,page,id,label,cls='soft')=>`<button type="button" class="btn ${cls}" data-go="${page}" data-id="${ui.esc(id)}">${ui.esc(label)}</button>`;
const mini=(ui,a,id,label,ico='')=>`<button type="button" class="msg-mini" data-act="chat.${a}" data-id="${ui.esc(id)}" title="${ui.esc(label)}" aria-label="${ui.esc(label)}">${ico?ui.ic(ico):ui.esc(label)}</button>`;
function picker(ui,a,items,v){
 return `<div class="msg-tabs">${items.map(([id,text])=>`<button type="button" aria-pressed="${id===v}" data-act="chat.${a}" data-id="${id}">${ui.esc(text)}</button>`).join('')}</div>`;
}
const permitted=(s,p)=>!s.blocked.includes(p.id)&&p.privacy?.discover!==false;
function invite(ui,id){
 const s=ui.state,team=s.teams?.[s.me?.activeTeam];
 if(!team||team.members[id]||!['owner','manager'].includes(team.members[s.me.id]?.role)||s.blocked.includes(id)||s.users[id]?.privacy?.discover===false)return '';
 if(s.teamRequests?.some(r=>r.team===team.id&&r.user===id))return jump(ui,'teams',team.id,'Заявки команды','ghost');
 return ui.btn('teams.invite','В команду '+team.tag,team.id+':'+id,'soft');
}
function directory(ui){
 const {state:s,esc,btn}=ui;
 const arr=vals(s.users).filter(p=>p.id!==s.me?.id).filter(p=>{
  const f=s.friends[p.id];
  if(tab==='friends')return f==='friend';
  if(tab==='requests')return f==='in'||f==='out';
  if(tab==='blocked')return s.blocked.includes(p.id);
  return permitted(s,p);
 }).filter(p=>norm([p.name,p.handle,p.number,s.teams[p.activeTeam]?.name].join(' ')).includes(norm(query)));
 return arr.map(p=>{
  const f=s.friends[p.id],locked=s.blocked.includes(p.id),signed=s.me,team=s.teams[p.activeTeam];
  return `<article class="pane msg-pilot">
  <button class="msg-who" data-go="home" data-id="${esc(p.id)}">${ui.avatar(p)}<span><b>${esc(nick(p))}</b><small>@${esc(p.handle)} · № ${esc(p.number||'—')}</small></span></button>
  ${team?jump(ui,'teams',team.id,team.name,'ghost'):'<span class="muted">Свободный пилот</span>'}
  <div class="row">${!signed?jump(ui,'home',p.id,'Смотреть профиль'):locked?btn('chat.unblock','Разблокировать',p.id):`
  ${!s.chatClosed.includes(p.id)||s.chats[p.id]?jump(ui,'chat',p.id,'Написать','primary'):''}
  ${f==='out'?btn('chat.unfriend','Отменить заявку',p.id):f==='friend'?btn('chat.unfriend','Убрать из друзей',p.id):btn('chat.friend',f==='in'?'Принять заявку':'В друзья',p.id)}
  ${f==='in'?btn('chat.unfriend','Отклонить',p.id,'ghost'):''}${invite(ui,p.id)}${mini(ui,'options',p.id,'Действия с пилотом','sliders')}`}</div></article>`;
 }).join('')||'<p class="muted">Здесь пока нет пилотов.</p>';
}
function people(ui){
 const {state:s}=ui;
 const requests=vals(s.friends).filter(x=>x==='in').length;
 return `<h1>Пилоты и друзья</h1><div class="msg-filters">
 ${!s.me?jump(ui,'login','','Войти в профиль','primary'):picker(ui,'tab',[['all','Все'],['friends','Друзья'],['requests','Заявки'+(requests?' · '+requests:'')],['blocked','Заблокированные']],tab)}
 <input type="search" class="msg-find" data-input="chat.search" value="${ui.esc(query)}" placeholder="Позывной, номер или команда" aria-label="Поиск пилота"></div>
 <div class="msg-people">${directory(ui)}</div>`;
}
const who=(s,id)=>teamId(id)?s.teams[teamId(id)]:s.users[id];
function face(ui,id) {
 const p=who(ui.state,id);
 return teamId(id)?`<span class="msg-emblem">${p?.logo?`<img src="${ui.esc(p.logo)}" alt="">`:ui.esc(p?.tag||'К')}</span>`:ui.avatar(p);
}
const snippet=m=>m?.removed?'Сообщение недоступно':m?.text||m?.card?.name||'Начните переписку';
function contacts(ui) {
 const {state:s,esc}=ui;
 const ids=new Set(Object.keys(s.chats));
 for(const p of vals(s.users))if(p.id!==owner&&(s.friends[p.id]==='friend'||((filter==='people'||search)&&permitted(s,p))))ids.add(p.id);
 const time=id=>s.chats[id]?.messages?.at(-1)?.at||0;
 return [...ids].filter(id=>{
   const t=s.chats[id], p=who(s,id);
   if(!p||onlyUnread&&!t?.unread||filter==='team'&&!teamId(id)||filter==='people'&&teamId(id)||filter==='events'&&!t?.messages.some(m=>['event','challenge'].includes(m.card?.type)))return false;
   return norm(nick(p)+' '+(p.handle||p.tag||'')).includes(norm(search))||t?.messages.some(m=>norm(snippet(m)).includes(norm(search)));
 }).sort((a,b)=>time(b)-time(a)).map(id=>{
   const t=s.chats[id], last=t?.messages.at(-1),p=who(s,id);
   const desc=t?.request==='in'?'Запрос на общение':s.blocked.includes(id)?'Заблокирован':snippet(last);
   return `<button type="button" data-go="chat" data-id="${esc(id)}" class="msg-person ${selected===id?'msg-current':''}">${face(ui,id)}
   <span><b>${esc(nick(p))}</b><small>${esc(desc)}</small></span><span class="msg-meta">${last?tstamp(last.at):''}${t?.unread?`<strong>${t.unread}</strong>`:t?.muted?'тихо':''}</span></button>`;
 }).join('')||'<p class="muted">Начните разговор через поиск пилотов.</p>';
}
const duration=ms=>ms?((Number(ms)/1000).toFixed(3)+' с'):'—';
function card(ui,m) {
 const c=m.card;
 if(!c)return '';
 if(c.type==='gone')return '<small>Материал больше недоступен</small>';
 const tail=c.type==='project'?'Версия '+c.version+' · текущая ссылка':c.type==='flight'?[c.course||({savok:'Савок',luzhniki:'Лужники'})[c.map]||c.map,'v'+c.version,duration(c.timeMs||c.durationMs),Math.round(c.meters||0)+' м'].join(' · '):c.cancelled?'Гонка отменена':'До '+day(c.end)+' · '+tstamp(c.end);
 const link=c.type==='flight'?'':jump(ui,c.type==='project'?'projects':'events',c.id,c.type==='challenge'?'Открыть вызов':'Открыть');
 return `<div class="msg-card"><small>${types[c.type]} ${c.mm?' · '+ui.esc(c.mm)+' мм':''}</small><b>${ui.esc(c.name)}</b><small>${ui.esc(tail)}</small>${link}</div>`;
}
function bubble(ui,t,m,last) {
 const {state:s,esc}=ui;
 const date=day(m.at),own=m.from===owner,id=t.id;
 const heading=(!last||day(last.at)!==date)?`<div class="msg-day">${date}</div>`:'';
 if(m.removed)return heading+'<div class="msg-day">Сообщение недоступно</div>';
 return heading+`<div class="msg-bubble ${own?'msg-self':''}" data-mid="${esc(m.id)}">
 ${teamId(id)&&!own?`<button class="msg-author" data-go="home" data-id="${esc(m.from)}">${esc(nick(s.users[m.from]))}</button>`:''}
 ${m.reply?`<blockquote>${esc(nick(s.users[m.reply.from]))} · ${esc(m.reply.text)}</blockquote>`:''}
 ${m.note?jump(ui,m.note,teamId(id),m.text):`<span>${esc(m.text)}</span>`}${card(ui,m)}
 <div class="msg-time">${m.edited?'изм. ':''}${tstamp(m.at)} ${own&&!teamId(id)?t.receipt>=m.seq?'✓✓':'✓':''}
 ${mini(ui,'message',m.id,'Действия с сообщением','sliders')}</div></div>`;
}
function messages(ui,t){
 const all=[...pages,...t.messages].filter((m,i,items)=>items.findIndex(o=>o.id===m.id)===i);
 return (all[0]?.seq>1?ui.btn('chat.older','Более ранние сообщения',String(all[0].seq)):'')+
   (all.map((m,i)=>bubble(ui,t,m,all[i-1])).join('')||'<div class="msg-day">Начните разговор. Незнакомому пилоту сначала придёт запрос.</div>');
}
function compose(ui,t){
 const {state:s,esc,btn}=ui, id=t.id;
 if(s.blocked.includes(id))return `<div class="msg-footer">${btn('chat.unblock','Разблокировать',id)}</div>`;
 if(t.locked)return '<div class="msg-footer">Пилот ограничил сообщения.</div>';
 if(t.request==='in')return `<div class="msg-footer row">Запрос на общение ${btn('chat.accept','Принять',id,'primary')} ${btn('chat.block','Заблокировать',id)}</div>`;
 if(t.request==='out')return '<div class="msg-footer">Ожидаем разрешения на общение</div>';
 const reply=replies[id],canAttach=teamId(id)||t.seq||s.friends[id]==='friend';
 return `<div class="msg-footer">${reply?`<div class="row">Ответ · ${esc(snippet(reply).slice(0,68))} ${mini(ui,'clearReply',id,'Отменить ответ','close')}</div>`:''}
 <form class="msg-send" data-form="chat.send" data-id="${esc(id)}">${canAttach?mini(ui,'attach',id,'Вложить проект, вылет или гонку','plus'):''}
 <input aria-label="Сообщение" name="text" data-input="chat.draft" data-id="${esc(id)}" autocomplete="off" required maxlength="1200" placeholder="${canAttach?'Сообщение':'Запрос на общение'}" value="${esc(drafts[id]||'')}">
 <button class="btn primary" type="submit" aria-label="Отправить">${ui.ic('plane')}</button></form></div>`;
}
function conversation(ui,id) {
 const {state:s,esc}=ui;
 const t=s.chats[id]||{id,messages:[],locked:s.chatClosed.includes(id)},p=who(s,id);
 if(!p||teamId(id)&&!s.chats[id]) return `<section class="msg-blank"><h2>Выберите собеседника</h2>${jump(ui,'people','','Найти пилота','primary')}</section>`;
 queueMicrotask(async()=>{
   const area=ui.root.querySelector('.msg-body');
   if(!area||selected!==id||!area.isConnected)return;
   if(!pages.length)area.scrollTop=area.scrollHeight;
   if(!t.unread||calling||!document.hasFocus())return;
   calling=true;
   try{await ui.call('chat.read',{id,seq:t.seq});
     if(ui.root.contains(area)){
       ui.root.querySelector('.msg-contacts').innerHTML=contacts(ui);
       const badge=ui.root.querySelector('.qRail [data-go="chat"] b');
       if(badge){
         if(ui.state.chatUnread)badge.textContent=String(ui.state.chatUnread);
         else badge.remove();
       }
     }
   }catch{/* Retry on next refresh. */}finally{calling=false;}
 });
 return `<section class="msg-thread">
 <header class="msg-head">${jump(ui,'chat','','‹ Чаты','msg-back')}<button class="msg-who" data-go="${teamId(id)?'teams':'home'}" data-id="${esc(teamId(id)||id)}">${face(ui,id)}
 <span><b>${esc(nick(p))}</b><small>${teamId(id)?'Командный чат':s.friends[id]==='friend'?'В друзьях':'@'+esc(p.handle)}</small></span></button>
 ${mini(ui,'find',id,'Поиск в переписке','search')}${mini(ui,'options',id,'Настройки чата','sliders')}</header>
 <div class="msg-body">${messages(ui,t)}</div>${compose(ui,t)}</section>`;
}
function sharePanel(ui,id){
 const {state:s,esc}=ui;
 const k=id.indexOf(':'), ref=id.slice(k+1),type=id.startsWith('share:')?'project':id.slice(0,k);
 const obj=type==='event'?s.events[ref]:type==='flight'?vals(s.flights).find(f=>f.id===ref):s.projects[ref];
 if(!obj||type==='event'&&obj.hidden||type==='project'&&obj.visibility==='private'||type==='flight'&&!obj.shareable)
 return '<p>Этот материал закрыт. Проверьте настройки доступа.</p>';
 activeShare={type,id:ref};
 const ids=new Set([...Object.keys(s.chats),...Object.keys(s.friends)]);
 return `<h1>Поделиться</h1><section class="pane"><h2>${esc(obj.name||obj.title)}</h2>
 <p class="muted">${type==='project'?'Ссылка откроет текущую версию проекта. При смене доступа на приватный она перестанет работать.':type==='flight'?'Краткая карточка вылета без личного журнала.':'Ссылка на гонку и таблицу результатов.'}</p>
 <div class="row">${Array.from(ids).filter(i=>who(s,i)&&!s.chatClosed.includes(i)&&!s.chats[i]?.request&&(s.chats[i]?.seq||teamId(i)||s.friends[i]==='friend')).map(i=>ui.btn('chat.share',nick(who(s,i)),i)).join('')||'Сначала добавьте пилота в друзья или отправьте запрос на общение.'}</div></section>`;
}
export function render(ui,page,id=''){
 const {state:s}=ui;
 if(owner!==s.me?.id){
  owner=s.me?.id;query=search=selected='';tab=filter='all';onlyUnread=false;drafts={};replies={};pages=[];activeShare=null;
 }
 if(page==='people'){
   if(id==='requests')tab='requests';
   if(!s.me)tab='all';
   return people(ui);
 }
 if(!s.me)return `<section class="pane"><h1>Мессенджер</h1>${jump(ui,'login','','Войти в профиль','primary')}</section>`;
 if(/^(share|event|flight):/.test(id))return sharePanel(ui,id);
 if(selected!==id){selected=id;pages=[];}
 return `<div class="msg-box ${id?'msg-open':''}"><aside>
 <div class="row"><h2>Мессенджер</h2>${jump(ui,'people','','Пилоты','ghost')}</div>
 <input data-input="chat.chats" type="search" placeholder="Пилот или сообщение" aria-label="Поиск по чатам" value="${ui.esc(search)}">
 ${picker(ui,'filter',[['all','Все'],['team','Команды'],['events','Гонки'],['people','Пилоты']],filter)}
 <div class="msg-contacts">${contacts(ui)}</div>
 <label class="msg-unread"><input type="checkbox" data-change="chat.unread" ${onlyUnread?'checked':''}>Только непрочитанные</label>
 </aside>${conversation(ui,id)}</div>`;
}


export function reset(){
 owner=null;query=search=selected='';tab=filter='all';onlyUnread=false;drafts={};replies={};pages=[];activeShare=null;calling=false;
}
const submit=(label)=>`<button type="submit" class="btn primary">${label}</button>`;
const output=(ui,id,options)=>`<form class="msg-stack" data-form="chat.${options.action}" data-id="${ui.esc(id)}">${options.body}${submit(options.label)}</form>`;
function attach(ui,id) {
 const {state:s,esc}=ui;
 const projects=vals(s.projects).filter(p=>p.owner===owner&&['view','copy'].includes(p.visibility));
 const races=vals(s.events).filter(e=>!e.hidden&&!e.cancelled);
 const flights=vals(s.flights).filter(f=>f.shareable);
 const links=(type,arr,title)=>arr.length?`<optgroup label="${title}">${arr.map(o=>`<option value="${type}:${esc(o.id)}">${esc(o.name||o.title)}${type==='flight'?' · '+day(o.at)+' · '+duration(o.timeMs||o.durationMs):''}</option>`).join('')}</optgroup>`:'';
 const items=links('project',projects,'Мои открытые проекты')+links('event',races,'Открытые гонки')+links('flight',flights,'Вылеты');
 const cards=items?output(ui,id,{action:'card',body:`<label>Вложение<select required name="object">${items}</select></label>
 <small class="muted">Проекты и гонки доступны по ссылке. Из вылета передаётся только краткая сводка.</small>`,label:'Отправить'}):'<p>Откройте доступ к проекту, чтобы отправить ссылку.</p>';
 const courses=vals(s.courses).filter(c=>c.map==='savok'||c.map==='luzhniki');
 const duel=teamId(id)||!courses.length?'':output(ui,id,{action:'challenge',body:`<h3>Дуэль · 24 часа</h3>
 <select name="course" aria-label="Трасса для дуэли" required>${courses.map(c=>`<option value="${esc(c.id)}">${c.map==='savok'?'Савок':'Лужники'} · ${esc(c.name)} · ${esc(c.mm)} мм</option>`).join('')}</select>
 <small class="muted">Приватная гонка двух пилотов. После создания каждый подтверждает участие на странице гонки.</small>`,label:'Создать и отправить вызов'});
 ui.pop('Поделиться с '+nick(who(s,id)),cards+duel);
}
function options(ui,id){
 const {state:s,btn}=ui;
 const t=s.chats[id],team=teamId(id);
 ui.pop(nick(who(s,id)),`<div class="msg-stack">${btn('chat.mute',t?.muted?'Включить уведомления':'Отключить уведомления',id)}
 ${jump(ui,team?'teams':'home',team||id,team?'Состав команды':'Открыть профиль')}
 ${team?'':invite(ui,id)+(s.blocked.includes(id)?btn('chat.unblock','Разблокировать',id):btn('chat.block','Заблокировать',id,'danger'))+btn('chat.complain','Пожаловаться',id)}</div>`);
}
function msgMenu(ui,id){
 const {state:s,btn,esc}=ui;
 const t=s.chats[selected],m=[...pages,...t.messages].find(m=>m.id===id);
 if(!m||m.removed)return;
 const own=m.from===owner,manager=['owner','manager'].includes(s.teams[teamId(selected)]?.members?.[owner]?.role);
 ui.pop('Сообщение',`<p style="overflow-wrap:anywhere">${esc(snippet(m))}</p><div class="row">
 ${!t.locked&&!t.request?btn('chat.reply','Ответить',id):''}
 ${!m.note&&(own||manager)?btn('chat.remove','Удалить',id,'danger'):''}
 ${!own?btn('chat.complain','Пожаловаться',m.from):''}</div>`+
 (own&&!m.card&&!m.note&&!t.locked?output(ui,id,{action:'edit',body:`<label>Изменить текст<input type="text" name="text" required maxlength="1200" value="${esc(m.text)}"></label>`,label:'Сохранить'}):''));
}
function filterMessages(ui,q) {
 ui.root.querySelectorAll('.msg-bubble').forEach(e=>{e.hidden=!norm(e.textContent).includes(norm(q));});
}
export async function handle(ui,a,id,el){
 const {state:s,root,redraw,call,close,go,toast,pop}=ui;
 const area=()=>root.querySelector('.msg-body');
 const updateContacts=()=>{root.querySelector('.msg-contacts').innerHTML=contacts(ui);};
 const focus=()=>root.querySelector('.msg-send input')?.focus();
 const field=k=>new FormData(el).get(k);
 const t=s.chats[selected];
 switch(a){
  case 'chat.search':query=el.value;root.querySelector('.msg-people').innerHTML=directory(ui);return;
  case 'chat.tab':tab=id;query='';go('people');return;
  case 'chat.chats':search=el.value;updateContacts();return;
  case 'chat.filter':filter=id;redraw();return;
  case 'chat.unread':onlyUnread=el.checked;updateContacts();return;
  case 'chat.draft':drafts[id]=el.value;return;
  case 'chat.options':return options(ui,id);
  case 'chat.message':return msgMenu(ui,id);
  case 'chat.find':{
    const old=root.querySelector('.msg-local');
    if(old){old.remove();filterMessages(ui,'');return;}
    root.querySelector('.msg-head').insertAdjacentHTML('beforeend','<input class="msg-local" type="search" data-input="chat.local" placeholder="Поиск по открытым сообщениям" aria-label="Поиск в переписке">');
    root.querySelector('.msg-local').focus();return;
  }
  case 'chat.local':filterMessages(ui,el.value);return;
  case 'chat.older':{
    const target=selected, out=await call('chat.history',{id:target,before:+id});
    if(target!==selected||!area())return;
    pages=[...out.messages,...pages];
    const prev=area().scrollHeight;
    area().innerHTML=messages(ui,ui.state.chats[target]);
    area().scrollTop=area().scrollHeight-prev;
    return;
  }
  case 'chat.reply':replies[selected]=[...pages,...t.messages].find(m=>m.id===id);close();redraw();focus();return;
  case 'chat.clearReply':delete replies[selected];redraw();focus();return;
  case 'chat.send':{
    const text=field('text');
    await call(a,{id,text,reply:replies[id]?.id});
    if(drafts[id]===text)delete drafts[id];
    delete replies[id];pages=[];
    if(selected===id){redraw();focus();}
    return;
  }
  case 'chat.attach':return attach(ui,id);
  case 'chat.card':{
    const v=field('object'),i=v.indexOf(':');
    await call('chat.send',{id,card:{type:v.slice(0,i),id:v.slice(i+1)}});
    close();pages=[];redraw();return;
  }
  case 'chat.share':
    if(!activeShare)throw Error('Повторите выбор материала.');
    await call('chat.send',{id,card:activeShare});
    activeShare=null;go('chat',id);return;
  case 'chat.challenge':
    await call(a,{id,course:field('course')});
    close();pages=[];redraw();toast('Дуэль создана. Подтвердите участие на странице гонки.');return;
  case 'chat.complain':
    pop('Жалоба на пилота',output(ui,id,{action:'report',body:`<p>Обращение сохранится на локальном сервере. Автоматической блокировки не будет.</p><textarea name="reason" placeholder="Опишите нарушение" minlength="4" maxlength="400" required></textarea>`,label:'Сохранить жалобу'}));return;
  case 'chat.report':
    await call(a,{id,reason:field('reason')});close();toast('Жалоба сохранена');return;
  case 'chat.remove':
    if(!await ui.confirm('Удалить сообщение для всех участников?'))return;
    await call(a,{id:selected,message:id});pages=[];close();redraw();return;
  case 'chat.edit':
    await call(a,{id:selected,message:id,text:field('text')});pages=[];close();redraw();return;
  case 'chat.block':
    if(!await ui.confirm('Заблокировать пилота и убрать из друзей?'))return;
    delete drafts[id];delete replies[id];pages=[];break;
  case 'chat.unfriend':
    if(s.friends[id]==='friend'&&!await ui.confirm('Удалить пилота из друзей?'))return;
    break;
  case 'chat.mute':case 'chat.friend':case 'chat.accept':case 'chat.unblock':break;
  default:return;
 }
 await call(a,{id});close();redraw();
}

