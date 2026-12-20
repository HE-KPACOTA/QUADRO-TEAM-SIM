import { desk, surface } from './dom.js';
import {padmap} from './padmap.js';
import {palette,deviceNames,solderWire,routeNames,restoreGroup,qualityNames} from './net.js';
import {icon as i} from './icons.js';
import {stats} from './data.js';
import {e} from './cards.js';

const $=q=>desk.querySelector(q);
const button=(act,txt,icon='',cls='',args='')=>'<button type="button" data-job="'+act+'" class="'+cls+'" '+args+'>'+(icon?i(icon,17):'')+txt+'</button>';
const tint=['Красный','Чёрный','Жёлтый','Зелёный','Синий','Оранжевый','Фиолетовый','Бирюзовый','Белый'];
const solderingIron=`<svg id="ironTool" viewBox="0 0 187 107" aria-hidden="true">
<defs><linearGradient id="slv" x2="0" y2="1"><stop stop-color="#455168"/><stop offset=".3" stop-color="#fff"/><stop offset=".6" stop-color="#99a5b4"/><stop offset="1" stop-color="#333e4b"/></linearGradient><linearGradient id="gripT" x2="0" y2="1"><stop stop-color="#202b3e"/><stop offset=".24" stop-color="#4c5970"/><stop offset="1" stop-color="#142139"/></linearGradient></defs>
<g transform="translate(1 105) rotate(-30)">
<path d="M0 0L17 -4H31V4H17Z" fill="#604538"/><path d="M0 0L15 -2V2Z" fill="#ffb951"/>
<rect x="22" y="-6" width="57" height="12" rx="3" fill="url(#slv)"/><rect x="58" y="-9" width="22" height="18" rx="2" fill="url(#slv)"/>
<rect x="75" y="-13" width="119" height="26" rx="9" fill="url(#gripT)"/><rect x="75" y="-16" width="7" height="32" fill="#e41532" rx="3"/>
<path d="M88 -12v24m6-24v24m6-24v24m6-24v24m6-24v24" stroke="#152232" stroke-width="2"/><text x="123" y="3" fill="#fff" font-size="9" font-weight="850">QUADRO</text></g></svg>`;

export function station({view,modify,jump,say,dialog,get,changeView}){
 const wrap=$('#bench'),tester=$('#tester'),d=$('#dialog');
 let g,w,groupId='',wireId='',snapshot,active,manual=false,hint=false,showAll=true;
 let session=null,spinTimer=0,feedback='',state={},focusNext=null;
 const visible=()=>surface.classList.contains('soldering');
 const pending=()=>visible()&&!!g&&!!state.draft;
 function haltSpin(){
  if(spinTimer){clearTimeout(spinTimer);spinTimer=0;view.testSpin?.(0);tester.classList.remove('spinning');$('#stage').classList.remove('spinLive')}
 }
 function stop(){
  const busy=!!session||!!spinTimer;haltSpin();
  if(session){
   cancelAnimationFrame(session.raf);session=null;
   wrap.classList.remove('heating');if(visible()&&g){colorDiagram();setTool()}
  }
  if(busy&&visible()&&active)setTester();
 }
 function pick(id='',wire=''){
  stop();groupId=id;wireId=wire;snapshot='';feedback='';showAll=!id&&!wire
 }
 function reset(){
  state={id:w.id,target:w.target,color:w.color,route:w.route,draft:false};feedback=''
 }
 function cancel(){
  if(session||spinTimer){stop();setTester();return true}
  if(!pending())return false;
  reset();refresh();return true
 }
 function trace(){
  if(!visible()||!g||showAll){view.trace?.('');return}
  view.trace?.(g.id,w.id,state.color,state.draft?state.target:'',state.route)
 }
 function colorDiagram(){
  const el=$('#padStage');if(!el||!g)return;
  el.innerHTML=padmap(g,{...state,hint,heating:!!session});
  trace()
 }
 function redraw(){
  const c=active.circuit;
  const name=g.src==='motor'?g.name:deviceNames[g.src];
  const src=active.o[g.src]?.name||name,dst=active.o[g.dst]?.name||deviceNames[g.dst];
  const gr=c.groups.map(x=>'<option value="'+x.id+'" '+(x===g?'selected':'')+'>'+x.name+' · '+x.done+'/'+x.wires.length+(x.done!==x.wires.length?'  !':'')+'</option>').join('');
  wrap.innerHTML=`
   <div class="ironTop">
    <div class="groupChoice">${i(g.src==='buzzer'||g.src==='cap'?'box':g.src,20)}
     <select id="ironGroup" aria-label="Цепь">${gr}</select></div>
    <div class="ironPage">${button('prev','', 'back','','aria-label="Предыдущий узел"')}${button('next','', 'next','','aria-label="Следующий узел"')}</div>
    <div class="ironFlex"></div>
    ${button('hint','Подсказка','lens','', 'aria-pressed="'+hint+'"')}
    ${button('reference','Схема','wires','')}
   </div>
   <div class="ironBoard">
    <div class="ironNames"><div><small>${e(name)}</small><b>${e(src)}</b></div><div><small>${e(deviceNames[g.dst])}</small><b>${e(dst)}</b></div></div>
    <div id="padStage"></div>
    <div id="jointLine" aria-live="polite"></div>
   </div>
   <div class="ironSettings">
    <div class="wirePaint"><div class="ironLabel"><b>Цвет провода</b><span id="ironHex"></span></div>
     <div class="wireSwatches">${palette.map((c,j)=>'<button data-ink="'+c+'" style="--inkWire:'+c+'" aria-label="'+tint[j]+'" title="'+tint[j]+'"></button>').join('')}
     <label title="Свой цвет"><input type="color" id="wireInk" aria-label="Свой цвет провода" value="${state.color}"></label>
     </div>
    </div>
    <div class="leadWay"><div class="ironLabel"><b>Прокладка</b></div><div class="switch">${Object.entries(routeNames).map(([v,f])=>button('route',f,'','','data-route="'+v+'"')).join('')}</div></div>
   </div>
   <div class="ironActions">
    <div class="ironMode"><div class="switch">${button('auto','Авто')}${button('manual','Вручную')}</div><div id="tempScale"><div id="heatTick"></div></div><small id="heatDesc"></small></div>
    ${button('erase','Отпаять','remove')}
    ${button('fuse','Паять','iron','primary','id="fuse"')}
   </div>`;
  refresh()
 }
 function flag(){
  const readiness=w.issue?'red':'green',t=state.target;
  const prompt=manual?'Удерживайте пробел или кнопку «Держать»':'Нажмите «Паять», чтобы закрепить провод';
  const msg=session?(manual?'Отпустите в зелёной зоне':'Идёт нагрев контакта…'):feedback||(state.draft?(t?prompt:'Выберите площадку справа'):w.issue||'Выберите вывод слева и площадку справа');
  const short=hint?'По схеме · '+w.to:'';
  $('#jointLine').className=session||state.draft?'swap':readiness;
  $('#jointLine').innerHTML='<b><em style="background:'+state.color+'"></em>'+e(w.from)+i('next',15)+e(t||'…')+'</b><span title="'+e(msg)+'">'+e(msg)+'</span>'+(state.draft&&!session?button('cancel','Отмена','undo'):'')+(hint&&!session?button('correct',short,'','correct','title="Подставить площадку по схеме"'):'')
 }
 function setTool(){
  if(!$('#fuse')||!g)return;
  wrap.querySelectorAll('[data-ink]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.ink===state.color));
  wrap.querySelectorAll('[data-route]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.route===state.route));
  const help=wrap.querySelector('[data-job=hint]');
  help.setAttribute('aria-pressed',hint);
  for(const a of ['auto','manual'])wrap.querySelector('[data-job='+a+']').setAttribute('aria-pressed',(a==='manual')===manual);
  $('#ironHex').textContent=state.color.toUpperCase();
  $('#wireInk').value=state.color;
  $('#fuse').disabled=!state.target;
  $('#fuse').innerHTML=i('iron',19)+(manual?'Держать':'Паять');
  $('#heatDesc').textContent=manual?'Пробел до зелёной зоны':'Автоматический нагрев';
  $('#heatTick').style.left='0%';
  wrap.querySelector('[data-job=erase]').disabled=!w.target;
  wrap.classList.toggle('isManual',manual);flag()
 }
 function setTester(){
  if(!active)return;
  const c=active.circuit,inProgress=pending()||!!session,ok=active.ok&&!inProgress,def=c.issues[0];
  const head=spinTimer?'ARM · Тест моторов':session?'Идёт пайка':pending()?'Провод на примерке':!active.ok?'ARM заблокирован':'Стенд готов';
  const sub=spinTimer?'Виртуальный стенд · 4 мотора':session?'Моторы отключены на время пайки':pending()?'Завершите пайку или отмените выбор':def?def.message:active.ok?'Соединения по схеме · '+c.done+' из '+c.total:'Проверьте состав и совместимость';
  tester.innerHTML=`
   <div class="wireProgress">
    <button data-job="board" title="Открыть список цепей">${i('wires',20)} <b>Проводка</b><strong>${c.done} / ${c.total}</strong></button>
    <div class="ironFlex"></div>
    ${button('all',showAll?'Выделить провод':'Все провода','layers','','aria-pressed="'+showAll+'"')}
    ${button('learn','Практика','wrench','')}
   </div>
   <div class="testLamp ${ok?'safe':inProgress?'busy':'fault'}">
    ${i(spinTimer?'spin':ok?'ok':inProgress?'iron':'alert',23)}
    <div><b>${head}</b><small title="${e(sub)}">${e(sub)}</small></div>
    ${button('arm',spinTimer?'Стоп':'Тест ARM',spinTimer?'x':'play','','id="armTest"')}
   </div>
   <div class="simCaution">Игровая схема. Контакты и нагрев условные. Для монтажа на реальной плате нужна её документация.</div>`;
  tester.classList.toggle('spinning',!!spinTimer);
  if(!g)tester.querySelectorAll('[data-job=all],[data-job=board],[data-job=learn]').forEach(x=>x.disabled=true);
  const start=$('#state [data-act="map"]');if(start)start.disabled=inProgress;
  $('#armTest').disabled=inProgress
 }
 function refresh(){
  if(!g)return;
  state.draft=state.target!==w.target||state.color!==w.color||state.route!==w.route;
  colorDiagram();setTool();setTester()
 }
 function paint(b,s){
  if(session||spinTimer)stop();
  active=s;const c=s.circuit,x=c.issues[0];if(x&&!groupId)showAll=false;
  g=c.groups.find(v=>v.id===groupId)||c.groups.find(v=>v.id===x?.group)||c.groups[0];
  if(!g){
   wrap.innerHTML='<div class="ironEmpty">'+i('iron',46)+'<h2>Пока нет цепей</h2><p>Установите электронику и хотя бы один подключаемый узел. Затем можно припаять провода.</p><button class="primary" data-act="tools">К сборке</button></div>';view.trace?.('');setTester();return
  }
  groupId=g.id;w=g.wires.find(v=>v.id===wireId)||g.wires.find(v=>v.issue&&v.code!=='shared')||g.wires.find(v=>v.issue)||g.wires.find(v=>v.id==='tx')||g.wires[0];
  wireId=w.id;
  const current=JSON.stringify([g.id,g.dst,w]);
  if(current!==snapshot){snapshot=current;reset()}
  redraw()
 }
 function push(edit,caption,doneText){
  const key=g.id,id=w.id;
  snapshot='';modify(b=>solderWire(b,key,id,edit),caption+' · '+g.name+' / '+w.from);
  if(g&&g.id===key&&w.id===id){
   feedback=w.issue||(doneText||'Контакт припаян · проверка пройдена');flag();
   const marker=wrap.querySelector('[data-pad="'+w.target+'"]');if(marker&&w.target)marker.classList.add('jointMade')
  }
 }
 function finish(){
  if(!session)return;
  const age=performance.now()-session.at;
  const quality=session.auto?'good':age<680?'cold':age>1700?'burnt':'good';
  cancelAnimationFrame(session.raf);session=null;wrap.classList.remove('heating');
  push({color:state.color,target:state.target,quality,route:state.route},'Пайка')
 }
 function start(auto=false,pointer=null){
  if(session||!g||!state.target)return;
  haltSpin();
  session={auto,at:performance.now(),pointer};
  wrap.classList.add('heating');colorDiagram();flag();setTester();
  const marker=wrap.querySelector('[data-pad="'+state.target+'"]');
  if(marker){
   const svg=marker.closest('svg'),x=+marker.dataset.tipX,y=+marker.dataset.tipY;
   if(svg&&Number.isFinite(x+y)){
    const tool=document.createElementNS(svg.namespaceURI,'g');
    tool.setAttribute('transform','translate('+x+' '+y+')');
    tool.setAttribute('pointer-events','none');
    tool.innerHTML='<circle r="13" fill="#ff9139" opacity=".42"/><circle r="5" fill="#ffdd70"/><g transform="scale(.86) translate(-1 -105)">'+solderingIron.replace('viewBox=', 'width="187" height="107" viewBox=')+'</g>';
    svg.appendChild(tool)
   }
  }
  const heat=$('#heatDesc'),tick=$('#heatTick'),fuse=$('#fuse');
  function frame(t){
   if(!session)return;
   const dt=Math.max(0,t-session.at);
   if(dt>=(auto?900:2300)){finish();return}
   tick.style.left=Math.min(100,dt/23)+'%';
   heat.textContent=dt<680?'Нагрев контакта…':auto?'Фиксация припоя':dt<=1700?'Сейчас · отпустите':'Перегрев';
   fuse.innerHTML=i('iron',18)+(dt<680?'Нагрев':auto?'Пайка':dt<=1700?'Отпустить':'Перегрев');
   session.raf=requestAnimationFrame(frame)
  }
  frame(performance.now())
 }
 function wirePick(id){
  stop();const next=g.wires.find(x=>x.id===id);if(!next)return;
  wireId=id;snapshot='';showAll=false;paint(get(),active)
 }
 function update(changes){
  haltSpin();feedback='';showAll=false;Object.assign(state,changes);refresh()
 }
 function nextGroup(x){
  const c=active.circuit.groups,j=c.indexOf(g);pick(c[(j+x+c.length)%c.length].id);paint(get(),active)
 }
 function targetGroup(id){pick(id);paint(get(),active)}
 function sheet(){
  stop();
  const c=active.circuit;
  const rows=c.groups.map(x=>'<button class="cList '+(g===x?'selected':'')+'" data-igroup="'+x.id+'">'+i(x.src==='cap'||x.src==='buzzer'?'box':x.src,16)+'<b>'+x.name+'</b><small class="'+(x.done===x.wires.length?'green':'red')+'">'+x.done+'/'+x.wires.length+'</small></button>').join('');
  const right=g?'<div class="iSheet"><h3>'+g.name+' → '+deviceNames[g.dst]+'</h3><div class="iRef">'+padmap({...g,wires:g.wires.map(v=>({...v,target:v.to,color:v.defColor,issue:'',code:'',quality:'good'}))},{id:'',color:'',target:'',draft:false,hint:false,route:'direct'})+'</div><div class="pinRows">'+g.wires.map(v=>'<button data-row="'+v.id+'"><em style="background:'+v.defColor+'"></em><b>'+e(v.from)+'</b>'+i('next',14)+'<b>'+e(v.to)+'</b><small class="'+(v.issue?'red':'green')+'">'+e(v.issue||'Готово')+'</small>'+i('next',14)+'</button>').join('')+'</div></div>':'';
  dialog('Схема подключения','<small>Выберите вывод, чтобы перейти к пайке. Цвет можно менять, для проверки важны контакт и качество соединения.</small><div class="iCols"><div class="seq">'+rows+'</div>'+right+'</div><div class="actions iBottom">'+button('clear','Снять провода узла','remove')+button('match','Спаять узел','iron')+button('restore','Спаять всё по схеме','ok','primary')+'</div><small>Условная схема симулятора. Замена припаянного узла требует новой пайки. Прежние цвета и маршруты сохраняются.</small>',true);
  d.classList.add('iDialog');
  d.querySelectorAll('[data-igroup]').forEach(x=>x.onclick=()=>{targetGroup(x.dataset.igroup);sheet()});
  d.querySelectorAll('[data-row]').forEach(x=>x.onclick=()=>{d.close();wirePick(x.dataset.row);hint=true;refresh()});
  d.querySelectorAll('[data-src]').forEach(x=>x.onclick=()=>{d.close();wirePick(x.dataset.src);hint=true;refresh()});
  d.querySelectorAll('[data-pad]').forEach(x=>x.onclick=()=>{const v=g.wires.find(v=>v.to===x.dataset.pad);if(v){d.close();wirePick(v.id);hint=true;refresh()}});
  d.querySelectorAll('[data-job]').forEach(x=>x.onclick=()=>confirmWork(x.dataset.job))
 }
 function confirmWork(cmd){
  const id=cmd==='restore'||cmd==='empty'?null:g.id,all=!id,off=['empty','clear'].includes(cmd);
  const title=(off?'Снять все провода':'Спаять по схеме')+(all?'':' · '+g.name);
  dialog(title,'<p>'+(off?'Контакты останутся разомкнутыми до новой пайки.':'Виртуальный помощник выполнит пайку по схеме, включая замену ошибочных соединений.')+' Цвет и прокладка сохранятся. Действие можно отменить.</p><div class="actions"><button id="leaveRef">Отмена</button><button id="applyRef" class="primary">'+(off?'Снять':'Спаять')+'</button></div>');
  $('#leaveRef').onclick=()=>d.close();
  $('#applyRef').onclick=()=>{d.close();pick(g?.id,w?.id);modify(b=>restoreGroup(b,id,off),title)}
 }
 function learning(){
  if(!g)return;
  const c=active.circuit;
  let tasks=[
    ['open','Отпаять провод','Найдите обрыв и верните провод на площадку.'],
    ['reverse','Перепутать выводы','Найдите неправильный контакт и перепаяйте его.'],
    ['cold','Непропай','Переплавьте соединение до зелёной зоны.'],
    ['bridge','Перемычка','Уберите лишний припой и соедините контакты заново.'],
    ['blank','Начать с нуля','Снимите все провода со сборки и соберите проводку по схеме.']
  ];
  dialog('Практика пайки','<p>Упражнение изменит текущую сборку. Можно вернуться через историю.</p><div class="eduBox"><b>'+e(g.name)+' · '+e(w.from)+'</b><small>Выбранная цепь</small></div><div class="iTasks">'+tasks.map(([k,a,b])=>'<button data-exercise="'+k+'">'+i(k==='blank'?'undo':'iron',18)+'<span><b>'+a+'</b><small>'+b+'</small></span>'+i('next',16)+'</button>').join('')+'</div><p class="note">В режиме «Вручную» отпустите кнопку или пробел, когда метка войдёт в зелёную зону. Время нагрева задаёт игра.</p>');
  d.querySelectorAll('[data-exercise]').forEach(btn=>btn.onclick=()=>{
   const code=btn.dataset.exercise;
   if(code==='blank'){confirmWork('empty');return}
   d.close();manual=code==='cold';hint=false;showAll=false;
   const secondary=g.pads.find(p=>p.id!==w.to&&/^([TR]X)\d+$/.test(w.to)&&p.id.slice(0,2)===w.to.slice(0,2));
   const dest=code==='reverse'?secondary?.id||(g.wires.find(x=>x.id!==w.id&&x.to[0]===w.to[0])||g.wires.find(x=>x.id!==w.id))?.to:null;
   push({target:code==='open'?'':dest||w.to,quality:code==='cold'||code==='bridge'?code:'good'},'Практика')
  })
 }
 function arm(){
  if(spinTimer){haltSpin();setTester();return}
  if(session||pending()){say('Завершите пайку или отмените примерку');return}
  const s=stats(get()),issue=s.circuit.issues[0];
  if(!s.ok){
   const reason=issue?.message||s.checks.bad[0]?.[1]||(s.mismatch?'Разные видеосистемы':'Сборка не завершена');
   dialog('ARM заблокирован','<div class="blocked">'+i('alert',25)+'<div><b>'+e(reason)+'</b><small>Моторы отключены. Старт недоступен.</small></div></div><div class="actions"><button data-act="close">Закрыть</button><button data-act="test">Проверка</button>'+(issue?'<button id="goFault" class="primary">К проводу</button>':'')+'</div>');
   if(issue)$('#goFault').onclick=()=>jump('solder',issue.group,issue.id);
   return
  }
  changeView('whole');view.trace?.('');$('#stage').classList.add('spinLive');
  if(!view.testSpin?.(3500)){
   $('#stage').classList.remove('spinLive');setTester();trace();say('Проверка пройдена. Для показа вращения требуется WebGL 2.');return
  }
  spinTimer=setTimeout(()=>{spinTimer=0;$('#stage').classList.remove('spinLive');setTester();trace();say('Тест ARM пройден · моторы остановлены')},3650);
  setTester()
 }
 function handle(ev){
  const el=ev.target.closest('[data-job],[data-src],[data-pad],[data-ink]');if(!el||el.disabled||session)return;
  const q=el.dataset;
  if(q.job!=='arm'&&spinTimer){haltSpin();setTester()}
  if(q.src)return wirePick(q.src);
  if(q.pad)return update({target:q.pad});
  if(q.ink)return update({color:q.ink});
  switch(q.job){
   case 'route':update({route:q.route});break;
   case 'prev':nextGroup(-1);break;
   case 'next':nextGroup(1);break;
   case 'auto':case 'manual':manual=q.job==='manual';refresh();break;
   case 'hint':hint=!hint;refresh();break;
   case 'correct':update({target:w.to});break;
   case 'cancel':cancel();break;
   case 'erase':push({target:'',quality:'good'},'Отпайка');break;
   case 'fuse':if(!manual)start(true);break;
   case 'all':showAll=!showAll;trace();setTester();break;
   case 'arm':arm();break;
   case 'learn':learning();break;
   case 'reference':case 'board':if(g)sheet();break;
  }
 }
 wrap.addEventListener('click',handle);tester.addEventListener('click',handle);
 wrap.addEventListener('input',ev=>{if(ev.target.id==='wireInk'&&!session)update({color:ev.target.value})});
 wrap.addEventListener('change',ev=>{if(ev.target.id==='ironGroup'&&!session)targetGroup(ev.target.value)});
 wrap.addEventListener('pointerdown',ev=>{
  if(ev.button!==0||!ev.target.closest('#fuse')||!manual||session||!state.target)return;
  ev.preventDefault();$('#fuse').setPointerCapture(ev.pointerId);start(false,ev.pointerId)
 });
 window.addEventListener('pointerup',ev=>{if(session&&session.pointer===ev.pointerId)finish()});
 window.addEventListener('pointercancel',ev=>{if(session&&session.pointer===ev.pointerId){stop();setTester()}});
 window.addEventListener('blur',()=>{if(session||spinTimer){stop();setTester()}});
 desk.addEventListener('keydown',ev=>{
  if(!visible()||d.open||!g||ev.altKey||ev.metaKey||ev.ctrlKey)return;
  const t=ev.target;if(t.matches('input,select,textarea'))return;
  if(t.matches('[data-src],[data-pad]')&&['Space','Enter'].includes(ev.code)){
   ev.preventDefault();if(!ev.repeat)handle(ev);return
  }
  if(ev.code==='Space'&&(!t.closest('button')||t.id==='fuse'||manual&&wrap.contains(t))||ev.code==='Enter'&&t.id==='fuse'){
   ev.preventDefault();if(!ev.repeat)start(!manual,ev.code)
  }
 },true);
 window.addEventListener('keyup',ev=>{if(session&&!session.auto&&session.pointer===ev.code)finish()});
 return {paint,pick,cancel,stop,pending,locked:()=>!!session}
}
