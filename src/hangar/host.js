import { desktopApp } from '../desktop.js';
import { transfer } from './benchBuild.js';
import { energyBuild, recoverEnergy } from './energyFlight.js';
export { recoverEnergy };
import './host.css';

const historyKey='quadro.hangar.8.history';
const error='Ангар PRO · откройте борт, выполните контроль и выберите его снова.';
const validKey=k=>typeof k==='string' && /^[a-zA-Z0-9_-]{1,78}$/.test(k);
const random=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(36)).join('-');
const meshes=new Map();
const geometry = id=>meshes.get(id) || null;

function library(){
  const raw=localStorage.getItem(historyKey);
  return raw ? JSON.parse(raw) : {};
}
export function readyBoards(){
  const out=[];
  for(const [slot,state] of Object.entries(library())){
    const d=state?.dispatch;
    if(!d||!validKey(slot)||d.slot!==slot||!state.b)continue;
    const build={...state.b,name:(state.b.name||d.name)+' · PRO'};
    if(build.name.endsWith(' · PRO · PRO'))build.name=build.name.slice(0,-6);
    const row={key:'h8-'+slot,build,revision:d.revision,dispatch:d};
    try {
      if(d.dirty||state.workOrder||Object.values(state.p).some(p=>p.test))throw Error(error);
      const current=energyBuild(build,d);
      row.build=current.build;
      row.spec=transfer(current.build,d);
      if(current.energy){
        if(row.spec.capacityMah!==current.energy.cap)throw Error('АКБ не соответствует паспорту');
        row.spec.energy=current.energy;
      }
    } catch (e) {row.invalid=e.message;}
    out.push(row);
  }
  return out;
}

// Keep the STL bytes out of localStorage, the network packet and the server.
// A published version has its own geometry, separate from a draft in the print room.
async function meshStore(write,key,list) {
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('QUADRO-H8-MOUNTS',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('v');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=req.onblocked=()=>reject(Error('Нет доступа к локальным STL'));
  });
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('v',write?'readwrite':'readonly'),st=tx.objectStore('v');
      const r=write?(list===null?st.delete(key):st.put(list,key)):st.get(key);
      tx.oncomplete=()=>resolve(r.result);
      tx.onabort=tx.onerror=()=>reject(Error('Не удалось сохранить или прочитать детали STL'));
    });
  } finally {db.close();}
}
function cache(pairs){
  if(!Array.isArray(pairs))throw Error('Нет локальной геометрии обвеса. Откройте Ангар PRO и выберите сборку снова.');
  for(const [id,arr] of pairs){
    if(!(arr instanceof Float32Array)||!arr.length||arr.length%9)throw Error('Проверьте STL');
    meshes.set(id,arr);
  }
  globalThis.printGeometry=geometry;
}
export async function restoreGeometry(row) {
  if(row?.dispatch?.mesh)cache(await meshStore(false,row.dispatch.token));
}

// The installed Mac client intentionally forbids subframe navigation.
// Use the same main-frame navigation as the track editor. A File object can
// accompany the route without serializing a multi-MB map into localStorage.
const returnKey='quadro.h8.route',ticket='quadro.h8.ticket';
export async function desktopReturn(){
  const raw=sessionStorage.getItem(returnKey);
  sessionStorage.removeItem(returnKey);
  const x=JSON.parse(raw);
  if(!x||!validKey(x.ticket)||Math.abs(Date.now()-x.t)>60000)return;
  const item=await meshStore(false,x.ticket);
  if(!item)return;
  await meshStore(true,x.ticket,null);
  sessionStorage.removeItem(ticket);runPrintClock81();
  return {...item.from,board:{key:x.key||'',preset:item.preset}};
}
export async function desktopEntry(){
  const key=sessionStorage.getItem(ticket);
  const item=validKey(key)&&await meshStore(false,key);
  const finish=({key:selection})=>{
    sessionStorage.setItem(returnKey,JSON.stringify({ticket:key,key:selection,t:Date.now()}));
    sessionStorage.setItem('quadro.return.menu.v1',String(Date.now()));
    location.replace(new URL('./',document.baseURI));
  };
  if(!item){
    location.replace(new URL('./',document.baseURI));
    return;
  }
  await openHangar(item.preset,item.selected,item.section,null,finish);
}
export async function openHangar(preset,selected,section,from,nativeReturn){
  const native=typeof nativeReturn==='function';
  stopPrintClock81?.();
  if(!native&&/Electron\//i.test(navigator.userAgent)){
    const destination=new URL('./quadro-hangar-v8.html',document.baseURI);
    const token='trip-'+random();
    const previous=sessionStorage.getItem(ticket);
    if(validKey(previous))await meshStore(true,previous,null);
    const row=selected?.dispatch?{key:selected.key,dispatch:{slot:selected.dispatch.slot}}:
      selected?{key:selected.key,build:selected.build,revision:selected.revision}:null;
    await meshStore(true,token,{preset,selected:row,section,from});
    sessionStorage.setItem(ticket,token);
    location.replace(destination);
    return new Promise(()=>{});
  }
  const shell=document.createElement(native?'div':'dialog');
  shell.id='quadro-h8';
  shell.setAttribute('aria-label','Ангар PRO');
  shell.innerHTML=`<header><button type="button" class="h-back">← К выбору</button>
    <strong>АНГАР <i>PRO</i></strong><span role="status">Открываем мастерскую…</span>
    <button class="h-apply" type="button" disabled>Выбрать для полёта →</button></header>
    <iframe title="Борт, производство и диагностика"></iframe>`;
  if(native){
    shell.className='h8-native';
    shell.querySelector('iframe').remove();
    document.body.classList.add('h8-native-page');
  }
  const frame=native?{contentWindow:window}:shell.querySelector('iframe'),back=shell.querySelector('.h-back'),
    apply=shell.querySelector('.h-apply'),status=shell.querySelector('span');
  let session,waiter,interval,failed=false,saving=false,last='',ended=false;
  const tell=(text,bad=false)=>{status.textContent=text;status.title=text;status.classList.toggle('h-warn',bad);};
  async function send(){
    if(!session||saving||ended)return;
    saving=true;
    apply.disabled=back.disabled=true;
    try{
      const data=session.snapshot();
      const {slot,name,card,setup,b}=data;
      const modelIds=[...new Set((b.cutFrame?.plastics||[]).filter(()=>b.real?.frame?.cutId===b.cutFrame?.id&&b.p[0]===0).map(p=>p.model))];
      const prev=library()[slot]?.dispatch;
      const d={slot,name,card,setup,...(data.energy?{energy:data.energy}:{}),revision:(prev?.revision||0)+1,token:random(),dirty:false,mesh:!!modelIds.length};
      const current=energyBuild(b,d);
      const verified=transfer(current.build,d);
      if(current.energy){
        if(verified.capacityMah!==current.energy.cap)throw Error('Проверьте ёмкость выбранной АКБ');
        d.card={...card,'АКБ':data.energy.id+' · '+verified.capacityMah+' мА·ч',
          'Масса':verified.massG.toFixed(2).replace('.',',')+' г'};
      }
      if(Math.abs(verified.massG-(current.energy?.offset||0)-frame.contentWindow.flightContext.A.stats.mass)>.01)
        throw Error('Расчёт массы в ангаре и в проверке SITL различается. Проверьте комплект.');
      if(modelIds.length){
        const pairs=modelIds.map(k=>[k,new Float32Array(frame.contentWindow.printGeometry(k))]);
        cache(pairs);
        await meshStore(true,d.token,pairs);
        if(JSON.stringify(data)!==JSON.stringify(session.snapshot()))throw Error('Сборка изменилась. Выберите её ещё раз.');
      }
      session.publish(d);
      if(prev?.mesh)meshStore(true,prev.token,null).catch(()=>{});
      finish({key:'h8-'+slot});
    }catch(e){tell(e.message,true);}
    finally{saving=back.disabled=false;if(!ended&&session)apply.disabled=!session.status().ok;}
  }
  function finish(result){
    if(ended)return;
    ended=true;
    clearTimeout(waiter);clearInterval(interval);
    frame.contentWindow?.removeEventListener('quadro:bench',paint);
    frame.contentWindow?.quadroBenchUI?.reset();
    frame.contentWindow?.quadroPrintHandoff?.();
    if(native){nativeReturn(result);return;}
    shell.close();shell.remove();runPrintClock81();
    resolveSession(result);
  }
  let resolveSession;
  const promise=new Promise(resolve=>{resolveSession=resolve;});
  function exit(){
    if(saving||ended)return;
    const done=()=>finish({key:selected?.key});
    if(!session||failed)return done();
    if(frame.contentWindow.quadroBenchUI?.active)return session.leave(done);
    if(frame.contentWindow.quadroPrintExit?.(()=>session.leave(done)))return;
    if(session.status().busy){tell('Сначала вернитесь к борту из редактора или закройте окно.',true);return;}
    session.leave(done);
  }
  shell.oncancel=e=>{e.preventDefault();if(!frame.contentWindow?.quadroPrintEscape?.()&&!frame.contentWindow?.quadroBenchUI?.escape())exit();};
  shell.onkeydown=e=>e.stopPropagation();
  back.onclick=exit;
  apply.onclick=()=>{if(session?.status().ok)session.leave(send);};
  function paint(){
    if(!session||saving||ended)return;
    const s=session.status(),u=s.name+' · '+s.hint;
    if(u!==last){last=u;tell(u,!s.ok);}
    apply.disabled=!s.ok;
  }
  frame.onload=async()=>{
    if(ended||failed)return;
    clearTimeout(waiter);
    try{
      const api=frame.contentWindow.hangarSession;
      if(!api)throw Error(desktopApp?'Файл ангара недоступен. Проверьте установку приложения.':'Файл ангара недоступен. Проверьте сборку и перезапустите локальный сервер.');
      await api.select({preset,slot:selected?.dispatch?.slot,imported:selected?.dispatch?null:selected});
      if(ended)return;
      session=api;
      frame.contentWindow.addEventListener('quadro:bench',paint);
      paint();interval=setInterval(paint,220);
      if(section==='h8-optics')api.camera();
      else if(section==='betaflight')api.betaflight();
      else if(section)frame.contentWindow.flightContext.open('workshop',section);
    }catch(e){failed=true;tell(e.message,true);}
  };
  if(native){
    document.body.prepend(shell);
    await frame.onload();
    return;
  }
  frame.src=new URL('./quadro-hangar-v8.html',document.baseURI).href;
  document.body.append(shell);
  shell.showModal();
  waiter=setTimeout(()=>{if(!session)tell('Загрузка занимает больше времени. Можно вернуться к выбору дрона.',true);},15000);
  return promise;
}


let stopPrintClock81=null;
function runPrintClock81() {
  const key='quadro.h8.print.transfer.81';
  let packet;
  try {packet=JSON.parse(sessionStorage.getItem(key))} catch {return}
  if(!packet?.stamp || !Number.isFinite(packet.seconds))return;
  const start=performance.now(), initial=packet.seconds;
  let timer=0;
  function tick() {
    try {
      const current=JSON.parse(sessionStorage.getItem(key));
      if(current?.stamp===packet.stamp) {
        packet.seconds=initial+(performance.now()-start)/1000;
        sessionStorage.setItem(key,JSON.stringify(packet));
        return;
      }
    } catch {}
    stop();
  }
  function stop() {
    clearInterval(timer);
    window.removeEventListener('pagehide',flush);
    if(stopPrintClock81===flush)stopPrintClock81=null;
  }
  function flush() {tick();stop()}
  stopPrintClock81?.();
  timer=setInterval(tick,1000);
  stopPrintClock81=flush;
  window.addEventListener('pagehide',flush);
}

/* QUADRO_FIT_81 */
