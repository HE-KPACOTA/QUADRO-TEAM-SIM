import { desktopApp } from '../desktop.js';
const modes={free:'Полёт',trial:'Тренировка',solo:'Личная гонка',team:'Командный зачёт'};
const outcomes={finish:'Финиш',land:'Посадка',crash:'Краш',abort:'Прерван'};
const mode=f=>!f.gateCount?'free':!f.eventId?'trial':f.teamId?'team':'solo';
const map=f=>f.map==='savok'?'Савок':f.map==='luzhniki'?'Лужники':f.map;
const date=t=>new Date(t).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
const num=(n,d=1)=>Number(n||0).toLocaleString('ru-RU',{maximumFractionDigits:d});
const dur=s=>s>=3600?Math.floor(s/3600)+' ч '+Math.floor(s%3600/60)+' мин':s>=60?Math.floor(s/60)+' мин '+Math.floor(s%60)+' с':num(s)+' с';
const km=m=>m>=1000?num(m/1000,2)+' км':num(m,0)+' м';
const stamp=t=>t?Math.floor(t/60000)+':'+String(Math.floor(t/1000)%60).padStart(2,'0')+'.'+String(t%1000).padStart(3,'0'):'—';
const pct=(n,total)=>total?num(n*100/total)+' %':'—';
const version=f=>f.synced?'v'+f.version:'Устройство '+(f.localVer||'');
const scope=f=>f.courseHash||f.map+' / '+f.courseId;
const byId=rows=>[...new Map(rows.map(r=>[r.droneId,r])).values()];
const flightUrl=model=>new URL(`./media/${model}.webp`,import.meta.url).href;
const initial=()=>({days:'',mode:'',map:'',outcome:'',version:'',offset:0});
let filters=initial(),key='';
export function reset(){filters=initial();key='';}
const filtered=(ui,rows,revision=true)=>rows.filter(f=>
  (!filters.days||f.at>=(ui.state.serverTime||Date.now())-Number(filters.days)*86400000)&&
  (!filters.map||filters.map===map(f))&&(!filters.mode||filters.mode===mode(f))&&
  (!filters.outcome||filters.outcome===f.outcome)&&(!revision||!filters.version||filters.version===version(f)));
function stats(rows){
 const t={flights:rows.length,seconds:0,meters:0,maxKmh:0,crashes:0,wins:0,soloWins:0,teamWins:0,finishes:0,races:0,clean:0,landings:0,aborts:0,raceSeconds:0};
 for(const f of rows){
   t.seconds+=f.durationMs/1000;t.meters+=f.meters;t.maxKmh=Math.max(t.maxKmh,f.maxKmh);
   if(f.gateCount){t.races++;t.raceSeconds+=f.durationMs/1000;}
   if(f.won){t.wins++;t[f.teamId?'teamWins':'soloWins']++;}
   if(f.clean)t.clean++;
   t[{land:'landings',crash:'crashes',abort:'aborts',finish:'finishes'}[f.outcome]]++;
 }
 return t;
}
function cards(s){
 const items=[
  ['Налёт',dur(s.seconds),s.flights+' выл. · в гонках '+dur(s.raceSeconds)],
  ['Дистанция',km(s.meters),'Пик '+num(s.maxKmh)+' км/ч'],
  ['Победы',s.wins,s.soloWins+' лично · '+s.teamWins+' в команде'],
  ['Финиши',s.finishes+' / '+s.races,s.clean+' без касаний'],
  ['Краши',s.crashes,s.flights?num(100*s.crashes/s.flights)+' на 100 вылетов':'Нет вылетов']
 ];
 return '<section class="lb-cards">'+items.map(([t,v,d])=>`<div class="pane"><small>${t}</small><b>${v}</b><small>${d}</small></div>`).join('')+'</section>';
}
function select(ui,act,key,title,options,chosen=''){
 const e=ui.esc;
 return `<label class="lb-filter">${e(title)}<select data-change="logs.${act}" data-id="${key}">${options.map(([k,t])=>`<option value="${e(k)}" ${k===chosen?'selected':''}>${e(t)}</option>`).join('')}</select></label>`;
}
function filterBar(ui,all,id){
 const menu=(k,name,options)=>select(ui,'filter',k,name,[['','Все'],...options],filters[k]);
 const labels=fn=>[...new Set(all.map(fn))].map(s=>[s,s]);
 return `<div class="row lb-controls">${menu('days','Период',[['7','7 дней'],['30','30 дней'],['90','90 дней'],['365','Год']])}
 ${menu('map','Карта',labels(map))}${menu('mode','Режим',Object.entries(modes))}
 ${menu('outcome','Исход',Object.entries(outcomes))}${id?menu('version','Версия',labels(version)):''}
 ${ui.btn('logs.reset','Сбросить','','ghost')}</div>`;
}
function trend(ui,rows,s){
 const now=ui.state.serverTime||Date.now();
 const span=Number(filters.days)||Math.max(7,Math.ceil((now-rows.at(-1).at)/86400000));
 const n=Math.min(14,span),width=Math.ceil(span/n)*86400000;
 const points=Array(n).fill(0);
 for(const r of rows)points[Math.min(n-1,Math.max(0,n-1-Math.floor((now-r.at)/width)))]+=r.durationMs/1000;
 const max=Math.max(...points,1);
 return `<div class="grid2"><section class="pane"><h3>Налёт по периодам</h3><div class="lb-bars">${points.map((v,i)=>{
 const text=date(now-(n-i)*width)+' – '+date(now-(n-i-1)*width)+' · '+dur(v);
 return `<span aria-label="${text}" title="${text}" style="height:${Math.max(v/max*100,3)}%;opacity:${v?1:.16}"></span>`;
 }).join('')}</div><div class="row lb-wide"><small>Шаг · ${width/86400000} дн.</small><small>Пик · ${dur(max)}</small></div></section>
 <section class="pane"><h3>Исходы полётов</h3>${[['Финиши',s.finishes],['Посадки',s.landings],['Прерваны',s.aborts],['Краши',s.crashes]].map(([t,v])=>`<div class="lb-line"><span>${t}</span><meter min="0" max="${s.flights}" value="${v}"></meter><b>${v}</b></div>`).join('')}</section></div>`;
}
function table(cols,body){
 return '<div class="lb-table"><table><thead><tr>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
const row=cols=>'<tr>'+cols.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
function records(ui,rows,id){
 const e=ui.esc;
 if(!id)return '<section class="pane"><h3>Использование дронов</h3>'+table(['Дрон','Вылеты','Налёт','Дистанция','Победы','Краши'],byId(rows).map(f=>{
  const t=stats(rows.filter(r=>r.droneId===f.droneId));
  return row([`<button class="btn ghost" data-go="log" data-id="${e(f.droneId)}">${e(f.name)} ↗</button>`,t.flights,dur(t.seconds),km(t.meters),t.wins,t.crashes]);
 }).join(''))+'</section>';
 const paths=new Map();
 for(const r of rows)if(r.timeMs&&(!paths.has(scope(r))||r.timeMs<paths.get(scope(r)).timeMs))paths.set(scope(r),r);
 return paths.size?'<section class="pane"><h3>Личные рекорды</h3><div class="row">'+[...paths.values()].map(r=>ui.btn('logs.detail',r.courseName+' · '+stamp(r.timeMs),r.id)).join('')+'</div></section>':'';
}
function journal(ui,rows){
 const e=ui.esc,from=filters.offset,take=20;
 return `<section class="pane"><h3>Журнал полётов · ${rows.length}</h3>
 ${table(['Дата и время','Дрон','Карта и трасса','Налёт','Дистанция','Исход','Результат'],rows.slice(from,from+take).map(f=>row([
  ui.btn('logs.detail',date(f.at)+' ↗',f.id,'ghost'),
  e(f.name)+'<small>'+e(version(f))+'</small>',
  e(map(f))+'<small>'+e(f.courseName||modes[mode(f)])+'</small>',
  dur(f.durationMs/1000),km(f.meters),outcomes[f.outcome]+(f.won?' · Победа':''),stamp(f.timeMs)])).join(''))}
 <div class="row lb-wide"><small>${from+1}–${Math.min(from+take,rows.length)} из ${rows.length} · местное время приёма</small><div class="row">
 ${from?ui.btn('logs.page','Раньше в списке',String(from-take)):''}${from+take<rows.length?ui.btn('logs.page','Далее',String(from+take)):''}</div></div></section>`;
}
function logRows(ui,id) { return ui.state.flights.filter(f=>!id||id===f.droneId); }
export function render(ui,page,id=''){
 const {state:s,esc:e,btn}=ui,p=s.projects[id],me=s.me;
 if(p&&me?.id!==p.owner) {
  const available=s.publicDroneStats[id];
  return `<h1>${e(p.name)}</h1><div class="lb-root"><div class="row lb-wide"><span>Публичная статистика</span><button class="btn soft" data-go="home" data-id="${e(p.owner)}">Профиль пилота</button></div>
  ${available?cards(available):'<p class="muted">Нет открытых данных.</p>'}</div>`;
 }
 if(!me)return '<section class="pane"><h1>Журнал полётов</h1><p>Чтобы вести историю вылетов, войдите в профиль.</p><button class="btn primary" data-go="login">Войти</button></section>';
 if(key!==me.id+'/'+id){filters=initial();key=me.id+'/'+id;}
 const all=logRows(ui,id),rows=filtered(ui,all),sum=stats(rows);
 if(filters.offset>=rows.length)filters.offset=0;
 const drone=id&&(p||all[0]),model=drone?.model||id.replace(/^stock-/,'');
 const comparable=all.length&&drone&&s.flights.some(r=>r.droneId!==id&&r.mm===drone.mm);
 return `<div class="lb-root" data-drone="${e(id)}"><div class="row lb-wide"><h1>${id?'Статистика дрона':'Журнал полётов'}</h1>
 <div class="row">${id?'<button class="btn soft" data-go="log">Все вылеты</button>':''}<button class="btn soft" data-go="garage">Мои дроны</button>
 ${btn('logs.rules','Как считаем','','ghost')}${rows.length?btn('logs.export','Экспорт CSV',id):''}</div></div>
 ${id?`<section class="pane row lb-unit">${['void','pyro','type-r','vader','moth26'].includes(model)?`<img src="${e(flightUrl(model))}" alt="">`:''}
 <div><h2>${e(drone?.name||model.toUpperCase())}</h2><small>${drone?.mm?drone.mm+' мм · ':''}${id.startsWith('stock-')?'Заводская модель':p?'Мастерская':'Локальная сборка'}</small></div>
 ${comparable?btn('logs.compare','Сравнить дроны',id,'primary'):''}</section>`:''}
 ${all.length?filterBar(ui,all,id):''}${cards(sum)}
 ${rows.length?trend(ui,rows,sum)+records(ui,rows,id)+journal(ui,rows):`<section class="pane lb-empty"><h2>${all.length?'Нет подходящих полётов':'Пока нет вылетов'}</h2><p class="muted">${all.length?'Измените период или условия отбора.':'После входа в профиль совершите полёт в симуляторе. Завершите его посадкой и разоружением или пройдите трассу.'}</p>${all.length?btn('logs.reset','Сбросить фильтры'):''}</section>`}</div>`;
}

function detail(ui,id){
 const f=ui.state.flights.find(x=>x.id===id);
 if(!f)throw Error('Нет доступа к этому вылету.');
 const {esc:e,btn}=ui;
 const info=[['Запись',date(f.at)],['Режим',modes[mode(f)]],['Налёт',dur(f.durationMs/1000)],['Дистанция',km(f.meters)],['Скорость, пик',num(f.maxKmh)+' км/ч'],['Касания',f.touches],['Исход',outcomes[f.outcome]],['Время гонки',stamp(f.timeMs)]];
 ui.pop(f.name+' · '+version(f),`<div class="lb-root"><h2>${e(map(f))}${f.courseName?' · '+e(f.courseName):''}</h2>
 <div class="grid2">${info.map(([t,v])=>`<div class="row lb-wide"><small>${t}</small><b>${v}</b></div>`).join('')}</div>
 ${f.deferred?'<p>Отложенная синхронизация. Время учтено только в личной статистике.</p>':''}
 ${!f.synced?'<p>Версия сборки на устройстве не совпадала с сохранённой в профиле. Это тренировочная запись.</p>':''}
 ${f.gateCount?`<h3>Ворота · ${f.splits.length} / ${f.gateCount}</h3>
 ${table(['Ворота','Сектор','От старта'],f.splits.map((v,i)=>row([i+1,stamp(v-(f.splits[i-1]||0)),stamp(v)])).join(''))}`:''}
 <div class="row">${btn('logs.drone','Все вылеты дрона',f.droneId)}${f.eventId?btn('logs.event','К гонке',f.eventId):''}
 ${f.shareable?btn('logs.share','Поделиться',f.id,'primary'):''}</div></div>`,true);
}
function compare(ui,id,peer='',route=''){
 const e=ui.esc,all=ui.state.flights,a=all.find(f=>f.droneId===id);
 if(!a)throw Error('У дрона пока нет вылетов.');
 const others=byId(all.filter(f=>f.mm===a.mm&&f.droneId!==id));
 const b=others.find(f=>f.droneId===peer)||others[0]; if(!b)return;
 const left=filtered(ui,logRows(ui,id)),right=filtered(ui,logRows(ui,b.droneId),false);
 const routes=[...new Map(left.filter(f=>f.timeMs&&right.some(r=>r.timeMs&&scope(r)===scope(f))).map(f=>[scope(f),map(f)+' · '+f.courseName])).entries()];
 const chosen=routes.find(([k])=>k===route)?.[0]||routes[0]?.[0];
 const best=arr=>arr.filter(f=>f.timeMs&&scope(f)===chosen).sort((a,b)=>a.timeMs-b.timeMs)[0];
 const [fa,fb]=[best(left),best(right)],t=stats(left),u=stats(right);
 const metrics=[['Вылеты',t.flights,u.flights],['Налёт',dur(t.seconds),dur(u.seconds)],['Победы',t.wins,u.wins],['Финиши',pct(t.finishes,t.races),pct(u.finishes,u.races)],['Краши',t.crashes,u.crashes]];
 if(fa&&fb)metrics.push(['Рекорд на трассе',stamp(fa.timeMs),stamp(fb.timeMs)]);
 ui.pop('Сравнение · '+a.mm+' мм',`<div class="lb-root"><div class="row">
 ${select(ui,'peer',id,'Второй дрон',others.map(f=>[f.droneId,f.name]),b.droneId)}
 ${chosen?select(ui,'route',id,'Общая трасса',routes,chosen):''}</div>
 <small>Период, карта, режим и исход совпадают. Фильтр версии применяется к первому дрону.</small>
 ${table(['Показатель',e(a.name),e(b.name)],metrics.map(row).join(''))}
 ${fa&&fb?`<h3>Секторы · лучшие заезды</h3>${table(['Ворота',e(a.name),e(b.name)],fa.splits.map((v,i)=>row([i+1,stamp(v-(fa.splits[i-1]||0)),stamp(fb.splits[i]-(fb.splits[i-1]||0))])).join(''))}`:'<p>Для сравнения времени нужен финиш обоих дронов на одной версии трассы.</p>'}</div>`,true);
}
function exportCSV(rows,ui){
 const head=['Принято UTC','Дрон','Версия','Класс мм','Карта','Трасса','Режим','Налёт мс','Дистанция м','Макс км/ч','Касания','Исход','Финиш мс','Победа','Отсечки мс'];
 const safe=v=>'"'+String(v??'').replace(/^\s*[=+\-@＝＋－＠]/,x=>"'"+x).replaceAll('"','""')+'"';
 const data=rows.map(f=>[new Date(f.at).toISOString(),f.name,version(f),f.mm,map(f),f.courseName,modes[mode(f)],f.durationMs,f.meters,f.maxKmh,f.touches,outcomes[f.outcome],f.timeMs||'',f.won?'Да':'Нет',f.splits.join('|')]);
 const csv=[head,...data].map(line=>line.map(safe).join(';')).join('\r\n');
 if(!desktopApp && (/Electron\//.test(navigator.userAgent)||document.querySelector('#qm-exit'))){
  ui.pop('Экспорт журнала · CSV','<p>Клиент Mac разрешает скачивать только игровые проекты. Скопируй таблицу в файл .csv или скачай её из профиля в браузере на '+ui.esc(location.origin)+'.</p><textarea aria-label="CSV" readonly rows="9">'+ui.esc(csv)+'</textarea>',true);
  return;
 }
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
 a.download='QUADRO-flights-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
export async function handle(ui,a,id,el){
 switch(a){
  case 'logs.detail':return detail(ui,id);
  case 'logs.share':ui.close();return ui.go('chat','flight:'+id);
  case 'logs.drone':ui.close();return ui.go('log',id);
  case 'logs.event':ui.close();return ui.go('events',id);
  case 'logs.rules':return ui.pop('Как считаем','<p>Налёт идёт по времени симулятора от запуска моторов до финиша, посадки с разоружением, краша или сброса. Паузы и обратный отсчёт исключены. Холостой запуск на земле не считается.</p><p>Краш означает падение с остановкой после удара или сигнал аварии от игры. Касания без остановки учитываются отдельно. Чистым считается финиш без зарегистрированных ударов.</p><p>Результат гонки берётся из таймера ворот. Для зачёта зарегистрируйтесь до заезда и летите в пределах окна на той же версии трассы и сборки. Победы считаются по лучшей попытке после завершения этапа. Отложенные отправки учитываются только в журнале.</p><p>У других пилотов видны только открытые сводки. CSV и подробности вылетов доступны владельцу.</p>');
  case 'logs.compare':return compare(ui,id);
  case 'logs.peer':return compare(ui,id,el.value);
  case 'logs.route':return compare(ui,id,el.closest('.lb-root').querySelector('[data-change="logs.peer"]').value,el.value);
  case 'logs.export':return exportCSV(filtered(ui,logRows(ui,id)),ui);
  case 'logs.filter':filters[id]=el.value;filters.offset=0;break;
  case 'logs.page':filters.offset=Number(id);break;
  case 'logs.reset':filters=initial();break;
  default:return;
 }
 ui.redraw();
}
