import { desk } from './dom.js';
import {trims,extras,ledsFor,ledFx,fittings,weightFactors,num,titles} from './engineering.js';
import {models,partsName,stats} from './data.js'
import {e} from './cards.js'
import {icon as i} from './icons.js'
const swatches=['#ff7917','#ff1e3d','#eb35ae','#864aff','#206bff','#00e9ff','#03babb','#a6fc1d','#fafafa','#292d37'];
const chip=(label,v,on,tag)=>'<button data-'+tag+'="'+v+'" aria-pressed="'+on+'">'+e(label)+'</button>';
const color=(value)=>'<div class="palette">'+swatches.map(s=>'<button data-rgb="'+s+'" style="--s:'+s+'" aria-label="Цвет '+s+'" aria-pressed="'+(s===value)+'"></button>').join('')+'<input type="color" id="swatch" aria-label="Свой цвет" value="'+value+'"></div>';
export const tabDefs=[['tools','frame','Сборка'],['trim','trim','Обвесы'],['led','led','Подсветка'],['extras','wrench','Оснащение'],['ports','ports','Подключения'],['test','ok','Проверка'],['bill','list','Спецификация']];
export function makeBar(b,sel,s){
 const curr=['trim','led','extras'].includes(sel)?sel:'tools';
 return tabDefs.map(([key,icon,label])=>`<button data-act="${key}" aria-pressed="${key===curr}">${i(icon,18)}${label}${key==='test'&&(!s.ok||s.checks.unknown.length)?'<span class="'+(s.ok?'warn':'err')+'">'+(s.checks.bad.length+(!!s.mismatch?1:0)+(s.full?0:1)||s.checks.unknown.length)+'</span>':''}</button>`).join('')
}
function head(k,txt){return '<h2>'+i(k)+txt+'</h2>'}
function posItem(k,t,svg,ml,active){
 return '<button class="thing" data-thing="'+k+'" aria-pressed="'+active+'"><span class="sketch">'+svg+'</span><span><b>'+t+'</b><small>'+ml+'</small></span><i class="tick">'+i('check',14)+'</i></button>'
}
function symbol(k,c){
 let paths={shoes:'M5 10 20 3l18 6v14l-17 8-16-7zM5 10l16 7 17-8M21 17v14M11 7l17 7m3-8L13 13',canopy:'M3 25 6 9 14 4h16l8 6 2 14-9 5-6-4V14H14v12l-5 3ZM7 9h20l4 4 1 16m-4-20 5-3',mount:'M5 21 22 14l17 6v5l-17 6-17-5ZM5 21l17 6 17-7M14 18V7l5-3 10 3v11l-5 2-10-2M14 7l10 3 5-3m-5 3v10',guard:'M3 12c0-12 37-12 37 0s-37 12-37 0zm0 0v9c0 12 37 12 37 0v-9M5 17l12-5m10 0 11 5M21 3v6m-5 2c0-3 11-3 11 0s-11 3-11 0z'};
 return '<svg viewBox="0 0 44 34" height="32" width="40"><path fill="'+c+'" fill-opacity=".29" stroke="#374253" stroke-width="1.5" stroke-linejoin="round" d="'+paths[k]+'"/></svg>'
}
export function panel(b,sel,s){
 if(sel==='led'){
 const leds=ledsFor(b),a=b.led,cur=leds[a.type],r=s.checks.route;
 const pic=(type,d)=>'<button class="lightType" data-light="'+type+'" aria-pressed="'+(a.type===type)+'"><span class="ledPic" style="--lum:'+a.color+'"><svg viewBox="0 0 60 40" width="72" height="43"><path d="M13 6 47 34M13 34 47 6" stroke="#505f78" stroke-width="5" stroke-linecap="round"/><rect x="22" y="12" width="16" height="16" rx="3" fill="#758099"/>'+[[13,6],[47,34],[13,34],[47,6]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="'+(type==='ring'?5.4:3.8)+'" fill="#242b37" stroke="'+(type==='ring'?'var(--lum)':'#93a2b9')+'" stroke-width="2.1"/>').join('')+'<path d="'+(type==='rear'?'M19 31h22':type==='arm'?'M17 9l8 7m10 8 8 7M17 31l8-7m10-8 8-7':'M0 0')+'" stroke-width="3.1" stroke-linecap="round" stroke="var(--lum)"/></svg></span><b>'+d[0]+'</b></button>';
 return head('led','LED-подсветка')+'<div class="litegrid">'+Object.entries(leds).map(([k,r])=>pic(k,r)).join('')+'</div>'+
 (a.type==='none'?'<p class="helper">Выберите расположение светодиодов. Режим «Ночь» показывает их в темноте.</p>':
 '<div class="pw"><b>Цвет</b><small>'+a.color.toUpperCase()+'</small></div>'+color(a.color)+
 '<div class="thin switch">'+Object.entries(ledFx).map(([v,f])=>chip(f,v,v===a.effect,'fx')).join('')+'</div>'+
 '<div class="pw"><b>Яркость</b><small id="lumval">'+Math.round(a.brightness*100)+'%</small></div><input id="lum" type="range" min="0" max="100" step="1" value="'+Math.round(a.brightness*100)+'" aria-label="Яркость подсветки">'+
 '<div class="budget"><div class="pw"><b>Линия 5 В</b><b id="amp">'+num(r.amps)+' / '+(r.bec||'?')+' А</b></div><div class="meter"><div style="width:'+Math.min(100,r.amps/(r.bec||3)*100)+'%"></div></div><small>'+cur[1]+' RGB · ≈ '+num(cur[2]*weightFactors[b.id])+' г с проводкой</small><small>Оценка с учётом периферии</small></div>')+
 '<div class="edge"><button data-act="ports" class="minor">'+i('ports',17)+'Подключения</button><button data-act="test" class="minor">'+i('ok',17)+'Проверка</button></div>'
 }
 const fitList=fittings(b);
 if(sel==='trim')return head('trim','Обвесы TPU')+'<div class="stackList">'+Object.entries(trims).map(([k,[t,m]])=>posItem(k,t,symbol(k,b.trim.color),'≈ '+num(m*weightFactors[b.id])+' г'+(k==='shoes'||k==='guard'?' · комплект':''),b.trim[k])).join('')+'</div><div class="pw"><b>Цвет пластика</b><small>'+b.trim.color.toUpperCase()+'</small></div>'+color(b.trim.color)+'<button data-act="print" class="outline">'+i('box',17)+(b.buildPrint?'Изменить свой STL':'Примерить свой STL')+'</button>'+(b.buildPrint?'<div class="pw"><small>'+e(b.buildPrint.name)+' · '+num(b.buildPrint.mass)+' г</small><button class="minor" data-act="unprint">Снять</button></div>':'<p class="helper">Загрузите модель с диска или примерьте готовый держатель. Масса задаётся по данным слайсера.</p>');
 if(sel==='extras')return head('wrench','Оснащение')+'<div class="stackList extraList">'+Object.entries(extras).map(([k,[t,m]],j)=>posItem(k,t,i(['map','led','esc','layers','cam','ports','vtx','wrench'][j],20),'≈ '+num(m)+' г',b.extras[k])).join('')+'</div><small>Массы и формы условные. Дополнительные детали попадут в спецификацию.</small>'
}
export function auditPanel(dialog,b,modify,jump){
 const s=stats(b),x=s.checks,r=x.route,fc=b.real.fc,esc=b.real.esc;
 const root=desk.querySelector('#dialog'),D=x.D,c=x.clearance,good=c!=null&&c>=-.001;
 const mm=v=>v==null?'?':num(v)+' мм';
 const issues=[...x.bad];if(!s.full)issues.unshift(['tools','Не все обязательные узлы установлены']);if(s.mismatch)issues.unshift(['vtx','Пара камеры и передатчика несовместима']);
 const rows=(list,type)=>list.map(([k,t])=>'<button class="auditRow '+type+'" data-audit="'+k+'">'+i(type==='red'?'alert':type==='green'?'ok':'info',19)+'<span><small>'+e(titles[k]||{ports:'Подключения',led:'Подсветка',trim:'Обвес',tools:'Сборка'}[k])+'</small><b>'+e(t)+'</b></span>'+i('next',16)+'</button>').join('');
 const layer=(y,h,col,name)=>'<g><rect x="36" width="216" rx="3" height="'+h+'" y="'+y+'" fill="'+col+'"/><text x="144" y="'+(y+h/2+4)+'" text-anchor="middle" fill="white" font-weight="700" font-size="12">'+e(name)+'</text></g>';
 const ph=Math.max(2,Math.min(42,(fc?fc.height:D.fc)||5))*4,eh=Math.max(2,Math.min(42,(esc?esc.height:D.esc)||5))*4,delta=b.stackGap*4;
 const y=188-eh-delta-ph;
 dialog('Проверка сборки',`<div class="sheet auditGrid"><div><h3>Монтаж стека</h3>
 <div class="stackFig"><svg viewBox="0 0 290 224" width="100%"><path d="M22 193H268M56 191V19M232 191V19" stroke="#a3aebf" stroke-width="8"/><path d="M18 ${188-(D.height||30)*4}H272" stroke="${good?'#11976e':'#df061e'}" stroke-width="2" stroke-dasharray="4 3"/>
 ${layer(188-eh,eh,'#374055','ESC · '+mm(esc?esc.height:D.esc))}
 ${layer(y,ph,'#167571','FC · '+mm(fc?fc.height:D.fc))}
 <text x="144" y="${Math.max(14,Math.min(188-(D.height||30)*4-8,y-10))}" font-size="12" fill="#535f72" text-anchor="middle">Высота отсека · ${mm(D.height)}</text>
 </svg></div>
 <div class="pw"><b>Зазор между платами</b><b>${mm(b.stackGap)}</b></div>
 <input id="gap" type="range" min="0" max="12" step=".5" value="${b.stackGap}" aria-label="Зазор">
 <div class="values"><div><small>Высота стека</small><b>${mm(x.stack)}</b></div><div><small>Остаток</small><b class="${c==null?'amber':good?'green':'red'}">${mm(c)}</b></div></div>
 <small>Размеры штатного отсека и плат QUADRO условные. Зазор задаётся для макета. Шляпки винтов, проводка и виброопоры требуют отдельной проверки.</small></div>
 <div><h3>${issues.length?'Конфликтов · '+issues.length:x.unknown.length?'Есть вопросы к сборке':'Базовые проверки пройдены'}</h3>
 <div class="results">${rows(issues,'red')}${rows(x.unknown,'amber')}${rows(x.good,'green')}</div>
 <p class="note">Зелёный статус относится только к указанному параметру. Проверки в симуляторе не подтверждают пригодность к реальному полёту.</p></div></div>
 <div class="actions"><button data-act="bill">Спецификация</button><button class="primary" data-act="close">К сборке</button></div>`,true);
 root.classList.add('proWide');
 const inp=root.querySelector('#gap');inp.oninput=()=>inp.previousElementSibling.lastElementChild.textContent=mm(+inp.value);inp.onchange=()=>{modify(b=>b.stackGap=+inp.value);auditPanel(dialog,b,modify,jump)};
 root.querySelectorAll('[data-audit]').forEach(n=>n.onclick=()=>jump(n.dataset.audit))
}
