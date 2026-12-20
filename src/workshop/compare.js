import { desk } from './dom.js';
import {stats,models,init,keys,mode,osd} from './data.js';
import {ledFx} from './engineering.js';
import {icon} from './icons.js';
import {billRows,quote,display,cash,massLabel,wireLedger} from './bill.js';

const esc=s=>String(s??'').replace(/[<>"'&]/g,a=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;','&':'&amp;'})[a]);
const digits=(v,unit='')=>Number.isFinite(v)?display(v)+unit:'—';
const signed=(a,b,unit,precision=3)=>{
 if(!Number.isFinite(a)||!Number.isFinite(b))return '';
 const v=Number((b-a).toFixed(precision));return v?(v>0?'+':'−')+display(Math.abs(v))+unit:'';
};
const identical=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const label=b=>b.name||models[b.id].name;
const swatch=c=>/^#[0-9a-f]{6}$/i.test(c||'')?'<i class="qc-paint" style="background:'+c+'"></i>':'';
const fields={revision:'версия',chip:'чип',gyro:'гироскоп',width:'Ш, мм',length:'Д, мм',height:'В, мм',mount:'шаг, мм',hole:'крепёж, мм',cellsMin:'мин. S',cellsMax:'макс. S',bec:'5 В, А',uart:'UART',uartIds:'порты',led:'LED',target:'профиль',system:'видео',kv:'KV',shaft:'вал, мм',amps:'ток, А',diameter:'Ø, мм',blades:'лопасти',pitch:'шаг, ″',wheelbase:'база, мм',cap:'мА·ч',bayW:'отсек Ш',bayL:'отсек Д',bayH:'отсек В',maxProp:'винт, мм',voltageMin:'мин. В',voltageMax:'макс. В',protocol:'протокол',plug:'разъём',rssi:'диапазон',fov:'угол, °',mw:'мВт',color:'цвет',motorMount:'шаг мотора',summary:'описание'};
function printable(x){
 if(x==null)return '—';
 if(Array.isArray(x))return x.join(', ');
 if(typeof x==='boolean')return x?'есть':'нет';
 if(typeof x==='number')return display(x);
 return String(x);
}
function rowText(r,f=[]){
 if(!r)return {title:'Нет',sub:''};
 if(r.balance)return {title:digits(r.mass,' г'),sub:'Из игрового профиля'};
 const p=r.p,details=[];
 if(f.length)details.push(f.map(k=>fields[k]+' '+printable(p?.[k])).join(' · '));
 else if(p?.summary)details.push(p.summary);
 else if(r.item?.detail&&!r.item.real)details.push(r.item.detail.replace(/ · [\d.,]+ г$/, ''));
 const values=[];
 if(r.mass!=null)values.push((r.est?'≈ ':'')+digits(r.mass,' г'));
 else if(r.k!=='bat'||r.p)values.push('Масса неизвестна');
 if(r.cents!=null)values.push(cash(r.cents*r.qty)+' ₽');
 if(values.length)details.push(values.join(' · '));
 return {title:(p?.brand?p.brand+' ':'')+r.name,sub:details.join(' · '),color:p?.color};
}
function snapshot(b){
 const s=stats(b),rows=billRows(b,s),wire=wireLedger(b,s.circuit);
 return {b,s,rows:new Map(rows.map(r=>[r.id,r])),cost:quote(rows),wires:new Map(wire.lines.map(w=>[w.key,w])),errors:wire.errors};
}
function wireText(w){
 if(!w)return {title:'Нет в схеме',sub:''};
 const info=[w.color,w.route];
 if(!w.issue||!w.normal)info.push(w.quality);
 if(w.target!==w.to)info.push('По схеме → '+w.dst+' '+w.to);
 if(w.target&&w.issue&&!w.issue.startsWith(w.quality))info.push(w.issue);
 return {title:w.connection,sub:info.filter(Boolean).join(' · '),color:w.color};
}
const partTitle=r=>r.k==='led'?'Модуль LED':r.stl?'Обвес STL':r.id.startsWith('trim-')?'Обвес TPU':r.k==='extras'?'Дополнение':r.balance?'Остаток профиля':r.title;
function printData(b,id){
 const p=id==='buildPrint'?b.buildPrint:b.prints?.[Number(id.slice(6))];
 if(!p)return '';
 const x=k=>digits(p[k]??0),pos=['x','y','z'].map(x).join(' / '),rot=['rx','ry','rz'].map(x).join(' / ');
 return 'Масштаб '+display((p.scale??1)*100)+'% · XYZ '+pos+' мм · углы '+rot+'°'+(p.mirror?' · зеркало X':'');
}
function diff(left,right){
 const rows=[];
 const add=(id,k,title,x,y,delta='',force=false,group='Состав')=>{
  const normalize=t=>typeof t==='string'?{title:t,sub:''}:t;
  const a=normalize(x),b=normalize(y);
  rows.push({id,k,title,a,b,delta,changed:!!(force||!identical(a,b)),group});
 };
 const assembly=[...new Set([...keys,...left.rows.keys(),...right.rows.keys()])];
 for(const id of assembly){
  const a=left.rows.get(id),b=right.rows.get(id),r=b||a;
  if(!r)continue;
  const same=a?.name===b?.name&&a?.brand===b?.brand;
  const fieldsChanged=same&&a?.p&&b?.p?Object.keys(fields).filter(k=>!identical(a.p[k],b.p[k])):[];
  const x=rowText(a,fieldsChanged),y=rowText(b,fieldsChanged);
  if(id==='bat'&&a?.item&&b?.item&&same&&a.item.cap!==b.item.cap){
   x.sub=digits(a.item.cap,' мА·ч')+' · '+x.sub;
   y.sub=digits(b.item.cap,' мА·ч')+' · '+y.sub;
  }
  let geom=false;
  if(r.stl){
   const file=build=>id==='buildPrint'?build.buildPrint:build.prints?.[Number(id.slice(6))];
   const p=file(left.b),q=file(right.b);
   geom=!!p&&!!q&&p.vertices!==q.vertices;
   for(const [t,h,g] of [[x,left.b,p],[y,right.b,q]])if(g){
    t.sub+=' · '+printData(h,id);t.color=g.color;if(geom)t.sub+=' · '+(t===x?'Исходный STL':'Другой STL');
   }
  }
  const priceOnly=!!a&&!!b&&a.cents!==b.cents&&identical(rowText({...a,cents:null},fieldsChanged),rowText({...b,cents:null},fieldsChanged));
  const delta=r.balance&&(!a||!b)?'Учёт массы':!a?'Добавлено':!b?'Снято':signed(a.mass,b.mass,' г')||
    (a.cents!=null&&b.cents!=null?signed(a.cents*a.qty/100,b.cents*b.qty/100,' ₽',2):priceOnly?'Цена':'');
  add(id,r.k||'bat',partTitle(r)+(r.qty>1?' ×'+r.qty:''),x,y,delta,geom,priceOnly?'Смета':keys.includes(id)||r.balance?'Состав':'Оснащение');
 }
 function option(key,k,title,fn){
  const x=fn(left),y=fn(right);
  if(x!=null||y!=null)add(key,k,title,x??'—',y??'—','',false,'Настройки');
 }
 option('video','vtx','Видео и OSD',({s})=>!s.o.cam||!s.o.vtx?'Нет пары':s.mismatch?'Несовместимо':s.videoUnknown?'Нет данных':mode(s.o.vtx.hd)+' · '+osd(s.o.vtx.hd));
 option('deck','layout','Зазор между платами',({b,s})=>s.o.fc&&s.o.esc?digits(b.stackGap,' мм'):null);
 option('shift','layout','Положение АКБ',({b,s})=>s.o.bat?digits(b.layout?.batteryZ??0,' мм'):null);
 option('tilt','layout','Наклон камеры',({b,s})=>s.o.cam?digits(b.layout?.tilt??0,'°'):null);
 option('yaw','layout','Поворот платы',({b,s})=>s.o.fc?digits(b.layout?.fcYaw??0,'°'):null);
 option('uart','ports','Назначение UART',({b,s})=>s.o.fc?s.checks.route.active.map(k=>({vtx:'Видео',rx:'RX',gps:'GPS'})[k]+' → '+(b.ports[k]||'—')).join(' · ')||'Нет устройств':null);
 option('trim','trim','Цвет обвесов',({b,rows})=>[...rows.keys()].some(k=>k.startsWith('trim-'))?{title:b.trim.color.toUpperCase(),color:b.trim.color}:null);
 option('ledfx','led','Свет',({b})=>b.led.type!=='none'?{title:ledFx[b.led.effect]+' · '+display(100*b.led.brightness)+'%',sub:b.led.color.toUpperCase(),color:b.led.color}:null);
 option('clearance','layout','Запас по высоте',({s})=>digits(s.checks.clearance,' мм'));
 option('power','ports','Нагрузка 5 В',({s})=>{
  const {amps,bec}=s.checks.route;
  return !s.o.fc?null:{title:'≈ '+digits(amps,' А'),sub:bec!=null?'Лимит '+digits(bec,' А'):'Лимит неизвестен'};
 });
 const ready=s=>s.estimateOK&&s.ok;
 const approx=(s,x)=>ready(s)?(s.mod?'≈ ':'')+display(+x.toFixed(1)):'—';
 option('force','motor','Тяга / вес',({s})=>ready(s)?approx(s,s.ratio)+' ∶ 1':{title:'—',sub:'Нет оценки'});
 option('flight','bat','Гонка / спокойно',({s})=>ready(s)?approx(s,s.t[0])+' / '+display(+s.t[1].toFixed(1))+' мин':{title:'—',sub:'Нет оценки'});
 for(const key of new Set([...left.wires.keys(),...right.wires.keys()])){
  const a=left.wires.get(key),b=right.wires.get(key),w=b||a;
  const labels=[];
  if(a&&b){
   if(a.connection!==b.connection)labels.push(!b.target?'Снят':!a.target?'Подключён':'Контакт');
   if(a.to!==b.to)labels.push('Схема');
   if(a.color!==b.color)labels.push('Цвет');
   if(a.route!==b.route)labels.push('Маршрут');
   if(a.target&&b.target&&a.quality!==b.quality)labels.push('Пайка');
  }
  const change=!a?'Добавлен':!b?'Убран':labels.length===1?labels[0]:labels.length?'Правок · '+labels.length:a.issue!==b.issue?(b.issue?'Ошибка':'Исправлено'):'';
  add(key,'solder',w.group+' · '+w.from,wireText(a),wireText(b),change,false,'Проводка');
 }
 return rows.sort((a,b)=>Number(a.group==='Смета')-Number(b.group==='Смета'));
}
const css=`
#qc{font-size:14px;color:var(--ink);font-variant-numeric:tabular-nums;--c-muted:#56657a;--c-grid:minmax(0,1.02fr) minmax(0,1.55fr) minmax(0,1.55fr) minmax(78px,.51fr)}
#qc .qc-header{display:grid;grid-template-columns:1fr 30px 1fr;gap:14px;align-items:center;margin-bottom:15px}
#qc .qc-header>div{min-width:0;display:grid;gap:5px}
#qc .qc-header>svg{color:#8c99ad;justify-self:center}
#qc small,#qc label{margin:0;font-size:12px;color:var(--c-muted);font-weight:640;line-height:1.28}
#qc select{padding:9px 10px;display:block;font-size:15px;font-weight:790;height:41px;margin:0;max-width:100%;min-width:0;text-overflow:ellipsis}
#qc .qc-current{border-radius:8px;padding:8px 11px;background:#fff2f4;color:#be001b;min-height:41px;display:flex;align-items:center;gap:9px}
#qc .qc-current b{min-width:0;text-overflow:ellipsis;overflow:hidden;white-space:nowrap;font-size:15px}
#qc .qc-stats{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin:0 0 15px}
#qc .qc-metric{padding:11px 14px;background:#f4f6f9;border-radius:9px;min-width:0}
#qc .qc-metric small{display:flex;justify-content:space-between;align-items:center;gap:4px;flex-wrap:wrap}
#qc .qc-metric em{color:#b60a28;font-style:normal;font-weight:780}
#qc .qc-metric strong{display:block;font-size:clamp(16px,1.42vw,21px);line-height:1.15;font-weight:820;margin:3px 0;letter-spacing:-.03em;overflow-wrap:anywhere}
#qc .qc-note{font-size:12px;color:var(--c-muted);font-weight:560}
#qc .qc-controls,#qc .qc-filter{display:flex;align-items:center;justify-content:space-between;gap:8px}
#qc .qc-controls{margin-bottom:10px}
#qc .qc-filter{background:#edf0f5;padding:3px;gap:2px;border-radius:9px}
#qc .qc-filter button{min-height:29px;font-size:13px;border:0;background:transparent;color:var(--c-muted);padding:4px 11px;border-radius:6px;gap:6px}
#qc .qc-filter button[aria-pressed=true]{color:var(--ink);background:white;box-shadow:0 1px 5px #14233a23}
#qc .qc-filter b{color:var(--red)}
#qc .qc-scroll{border:1px solid var(--line);border-radius:10px;overflow:auto;max-height:clamp(163px,calc(92dvh - 397px),520px);scroll-padding-top:40px;overscroll-behavior:contain}
#qc .qc-head,#qc .qc-row{display:grid;grid-template-columns:var(--c-grid);gap:10px;align-items:center;padding:10px 13px;width:100%;min-height:0;line-height:1.28;border:0;border-bottom:1px solid #e6e9ef;border-radius:0;text-align:left;font-size:13px;letter-spacing:-.01em;overflow-wrap:anywhere}
#qc .qc-head{position:sticky;top:0;z-index:2;background:#f1f3f6;color:var(--c-muted);font-weight:730;font-size:12px}
#qc .qc-head span:last-child{text-align:right}
#qc .qc-row:last-child{border-bottom:0}
#qc .qc-row>span{display:block;min-width:0}
#qc .qc-row>span:first-child{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:660;color:#485569}
#qc .qc-row>span:first-child svg{color:#74849b}
#qc .qc-row>span:last-child{display:flex;justify-content:flex-end;align-items:center;text-align:right;font-size:12px;font-weight:720;gap:3px;color:var(--c-muted)}
#qc .qc-row small{display:block;font-size:11.5px;font-weight:540;margin-top:3px}
#qc .qc-row.qc-diff span:last-child{color:#ca0422}
#qc .qc-row.qc-diff{box-shadow:inset 3px 0 #f12b43}
#qc .qc-row:hover{background:#fff5f6}
#qc .qc-row:focus-visible{outline-offset:-3px}
#qc .qc-paint{width:11px;height:11px;border:1px solid #30476230;border-radius:50%;display:inline-block;margin-right:5px}
#qc .qc-empty{margin:18px auto;text-align:center;padding:15px;color:var(--c-muted)}
#qc .qc-empty svg{display:block;color:#107952;margin:auto auto 8px}
#qc .qc-bottom{display:flex;align-items:center;gap:12px;margin-top:14px;justify-content:flex-end}
#qc .qc-bottom button{font-size:14px;min-height:39px}
#qc .qc-bottom button.primary{min-height:41px;font-size:16px}
#qc .qc-bottom small{margin-right:auto;max-width:425px;font-weight:560}
@media(max-width:850px){
 #qc .qc-scroll{max-height:clamp(163px,calc(92dvh - 420px),520px)}
 #qc .qc-header{gap:7px;grid-template-columns:1fr 18px 1fr}
 #qc .qc-stats{gap:7px}
 #qc .qc-metric{padding:9px}
 #qc .qc-row{gap:8px;font-size:12px}
 #qc .qc-row>span:first-child svg{display:none}
 #qc .qc-bottom{flex-wrap:wrap;gap:7px}
 #qc .qc-bottom small{flex:1}
 #qc .qc-bottom button{padding-inline:10px;font-size:13px}
}
@media(max-width:610px){
 #qc .qc-filter{max-width:100%;flex-wrap:wrap}
 #qc .qc-filter button{font-size:11px;padding:4px 6px;gap:4px}
 #qc .qc-header{grid-template-columns:1fr 1fr;margin-bottom:10px}
 #qc .qc-header>svg{display:none}
 #qc select,#qc .qc-current b{font-size:13px}
 #qc .qc-current{padding:8px}
 #qc .qc-current svg{display:none}
 #qc .qc-stats{grid-template-columns:1fr 1fr;margin-bottom:10px}
 #qc .qc-stats>div:last-child{display:none}
 #qc .qc-controls small{display:none}
 #qc .qc-scroll{max-height:clamp(175px,calc(92dvh - 416px),445px)}
 #qc .qc-head{display:none}
 #qc .qc-row{grid-template-columns:1fr 1fr;align-items:start;padding:9px;gap:6px 12px}
 #qc .qc-row>span:first-child{grid-row:1;grid-column:1;font-size:11px}
 #qc .qc-row>span:last-child{grid-row:1;grid-column:2;font-size:11px}
 #qc .qc-row>span:nth-child(2){color:var(--c-muted)}
 #qc .qc-row small{font-size:11px}
 #qc .qc-bottom small{flex-basis:100%}
 #qc .qc-bottom{margin-top:10px}
 #qc .qc-bottom button{padding:7px;font-size:12px}
 #qc .qc-bottom button.primary{font-size:14px}
}
`;
export function compare(dialog,b,hangar,jump,reset){
 const base=init(b.id),reference=[base,...hangar.filter(h=>h!==b&&(!b.name||h.name!==b.name))];
 const current=snapshot(b),stock=snapshot(base);
 const clean=diff(stock,current).every(r=>!r.changed);
 let index=0,filter=clean?'all':'changed';
 function show(){
  const before=index?snapshot(reference[index]):stock,rows=diff(before,current);
  const changes=rows.filter(r=>r.changed),wires=rows.filter(r=>r.k==='solder').sort((a,b)=>Number(b.changed)-Number(a.changed));
  const list=filter==='all'?rows:filter==='wires'?wires:changes;
  const left=before.s,right=current.s;
  const unknown=left.massPartial||right.massPartial||!left.full||!right.full;
  const bandChange=!!left.residual!==!!right.residual;
  const massDelta=unknown||bandChange?'':signed(left.mass,right.mass,' г');
  const money=(x)=>x.cents==null?'—':cash(x.cents)+' ₽';
  const priceDelta=before.cost.missing||current.cost.missing||!left.full||!right.full?'':signed(before.cost.cents/100,current.cost.cents/100,' ₽',2);
  const metric=(t,v,n,d='')=>`<div class="qc-metric"><small>${esc(t)}<em>${esc(d)}</em></small><strong>${esc(v)}</strong><small>${esc(n)}</small></div>`;
  const text=({color,title,sub})=>`<span>${swatch(color)}${esc(title)}${sub?'<small>'+esc(sub)+'</small>':''}</span>`;
  const content=list.map(r=>`<button class="qc-row${r.changed?' qc-diff':''}" data-qjump="${r.k}" title="${r.k==='solder'?'Перейти к пайке':'Открыть узел в мастерской'}"><span>${icon(r.k==='extras'?'wrench':r.k==='layout'?'layers':r.k==='solder'?'ports':r.k,16)}${esc(r.title)}</span>${text(r.a)}${text(r.b)}<span>${esc(r.delta||(r.changed?'Изменено':'—'))}${icon('next',13)}</span></button>`).join('');
  const costInfo=x=>money(x)+(x.missing?' · '+x.known+'/'+x.count:'');
  const unknownNote=unknown?'Есть пробелы в составе или массе. ':bandChange?'У штатной АКБ нет отдельной массы. Прямое сравнение недоступно. ':''; 
  dialog('Сравнение сборок',`<style>${css}</style><div id="qc">
  <div class="qc-header"><div><label for="qc-source">С чем сравнить</label><select id="qc-source">${reference.map((r,j)=>'<option value="'+j+'" '+(index===j?'selected':'')+'>'+esc(label(r)+(j?'':' · Заводская'))+'</option>').join('')}</select></div>
  ${icon('next',18)}<div><small>Текущая сборка</small><div class="qc-current">${icon('frame',19)}<b title="${esc(label(b))}">${esc(label(b))}</b></div></div></div>
  <div class="qc-stats">
   ${metric(unknown?'Учтённая масса':'Полётная масса',massLabel(right),'База · '+massLabel(left),massDelta)}
   ${metric('Смета · '+current.cost.known+' из '+current.cost.count,money(current.cost),'База · '+costInfo(before.cost),priceDelta)}
   ${metric('Установлено узлов',right.num+' из 9','База · '+left.num+' из 9',right.mismatch||right.checks.bad.length?'Есть конфликт':right.checks.unknown.length?'Нужна проверка':'')}
  </div>
  <div class="qc-controls"><div class="qc-filter"><button id="qc-changed" aria-pressed="${filter==='changed'}">Отличия <b>${changes.length}</b></button><button id="qc-all" aria-pressed="${filter==='all'}">Все параметры</button><button id="qc-wires" aria-pressed="${filter==='wires'}" title="Все провода, отличия в начале">Проводка <b>${wires.filter(w=>w.changed).length}</b></button></div><small>${filter==='wires'?'Ошибок в проводке · '+before.errors+' → '+current.errors:'Выберите строку, чтобы перейти к узлу'}</small></div>
  <div class="qc-scroll">${list.length?'<div class="qc-head"><span>Узел</span><span>База сравнения</span><span>Текущая сборка</span><span>Разница</span></div>'+content:'<div class="qc-empty">'+icon('ok',30)+(filter==='wires'?'В обеих схемах нет соединений':'Параметры сборок совпадают')+'</div>'}</div>
  <div class="qc-bottom"><small>${unknownNote}≈ означает оценку симулятора. В смету входят строки с ценой.</small>
   <button id="qc-reset" ${clean?'disabled':''}>${icon('undo',16)}Вернуть заводскую</button>
   <button class="primary" data-act="close">К сборке</button>
  </div></div>`,true);
  const d=desk.querySelector('#dialog');d.classList.add('proWide');
  const get=id=>d.querySelector('#qc-'+id);
  get('source').onchange=e=>{index=Number(e.target.value);show();get('source').focus({preventScroll:true})};
  for(const key of ['changed','all','wires'])get(key).onclick=()=>{filter=key;show();get(key).focus({preventScroll:true})};
  d.querySelectorAll('[data-qjump]').forEach((row,i)=>{
   const key=list[i].id;
   row.onclick=()=>row.dataset.qjump==='solder'&&current.wires.has(key)?jump('solder',...key.split('.')):jump(row.dataset.qjump);
  });
  get('reset').onclick=()=>{
   dialog('Вернуть заводскую сборку?',`<p>Текущие детали, обвесы, проводку, настройки и смету заменит заводской профиль ${esc(models[b.id].name)}. Сохранённые в ангаре копии останутся без изменений.</p><div class="actions"><button id="qc-cancel">Отмена</button><button class="primary" id="qc-confirm">Вернуть заводскую</button></div>`);
   get('cancel').onclick=show;
   get('confirm').onclick=()=>{d.close();reset()};
  };
 }
 show();
}
