import './fonts.css';
import styles from './app.css?inline';
import csChat from './chat.css?inline';
import csProjects from './projects.css?inline';
import csTeams from './teams.css?inline';
import csLogs from './logs.css?inline';
import csEvents from './events.css?inline';
import * as teams from './teams.js';
import * as chat from './chat.js';
import * as events from './events.js';
import * as projects from './projects.js';
import * as logs from './logs.js';
import * as profile from './profile.js';
import {ic,faces} from './icons.js';
import mark from './media/mark.svg';
const modules={profile,teams,chat,events,projects,logs};
const pages={home:profile,login:profile,settings:profile,awards:profile,notices:profile,about:profile,
  teams,kit:teams,people:chat,chat,projects,garage:projects,events,season:events,ranks:events,log:logs};
const nav=[
 ['Пилот',[['home','Обзор','grid'],['garage','Мои дроны','drone'],['log','Журнал полётов','list'],['projects','Мои проекты','box'],['awards','Награды','medal']]],
 ['Сообщество',[['teams','Моя команда','shield'],['kit','Конструктор формы','shirt'],['people','Пилоты и друзья','people'],['chat','Мессенджер','chat']]],
 ['Соревнования',[['events','Гонки','flag'],['season','Мой сезон','trend'],['ranks','Рейтинги','trophy']]],
 ['',[['settings','Приватность и вход','gear'],['about','Как это работает','info']]]];
const labels=Object.fromEntries(nav.flatMap(([,items])=>items.map(([page,title])=>[page,title])));
Object.assign(labels,{login:'Вход в профиль',notices:'Уведомления'});
const esc=s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]));
const btn=(a,t,id='',cls='soft')=>`<button type="button" class="btn ${esc(cls)}" data-act="${esc(a)}" data-id="${esc(id)}">${esc(t)}</button>`;
const avatar=u=>`<img loading="lazy" class="qAvatar" alt="" src="${esc(u?.avatar||faces[u?.face||0])}">`;
async function resize(file){
  if(!file?.size || file.size>10*1024*1024 || !['image/jpeg','image/webp','image/png'].includes(file.type)) throw Error('Выбери PNG, JPEG или WebP до 10 МБ.');
  const bitmap=await createImageBitmap(file);
  try{
    if(bitmap.width*bitmap.height>40000000)throw Error('Изображение слишком большое.');
    const c=document.createElement('canvas');
    for(let edge=1344;edge>250;edge*=.77) {
      const k=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
      c.width=Math.max(1,Math.round(bitmap.width*k)); c.height=Math.max(1,Math.round(bitmap.height*k));
      c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);
      const url=c.toDataURL('image/webp',.86);
      if(url.length<245000) return url;
    }
    throw Error('Не удалось уменьшить изображение.');
  }finally{bitmap.close()}
}
export function mount(root,leave,request,bind) {
  const style=document.createElement('style');style.textContent=[styles,csChat,csProjects,csTeams,csLogs,csEvents].join('\n');
  root.innerHTML=`<div class="qShell"><aside class="qRail"></aside><header class="qBar"></header><main class="qViewport" tabindex="-1"><div class="qPage"></div></main></div>
    <dialog class="qPop"></dialog><div class="qToast" hidden role="status"></div>`;
  root.prepend(style);
  const $=s=>root.querySelector(s), modal=$('.qPop'),main=$('.qPage'),rail=$('.qRail'),bar=$('.qBar'),viewport=$('.qViewport');
  let history=[],place='home',id='',timer,toastTimer,live=false,busy=false,serial=0,revision,online=false;
  const ui={state:{},root,call,go,pop,close,toast,esc,ic,btn,avatar,resize,redraw,confirm:async text=>window.confirm(text),
    get page(){return place},get id(){return id},leave,refresh:async()=>call('state')};
  function toast(t){
    const box=$('.qToast');if(!box)return;
    (modal.open?modal:root).append(box);box.textContent=t;box.hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>{box.hidden=true},3800);
  }
  function close(){if(modal.open) modal.close(); const msg=$('.qToast');if(msg)root.append(msg);modal.replaceChildren();}
  function pop(title,body,wide=false){
    close();
    modal.classList.toggle('qWide',!!wide);
    modal.innerHTML=`<div class="qPopTitle"><h2>${esc(title)}</h2><button class="qSquare" data-act="shell.close" aria-label="Закрыть">${ic('close')}</button></div><div class="qPopBody">${body}</div>`;
    modal.showModal(); modal.scrollTop=0; modal.querySelector('[autofocus]')?.focus();
  }
  modal.addEventListener('cancel',e=>{e.preventDefault();close()});
  function reset(){
    history=[];place='home';id='';close();
    for(const m of Object.values(modules))m.reset?.();
  }
  async function call(cmd,b={}){
    const n=++serial;
    const data=await request(cmd,cmd.startsWith('auth.')||cmd==='state'?b:{...b,_pilot:ui.state.me?.id});
    if(n===serial && data.state){
      const nextId=data.state.me?.id||null;
      if(nextId!==(ui.state.me?.id||null)){reset();bind(nextId);}
      ui.state=data.state;revision=data.revision;online=true;
    }
    return data.result;
  }
  function go(p,i='',restore=false) {
    if(!Object.hasOwn(pages,p))p='home';
    if(!ui.state.me && !['login','home','about','ranks','events','people','teams'].includes(p)) p='login';
    if(!restore && (p!==place||i!==id)) {history.push([place,id,viewport.scrollTop]);if(history.length>35)history.shift();}
    place=p;id=i||'';close();redraw(); viewport.scrollTop=0; viewport.focus({preventScroll:true});
  }
  function redraw(){
    if(!online) return;
    const s=ui.state,me=s.me, unread=s.notices?.filter(n=>!n.read).length||0;
    const count={garage:Object.values(s.projects||{}).filter(x=>x.owner===me?.id&&x.kind==='drone').length,chat:s.chatUnread||0};
    rail.innerHTML=`<button data-go="home" class="qBrand"><img src="${mark}" alt="">QUADRO.TEAM <em>SIM</em></button>
      <div class="qNav">${nav.map(([title,items])=>`<div>${title?`<small>${title}</small>`:''}${items.map(([p,t,icon])=>`<button data-go="${p}" ${place===p?'aria-current="page"':''}>${ic(icon)}${t}${count[p]?`<b>${count[p]}</b>`:''}</button>`).join('')}</div>`).join('')}</div>`;
    bar.innerHTML=`<button data-act="shell.nav" aria-label="Все разделы" class="qSquare qPhone">${ic('list')}</button><button data-act="shell.back" aria-label="Назад" class="qSquare" ${history.length?'':'disabled'}>${ic('left')}</button>
      <span class="qCrumb">Профиль пилота ${ic('right')}</span><strong>${labels[place]}</strong>
      <button class="qFind" aria-label="Поиск по профилю" data-act="shell.find">${ic('search')}<span>Поиск по профилю</span><kbd>/</kbd></button>
      ${me?`<button class="qSquare" data-go="notices" aria-label="Уведомления">${ic('bell')}${unread?'<b></b>':''}</button><button class="qAccount" data-act="shell.account">${avatar(me)}<strong>${esc(me.name)}</strong>${ic('down')}</button>`:`<button class="btn soft" data-go="login">Войти</button>`}
      <button class="qExit" data-act="shell.exit" aria-label="Закрыть профиль">${ic('close')} <small>Esc</small></button>`;
    try{main.innerHTML=pages[place].render(ui,place,id)}
    catch(e){console.error('QUADRO · '+place,e);main.innerHTML=`<section class="pane"><h2>Раздел временно недоступен</h2>${btn('shell.reload','Обновить')} <button class="btn soft" data-go="home">К профилю</button></section>`}
  }
  function find(text=''){
    const s=ui.state;
    const rows=[...Object.entries(labels).map(([p,t])=>[p,t,'Раздел','']),
      ...Object.values(s.users||{}).filter(u=>u.privacy?.discover).map(u=>['home',u.name+' @'+u.handle,'Пилот',u.id]),
      ...Object.values(s.teams||{}).map(t=>['teams',t.name,'Команда',t.id]),
      ...Object.values(s.projects||{}).map(p=>['projects',p.name,'Проект',p.id]),
      ...Object.values(s.events||{}).map(e=>['events',e.title,'Гонка',e.id])];
    const visible=rows.filter(([,t,k])=>(t+' '+k).toLowerCase().includes(text.trim().toLowerCase())).slice(0,35);
    $('.qMatches').innerHTML=visible.map(([p,t,k,i])=>`<button data-go="${p}" data-id="${esc(i)}">${esc(t)}<small>${k}</small></button>`).join('')||'<p class="muted">Ничего не найдено</p>';
  }
  function shell(a,v,el){
    if(a==='shell.exit')return leave();
    if(a==='shell.close')return close();
    if(a==='shell.reload')return show();
    if(a==='shell.back'){const last=history.pop();if(last){go(last[0],last[1],true);viewport.scrollTop=last[2]}return}
    if(a==='shell.nav')return pop('Все разделы',rail.querySelector('.qNav').outerHTML);
    if(a==='shell.query')return find(el.value);
    if(a==='shell.account')return pop(ui.state.me.name,`<div class="qMatches"><button data-go="home">Мой профиль</button><button data-act="profile.edit">Оформить профиль</button><button data-go="settings">Приватность и вход</button><button data-act="profile.logout">Выйти из аккаунта</button></div>`);
    if(a==='shell.find'){
      pop('Поиск по профилю','<input autofocus type="search" data-input="shell.query" placeholder="Имя, позывной, команда, сборка или гонка"><div class="qMatches"></div>');
      find();
    }
  }
  async function dispatch(el,a,event){
    if(!a || (busy&&!['input','change'].includes(event.type)))return;
    const slow=['submit','click'].includes(event.type);
    if(slow)busy=true;
    try{
      const k=a.split('.')[0];
      if(k==='shell') await shell(a,el.dataset.id||'',el);
      else if(Object.hasOwn(modules,k))await modules[k].handle(ui,a,el.dataset.id||'',el,event);
    }catch(e){toast(e.message||'Ошибка. Повтори действие.');}
    finally{if(slow)busy=false;}
  }
  root.addEventListener('click',e=>{
    const el=e.target.closest('[data-act],[data-go]'); if(!el||el.disabled)return;
    e.preventDefault();
    if(el.dataset.go){if(!busy)go(el.dataset.go,el.dataset.id||'');return}
    void dispatch(el,el.dataset.act,e);
  });
  for(const [type,attr] of [['submit','form'],['input','input'],['change','change']])
    root.addEventListener(type,e=>{if(type==='submit')e.preventDefault();const el=e.target;if(el.dataset[attr])void dispatch(el,el.dataset[attr],e);});
  root.addEventListener('keydown',e=>{
    if(e.key==='/'&&!modal.open&&!e.target.matches('input,textarea,select')&&online){e.preventDefault();shell('shell.find')}
    e.stopPropagation();
  });
  root.addEventListener('keyup',e=>e.stopPropagation());
  function pause(){live=false;clearInterval(timer);close()}
  function escape(){if(modal.open)close();else leave()}
  async function poll(){
    if(busy||!live||document.hidden||!online)return;
    const seq=serial;
    try {
      const data=await request('revision');
      if(!live||seq!==serial||busy)return;
      const changed=data.uid!==(ui.state.me?.id||null);
      const editor=root.activeElement;
      const caret=editor?.matches('.msg-send input')?[editor.selectionStart,editor.selectionEnd]:null;
      const phase=['events','season','ranks'].includes(place) && Object.values(ui.state.events||{}).some(e=>[e.start,e.end].some(t=>t>ui.state.serverTime&&t<=Date.now()));
      if(!changed && (modal.open||(!caret&&editor?.matches('input,textarea,select,[contenteditable]'))||(!phase&&data.revision===revision)))return;
      if(changed)reset();
      if(!changed && (!['chat','notices','people','home','ranks','season','awards','events','teams'].includes(place)||main.querySelector('.ev-form')||place==='teams'&&main.querySelector('form')))return;
      await call('state');if(live)redraw();
      if(caret&&!changed){const f=$('.msg-send input');f?.focus({preventScroll:true});f?.setSelectionRange(...caret);}
    }catch{/* Preserve any unsaved input until the connection returns. */}
  }
  async function show(){
    pause();live=true;
    try{
      await call('state');
      if(!live)return;
      redraw();viewport.focus({preventScroll:true});timer=setInterval(poll,3200);
    }catch(e){
      reset();online=false;ui.state={};bar.innerHTML='';rail.innerHTML='';
      main.innerHTML=`<section class="pane qOffline"><h1>Профиль недоступен</h1><p>${esc(e.message)}</p><p class="muted">Гостевые полёты и локальные сохранения доступны из обычного меню.</p><div class="row">${btn('shell.reload','Повторить','','primary')}${btn('shell.exit','К игре')}</div></section>`;
    }
  }
  return {show,pause,escape};
}
