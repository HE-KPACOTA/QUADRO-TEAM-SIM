import { desk, surface } from './dom.js';
import {verified} from './verified.js'
import {titles,fit,num} from './engineering.js'
import {models,trial} from './data.js'
import {board} from './board.js'
import {miniature} from './miniatures.js'
import {parseSpec} from './parse.js'
import {icon as i} from './icons.js'
export const e=s=>String(s??'').replace(/[<>"'&]/g,z=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'})[z]);
export const realParts=[{
 kind:'fc',brand:'T-Motor',name:'Velox F7 SE',mass:9,width:37.5,length:40,height:6.4,mount:30.5,hole:4,chip:'STM32F722',gyro:'ICM-42688-P',uart:6,bec:2,cellsMin:3,cellsMax:6,target:'TMTR-T-MOTORHOBBYVELOXF7',
 url:'https://tmotorhobby.com/goods-1356-T-MOTORHOBBY+Velox+F7+SE+Flight+Control.html',summary:'STM32F722 · 30,5 × 30,5 · 3–6S',color:'#242d3c',note:'Порядок осей условный. В источнике приведены три габарита без обозначения осей. Назначение UART и выход LED требуют сверки.'
},{
 kind:'fc',brand:'SpeedyBee',name:'F405 V4',mass:10.5,width:39.4,length:41.6,height:7.8,mount:30.5,hole:4,chip:'STM32F405',gyro:'ICM42688P',uart:6,uartIds:[1,2,3,6],bec:3,cellsMin:3,cellsMax:6,led:true,target:'SPEEDYBEEF405V4',
 url:'https://www.speedybee.com/speedybee-f405-v4-bls-55a-30x30-fc-esc-stack/',summary:'STM32F405 · 30,5 × 30,5 · 3–6S',color:'#222f47',note:'Данные относятся к контроллеру. В комплекте также есть отдельный ESC. UART4 и UART5 отведены под Bluetooth и телеметрию.'
},...verified]
const example='Model: Velox F7 SE\nMCU STM32F722   \nGyroscope ICM-42688-P (SPI)\nBEC 5V2A & 10V1.5A\nUARTs 6\nWeight: 9 g\nSize: 37.5*40*6.4 mm\nInstallation hole: 30.5*30.5/φ4mm\nInput voltage: 12-27V (3-6S)';
const labels={name:'Модель',brand:'Бренд',url:'Ссылка на источник',width:'Ширина, мм',length:'Длина, мм',height:'Высота, мм',mount:'Шаг, мм',motorMount:'Мотор, мм',mass:'Масса, г',hole:'Ø отв., мм',chip:'Процессор',gyro:'Гироскоп',cellsMin:'Мин. S',cellsMax:'Макс. S',bec:'5 В, А',uart:'UART, шт.',target:'Target Betaflight',led:'Выход LED',system:'Видеосистема',kv:'KV',shaft:'Вал, мм',amps:'Ток, А',diameter:'Ø винта, мм',blades:'Лопасти',pitch:'Шаг, ″',wheelbase:'База, мм',cap:'Ёмкость, мА·ч',bayW:'Отсек Ш, мм',bayL:'Отсек Д, мм',bayH:'Отсек В, мм',maxProp:'Винт до, мм',voltageMin:'Мин., В',voltageMax:'Макс., В',note:'Комментарий',uartIds:'Доступные UART',protocol:'Протокол',plug:'Разъём',rssi:'Диапазон',fov:'Угол, °',mw:'Мощность, мВт'};
const cols={fc:'mass width length height mount hole cellsMin cellsMax chip gyro uart bec led target uartIds',motor:'mass kv cellsMin cellsMax shaft mount width height amps voltageMax',frame:'mass wheelbase mount maxProp bayW bayL bayH hole width length height motorMount',esc:'mass width length height mount hole cellsMin cellsMax amps protocol plug',prop:'mass diameter pitch blades shaft',cam:'mass system width length height fov voltageMin voltageMax plug',vtx:'mass system width length height mount mw voltageMin voltageMax plug',rx:'mass width length height rssi protocol voltageMin voltageMax',bat:'mass cap cellsMax plug width length height'};
const textKeys='brand name chip gyro target protocol plug rssi note summary'.split(' ');
export const urlOK=u=>{try{const loc=new URL(u);return typeof u==='string'&&u.length<=1500&&['http:','https:'].includes(loc.protocol)&&!loc.password&&!loc.username&&u.trim().toLowerCase().startsWith(loc.protocol+'//')}catch{return false}};
export function sanitize(p){
 if(!p||!Object.hasOwn(titles,p.kind)||typeof p.kind!=='string')return null;
 const o={kind:p.kind};
 for(const k of textKeys)if(typeof p[k]==='string')o[k]=p[k].trim().slice(0,k==='note'?300:100);
 if(!o.brand||!o.name)return null;
 if(urlOK(p.url))o.url=p.url;
 if(/^#[a-f0-9]{6}$/i.test(p.color||''))o.color=p.color;
 if(['HDZero','Analog'].includes(p.system))o.system=p.system;
 if(typeof p.led==='boolean')o.led=p.led;
 for(const k of Object.keys(labels)){
  if(typeof p[k]!=='number'||!Number.isFinite(p[k])||textKeys.includes(k)||['system','url','led','uartIds'].includes(k))continue;
  const max=({mass:5000,cap:50000,kv:250000,uart:12,blades:12,cellsMin:16,cellsMax:16,width:1000,height:1000,length:1000,hole:15,bec:50,mw:10000})[k]||1500;
  if(p[k]>0&&p[k]<=max&&(!['uart','blades','cellsMin','cellsMax'].includes(k)||Number.isInteger(p[k])))o[k]=p[k]
 }
 if(Array.isArray(p.uartIds)&&p.uartIds.length&&p.uartIds.length<=12&&p.uartIds.every(u=>Number.isInteger(u)&&u>0&&u<=12))o.uartIds=[...new Set(p.uartIds)];
 if(o.kind==='bat'&&o.cellsMax)o.cellsMin=o.cellsMax;
 if(p.mine===true)o.mine=true;
 if(typeof p.id==='string'&&/^[a-zA-Z0-9-]{1,60}$/.test(p.id))o.id=p.id;
 if(photoOK(p.photo))o.photo=p.photo;
 if(Array.isArray(p.parsed)&&p.parsed.length)o.parsed=[...new Set(p.parsed.filter(k=>typeof k==='string'&&Object.hasOwn(labels,k)&&o[k]!=null))];
 return o;
}
const img=(p,compact=true)=>p.kind==='fc'?board(p,compact):miniature(p.kind,p.color||({prop:'#03a5a6',cam:'#404554',rx:'#367257',esc:'#2d3447',bat:'#ff6e19',motor:'#765ed9'})[p.kind]||'#e24722',0);
const src=p=>p.url&&urlOK(p.url)?'<a href="'+e(p.url)+'" target="_blank" rel="noopener noreferrer">'+i('link',15)+e(new URL(p.url).hostname.replace(/^www\./,''))+'</a>':'<small>Источник не указан</small>';
const opts=(dict,k)=>Object.entries(dict).map(([v,f])=>'<option value="'+e(v)+'" '+(k===v?'selected':'')+'>'+e(f)+'</option>').join('');
const stat=(flag,txt)=>'<div class="flag '+flag+'">'+i(flag==='green'?'ok':flag==='red'?'alert':'info',16)+'<span>'+e(txt)+'</span></div>';
export function photoOK(s){
 return typeof s==='string'&&s.length>36&&s.length<=50000&&/^data:image\/(?:jpeg;base64,\/9j\/|webp;base64,UklGR)[a-zA-Z0-9+/]+={0,2}$/.test(s);
}
async function resizePart(file){
 if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Выберите PNG, JPEG или WebP до 12 МБ.');
 const url=URL.createObjectURL(file),preview=new Image();
 try{
  preview.src=url;
  try{await preview.decode()}catch{throw Error('Этот файл не удалось открыть. Выберите другое фото.')}
  const w=preview.naturalWidth,h=preview.naturalHeight;
  if(!w||!h||w*h>36000000)throw Error('Максимальный размер — 36 Мп.');
  const c=document.createElement('canvas'),ctx=c.getContext('2d');
  for(const size of [600,480,360,240,160]){
   const scale=Math.min(1,size/Math.max(w,h));
   c.width=Math.max(1,Math.round(w*scale)); c.height=Math.max(1,Math.round(h*scale));
   ctx.imageSmoothingQuality='high';ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(preview,0,0,c.width,c.height);
   for(const format of ['webp','jpeg']){
    const s=c.toDataURL('image/'+format,.82);if(photoOK(s))return s;
   }
  }
  throw Error('Фото слишком большое. Попробуйте уменьшить изображение.');
 }finally{URL.revokeObjectURL(url)}
}
const photo=(s,name)=>'<img src="'+s+'" draggable="false" alt="'+e('Фото · '+name)+'" style="display:block;width:100%;height:100%;min-height:0;object-fit:contain;max-width:100%">';
export const partImage=(p,compact=true)=>photoOK(p.photo)?photo(p.photo,p.name):img(p,compact);
const fields=p=>(cols[p.kind]||'').split(' ');
const fieldName=(kind,k)=>k==='cellsMax'&&kind==='bat'?'Ячеек S':labels[k];
const fmt=v=>v==null?'—':typeof v==='boolean'?(v?'Есть':'Нет'):Array.isArray(v)?v.join(', '):typeof v==='number'?v.toLocaleString('ru-RU',{maximumFractionDigits:4}):v;
const signed=v=>v==null?'нет данных':(v>0?'+':'')+fmt(Math.round(v*100)/100)+' г';
const unique=a=>[...new Set(a.filter(Boolean))];
function check(b,p,m){
 const x=fit(b,p,m),t=trial(b,p);
 const bad=unique([...x.bad,...t.bad]),unknown=unique([...x.unknown,...t.unknown]);
 return {bad,unknown,good:x.good,t};
}
const clarification=t=>stat('amber',/уточн|сверк|провер/i.test(t)?t:'Уточнить · '+t);
const status=x=>x.bad.length?stat('red',x.bad[0]):x.unknown.length?clarification(x.unknown[0]):stat('green','Явных конфликтов нет');
const key='quadro.parts.local.v2',savedFav='quadro.parts.favourites.v3';
const uid=()=>globalThis.crypto?.randomUUID?.()||'me-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const ref=p=>p.mine?'mine/'+p.id:'stock/'+p.kind+'/'+p.brand+'/'+p.name;
const readList=k=>{try{const arr=JSON.parse(localStorage.getItem(k)||'[]');if(Array.isArray(arr))return arr}catch{}return []};
const mine=readList(key).map(sanitize).filter(Boolean).map((p,j)=>({...p,mine:true,id:p.id||'legacy-'+j}));
const fav=new Set(readList(savedFav).filter(s=>typeof s==='string'));
const heart=on=>'<svg width="17" height="17" viewBox="0 0 24 24" fill="'+(on?'currentColor':'none')+'" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 14.8 9 21 9.7 16.4 14.3 17.6 21 12 17.5 6.4 21 7.6 14.3 3 9.7 9.2 9Z"/></svg>';
const star=(p,id)=>'<button type="button" class="qc-star" data-star="'+id+'" aria-pressed="'+fav.has(ref(p))+'" title="Избранное" aria-label="Избранное · '+e(p.name)+'">'+heart(fav.has(ref(p)))+'</button>';
const mark=k=>'<span class="qc-dot" title="'+(k?'Из текста производителя':'Введено вручную')+'" aria-hidden="true"></span>';
export function cards({dialog,install,get,notify,fromFrame,onLibraryChange,inspect}){
 const D=desk.querySelector('#dialog'), $=s=>D.querySelector(s),all=s=>[...D.querySelectorAll(s)];
 let pair=[];
 function writeParts(next){
  try{localStorage.setItem(key,JSON.stringify(next))}
  catch{
   // Avoid replacing a saved entry when the browser runs out of space.
   let supported=false;
   try{localStorage.setItem('quadro.partstest','1');localStorage.removeItem('quadro.partstest');supported=true}catch{}
   if(supported||mine.length&&readList(key).length)return false;
   notify('Хранилище недоступно. Изменения останутся до закрытия страницы.');
  }
  mine.splice(0,mine.length,...next);
  onLibraryChange?.();
  return true;
 }
 function favorite(p){
  const k=ref(p);if(fav.has(k))fav.delete(k);else fav.add(k);
  try{localStorage.setItem(savedFav,JSON.stringify([...fav]))}catch{notify('Избранное доступно до закрытия страницы')}
 }
 function catalog(kind='',own=false,restore=null){
  const b=get(),m=models[b.id],items=[...mine,...realParts];
  let tab=restore?.tab??(own?1:0);
  const preset=restore||{};
  dialog('Каталог деталей','<div class="searchbar"><input id="search" value="'+e(preset.query)+'" placeholder="Поиск по названию или характеристикам" aria-label="Поиск деталей"><select id="category" aria-label="Категория">'+opts({'':'Все категории',...titles},preset.kind??kind)+'</select>'+
    '<select id="brand" aria-label="Производитель">'+opts({'':'Все производители',...Object.fromEntries([...new Set(items.map(p=>p.brand))].sort().map(v=>[v,v]))},preset.brand||'')+'</select>'+
    '<button id="new" class="outline">'+i('plus',18)+'Своя деталь</button></div>'+
    '<div class="between tabshelf"><div class="switch" id="shelf"><button>Весь каталог · '+items.length+'</button><button>Мои · '+mine.length+'</button><button></button></div><label class="inline"><input id="match" type="checkbox" '+(preset.match?'checked':'')+'>Скрыть явные конфликты</label></div>'+
    '<div id="gridparts"></div><div class="between catalogEnd"><small id="found"></small><div class="qc-basket"></div></div>',true);
  D.classList.add('proWide','qCatalogue');
  const results=$('#gridparts'),checked=items.map((p,id)=>({p,id,x:check(b,p,m)}));
  const context=()=>({query:$('#search').value,match:$('#match').checked,kind:$('#category').value,brand:$('#brand').value,tab,y:results.scrollTop,outer:D.scrollTop});
  function back(){
   const state=context();
   return ()=>catalog(state.kind,false,state);
  }
  function basket(){
   all('[data-pair]').forEach(btn=>{
    const p=items[btn.dataset.pair],on=pair.includes(p);
    btn.setAttribute('aria-pressed',String(on));
    btn.disabled=!on&&(pair.length>=2||pair.length===1&&p.kind!==pair[0].kind);
    btn.title=btn.disabled?'Сравнивайте две детали одной категории':on?'Убрать из сравнения':'Добавить в сравнение';
    btn.closest('.qc-wrap').classList.toggle('picked',on)
   });
   $('.qc-basket').innerHTML=pair.length?pair.map((p,j)=>'<button type="button" class="qc-chip" data-unpair="'+j+'" title="Убрать из сравнения"><span>'+e(p.name)+'</span>'+i('x',15)+'</button>').join('')+'<button id="compareParts" '+(pair.length<2?'disabled':'')+'>'+i('cmp',16)+'Сравнить · '+pair.length+'/2</button>':'<small>'+m.name+' · '+m.cells+'S &nbsp; / &nbsp; Выберите две детали одного типа для сравнения</small>';
   all('[data-unpair]').forEach(btn=>btn.onclick=()=>{pair.splice(+btn.dataset.unpair,1);basket()});
   if($('#compareParts'))$('#compareParts').onclick=()=>compareParts(pair.slice(),back());
  }
  function tabs(){
   all('#shelf button').forEach((el,j)=>{
    el.setAttribute('aria-pressed',j===tab?'true':'false');
    if(j===2)el.textContent='Избранное · '+items.filter(p=>fav.has(ref(p))).length;
   });
  }
  function paint(y=0){
   const filters=context(),q=filters.query.toLowerCase().trim().split(/\s+/);
   const scoped=checked.filter(({p})=>!tab||(tab===1?p.mine:fav.has(ref(p))));
   const filtered=scoped.filter(({p,x})=>(!filters.match||!x.bad.length)&&(!filters.kind||p.kind===filters.kind)&&(!filters.brand||p.brand===filters.brand)&&q.every(s=>[p.brand,p.name,p.summary,p.chip,p.gyro,p.target,titles[p.kind],...fields(p).map(k=>p[k])].join(' ').toLowerCase().includes(s)));
   results.innerHTML=filtered.map(({p,id,x})=>'<article class="qc-wrap">'+
    '<button type="button" class="prod" data-card="'+id+'"><span class="prodPic">'+partImage(p)+'</span><span class="prodText"><small>'+e(p.brand)+' · '+(p.mass?fmt(p.mass)+' г':'Масса ?')+(p.mine?' · Моя':'')+'</small><b>'+e(p.name)+'</b><small>'+e(p.summary||titles[p.kind])+'</small></span>'+status(x)+'</button>'+
    '<div class="qc-tools">'+star(p,id)+'<button type="button" class="qc-pair" data-pair="'+id+'" aria-label="Сравнить · '+e(p.name)+'">'+i('cmp',16)+'</button></div></article>').join('')||
    '<p class="missing">'+(tab===1&&!mine.length?'Здесь будут ваши детали. Начните со спецификации производителя.':tab===2&&!scoped.length?'Помечайте детали звёздочкой, чтобы быстро к ним вернуться.':'Совпадений нет. Измените фильтр или добавьте свою деталь.')+'</p>';
   $('#found').textContent=filtered.length+' из '+scoped.length;
   tabs();basket();
   results.scrollTop=y;
   all('[data-card]').forEach(btn=>btn.onclick=()=>passport(items[btn.dataset.card],back()));
   all('[data-star]').forEach(btn=>btn.onclick=()=>{
    const p=items[btn.dataset.star];favorite(p);if(tab===2)return paint(results.scrollTop);
    btn.innerHTML=heart(fav.has(ref(p)));btn.setAttribute('aria-pressed',String(fav.has(ref(p))));tabs();
   });
   all('[data-pair]').forEach(btn=>btn.onclick=()=>{
    const p=items[btn.dataset.pair];
    if(pair.includes(p))pair=pair.filter(x=>x!==p);
    else if(!pair.length||pair.length===1&&pair[0].kind===p.kind)pair.push(p);
    basket();
   });
  }
  $('#new').onclick=()=>create($('#category').value||'fc',{},null,back());
  all('#shelf button').forEach((el,j)=>el.onclick=()=>{tab=j;paint()});
  all('.searchbar input,.searchbar select,#match').forEach(el=>el.oninput=()=>paint());
  paint(preset.y||0);D.scrollTop=preset.outer||0;
 }
 function compareParts(list,back){
  const b=get(),m=models[b.id],kind=list[0].kind;
  const reports=list.map(p=>check(b,p,m));
  const cols=unique(list.flatMap(p=>fields(p).filter(k=>p[k]!=null)));
  const head=list.map((p,j)=>'<button data-cdetail="'+j+'"><span>'+partImage(p)+'</span><b><small>'+e(p.brand)+'</small>'+e(p.name)+'</b></button>').join('');
  const row=(name,a,b,diff=false)=>'<div class="qc-crow '+(diff?'diff':'')+'"><small>'+e(name)+'</small><div>'+a+'</div><div>'+b+'</div></div>';
  const allRows=cols.map(k=>{const [a,b]=list.map(p=>fmt(p[k]));const cmp=v=>['chip','gyro','plug'].includes(k)?String(v).replace(/[-_ ]/g,'').toUpperCase():v;return row(fieldName(kind,k),e(a),e(b),cmp(a)!==cmp(b))});
  const line=(name,fn)=>{const [a,b]=reports.map(fn);return row(name,a,b,a!==b)};
  dialog('Сравнение деталей','<div class="qc-ctop"><b>'+titles[kind]+' · '+m.name+'</b><label><input id="onlyDiff" type="checkbox"> Только различия</label></div>'+
   '<div class="qc-crow qc-heading"><small>Параметр</small>'+head+'</div>'+
   '<div id="qc-table">'+line('Изменение массы',x=>x.t.delta==null?'—':'≈ '+signed(x.t.delta))+line('После установки',x=>status(x))+allRows.join('')+
   row('Источник',src(list[0]),src(list[1]),list[0].url!==list[1].url)+'<p class="qc-nodiff">Различий в известных параметрах нет.</p></div>'+
   '<div class="qc-crow qc-cactions"><button id="pairBack">'+i('back',16)+'В каталог</button>'+list.map((p,j)=>'<button data-cinstall="'+j+'" class="outline">'+(reports[j].bad.length?'В черновик':'Установить')+'</button>').join('')+'</div>'+
   '<small>Прочерк — нет данных. Изменение массы оценено для всей сборки.</small>',true);
  D.classList.add('proWide','qComparison');
  $('#onlyDiff').onchange=ev=>$('#qc-table').classList.toggle('only',ev.target.checked);
  $('#pairBack').onclick=back;
  all('[data-cinstall]').forEach(btn=>btn.onclick=()=>install(list[btn.dataset.cinstall]));
  all('[data-cdetail]').forEach(btn=>btn.onclick=()=>passport(list[btn.dataset.cdetail],()=>compareParts(list,back),true));
 }
 function confirmChange(title,txt,go,fn){
  const pop=document.createElement('dialog');
  pop.className='qcConfirm';
  pop.innerHTML='<h2>'+e(title)+'</h2><p>'+e(txt)+'</p><div class="actions"><button type="button" autofocus>Отмена</button><button type="button" class="outline">'+e(go)+'</button></div>';
  surface.append(pop);
  pop.onclose=()=>pop.remove();
  pop.querySelector('button').onclick=()=>pop.close();pop.querySelector('.outline').onclick=()=>{pop.close();fn()};pop.showModal();
 }
 function passport(p,back,returnComparison=false){
  const b=get(),m=models[b.id],report=check(b,p,m),{t}=report;
  const local=mine.includes(p),installed=b.real[p.kind];
  const inUse=!!installed&&JSON.stringify(sanitize(installed))===JSON.stringify(sanitize(p));
  const vals=fields(p).filter(k=>p[k]!=null).map(k=>'<div><small>'+e(fieldName(p.kind,k))+(p.parsed?.includes(k)?mark(true):'')+'</small><b>'+e(fmt(p[k]))+'</b></div>').join('');
  const statements=[...report.bad.map(t=>stat('red',t)),...report.unknown.map(clarification),...report.good.map(t=>stat('green',t))];
  const prev=t.prev.o[p.kind]?.name||'Свободное место';
  const after=t.next.full&&t.next.mass>0&&!t.next.massPartial?'≈ '+fmt(Math.round(t.next.mass*100)/100)+' г':'—';
  dialog('Карточка детали','<div class="sheet"><div class="leftPic"><div class="drawing">'+partImage(p,false)+'</div><small id="qc-photo-note">'+(p.photo?'Фото пользователя':p.kind==='fc'?'Условная геометрия · не распиновка':'Схематичное изображение')+'</small>'+
   (p.photo?'<button id="altView" class="redlink">Показать эскиз</button>':'')+'<section class="checks"><b>Проверка · '+m.name+'</b><div class="qc-fit-list">'+statements.join('')+'</div></section></div>'+
   '<div><div class="qc-quick"><small class="eyebrow">'+e(p.brand)+' &nbsp; / &nbsp; '+titles[p.kind]+'</small>'+(!p.mine||local?star(p,0):'')+'</div><h3>'+e(p.name)+'</h3><p>'+e(p.summary)+'</p>'+
   '<div class="qc-change"><div><small>Сейчас</small><b>'+e(prev)+'</b></div><div><small>После установки</small><b>'+after+'</b></div><div><small>Разница массы</small><b>'+(t.delta==null?'—':'≈ '+signed(t.delta))+'</b></div></div>'+
   '<div class="values">'+vals+'</div><div class="source">'+src(p)+'<small>'+(p.mine?(p.parsed?.length?'Синяя метка · из текста. Остальное вручную':'Пользовательские данные'):'По данным производителя')+'</small></div>'+
   (p.note?'<p class="note">'+e(p.note)+'</p>':'')+'</div></div>'+
   '<div class="actions"><button id="catBack">'+i('back',17)+(returnComparison?'К сравнению':'В каталог')+'</button>'+
   (local?'<button id="deletePart" class="qc-del" aria-label="Удалить деталь" title="Удалить деталь">'+i('remove',17)+'</button><button id="editPart">Изменить</button>':'')+
   '<button id="adapt">'+(local?'Дублировать':'Изменить копию')+'</button>'+(p.kind==='frame'?'<button id="newBuild">Собрать с этой рамы</button>':'')+
   (inspect?'<button id="inspect" class="outline">'+i('scan',16)+(inUse?'Деталь в 3D':'Примерить в 3D')+'</button>':'')+
   '<button id="install" class="primary" '+(inUse?'disabled':'')+'>'+(inUse?'Установлено':report.bad.length?'В черновик':'Установить')+'</button></div>',true);
  D.classList.add('proWide','qSheet');
  $('#install').onclick=()=>install(p);
  if($('#inspect'))$('#inspect').onclick=()=>inspect(p,inUse,back);
  if($('#newBuild'))$('#newBuild').onclick=()=>fromFrame(p);
  if($('#altView'))$('#altView').onclick=()=>{
   const wasPhoto=!!$('.drawing img');$('.drawing').innerHTML=wasPhoto?img(p,false):partImage(p,false);
   $('#altView').textContent=wasPhoto?'Показать фото':'Показать эскиз';
   $('#qc-photo-note').textContent=wasPhoto?'Условная геометрия':'Фото пользователя';
  };
  if($('[data-star]'))$('[data-star]').onclick=ev=>{
   const btn=ev.currentTarget;favorite(p);btn.innerHTML=heart(fav.has(ref(p)));btn.setAttribute('aria-pressed',String(fav.has(ref(p))));
  };
  const again=()=>passport(p,back,returnComparison);
  $('#adapt').onclick=()=>create(p.kind,{...p,name:(p.name.slice(0,89)+' · Копия')},null,again);
  if(local){
   $('#editPart').onclick=()=>create(p.kind,p,p,again);
   $('#deletePart').onclick=()=>confirmChange('Удалить деталь?',p.brand+' '+p.name+' исчезнет из каталога. Сохранённые сборки сохранят свою копию детали.','Удалить',()=>{
    if(!writeParts(mine.filter(q=>q!==p))){notify('Не удалось изменить каталог');return}
    pair=pair.filter(q=>q!==p);if(fav.has(ref(p)))favorite(p);
    if(back&&!returnComparison)back();else catalog('',true)
   });
  }
  $('#catBack').onclick=back||(()=>catalog(p.kind));
 }
 // Input values are held in a separate draft, preserving even unfinished decimals.
 let closeGuard;
 D.addEventListener('cancel',ev=>{if(D.classList.contains('qMaker')&&closeGuard){ev.preventDefault();closeGuard()}});
 D.addEventListener('click',ev=>{
  if(!D.classList.contains('qMaker')||!closeGuard)return;
  const r=D.getBoundingClientRect();
  if(ev.target.closest('[data-act=close]')||(ev.target===D&&(ev.clientX<r.left||ev.clientY<r.top||ev.clientX>r.right||ev.clientY>r.bottom))){
   ev.preventDefault();ev.stopImmediatePropagation();closeGuard();
  }
 },true);
 function create(kind='fc',preset={},editing=null,back=null){
  const b=get(),m=models[b.id];
  let dirty=false,imgSrc=preset.photo||'',showPhoto=!!imgSrc,processing=false;
  const data={...preset},parsed=new Set(preset.parsed||[]),byKind={};
  let text='',expanded=false,scroll=0;
  const cancel=()=>{
   const exit=()=>{closeGuard=null;if(back)back();else D.close()};
   if(dirty)confirmChange('Закрыть редактор?','Изменённые поля и загруженное фото не будут сохранены.','Закрыть без сохранения',exit);
   else exit();
  };
  closeGuard=cancel;
  function show(){
   const entry=k=>{
    let v=data[k]??'';
    const opt=k==='led'?{'':'Не указано','true':'Есть','false':'Нет'}:k==='system'?{'':'Не указано',HDZero:'HDZero',Analog:'Аналог'}:null;
    const control=opt?'<select name="'+k+'">'+opts(opt,String(v))+'</select>':'<input '+(k==='url'?'type="url" placeholder="https://…"':textKeys.includes(k)||k==='uartIds'?'type="text"':'type="text" inputmode="decimal"')+' name="'+k+'" maxlength="'+(k==='url'?1500:k==='note'?300:100)+'" '+(['brand','name'].includes(k)?'required':'')+' placeholder="'+(k==='uartIds'?'1, 2, 3':k==='mass'?'за 1 шт.':'—')+'" value="'+e(v)+'">';
    return '<label class="field-'+k+'"><span>'+fieldName(kind,k)+(['brand','name'].includes(k)?' *':'')+'</span>'+control+'</label>';
   };
   dialog(editing?'Изменить деталь':'Своя деталь','<form id="maker"><div class="createGrid"><div><div class="pairTitle"><b>01 &nbsp; Источник</b><button type="button" class="redlink" id="fillExample">Пример · Velox F7 SE</button></div>'+
    '<div class="origin"><label>Категория<select name="kind">'+opts(titles,kind)+'</select></label>'+entry('url')+'</div>'+
    '<div id="paste"><textarea maxlength="16000" aria-label="Текст характеристик" placeholder="Скопируйте таблицу характеристик с сайта (RU / EN) или заполните поля ниже вручную">'+e(text)+'</textarea><button type="button" id="parse">'+i('list',16)+'Распознать</button></div>'+
    '<small id="parseHint" role="status">Ссылка хранит источник. Распознаётся только вставленный текст.</small>'+
    '<div class="pairTitle"><b>02 &nbsp; Проверьте параметры</b><small>'+mark(true)+' Из текста</small></div>'+
    '<div class="makerFields">'+['brand','name',...fields({kind})].map(entry).join('')+'</div>'+
    '<details '+(expanded?'open':'')+'><summary>Примечание и цвет модели</summary>'+entry('note')+'<input type="color" aria-label="Цвет детали" name="color" value="'+e(data.color||'#263145')+'"></details></div>'+
    '<div class="draft"><div class="qc-quick"><small class="eyebrow">Предпросмотр &nbsp; / &nbsp; '+m.name+'</small><button type="button" id="addPhoto" class="redlink">'+i('cam',16)+'Фото</button><input id="partPhoto" style="display:none" type="file" accept="image/png,image/jpeg,image/webp"></div>'+
    '<h3 id="draftTitle"></h3><div class="drawing" id="draftDrawing"></div><small id="imageTip"></small><section class="checks" id="draftInfo"></section></div></div>'+
    '<div class="actions makerEnd"><small id="err" role="status"></small><button type="submit" id="savePart">'+(editing?'Сохранить':'В каталог')+'</button><button type="submit" class="primary" id="saveFit">Сохранить и примерить</button></div></form>',true);
   D.classList.add('proWide','qMaker');
   const form=$('#maker'),f=form.elements;
   const fieldKeys=['name','brand','url','color','note',...fields({kind})];
   function refresh(){
    for(const k of fieldKeys)data[k]=f.namedItem(k).value;
    text=$('#paste textarea').value;expanded=$('#maker details').open;scroll=D.scrollTop;
    byKind[kind]={...data,parsed:[...parsed]};
   }
   function collect(){
    const o={kind,mine:true};let warn='';
    for(const k of fieldKeys){
     let v=f.namedItem(k).value.trim();
     if(!v)continue;
     if(k==='uartIds')o[k]=v.split(/[\s,;/]+/).map(x=>Number(x));
     else if(k==='led')o[k]=v==='true';
     else if(textKeys.includes(k)||['url','color','system'].includes(k))o[k]=v;
     else o[k]=Number(v.replace(',','.'));
    }
    const safe=sanitize({...o,brand:o.brand||'—',name:o.name||'—'});
    for(const k of Object.keys(o))if(safe[k]==null)warn='Проверьте поле «'+(labels[k]||k)+'»';
    if(safe.cellsMin>safe.cellsMax||safe.voltageMin>safe.voltageMax)warn='Минимум больше максимума';
    if(safe.uartIds&&(new Set(safe.uartIds).size!==o.uartIds.length||safe.uartIds.length>safe.uart))warn='Проверьте список UART';
    if((kind==='fc'||kind==='esc')&&safe.mount&&safe.width&&safe.length&&safe.mount+(safe.hole||0)>Math.min(safe.width,safe.length))warn='Отверстие выходит за границу платы';
    return [safe,warn];
   }
   function preview(){
    const [p,warn]=collect(),x=check(b,p,m);
    $('#draftTitle').textContent=p.name==='—'?titles[kind]:(p.brand==='—'?'':p.brand+' ')+p.name;
    $('#draftDrawing').innerHTML=showPhoto&&imgSrc?photo(imgSrc,p.name):img(p,false);
    $('#imageTip').innerHTML=imgSrc?'<button type="button" id="photoSwitch" class="redlink">'+(showPhoto?'Показать эскиз':'Показать фото')+'</button><button type="button" id="removePhoto" class="redlink">Снять фото</button>':kind==='fc'?'Эскиз по размерам · не распиновка':'Условное изображение детали';
    if(imgSrc){
     $('#photoSwitch').onclick=()=>{showPhoto=!showPhoto;preview()};
     $('#removePhoto').onclick=()=>{imgSrc='';showPhoto=false;dirty=true;preview()};
    }
    $('#draftInfo').innerHTML='<b>В сборке · '+(x.t.delta!=null?'≈ '+signed(x.t.delta):'масса неизвестна')+'</b><div class="qc-fit-list">'+[...x.bad.map(t=>stat('red',t)),...x.good.map(t=>stat('green',t)),...x.unknown.map(clarification)].join('')+'</div>';
    $('#err').textContent=warn||(editing?'Сборки сохранят прежнюю версию детали':'Новые записи сохраняются в этом браузере');
    $('#err').classList.toggle('red',!!warn);
    $('#saveFit').textContent=x.bad.length?'Сохранить в черновик':'Сохранить и примерить';
    for(const k of fieldKeys){
     const label=$('.field-'+k);
     if(!label)continue;
     label.classList.toggle('qc-recognized',parsed.has(k));
     label.title=parsed.has(k)?'Распознано из текста. Сверьте с источником.':'Можно ввести вручную';
    }
   }
   f.kind.onchange=()=>{
    refresh();dirty=true;
    const dest=f.kind.value,old=byKind[dest];
    if(old)for(const k of fields({kind:dest})){
     data[k]=old[k]??'';
     if(old.parsed.includes(k))parsed.add(k);else parsed.delete(k);
    }
    kind=dest;show();
   };
   form.oninput=ev=>{
    if(ev.target===f.kind||ev.target.id==='partPhoto')return;
    dirty=true;
    if(ev.target.tagName==='TEXTAREA')return;
    parsed.delete(ev.target.name);preview();
   };
   $('#parse').onclick=()=>{
    const result=parseSpec($('#paste textarea').value,kind);
    let count=0,same=0;
    for(const [k,v] of Object.entries(result)){
     if(!fieldKeys.includes(k)||!f.namedItem(k))continue;
     if(f.namedItem(k).value.trim()){same++;continue}
     f.namedItem(k).value=v;
     if(f.namedItem(k).value){parsed.add(k);count++}
    }
    $('#parseHint').textContent=(count?'Заполнено полей — '+count+'. Сверьте значения с источником.':'Новых значений нет.')+(same?' Сохранены заполненные поля — '+same+'.':'');
    if(count)dirty=true;preview();
   };
   $('#fillExample').onclick=()=>{
    const fill=()=>{
     const p=realParts[0];create('fc',{brand:p.brand,url:p.url,note:p.note},null,back);
     $('#paste textarea').value=example+'\nFirmware target: '+p.target;$('#parse').click();
    };
    if(dirty||editing||preset.name)return confirmChange('Открыть пример?','Заполненные поля будут заменены примером. Ранее сохранённые детали останутся в каталоге.','Открыть пример',fill);
    fill();
   };
   const showWarn=txt=>{$('#err').textContent=txt;$('#err').className='red'};
   const upload=async file=>{
    if(!file||processing)return;
    const picker=$('#partPhoto'),btn=$('#addPhoto');
    processing=true;
    btn.disabled=f.kind.disabled=$('#saveFit').disabled=$('#savePart').disabled=$('#fillExample').disabled=true;
    $('#err').textContent='Подготовка фото…';
    try{
     const s=await resizePart(file);
     if(!form.isConnected)return;
     imgSrc=s;showPhoto=true;dirty=true;preview();
    }catch(err){if(form.isConnected)showWarn(err.message)}
    finally{
     processing=false;
     if(form.isConnected){btn.disabled=f.kind.disabled=$('#saveFit').disabled=$('#savePart').disabled=$('#fillExample').disabled=false;picker.value=''}
    }
   };
   $('#addPhoto').onclick=()=>$('#partPhoto').click();
   $('#addPhoto').title='Загрузите PNG, WebP или JPG до 12 МБ. Можно перетащить файл на эскиз.';
   $('#partPhoto').onchange=ev=>upload(ev.target.files[0]);
   const pic=$('#draftDrawing');
   pic.ondragover=ev=>{ev.preventDefault();pic.classList.add('qc-drop')};
   pic.ondragleave=()=>pic.classList.remove('qc-drop');
   pic.ondrop=ev=>{ev.preventDefault();pic.classList.remove('qc-drop');upload(ev.dataTransfer.files[0])};
   form.onpaste=ev=>{const file=ev.clipboardData?.files?.[0];if(file){ev.preventDefault();upload(file)}};
   form.onsubmit=evt=>{
    evt.preventDefault();if(processing)return;
    const [p,warn]=collect();
    if(warn||p.name==='—'||p.brand==='—')return showWarn(warn||'Укажите бренд и модель');
    p.id=editing?.id||uid();
    if(imgSrc)p.photo=imgSrc;
    p.parsed=[...parsed].filter(k=>p[k]!=null);
    p.summary=[p.chip||p.system||(p.kv?p.kv+' KV':p.cap?p.cap+' мА·ч':titles[kind]),p.mount?num(p.mount)+' мм':'',p.cellsMax?(p.cellsMin&&p.cellsMin!==p.cellsMax?p.cellsMin+'–':'')+p.cellsMax+'S':''].filter(Boolean).join(' · ');
    const saveAndFit=evt.submitter?.id==='saveFit';
    const finish=()=>{
     const next=editing?mine.map(item=>item===editing?p:item):[p,...mine];
     if(!writeParts(next))return showWarn('В браузере нет места. Снимите фото или освободите место.');
     if(editing)pair=pair.filter(item=>item!==editing);
     closeGuard=null;
     if(saveAndFit)install(p);else catalog(kind,true);
    };
    if(editing&&editing.kind!==kind)return confirmChange('Заменить категорию?','Поля, которых нет в новой категории, будут удалены из карточки. Готовые сборки не изменятся.','Сохранить',finish);
    finish();
   };
   preview();D.scrollTop=scroll;
  }
  show();
 }
 return {catalog,passport,create,mine};
}

