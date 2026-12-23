import { desktopApp } from '../desktop.js';
import { cutClass } from './cut-frame.js';
import { desk, surface } from './dom.js';
import {sync} from './net.js'
import {station} from './station.js'
import {cards,e} from './cards.js'
import {bill} from './bill.js'
import {compare} from './compare.js'
import {wiring} from './wiring.js'
import {diagnostics} from './diagnostics.js'
import {trimPanel,trimBind,editPrint} from './trim.js'
import {panel} from './panels.js'
import {prepare,showcase,referenceBuild,download,receive,share} from './exchange.js'
import {slots,keys,partsName,models,ids,mode,osd,classOf,n,signed,init,index,parts,stats} from './data.js'
import {makeView} from './view.js'
import {icon as i} from './icons.js'
import {miniature} from './miniatures.js'
import media from './media.json';
import { atlasPads } from '../atlas/entry.js';
import { atlasArt } from '../atlas/art.js';
const {shots,views}=media;
// Numeric ID 1 belonged to a retired venue. Never reuse it for another map.
const newMap=(name,id)=>({name,img:atlasArt[id],pads:atlasPads(id).map(p=>({id:p.id,name:p.labels[0]}))});
const venues={0:media.venues[0],2:newMap('Заброшка','zabroshka'),3:newMap('Дрифт','drift')};
import {compose,landscape,assertLayout,geometry,videoTitle,titleFor,massTitle,massValue,changeLabel} from './composition.js'
import {fullPool,preview,side,planDialog} from './picker.js'
import {makeVault,token,copy} from './vault.js'

const $=s=>desk.querySelector(s),all=s=>[...desk.querySelectorAll(s)],d=$('#dialog');
const tabs=[['tools','frame','Сборка'],['layout','layout','Компоновка'],['trim','trim','Обвесы'],['led','led','Подсветка'],['extras','wrench','Оснащение'],['solder','iron','Пайка'],['ports','ports','Порты'],['test','ok','Проверка'],['bill','list','Спецификация']];
const sections=[...keys,'solder','trim','led','extras','layout'];
let inspectReturn=null;
let stationUI,inside=false;
let b,source,sel='solder',last='fc',activeKey='',steps=[],future=[],vault,view,cats,timer,t=null,drag=null,mode3='whole',failed=false,filter={},ready=false;
const same=(a,c)=>JSON.stringify(a)===JSON.stringify(c);
const content=a=>({...a,led:{...a.led,night:false}});
const dirty=()=>!same(content(b),content(source));
const active=()=>vault.entries.find(a=>a.id===activeKey);
const current=()=>t?.b||b;
const classMM=a=>cutClass(a,models[a.id]);
const starts=(a,v)=>venues[v].pads || venues[v].races.filter(r=>r.mm===classMM(a));
const defaultStart=v=>venues[v].pads?.[0].id || 'free';
const className=a=>classMM(a)?'Класс '+classMM(a)+' мм':'Свободный полёт';
const firstMissing=()=>keys[b.p.indexOf(-1)];
const stateKey=()=>keys.includes(sel)?'tools':sel;
function clamp(a){
 prepare(a);sync(a);const r=assertLayout(a);a.layout.batteryZ=Math.max(-r,Math.min(r,a.layout.batteryZ));
 if(!starts(a,a.start.venue).some(z=>z.id===a.start.spot))a.start.spot=defaultStart(a.start.venue);
 return a
}
function keep(){
 const cap=JSON.stringify(b).length>60000?3:12;
 return vault.keep({activeKey,build:b,base:source,sel,steps:steps.slice(-cap),last})
}
function persistError(){failed=true;say('Локальное сохранение недоступно. Экспортируйте сборку в JSON.');if(ready)status(stats(current()))}
function checkpoint(prev,caption){
 if(!caption?.startsWith('Открыта версия')&&caption!=='Возврат к заводской сборке')sync(b,prev);
 clamp(b);
 if(!same(prev,b)){
  steps.push({build:prev,label:caption||changeLabel(prev,b)});
  if(steps.length>40)steps.shift();
  future=[];keep()
 }
 render()
}
function modify(fn,caption){
 const prev=copy(b);t=null;inspectReturn=null;fn(b);checkpoint(prev,caption)
}
function historyMove(delta){
 stationUI.stop();
 if(t){cancelFit();return}
 const src=delta<0?steps:future,dst=delta<0?future:steps;
 for(let j=0;j<Math.abs(delta)&&src.length;j++){
  const item=src.pop();dst.push({build:copy(b),label:item.label});
  const night=b.led.night;b=clamp(item.build);b.led.night=night
 }
 render();keep()
}
function loaded(a,section='layout',id=''){
 d.close();stationUI.stop();stationUI.pick();t=drag=null;steps=[];future=[];activeKey=id;b=clamp(copy(a));source=copy(b);
 sel=section;last=keys.includes(sel)?sel:'fc';filter={};inspectReturn=null;
 mode3='whole';view.control('whole');view.control('home');render();keep()
}
function change(a,section,id=''){
 const next=()=>loaded(a,section,id);
 if(!dirty())return next();
 dialog('Сохранить изменения?', '<p>Вы изменили «'+e(titleFor(b))+'». Сохраните сборку перед переходом или продолжите без этих изменений.</p><div class="actions">'+ui('close','Отмена')+'<button id="leave">Не сохранять</button><button id="keep" class="primary">Сохранить и перейти</button></div>');
 $('#leave').onclick=next;$('#keep').onclick=()=>save(next)
}
function select(k,scroll=true){
 if(!sections.includes(k))return;
 t=null;sel=k;if(keys.includes(k))last=k;
 if(!keys.includes(k)&&mode3==='isolate')setView('whole');
 $('#right').scrollTop=0;render();
 if(scroll&&innerWidth<861&&!surface.classList.contains('expanded'))$(k==='solder'?'#bench':'#right').scrollIntoView({block:'start'})
}
function jump(k,group,id){
 d.close();
 if(k==='solder'){
  stationUI.pick(group,id);select('solder');return
 }
 if(k==='tools')k=firstMissing()||last;
 if(['ports','test','bill'].includes(k))return actions[k]();
 select(k)
}
function install(p){
 d.close();sel=last=p.kind;
 modify(a=>{a.real[p.kind]=copy(p);a.p[index(p.kind)]=0});
 if(!stats(b).ok)say('Деталь добавлена · проверьте сборку');else say(p.brand+' '+p.name+' · установлено')
}
function fromFrame(p){
 const m=ids.filter(id=>models[id].mm).sort((a,b)=>Math.abs(models[a].mm-(p.wheelbase||200))-Math.abs(models[b].mm-(p.wheelbase||200)))[0];
 const draft=init(m,true);draft.real.frame=copy(p);draft.name=p.name.slice(0,30);
 change(draft,'motor')
}
function inspect(p,inUse,back){
 d.close();sel=last=p.kind;
 if(inUse){t=null;render()}else tryFit(p,0);
 setView('isolate');
 if(!inUse&&back){inspectReturn=back;$('#right .miniRow [data-act="discard"]').innerText='Назад'}
 if(innerWidth<861)$('#stage').scrollIntoView({block:'start'})
}
function applyFit(){
 if(!t)return;
 const candidate=copy(t.b);
 modify(a=>Object.assign(a,candidate));say('Деталь установлена')
}
function cancelFit(go=false){
 const ret=inspectReturn;inspectReturn=null;
 if(t?.prevMode&&mode3==='isolate'&&t.prevMode!=='isolate')setView(t.prevMode);
 t=null;render();if(go&&ret)ret()
}
function tryFit(p,j){
 inspectReturn=null;t=preview(b,sel,p,j);t.b=copy(t.b);sync(t.b,b);clamp(t.b);t.s=stats(t.b);t.prevMode=mode3;$('#right').scrollTop=0;render();
 if(innerWidth<861)$('#stage').scrollIntoView({block:'start'})
}
function setView(v){
 if($('#host').classList.contains('still')){say('Для трёхмерного осмотра нужен WebGL');return}
 if(v==='isolate'&&!keys.includes(sel)){
  const k=current().p[index(last)]>=0?last:'frame';select(k,false)
 }
 const ok=view.control(v);if(ok===false)return;
 if(['whole','isolate','split'].includes(v)){mode3=v;drawViewUI(current())}
}
function drawViewUI(a){
 const iso=mode3==='isolate',night=a.led.night&&!iso;
 $('#stage').classList.toggle('night',night);
 $('#night').innerHTML=iso?i('box',16)+'К дрону':i(night?'sun':'moon',16)+(night?'День':'Ночь');
 $('#night').hidden=$('#host').classList.contains('still');
 all('#style button').forEach(el=>{el.setAttribute('aria-pressed',el.dataset.view===mode3);el.disabled=el.dataset.view==='isolate'&&keys.includes(sel)&&a.p[index(sel)]<0});
 $('#hint').textContent=$('#host').classList.contains('still')?'3D недоступно · заводское фото':iso?slots[sel]:mode3==='split'?'Разнесённый вид':'';
 $('#hud').innerHTML=t?'<button data-act="discard">'+i('x',15)+'Примерка</button>':'';
}
function say(t){clearTimeout(timer);$('#toast').textContent=t;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,2400)}
function ui(act,name,icon='',cls='',args=''){return `<button class="${cls}" data-act="${act}" ${args}>${icon?i(icon,18):''}${name}</button>`}
function dialog(title,content,wide=false){
 stationUI?.stop();
 $('#toast').hidden=true;
 d.className=wide?'wide':'';
 d.innerHTML=`<div class="dh"><h2 class="title">${title}</h2><button aria-label="Закрыть" data-act="close">${i('x')}</button></div><div class="inside">${content}</div>`;
 if(!d.open)d.showModal();
 d.scrollTop=0;d.querySelector('#naming input')?.select();
}
function chooseBase(blank=false){
 dialog(blank?'Сборка с нуля':'Заводские модели',`<p>${blank?'Выберите раму. Дальше можно устанавливать детали по одной или заполнить свободные места заводскими комплектующими.':'Выберите модель для доработки. Каждая сборка сохраняется отдельно от оригинала.'}</p>
 <div class="examples">${blank?ui('fromreal','Выбрать раму из каталога','grid','outline')+'<small>3D-основа выбирается по ближайшей диагонали.</small>':'<b>Примеры</b>'+ui('neon','TYPE-R · Neon','led')+ui('whoop','MOTH26 · Halo','prop')+ui('catalogBuild','VOID · Catalog','fc')}</div>
 <div class="fleet">${ids.map(id=>{
 const m=models[id];return `<button class="drone" data-${blank?'start':'clone'}="${id}"><div>${blank?miniature('frame',m.color,0):`<img src="${shots[id]}" alt="">`}</div>
 <span><strong>${m.name}</strong>${id===b.id&&!blank?i('ok',20):''}</span><small>${classOf(m)} · ${blank?m.style:mode(m.hd)}</small></button>`
 }).join('')}</div>
 <div class="actions">${ui(blank?'base':'blank',blank?'Из готового дрона':'Собрать с нуля',blank?'frame':'plus')}${ui('saved','Мои сборки','library')}</div>`,true)
}
function info(){
 dialog('Как читать показатели',`<p>Для заводских моделей показаны параметры QUADRO.TEAM SIM. Для замены деталей мастерская прибавляет разницу массы к игровому профилю и оценивает тягу и длительность полёта по условным коэффициентам.</p>
 <p>У TYPE-R и VOID в игре заданы 230 г без АКБ и 800 г в полёте. Отдельная масса аккумулятора неизвестна. У учебного «Соловья» размеры 3D-модели и параметры SITL расходятся. Он остаётся без гоночного класса.</p>
 <p>Когда вместо штатной батареи устанавливается документированная, используется сухая масса профиля плюс масса новой АКБ. Изменения других узлов считаются от условных масс штатных деталей. Если указаны массы всех девяти узлов, показана сумма деталей с учётом количества и обвесов. Прочерк в прогнозах означает, что для этой конфигурации нужны измерения тяги, тока и времени полёта. Полет выполняется в Betaflight SITL. Параметры деталей задают игровую модель. Проверки предназначены только для симулятора.</p>
 <div class="actions">${ui('close','Понятно','','primary')}</div>`)
}
function fpv(weak=0){
 const a=current(),s=stats(a);if(!s.o.cam||!s.o.vtx||s.videoUnknown||s.mismatch)return;const hd=s.o.vtx.hd;
 dialog('Вид FPV',`<div class="between"><b>${mode(hd)} · OSD ${osd(hd)}</b><div class="switch"><button data-act="clean" aria-pressed="${!weak}">Чистый</button><button data-act="weak" aria-pressed="${!!weak}">С помехами</button></div></div>
 <img class="screen" alt="Пример FPV в Лужниках" src="${views[weak][+hd]}"><p class="note">Пример видеоканала из симулятора. «Лужники» · Тройной каскад · ${hd?'VOID':'TYPE-R'}. Телеметрия относится к записи.</p>`,true)
}
function custom(){
 const m=models[b.id],a=b.custom,low=Math.ceil(.65*m.cap),high=Math.ceil(m.cap*1.5),md=Math.round(m.massG*.12);
 dialog('Своя батарея',`<form id="newpart">
 <label>Название<input name="label" value="${e(a?.label||'Моя АКБ '+m.cells+'S')}" required maxlength="22"></label>
 <div class="pair"><label>Ёмкость, мА·ч<input name="cap" type="number" min="${low}" max="${high}" value="${a?.cap||m.cap}" required></label>
 <label>Разница массы, г<input name="delta" type="number" step="0.1" min="-${md}" max="${md}" value="${a?.d||0}" required></label></div>
 <p>Для этой рамы доступны ${m.cells}S, от ${low} до ${high} мА·ч. Укажите разницу массы со штатной АКБ в пределах ±${md} г. Например, если батарея легче на 3 г, введите −3.</p>
 <div class="actions"><button type="button" data-act="close">Отмена</button><button class="primary">Установить</button></div></form>`);
 $('#newpart').onsubmit=evt=>{evt.preventDefault();const f=evt.target.elements;
 d.close();modify(a=>{delete a.real.bat;a.custom={cap:+f.cap.value,d:+f.delta.value,label:f.label.value.trim()||'Моя АКБ'};a.p[index('bat')]=3})
 }
}
function chooser(){
 receive(v=>change(v,'layout'),msg=>dialog('Импорт сборки','<p>'+e(msg)+'</p><div class="actions">'+ui('load','Выбрать другой файл','file','primary')+'</div>'))
}
function unfinished(){
 if(stationUI.pending()||stationUI.locked()){say('Завершите пайку или отмените выбор клавишей Esc');return true}
 return false
}
function save(next=null){
 if(unfinished())return;
 const origin=active(),label=titleFor(b),s=stats(b);
 dialog(origin?'Сохранить версию':'Сохранить сборку',
 '<form id="naming"><label>Название<input maxlength="35" name="label" required value="'+e(label)+'"></label>'+
 '<p>'+className(b)+' · '+massValue(s)+' · '+e(videoTitle(s))+'</p>'+
 '<small>'+(origin?'Сейчас версия '+origin.revision+'. Последние три версии можно открыть в истории. ':'Сборка сохранится на этом устройстве. ')+(s.ok?'':'Черновик можно доработать позже.')+'</small>'+
 '<div class="actions"><button type="button" data-act="close">Отмена</button>'+(origin?'<button value="fork" type="button" id="fork">Сохранить копию</button>':'')+'<button value="save" class="primary">'+(origin?'Обновить':s.ok?'Сохранить':'Сохранить черновик')+'</button></div></form>');
 let copyMode=false;
 if($('#fork'))$('#fork').onclick=()=>{copyMode=true;$('#naming').requestSubmit();copyMode=false};
 $('#naming').onsubmit=async ev=>{
  ev.preventDefault();const title=ev.target.elements.label.value.trim();
  if(!title){ev.target.elements.label.focus();return}
  const fork=copyMode,old=origin&&!fork?origin:null;
  if(fork&&title===origin.build.name)b.name=title.slice(0,27)+' · Копия';else b.name=title;
  const stamp=Date.now(),past=old?[{...old,past:undefined},...old.past||[]].slice(0,3):[];
  let image='';try{image=view.thumb()}catch{}
  const item={id:old?.id||token(),time:stamp,build:copy(b),revision:old?old.revision+1:1,image,past};
  const list=vault.entries;if(old)list.splice(list.indexOf(old),1);
  list.unshift(item);activeKey=item.id;source=copy(b);
  all('#naming button').forEach(el=>el.disabled=true);
  const kept=await vault.store();await keep();render();
  if(!kept){dialog('Копия в этом окне','<p>Запись в браузер недоступна. Скачайте сборку в JSON, чтобы сохранить изменения.</p><div class="actions">'+ui('share','Скачать JSON','file','primary')+ui('close','Закрыть')+'</div>');return}
  if(next){next();return}
  if(stats(b).ok)fly();else {d.close();say('Черновик сохранён · запуск заблокирован')}
 }
}
function fly(){
 if(unfinished())return;
 const s=stats(b),v=b.start.venue,spot=b.start.spot,rev=active()?.revision;
 if(!s.ok)return actions.test();
 dialog('Карта и старт',
 '<div class="confirm">'+i('ok',33)+'<div><strong>'+e(titleFor(b))+'</strong><small>'+className(b)+' · '+massValue(s)+' · '+e(videoTitle(s))+(rev?' · Версия '+rev:'')+'</small></div></div>'+
 '<div class="maps">'+Object.entries(venues).map(([j,{name,img}])=>'<button data-map="'+j+'" aria-pressed="'+(v===+j)+'"><img src="'+img+'" alt=""><b>'+name+'</b></button>').join('')+'</div>'+
 '<label>Место старта<select id="spot">'+(v===0?'<option value="free">Свободный полёт</option>':'')+
 starts(b,v).map(a=>'<option value="'+e(a.id)+'" '+(a.id===spot?'selected':'')+'>'+
 (v===0?'Точка гонки · '+e(a.name)+' · '+a.mm+' мм':'Свободный полёт · '+e(a.name))+'</option>').join('')+'</select></label>'+
 '<p class="note">Выбор сохраняется со сборкой. После перехода проверьте готовность Betaflight SITL и нажмите кнопку старта в ангаре.</p>'+
 '<div class="actions">'+ui('share','Экспорт JSON','file')+ui('close','К конструктору','back')+ui('deploy','К старту','play','primary')+'</div>',true);
 function update(venue,point){
  const wasClean=!dirty();b.start={venue,spot:point};
  const a=active();if(a&&wasClean){a.build.start=copy(b.start);source.start=copy(b.start);vault.store()}
  keep();render()
 }
 all('[data-map]').forEach(x=>x.onclick=()=>{if(+x.dataset.map!==v){update(+x.dataset.map,defaultStart(+x.dataset.map));fly()}});
 $('#spot').onchange=ev=>update(v,ev.target.value)
}
function saved(){
 const rows=vault.entries.map((x,j)=>{
  const a=x.build,s=stats(a),date=x.time?new Date(x.time).toLocaleDateString('ru'):'Из версии 2',map=venues[a.start.venue],point=(map.pads||map.races).find(z=>z.id===a.start.spot);
  return '<div class="garageItem"><button data-open="'+j+'"><img alt="" src="'+(x.image||shots[a.id])+'"><span><b>'+e(titleFor(a))+'</b><small>'+e(models[a.id].name)+' · '+massValue(s)+' · '+e(videoTitle(s))+'</small><small>'+e(s.ok?map.name+' / '+(point?.name||'Свободный полёт'):'Черновик · '+s.num+' из 9')+'</small></span></button><span><b>v'+x.revision+'</b><small>'+date+'</small></span><button data-dl="'+j+'" title="Скачать JSON" aria-label="Скачать JSON">'+i('file',18)+'</button><button data-del="'+j+'" aria-label="Удалить" title="Удалить">'+i('remove',18)+'</button></div>'
 }).join('');
 dialog('Мои сборки','<p>Сборки хранятся на этом устройстве. Переносите их между устройствами через JSON.</p>'+ (rows||'<div class="garageEmpty">'+i('library',32)+'Сохраните первую сборку или загрузите файл из Мастерской Pro.</div>')+
 '<div class="actions">'+ui('load','Импорт JSON','file')+ui('share','Экспорт текущей','file')+ui('save','Сохранить','save','primary')+'</div>',true)
}
function erase(x){
 dialog('Удалить сборку?','<p>«'+e(x.build.name)+'» и её сохранённые версии будут удалены из ангара.</p><div class="actions">'+ui('saved','Отмена')+'<button id="erase" class="primary">Удалить</button></div>');
 $('#erase').onclick=()=>{if(activeKey===x.id)activeKey='';vault.entries.splice(vault.entries.indexOf(x),1);vault.store();keep();render();saved()}
}
function history(){
 const a=active(),allSteps=[...steps,...future.slice().reverse()];
 const list=[{label:'Исходное состояние'},...allSteps].map(({label},idx)=>{
 const diff=idx-steps.length;
 return '<button class="timeline" data-step="'+diff+'" aria-pressed="'+(!diff)+'" '+(!diff?'disabled':'')+'>'+i(!diff?'check':diff>0?'redo':'undo',16)+'<b>'+e(label)+'</b><small>'+(!diff?'Сейчас':diff>0?'Повторить':'Вернуться')+'</small></button>'
 }).reverse().join('');
 dialog('История изменений','<p>Выберите шаг. Возврат можно отменить.</p>'+(a?.past?.length?'<h3>Сохранённые версии</h3>'+a.past.map((x,j)=>'<button class="timeline" data-past="'+j+'">'+i('clock',15)+'<b>v'+x.revision+' · '+e(titleFor(x.build))+'</b><small>'+massValue(stats(x.build))+' · Открыть</small></button>').join('')+'<h3>В этой сборке</h3>':'')+'<div class="historyItems">'+list+'</div><div class="actions">'+ui('close','К конструктору','back')+'</div>');
 $('.historyItems [aria-pressed=true]')?.scrollIntoView({block:'nearest'})
}
function help(){
 dialog('Мастерская Pro 4.0','<div class="helpRows">'+[
 ['frame','Собрать','Выберите заводскую основу в ангаре или начните с рамы. Нажмите на узел дрона и примерьте замену.'],
 ['grid','Создать деталь','Вставьте характеристики с сайта производителя, сверьте распознанные поля и добавьте фото. Установленная деталь остаётся в сборке при редактировании её карточки.'],
 ['layout','Настроить','Настройте положение АКБ и камеры, поверните контроллер, проверьте зазор. Добавьте обвесы из STL и настройте свет.'],
 ['iron','Паять','Выберите цепь и вывод слева, затем площадку справа. Выберите цвет и нажмите «Паять». В ручном режиме держите кнопку до зелёной зоны. Меню «Схема» позволяет снять провода или восстановить соединения.'],
 ['ok','Проверить','Откройте подключения и диагностику. Уточните неизвестные параметры. В спецификации можно ввести цены и скачать CSV.'],
 ['library','Сохранить','Вкладка восстанавливает черновик. Для переноса используйте JSON. После сохранения выберите карту и точку старта.'],
 ['box','Управление','Тяните мышью для вращения, крутите колесо для масштаба. F разворачивает модель, Esc закрывает окно. ⌘/Ctrl + S для сохранения, + Z для отмены, + Shift + Z для повтора.']
 ].map(([icon,title,desc])=>'<div>'+i(icon)+'<span><b>'+title+'</b><small>'+desc+'</small></span></div>').join('')+'</div><div class="actions">'+ui('info','О расчётах','info')+ui('close','Понятно','','primary')+'</div>')
}
function status(s){
 const a=current(),need=firstMissing(),fail=s.checks.bad[0],warn=s.checks.unknown.length;
 const wire=s.circuit.issues[0];const bad=s.mismatch||fail||wire;
 const title=t?'Примерка · '+t.opt.name:failed?'Сохраните копию в JSON':wire?'ARM заблокирован':bad?'Есть конфликт':!s.full?'Сборка не завершена':warn?'Есть параметры для сверки':'Базовые проверки пройдены';
 const detail=t?t.bad[0]||t.unknown[0]||'Установите деталь или отмените примерку':failed?'Локальная запись недоступна':wire?wire.message:fail?fail[1]:s.mismatch?'Разные видеосистемы камеры и передатчика':need?'Следующий узел — '+slots[need].toLowerCase():videoTitle(s,true)+' · '+className(a);
 const act=t?ui('discard','Отмена','x','fix'):failed?ui('share','JSON','file','fix'):wire?ui('wireFault','К ошибке','iron','fix'):bad?ui('test','Проверить','alert','fix'):need?ui('next','Выбрать','next','fix'):ui('map','Старт','map','fix');
 $('#state').className=bad||failed?'bad':t||!s.full?'pending':warn?'advice':'ok';
 $('#state').innerHTML=i(bad||failed?'alert':t?'scan':!s.full?'wrench':warn?'info':'ok',26)+'<div><b>'+e(title)+'</b><small title="'+e(detail)+'">'+e(detail)+'</small></div>'+act;
 $('#undo').disabled=!t&&!steps.length;$('#redo').disabled=!!t||!future.length;
 $('#save').innerHTML=i(t?'check':'save',20)+(t?(t.bad.length?'В черновик':'Установить'):active()?'Сохранить версию':s.ok?'Сохранить в ангар':'Сохранить черновик');
 $('#save').dataset.act=t?'commit':'save';
 $('#save').title=t?'Применить замену':dirty()?'Есть изменения в черновике':'Сохранить сборку';
 $('[data-act=fpv]').disabled=!s.o.cam||!s.o.vtx||!!s.mismatch||s.videoUnknown;
}
function numbers(a,s){
 const show=s.estimateOK&&s.ok,est=s.mod?'≈ ':'';
 const cell=(title,v,unit='',act='info')=>'<button class="metric" data-act="'+(t?'info':act)+'" title="'+(t?'О расчёте':({bill:'Состав и масса',info:'О расчёте',ports:'Перейти к питанию',cam:'Выбрать камеру'}[act]))+'"><small>'+title+'</small><b>'+v+(unit?' <span>'+unit+'</span>':'')+'</b></button>';
 const sc=s.checks.route;
 $('#stats').innerHTML=cell(massTitle(s),massValue(s),'','bill')+
 (show?cell('Тяга / вес',est+n(s.ratio)+' : 1')+cell('Гонка / спокойно',est+s.t.map(n).join(' / '),'мин'):
 cell('Линия 5 В',n(sc.amps)+' / '+(sc.bec||'?'),'А','ports')+cell('Видео',videoTitle(s).replace('Видеопара не собрана','—').replace('Разные видеосистемы','Конфликт'),'','cam'))+
 '<button data-act="info" title="О расчёте" aria-label="О расчёте">'+i('info',17)+'</button>'
}
function render(){
 const cached=$('#options'),prevScroll=cached?.scrollTop||0;
 const a=current(),s=t?.s||stats(a),o=s.o,m=models[a.id],fail=s.checks.bad.length+Number(!!s.mismatch)+s.circuit.issues.length,num=fail+Number(!s.full)||s.checks.unknown.length;
 $('#bar').innerHTML=tabs.map(([key,icon,label])=>'<button data-act="'+key+'" aria-pressed="'+(key===stateKey())+'">'+i(icon,18)+label+(key==='solder'&&s.circuit.issues.length?'<span class="err">'+s.circuit.issues.length+'</span>':key==='test'&&num?'<span class="'+(fail?'err':'warn')+'">'+num+'</span>':'')+'</button>').join('');
 $('#num').textContent=vault.entries.length;$('#count').textContent=s.num+' / 9';
 $('#progress').innerHTML=keys.map(k=>'<div class="'+(o[k]?'on':'')+'"></div>').join('');
 $('#title').innerHTML='<span>'+e(titleFor(a))+'</span>'+i('down',16);
 const version=active();$('#spec').textContent=(a.real.frame?m.name+' · '+(a.real.frame.wheelbase||'?')+' мм':classOf(m)+' · '+m.style)+(version?' · v'+version.revision:'')+(dirty()?' · Черновик':'');
 $('#slots').innerHTML=keys.map((k,h)=>{
  const bad=s.circuit.groups.some(g=>(g.src===k||g.dst===k)&&g.done!==g.wires.length)||(s.mismatch&&['cam','vtx'].includes(k))||s.checks.bad.some(v=>v[0]===k);
  const title=o[k]?.name||'Добавить';
  return '<button data-k="'+k+'" title="'+e(slots[k]+' · '+title)+'" aria-pressed="'+(sel===k)+'" class="slot '+(!o[k]?'empty':'')+(bad?' fail':'')+'">'+i(k,21)+
   '<span><b>'+slots[k]+(['motor','prop'].includes(k)?' <small>×4</small>':'')+'</b><small>'+e(title)+'</small></span>'+
   (bad?i('alert',18):!o[k]?i('plus',17):a.p[h]>0||a.real[k]?'<b class="dot"></b>':i('next',16))+'</button>'
 }).join('');
 $('#after').innerHTML=!s.full?ui('fill','Подобрать детали','wrench','outline'):ui('bill','Состав и стоимость','list','sum');
 numbers(a,s);status(s);
 const solder=sel==='solder',entering=solder&&!inside;
 if(inside&&!solder){stationUI.stop();view.trace?.('');mode3='whole';view.control('whole');view.control('home')}
 inside=solder;surface.classList.toggle('soldering',solder);
 const right=$('#right');
 right.dataset.section=stateKey();right.className=t?'previewing':'';
 right.innerHTML=solder?'':keys.includes(sel)?side(b,s,sel,cats,filter[sel]||'all',t):sel==='layout'?compose(b,s):sel==='trim'?trimPanel(b):panel(b,sel,s);
 if($('#options')){
  $('#options').dataset.scope=sel+':'+(filter[sel]||'all');
  if(cached?.dataset.scope===$('#options').dataset.scope)$('#options').scrollTop=prevScroll;
 }
 if(sel==='trim')trimBind(right,b,dialog,modify);
 if(mode3==='isolate'&&(!o[sel]||!keys.includes(sel))){mode3='whole';view.control('whole')}
 view.show(a,sel);
 if(entering){mode3='split';view.control('split')}
 drawViewUI(a);
 if(solder)stationUI.paint(b,s);
}
function expand(){
 const on=surface.classList.toggle('expanded');
 $('[data-act=full]').setAttribute('aria-label',on?'Свернуть модель':'Развернуть модель');
 $('[data-act=full]').innerHTML=i(on?'x':'expand',18);
 if(on)$('#model').focus()
}
// The legacy desktop client only accepts JSON and needs the copy fallback.
function exportSheet(filename,text,mime){
 if(desktopApp || !/Electron\//i.test(navigator.userAgent))return download(filename,text,mime);
 dialog('Таблица CSV',
  '<p>Текст выделен. Скопируйте его с помощью ⌘C и сохраните в файле '+e(filename)+'. Разделитель — точка с запятой.</p>'+
  '<textarea aria-label="Содержимое CSV" id="wsCsv" wrap="off" readonly></textarea>'+
  '<div class="actions">'+ui('bill','К составу','back')+'<button id="wsCopy" class="primary">Скопировать</button></div>',true);
 const box=$('#wsCsv'),btn=$('#wsCopy');
 box.value=text.replace(/^\ufeff/,'');
 box.focus();box.select();
 btn.onclick=async()=>{
  box.focus();box.select();
  try{await navigator.clipboard.writeText(box.value);btn.textContent='Скопировано'}
  catch{btn.textContent='Нажмите ⌘C';box.focus();box.select()}
 };
}
const actions={
 hangar:exitWorkshop,deploy:()=>leave(true),close:()=>d.close(),cam:()=>select('cam'),help,info,custom,base:()=>chooseBase(),blank:()=>chooseBase(true),save:()=>save(),saved,history,load:chooser,share:()=>{if(!unfinished())share(b)},map:fly,
 fromreal:()=>cats.catalog('frame'),whoop:()=>change(referenceBuild(1),'led'),catalogBuild:()=>change(referenceBuild(2),'layout'),neon:()=>change(showcase(),'led'),
 solder:()=>{if(sel!=='solder')stationUI.pick();select('solder')},
 wireFault:()=>{const f=stats(b).circuit.issues[0];jump('solder',f?.group,f?.id)},
 tools:()=>select(last),layout:()=>select('layout'),trim:()=>select('trim'),led:()=>select('led'),extras:()=>select('extras'),
 night:()=>{if(mode3==='isolate')setView('whole');else{b.led.night=!b.led.night;if(t)t.b.led.night=b.led.night;keep();render()}},
 zoom:()=>setView(mode3==='isolate'?'whole':'isolate'),full:expand,
 catalog:()=>cats.catalog(),category:()=>cats.catalog(sel),add:()=>cats.create('fc'),addSlot:()=>cats.create(sel),pass:()=>cats.passport(b.real[sel]),passport:()=>cats.passport(t.part),
 ports:()=>wiring(dialog,b,modify,jump),bill:()=>bill(dialog,b,modify,exportSheet,()=>share(b),chooser,jump),test:()=>diagnostics(dialog,b,modify,jump),
 compare:()=>compare(dialog,b,vault.entries.map(x=>x.build),jump,()=>{d.close();modify(a=>Object.assign(a,prepare(init(b.id)),{name:b.name,harness:null}),'Возврат к заводской сборке')}),
 print:()=>editPrint(dialog,b,modify,-1),unprint:()=>modify(a=>{a.buildPrint=a.prints.shift()||null}),
 fpv:()=>fpv(),weak:()=>fpv(1),clean:()=>fpv(),
 remove:()=>modify(a=>{delete a.real[sel];a.p[index(sel)]=-1}),
 original:()=>tryFit(null,0),
 resetPos:()=>modify(a=>{a.layout={batteryZ:0,fcYaw:0,tilt:0};a.stackGap=init(a.id).stackGap}),
 undo:()=>historyMove(-1),redo:()=>historyMove(1),commit:applyFit,discard:()=>cancelFit(true),
 fill:()=>planDialog(dialog,b,cats,next=>{d.close();modify(a=>Object.assign(a,next),'Автоподбор комплектующих')}),
 next:()=>select(firstMissing())
};
function invoke(action){
 if(t&&!['discard','commit','passport','night','full','undo','fpv','weak','clean','info','close','help'].includes(action))cancelFit();
 actions[action]?.()
}
desk.addEventListener('click',ev=>{
 if(!ready||ev.defaultPrevented)return;
 const el=ev.target.closest('button');
 if(!el||el.disabled)return;
 const q=el.dataset;
 if(q.act)invoke(q.act);
 else if(q.thing)modify(a=>a[sel][q.thing]=!a[sel][q.thing]);
 else if(q.light){modify(a=>a.led.type=q.light);view.control(q.light==='rear'?'rear':'home')}
 else if(q.rgb)modify(a=>a[sel].color=q.rgb);
 else if(q.fx)modify(a=>a.led.effect=q.fx);
 else if(q.actual!==undefined)tryFit(fullPool(cats)[+q.actual],0);
 else if(q.k)select(q.k);
 else if(q.view)setView(q.view);
 else if(q.option!==undefined)tryFit(null,+q.option);
 else if(q.filter){filter[sel]=q.filter;render()}
 else if(q.yaw!==undefined)modify(a=>a.layout.fcYaw=+q.yaw);
 else if(q.precise){
  const k=q.precise,slider=$('#r-'+k),unit=k==='tilt'?'°':' мм';
  dialog(slider.getAttribute('aria-label'),'<form id="exact"><label>Значение от '+slider.min+' до '+slider.max+unit+'<input type="number" step="'+slider.step+'" min="'+slider.min+'" max="'+slider.max+'" value="'+slider.value+'" required></label><div class="actions">'+ui('close','Отмена','','','type="button"')+'<button class="primary">Применить</button></div></form>');
  $('#exact input').select();
  $('#exact').onsubmit=e=>{e.preventDefault();const x=+$('#exact input').value;d.close();modify(a=>{if(k==='gap')a.stackGap=x;else a.layout[k]=x})}
 }
 else if(q.clone)change(init(q.clone));
 else if(q.start)change(init(q.start,true),'motor');
 else if(q.open!==undefined){const a=vault.entries[+q.open];change(a.build,'layout',a.id)}
 else if(q.del!==undefined)erase(vault.entries[+q.del]);
 else if(q.dl!==undefined)share(vault.entries[+q.dl].build);
 else if(q.step!==undefined){d.close();historyMove(+q.step)}
 else if(q.past!==undefined){d.close();const a=active().past[+q.past];modify(o=>Object.assign(o,copy(a.build)),'Открыта версия '+a.revision)}
});
desk.addEventListener('keydown',evt=>{
 if(!ready||d.open||evt.defaultPrevented)return;
 const cmd=evt.metaKey||evt.ctrlKey,key=evt.code;
 if(evt.target.matches('input:not([type=range]),select,textarea'))return;
 if(cmd&&['KeyS','KeyZ','KeyY'].includes(key)){
  evt.preventDefault();if(!evt.repeat)invoke(key==='KeyS'?(t?'commit':'save'):key==='KeyY'||evt.shiftKey?'redo':'undo');return
 }
 if(evt.repeat||cmd||evt.altKey||evt.target.matches('input:not([type=range]),select,textarea'))return;
 if(key==='KeyF')expand();
 if(key==='Escape'){
  evt.preventDefault();
  if(surface.classList.contains('expanded'))expand();else if(t)cancelFit(true);else if(sel==='solder'&&stationUI.cancel())return;else exitWorkshop();
 }
});
desk.addEventListener('input',ev=>{
 const el=ev.target,k=el.dataset.tune;
 if((!k&&!['lum','swatch'].includes(el.id))||d.open)return;
 drag??=copy(b);
 if(k){
  if(k==='gap')b.stackGap=+el.value;else b.layout[k]=+el.value;
  const s=stats(b),g=geometry(b,s);
  $('#sketch').innerHTML=landscape(b,s);
  $('#v-'+k).textContent=(k==='batteryZ'?signed(+el.value):n(+el.value))+(k==='tilt'?'°':' мм');
  $('.room strong').textContent=g.clearance;$('.room strong').className=g.room==null?'amber':g.room<0?'red':'green';status(s)
 }else if(el.id==='lum'){
  b.led.brightness=+el.value/100;$('#lumval').textContent=el.value+'%';
  const s=stats(b),r=s.checks.route;
  $('#amp').textContent=n(r.amps)+' / '+(r.bec||'?')+' А';$('.meter div').style.width=Math.min(100,r.amps/(r.bec||3)*100)+'%';status(s)
 }else b[sel].color=el.value;
 view.show(b,sel)
});
desk.addEventListener('change',ev=>{
 if(!d.open&&drag&&(['lum','swatch'].includes(ev.target.id)||ev.target.dataset.tune)){
  const prev=drag;drag=null;const id=ev.target.id,focused=ev.target===desk.activeElement;
  checkpoint(prev);if(focused)desk.getElementById(id)?.focus({preventScroll:true})
 }
});
async function boot(preset){
 all('[data-i]').forEach(x=>x.outerHTML=i(x.dataset.i,19));
 view=makeView((k,g,id)=>{
  if(k==='solder'){jump('solder',g,id);return}
  if(sel==='solder'){
   const gs=stats(b).circuit.groups;
   const hit=gs.find(a=>a.src===k)||gs.find(a=>a.dst===k);
   if(hit){jump('solder',hit.id);return}
  }
  if(k!==sel||!t)select(k)
 });
 stationUI=station({view,modify,jump,say,dialog,get:()=>b,changeView:setView});
 if($('#host').classList.contains('still'))surface.classList.add('stillOnly');
 vault=await makeVault(persistError);
 cats=cards({dialog,install,inspect,get:()=>b,notify:say,fromFrame,onLibraryChange:()=>{if(t)t=null;render()}});
 const r=vault.draft;
 b=clamp(r?.build||(preset==='type-r'?showcase():init(preset)));source=r?.base||copy(b);
 if(r){activeKey=r.activeKey;steps=r.steps||[];sel=sections.includes(r.sel)?r.sel:'layout';last=keys.includes(r.last)?r.last:'fc'}
 render();ready=true;surface.dataset.ready='true'
}

let onExit;
async function finishWorkshop(launch=false) {
 if(!onExit)return;
 stationUI.stop();
 if(d.open)d.close();
 if(surface.classList.contains('expanded'))expand();
 const finish=onExit;onExit=null;
 await keep();
 finish({key:active()?.id||'',start:launch?{...b.start}:null});
}
function leave(launch){
 if(unfinished())return;
 if(launch&&!stats(b).ok){d.close();actions.test();return}
 if(launch&&(!active()||dirty()))return save(()=>finishWorkshop(true));
 finishWorkshop(launch)
}
export function exitWorkshop(){
 if(!ready||!onExit||unfinished())return;
 if(t)cancelFit();
 if(!dirty())return leave(false);
 dialog('Выйти из мастерской?',
  '<p>Сохранить изменения в ангаре? Неисправная сборка останется черновиком с заблокированным запуском.</p>'+
  '<div class="actions">'+ui('close','Продолжить')+'<button id="wsDiscard">Выйти без сохранения</button>'+
  '<button class="primary" id="wsSaveExit">Сохранить и выйти</button></div>');
 $('#wsDiscard').onclick=()=>{loaded(source,'solder',activeKey);finishWorkshop(false)};
 $('#wsSaveExit').onclick=()=>save(()=>finishWorkshop(false))
}
// Search links may open panels, never trigger edits, exports or a flight.
const panelLinks=new Set(['tools','layout','trim','led','extras','solder','ports','test','bill','help',
 'catalog','add','blank','saved','base','fpv','history','compare','map','info']);
export async function showWorkshop(preset,key,done,section) {
 onExit=done;
 const first=!ready;
 if(first)await boot(preset);
 else {
  // QUADRO Pilot · append imported workshop copies
  let failed=false;
  const refreshed=await makeVault(()=>{failed=true});
  const imported=refreshed.entries.filter(row=>row.socialCopy===true && !vault.entries.some(old=>old.id===row.id));
  refreshed.close();
  if(!failed && imported.length) vault.entries.unshift(...imported);
 }
 const choice=vault.entries.find(x=>x.id===key);
 if(choice && (!first || activeKey!==key || !dirty()))loaded(choice.build,'solder',key);
 else if(!choice&&(!first||!dirty())&&(b.id!==preset||activeKey||!first))loaded(init(preset),'solder');
 else render();
 if(sel==='solder'&&mode3!=='split')setView('split');
 $('[data-act=hangar]').focus({preventScroll:true});
 if(panelLinks.has(section)){
  if(section==='fpv')invoke('tools');
  invoke(section);
  if(section==='fpv'&&!d.open)invoke('test');
 }
}
