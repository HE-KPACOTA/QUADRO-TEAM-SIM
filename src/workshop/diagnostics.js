import { desk } from './dom.js';
import {stats,keys,models} from './data.js';
import {num,titles} from './engineering.js';
import {suggest,wireTarget,wireTitle} from './wiring.js';
import {icon} from './icons.js';

const safe=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'})[c]);
const mm=v=>v==null?'—':num(v)+' мм';
const marked={bad:['Ошибки','alert','#d50020','#fff3f5'],unknown:['Уточнить','info','#955114','#fff7e7'],good:['Пройдено','ok','#13785b','#eaf8f1']};
const names={...titles,trim:'Обвесы',led:'Подсветка',ports:'Подключения',solder:'Пайка',layout:'Компоновка',tools:'Сборка',extras:'Оснащение'};
const css=`
#qDiagnostics{font-size:14px;--muted:#627084;--line:#dce1ea;--green:#107459}
#qDiagnostics .qd-top,#qDiagnostics .qd-pair,#qDiagnostics .qd-tail,#qDiagnostics .qd-sum,#qDiagnostics .qd-help{display:flex;align-items:center;justify-content:space-between;gap:12px}
#qDiagnostics .qd-top{padding:10px 13px;border-radius:9px;color:var(--tone);background:var(--wash);gap:10px}
#qDiagnostics .qd-top>div{flex:1;min-width:0}
#qDiagnostics .qd-top b{font-size:16px;letter-spacing:-.02em}
#qDiagnostics .qd-top small{font-size:12px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#qDiagnostics .qd-top button,#qDiagnostics .qd-tail button:not(.primary),#qDiagnostics .qd-quick{min-height:35px;font-size:13px;border-color:#1d26342b;padding:7px 9px;gap:6px}
#qDiagnostics .qd-top button{color:var(--ink)}
#qDiagnostics .qd-top button.qd-wire-error{color:#c4001e;border-color:#f6bac4}
#qDiagnostics .qd-top button.qd-wire-ok{color:var(--green);border-color:#b1dbce}
#qDiagnostics .qd-grid{display:grid;grid-template-columns:42% minmax(0,1fr);gap:24px;margin-top:16px}
#qDiagnostics .qd-grid section{min-width:0}
#qDiagnostics .qd-pair .qd-small,#qDiagnostics .qd-note{color:var(--muted);font-size:12.5px}
#qDiagnostics .qd-pair .qd-small{border:0;gap:4px;padding:3px 4px;min-height:22px}
#qDiagnostics .qd-pair .qd-small:hover{color:var(--red)}
#qDiagnostics .qd-pair .qd-small svg{color:var(--red)}
#qDiagnostics .qd-sub{font-size:17px;font-weight:840;letter-spacing:-.03em}
#qDiagnostics .qd-stack{margin-top:8px;position:relative;background:linear-gradient(180deg,#f7f9fc,#eef2f8);border:1px solid var(--line);border-radius:11px;overflow:hidden}
#qDiagnostics .qd-stack svg{display:block;width:100%;height:auto;max-height:232px}
#qDiagnostics .qd-sum{padding:10px 14px;border-top:1px solid var(--line);background:#fff;text-align:left}
#qDiagnostics .qd-sum>div{flex:1;min-width:0}
#qDiagnostics .qd-sum>div+div{border-left:1px solid var(--line);padding-left:12px}
#qDiagnostics .qd-sum small{font-size:12px}
#qDiagnostics .qd-sum b{font-size:16px;letter-spacing:-.03em}
#qDiagnostics .qd-slider{margin:12px 0 0}
#qDiagnostics .qd-slider input{appearance:auto;accent-color:var(--red);cursor:pointer;height:13px;margin:9px 0 0;padding:0}
#qDiagnostics .qd-slider input:disabled{cursor:default}
#qDiagnostics .qd-slider .qd-pair label{margin:0}
#qDiagnostics .qd-info{font-size:12px;color:var(--muted);margin:7px 0 0;line-height:1.4}
#qDiagnostics .qd-tabs{display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;margin:0 0 8px}
#qDiagnostics .qd-tabs button{font-size:13px;gap:6px;min-height:40px;padding:7px 3px;min-width:0}
#qDiagnostics .qd-tabs span{color:var(--tone);background:var(--wash);padding:2px 6px;border-radius:5px}
#qDiagnostics .qd-tabs button[aria-pressed=true]{color:var(--tone);background:var(--wash);border-color:var(--tone)}
#qDiagnostics .qd-tabs button[aria-pressed=true] span{background:var(--tone);color:white}
#qDiagnostics .qd-results{max-height:clamp(245px,44vh,388px);overflow:auto;scrollbar-width:thin;padding-right:3px;scrollbar-gutter:stable}
#qDiagnostics .qd-item{display:flex;align-items:center;gap:6px;border-bottom:1px solid var(--line);padding:3px 0}
#qDiagnostics .qd-link{flex:1;min-width:0;border:1px solid transparent;justify-content:flex-start;padding:7px 5px;font-size:13.5px;line-height:1.28}
#qDiagnostics .qd-link span{min-width:0;overflow-wrap:anywhere;flex:1}
#qDiagnostics .qd-link small{font-size:11.5px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;font-weight:630;line-height:1.55}
#qDiagnostics .qd-link>svg:first-child{color:var(--tone)}
#qDiagnostics .qd-link>svg:last-child{color:#8794a5}
#qDiagnostics .qd-quick{color:var(--red);border-color:#e5052636;font-size:12px}
#qDiagnostics .qd-quick:disabled{color:#a7adba}
#qDiagnostics .qd-tail{border-top:1px solid var(--line);margin-top:15px;padding-top:12px;gap:9px}
#qDiagnostics .qd-tail .qd-note{max-width:510px;margin-right:auto}
#qDiagnostics .qd-tail .primary{min-height:42px;font-size:16px;padding:9px 18px}
#qDiagnostics .qd-empty{text-align:center;padding:32px 16px;color:var(--muted);font-size:14px;border:1px dashed var(--line);border-radius:10px}
#qDiagnostics .qd-empty svg{margin:0 auto 10px;color:var(--green)}
#qDiagnostics .qd-link:hover{border-color:var(--line)}
#qDiagnostics button:focus-visible,#qDiagnostics input:focus-visible{outline-offset:-2px;outline-width:2px}
@media(min-width:761px) and (max-height:750px){
 #qDiagnostics .qd-stack svg{max-height:186px}
 #qDiagnostics .qd-grid{margin-top:12px}
 #qDiagnostics .qd-tail{margin-top:12px;padding-top:10px}
 #qDiagnostics .qd-sum{padding:8px 12px}
 #qDiagnostics .qd-info{font-size:11.5px}
}
@media(max-width:980px){
 #qDiagnostics .qd-grid{gap:14px}
 #qDiagnostics .qd-sum{padding:9px}
 #qDiagnostics .qd-sum small{font-size:11px}
 #qDiagnostics .qd-sum b{font-size:14px}
 #qDiagnostics .qd-tabs button{font-size:12px}
 #qDiagnostics .qd-tabs{gap:4px}
 #qDiagnostics .qd-item{flex-wrap:wrap}
 #qDiagnostics .qd-tail{flex-wrap:wrap;justify-content:flex-end}
 #qDiagnostics .qd-tail .qd-note{flex:1;min-width:210px}
 #qDiagnostics .qd-link{font-size:13px}
}
@media(max-width:760px){
 #qDiagnostics .qd-grid{display:flex;flex-direction:column-reverse}
 #qDiagnostics .qd-top{flex-wrap:wrap;padding:9px 10px}
 #qDiagnostics .qd-top>div{min-width:72%}
 #qDiagnostics .qd-top b{font-size:14px}
 #qDiagnostics .qd-top button{flex:1 1 auto;padding:6px;gap:4px;font-size:12px}
 #qDiagnostics .qd-tabs button{font-size:11.5px;gap:3px}
 #qDiagnostics .qd-tabs span{padding:2px 4px}
 #qDiagnostics .qd-tail .qd-note{flex-basis:100%}
 #qDiagnostics .qd-tail button{flex:1;padding-inline:6px}
 #qDiagnostics .qd-results{max-height:315px}
 #qDiagnostics .qd-item .qd-link{min-width:175px}
 #qDiagnostics .qd-quick{margin-left:auto}
}
`;

const theme=k=>'--tone:'+marked[k][2]+';--wash:'+marked[k][3];
const repeat=(n,f)=>Array.from({length:n},(_,j)=>f(j)).join('');
function stackDiagram(b,s){
 const {stack,clearance,D}=s.checks;
 const height=k=>!s.o[k]?null:s.o[k].real?s.o[k].real.height||null:D[k];
 const fc=height('fc'),esc=height('esc');
 const known=stack!=null&&clearance!=null;
 const gap=b.stackGap,fh=fc||5,eh=esc||5;
 const sy=159/Math.max(D.height||0,fh+eh+gap,8),bottom=197;
 const lower=bottom-eh*sy,upper=lower-gap*sy-fh*sy,limit=bottom-(D.height||0)*sy;
 const ink='#495a70',accent=known?(clearance<0?'#d70c25':'#0a8864'):'#b5731d';
 const rect=(x,y,w,h,fill,round=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+round+'" fill="'+fill+'"/>';
 const txt=(x,y,t,fill=ink,n=11,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+n+'" text-anchor="'+anchor+'" font-weight="730" fill="'+fill+'">'+safe(t)+'</text>';
 const path=(d,c,w=1,dash='')=>'<path fill="none" stroke="'+c+'" stroke-width="'+w+'" d="'+d+'" stroke-dasharray="'+dash+'"/>';
 const frame=rect(20,bottom,238,11,'url(#qDcarbon)',2)+rect(20,bottom,238,1.8,'#74879e')+
 [53,217].map(x=>rect(x-5,24,10,bottom-24,'url(#qDsteel)',1)+rect(x-9,21,18,6,'#697c93',2)+rect(x-10,196,20,3,'#151c2d',1)+repeat(18,j=>path('M'+(x-5)+' '+(32+j*9)+'l10 -3','#32496866',.8))).join('');
 function layer(k,y,h,center){
  const present=!!s.o[k],actual=height(k),name=k.toUpperCase();
  const face=k==='fc'?'#146e62':'#29394c',lead=k==='fc'?'#097768':'#546580';
  const base=y+h*.64;
  const line=path('M239 '+(base+h*.10)+' H262 L282 '+center+' h10',present?lead:'#91a2b3',1.25)+
  '<circle cx="239" cy="'+(base+h*.10)+'" r="3" fill="'+(present?lead:'#91a2b3')+'" stroke="white"/>'+
  txt(301,center-4,name,present?lead:'#79889b',12)+txt(301,center+12,present?(actual?mm(actual):'Нет высоты'):'Снято','#29384e',12);
  const chips=repeat(5,i=>{
   const high=[.38,.63,.4,.5,.61][i],w=[21,35,18,25,18][i],x=[66,93,136,161,190][i];
   return rect(x,base-h*high,w,h*high,'#202e3e',1.5)+rect(x+1.5,base-h*high,w-3,h*.045,'#6d7f91')+
    repeat(4,j=>rect(x+1+j*(w-1)/4,base-h*.13,2.4,h*.13,'url(#qDsteel)'));
  });
  const diagram=rect(37,base,201,h*.19,face,1)+rect(38,base,199,h*.035,'#69ac9e')+chips+
   repeat(17,i=>rect(71+8*i,base+h*.05,4.7,h*.115,'#ffcb71',.6))+
   rect(93,base+h*.19,40,h*.17,'#243143',1)+rect(158,base+h*.19,22,h*.14,'#525e77',1)+
   [53,217].map(x=>rect(x-8.5,base-h*.2,17,h*.21,'#303948',2)+rect(x-9,base+h*.18,18,h*.16,'#20293a',1.5)).join('');
  return '<g opacity="'+(actual?1:.22)+'">'+diagram+'</g>'+line;
 }
 const bar=known?rect(18,Math.min(upper,limit),243,Math.abs(limit-upper),clearance<0?'#f0182625':'#16966817'):'';
 const top=D.height?path('M14 '+limit+'H262',accent,1.55,'5 4'):'';
 const defs='<defs><linearGradient id="qDsteel"><stop stop-color="#647389"/><stop offset=".46" stop-color="#e4ebf2"/><stop offset="1" stop-color="#657990"/></linearGradient><pattern id="qDcarbon" x="0" y="0" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(41)">'+rect(0,0,7,7,'#2d3849')+rect(0,0,3.5,7,'#202934')+'</pattern><pattern id="qDmill" width="13" height="13" patternUnits="userSpaceOnUse">'+path('M13 0H0V13','#dbe4ed',.85)+'</pattern></defs>';
 return '<svg viewBox="0 0 397 222" role="img" aria-label="Схематичный разрез стека контроллера и регулятора">'+defs+rect(0,0,397,222,'url(#qDmill)')+
 frame+bar+layer('fc',upper,fh*sy,82)+layer('esc',lower,eh*sy,159)+top+
 txt(136,16,'Отсек · '+mm(D.height),accent,12,'middle')+txt(301,27,'FC · '+(D.fcYaw||0)+'°','#5b6d84',12)+
 (known?'':txt(301,203,'Эскиз','#946b2a',11))+'</svg>';
}

export function diagnostics(dialog,b,modify,jump){
 dialog('Проверка сборки','<style>'+css+'</style><div id="qDiagnostics"></div>',true);
 const d=desk.getElementById('dialog'),root=d.querySelector('#qDiagnostics');
 d.classList.add('proWide');
 let tab=null;
 const go=(k,label,cls='',issue)=>'<button class="'+cls+'" data-qjump="'+k+'"'+wireTarget(issue)+'>'+label+'</button>';
 function refresh(focus=''){
  const s=stats(b),x=s.checks,D=x.D,r=x.route,c=x.clearance;
  const lists={bad:[...x.bad],unknown:[...x.unknown],good:[...x.good]};
  const circuit=s.circuit,issues=circuit?.issues||[],first=issues[0];
  for(const issue of issues)lists.bad.push(['solder',issue.message,issue]);
  if(circuit?.ok&&circuit.total)lists.good.push(['solder','Проверено соединений · '+circuit.done+' из '+circuit.total]);
  if(s.mismatch)lists.bad.unshift(['vtx','Видеосистемы камеры и передатчика различаются']);
  const missing=keys.filter(k=>!s.o[k]);
  if(missing.length)lists.bad.unshift([missing[0],'Установите оставшиеся узлы · '+missing.length]);
  if(s.full&&!s.ok&&!lists.bad.length)lists.bad.push(['tools','Сверьте массу и данные сборки']);
  const priority=lists.bad.length?'bad':lists.unknown.length?'unknown':'good';
  if(!tab||(!lists[tab].length&&focus!=='tab'))tab=priority;
  const lead=priority==='bad'?'Устраните ошибки перед запуском':priority==='unknown'?'Есть параметры для ручной проверки':'Базовые проверки пройдены';
  const sub=[b.name||models[b.id].name,s.num+' из 9 узлов',s.mass>0?(s.massPartial||!s.full?'Учтено ':'≈ ')+num(s.mass)+' г':'Масса не задана'];
  const solder=go('solder',icon(first?'alert':circuit?.total?'ok':'link',16)+wireTitle(circuit),first?'qd-wire-error':circuit?.total?'qd-wire-ok':'',first);
  const header='<div class="qd-top" style="'+theme(priority)+'">'+icon(marked[priority][1],25)+'<div aria-live="polite"><b>'+lead+'</b><small>'+safe(sub.join(' · '))+'</small></div>'+solder+go('ports',icon('ports',16)+'Подключения')+go('layout',icon('layers',16)+'Компоновка')+'</div>';
  const fc=s.o.fc,esc=s.o.esc;
  const size=D.fcWidth&&D.fcLength?num(D.fcWidth)+' × '+mm(D.fcLength):null;
  const avail=c==null?'—':mm(Math.abs(c));
  const pair=(t,v,color='var(--ink)')=>'<div><small>'+t+'</small><b style="color:'+color+'">'+safe(v)+'</b></div>';
  const graph='<section><div class="qd-pair"><b class="qd-sub">Стек электроники</b>'+go('fc','Плата FC '+icon('next',14),'qd-small')+'</div><div class="qd-stack">'+stackDiagram(b,s)+'<div class="qd-sum">'+
    pair('Высота',mm(x.stack))+pair('Отсек',mm(D.height))+pair(c<0?'Превышение':'Остаток',avail,c==null?'#955114':c<0?'var(--red)':'var(--green)')+'</div></div>'+
    '<div class="qd-slider"><div class="qd-pair"><label for="gap">Зазор между платами</label><b id="qGapVal">'+mm(b.stackGap)+'</b></div><input id="gap" type="range" min="0" max="15" step=".5" value="'+safe(b.stackGap)+'" aria-label="Зазор между платами в миллиметрах" '+(!fc||!esc?'disabled':'')+'></div>'+
    '<div class="qd-info">'+safe(size?'FC в плане · '+size+'. ':'')+'Схема условная. Крепёж, опоры и зазоры проводов проверьте отдельно.</div></section>';
  const tabs='<div class="qd-tabs">'+Object.entries(marked).map(([k,[name]])=>'<button data-qtab="'+k+'" style="'+theme(k)+'" aria-pressed="'+(k===tab)+'">'+name+' <span>'+lists[k].length+'</span></button>').join('')+'</div>';
  const fixes=[];
  function immediate(label,f){
   fixes.push(f);
   return '<button class="qd-quick" data-qfix="'+(fixes.length-1)+'">'+safe(label)+'</button>';
  }
  const lines=lists[tab].map(([key,message,issue])=>{
    let target=key,quick='';
    if(tab==='bad'&&key==='ports'&&r.available.length>=r.active.length&&(r.conflicts.length||r.bad.length)&&message.includes('UART')){
      quick=immediate('Назначить UART',o=>{o.ports=suggest(o,r)});
    }
    if(tab==='bad'&&key==='fc'&&/Стек выше/.test(message)&&c!=null&&c<0){
      const fix=Math.floor((b.stackGap+c+.00001)*2)/2;
      if(fix>0)quick=immediate('Зазор '+mm(fix),o=>{o.stackGap=fix});
      target='layout';
    }
    if(tab==='bad'&&key==='fc'&&/90°/.test(message)){
      target='layout';quick=immediate('Повернуть',o=>{o.layout={...o.layout,fcYaw:((o.layout?.fcYaw||0)+90)%360}});
    }
    if(tab==='bad'&&key==='led'&&r.bec!=null&&r.ledAmps>0&&r.amps>r.bec&&message.includes('5 В')){
      const max=Math.min(100,Math.floor((r.bec-r.amps+r.ledAmps)*b.led.brightness/r.ledAmps*100+1e-5));
      if(max>=1)quick=immediate('Яркость '+max+'%',o=>{o.led.brightness=max/100});
    }
    if(tab==='unknown'&&key==='ports'&&/UART|тока/.test(message))target='fc';
    if(tab==='unknown'&&key==='fc'&&/данных о стеке/.test(message))target=!fc?'fc':!esc?'esc':!D.height?'frame':esc.real&&!esc.real.height?'esc':'fc';
    if(tab==='unknown'&&key==='fc'&&/зазор/.test(message))target='layout';
    if(key==='led'&&/выхода LED/.test(message)&&tab==='unknown')target='fc';
    if(!Object.hasOwn(names,target))target='tools';
    const name=names[target]||'Узел';
    const group=issue&&circuit.groups.find(g=>g.id===issue.group);
    const wire=group?.wires.find(w=>w.id===issue.id);
    const detail=wire?.issue||message;
    const pin=wire&&!detail.includes(wire.from)?' · '+wire.from:'';
    const label=name+(s.o[target]?' · '+s.o[target].name:'')+(group?' · '+group.name:'')+pin;
    const text=icon(marked[tab][1],18)+'<span><small title="'+safe(label)+'">'+safe(label)+'</small>'+safe(detail)+'</span>'+icon('next',16);
    return '<div class="qd-item">'+go(target,text,'qd-link',issue)+quick+'</div>';
  }).join('');
  const none=tab==='bad'?'Конфликтов не обнаружено':tab==='unknown'?'Нет открытых вопросов':'Пока нет пройденных проверок';
  const right='<section>'+tabs+'<div class="qd-results" style="'+theme(tab)+'">'+(lines||'<div class="qd-empty">'+icon(tab==='good'?'info':'ok',27)+none+'</div>')+'</div></section>';
  const tail='<div class="qd-tail"><div class="qd-note">Нажмите на строку, чтобы перейти к узлу. Проверки в симуляторе не подтверждают пригодность к реальному полёту.</div><button data-act="bill">'+icon('list',16)+'Спецификация</button><button class="primary" data-act="close">К сборке</button></div>';
  root.innerHTML=header+'<div class="qd-grid">'+graph+right+'</div>'+tail;
  const range=root.querySelector('#gap');
  range.oninput=()=>{
    const draft={...b,stackGap:+range.value};
    root.querySelector('#qGapVal').textContent=mm(draft.stackGap);
    root.querySelector('.qd-stack svg').outerHTML=stackDiagram(draft,stats(draft));
  };
  range.onchange=()=>{modify(o=>{o.stackGap=+range.value});tab=null;refresh('gap')};
  root.onclick=ev=>{
    const button=ev.target.closest('button');
    if(!button||button.disabled)return;
    const q=button.dataset;
    if(q.jointGroup)return jump('solder',q.jointGroup,q.jointWire);
    if(q.qjump)return jump(q.qjump);
    if(q.qtab){tab=q.qtab;refresh('tab');return}
    if(q.qfix!==undefined){
      modify(fixes[+q.qfix]);tab=null;refresh('fixed');
    }
  };
  if(focus){
    const target=focus==='gap'?range:root.querySelector('[data-qtab="'+tab+'"]');
    target?.focus({preventScroll:true});
  }
 }
 refresh();
}
