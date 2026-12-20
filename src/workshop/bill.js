import {activeCut,cutSummary} from './cut-frame.js';
import { desk } from './dom.js';
import {stats,models,keys} from './data.js';
import {fittings,qty,titles} from './engineering.js';
import {icon} from './icons.js';
import {circuit,qualityNames,routeNames,wireKey} from './net.js';
const esc=s=>String(s??'').replace(/[<>"'&]/g,a=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;','&':'&amp;'})[a]);
const cleanLink=s=>{try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}};
export const display=v=>!Number.isFinite(v)?'—':v.toLocaleString('ru-RU',{maximumFractionDigits:3});
export const cash=c=>c==null?'—':display(c/100);
const precision=(n,k=3)=>Number(n.toFixed(k));
const csvVal=v=>{
 if(v==null)return '';
 if(typeof v==='number')return String(v).replace('.',',');
 let s=String(v).replace(/[\x00-\x1f\x7f]/g,' ');
 if(/^[\s\u200b-\u200f\ufeff]*[=+@\-＝＋＠－]/u.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
};
const amount=v=>Number.isFinite(v)&&v>=0?v:null;
export function quote(rows){
 const priced=rows.filter(r=>r.cents!=null&&!r.balance);
 const count=rows.filter(r=>!r.balance).length;
 return {known:priced.length,count,missing:count-priced.length,cents:priced.length?priced.reduce((v,r)=>v+r.cents*r.qty,0):null};
}
// Единая ведомость для сметы, выгрузки и сравнения. Ключи цен совместимы с предыдущими сборками.
export function billRows(b,s=stats(b)){
 const rows=[];
 for(const k of keys){
  const item=s.o[k]; if(!item)continue;
  const p=item.real,w=s.weights?.[k];
  const count=w?.qty||qty(k),unit=amount(w?w.unit:p?.mass);
  const mass=amount(w?w.total:unit==null?null:unit*count);
  rows.push({id:k,k,title:titles[k],name:p?p.name:item.name,brand:p?(p.brand||'Моя деталь'):(k==='bat'&&b.p[8]===3?'Своя АКБ':'QUADRO'),source:cleanLink(p?.url),qty:count,unit,mass,est:!!w?.estimated,p,item,key:k+':'+item.name});
 }
 for(const [id,name,mass,tag] of fittings(b)){
  const trim=id.startsWith('trim-'),led=id==='led',stl=id==='buildPrint'||id.startsWith('print-');
  const count=['trim-shoes','trim-guard'].includes(id)?4:1;
  rows.push({id,k:trim||stl?'trim':led?'led':'extras',title:trim?'Обвес':led?'Подсветка':stl?'Своя деталь':'Дополнение',brand:tag,name,source:'',qty:count,kit:led||['extra-hardware','extra-leads'].includes(id),unit:amount(mass)==null?null:mass/count,mass:amount(mass),key:id+':'+name,est:!stl,stl});
 }
 if(amount(s.residual)>0)rows.push({id:'balance',balance:true,title:'Остаток профиля',brand:'QUADRO',name:'Неразнесённая масса',qty:0,unit:null,mass:s.residual,est:true,key:null});
 return rows.map(r=>{
  const price=!r.balance?b.prices?.[r.key]:null;
  return {...r,cents:Number.isFinite(price)&&price>=0&&price<1e7?Math.round(price*100):null};
 });
}
export function massLabel(s){
 const total=display(s.mass);
 return (s.massPartial?'от ':s.mod||!s.full?'≈ ':'')+total+' г';
}
// Отдельный список контактов. Проводку как материал уже учитывают дополнения.
export function wireLedger(b,net=circuit(b)){
 const {groups}=net;
 const lines=groups.flatMap(g=>g.wires.map(w=>{
  const color=String(w.color||w.defColor||'').toUpperCase();
  const src=g.src.toUpperCase(),dst=g.dst.toUpperCase();
  return {key:wireKey(g.id,w.id),group:g.name,src,dst,from:w.from,to:w.to,target:w.target,
   color:/^#[0-9A-F]{6}$/.test(color)?color:'',route:routeNames[w.route]||'—',quality:w.target?qualityNames[w.quality]||'—':'Нет провода',
   normal:w.quality==='good'&&!!w.target,connection:src+' '+w.from+' → '+dst+' '+(w.target||'—'),issue:w.issue||(!w.target?'Нет провода':'')};
 }));
 return {lines,errors:lines.filter(l=>l.issue).length};
}
function wirePanel({lines,errors}){
 const rows=lines.map(w=>`<div class="qn-row${w.issue?' qn-bad':''}">
  <span>${esc(w.group)}</span><b><button data-wire="${esc(w.key)}" title="Открыть соединение в режиме пайки">${esc(w.connection)}${icon('next',12)}</button>${w.to!==w.target?'<small>По схеме → '+esc(w.dst+' '+w.to)+'</small>':''}</b>
  <span>${w.color?'<i style="background:'+w.color+'"></i>'+w.color:'—'}</span><span>${esc(w.route)}</span>
  <span>${w.issue&&w.normal?esc(w.issue):esc(w.quality)+(w.issue&&w.target&&!w.issue.startsWith(w.quality)?'<small>'+esc(w.issue)+'</small>':'')}</span></div>`).join('');
 return `<details id="qb-wires"><summary>${icon('ports',16)}Проводка <b>${lines.length}</b><span class="${errors?'qn-alert':''}">${errors?'Ошибок · '+errors:lines.length?'Все соединения в норме':'Нет соединений'}</span>${icon('down',15)}</summary>
  <div class="qn-tools">${errors?'<button id="qb-wire-filter" aria-pressed="false">Только ошибки</button>':''}
   <button id="qb-wire-csv" ${lines.length?'':'disabled'}>${icon('file',15)}CSV проводов</button>
   <button id="qb-wire-open">К пайке ${icon('next',14)}</button>
  </div>
  <div class="qn-list">${lines.length?'<div class="qn-row qn-head"><span>Узел</span><span>Соединение</span><span>Цвет</span><span>Маршрут</span><span>Пайка и проверка</span></div>'+rows:'<p>Для этой сборки нет соединений. Добавьте электронику.</p>'}</div>
  <p class="qb-tip">В CSV войдут все соединения. Схема не добавляет массу и стоимость к спецификации.</p>
 </details>`;
}
const css=`
#qb{font-size:14px;line-height:1.35;font-variant-numeric:tabular-nums;--muted:#556278}
#qb .qb-metrics{display:grid;grid-template-columns:1.3fr 1.1fr 1.08fr 1.1fr;gap:12px;align-items:center;margin-bottom:14px}
#qb .qb-metrics>div{min-width:0;padding:1px 14px;border-left:1px solid var(--line);display:grid;gap:4px}
#qb .qb-metrics>div:first-child{padding-left:0;border-left:none}
#qb small{color:var(--muted);font-size:12px;font-weight:600;display:block}
#qb .qb-metrics b{display:block;font-size:clamp(16px,1.7vw,21px);line-height:1.16;font-weight:820;letter-spacing:-.03em;overflow-wrap:anywhere}
#qb .qb-metrics>div:last-child{padding-right:0}
#qb .qb-metrics>div:last-child b{color:var(--red)}
#qb .qb-metrics>div:first-child b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#qb .qb-details{display:flex;align-items:center;gap:9px 18px;font-size:12px;margin:6px 0 11px;flex-wrap:wrap;color:var(--muted)}
#qb .qb-details span{display:inline-flex;align-items:center;gap:5px}
#qb .qb-details b{color:var(--ink);font-weight:770}
#qb .qb-details i{display:inline-block;width:8px;height:8px;background:var(--dot);border-radius:2px}
#qb .qb-details button{font-size:12px;min-height:28px;gap:6px;margin-left:auto;padding:2px 9px;border-radius:6px;color:#425169}
#qb .qb-details button[aria-pressed=true]{color:var(--red);background:#fff1f4;border-color:#ffc1ca}
#qb .qb-scroll,#qb .qn-list{max-height:clamp(174px,calc(92dvh - 379px),568px);overflow:auto;border:1px solid var(--line);border-radius:11px;overscroll-behavior:contain;scroll-padding-top:42px}
#qb #qb-wires[open]~.qb-details,#qb #qb-wires[open]~.qb-scroll,#qb #qb-wires[open]~.qb-tip{display:none}
#qb #qb-wires summary{cursor:pointer;display:flex;align-items:center;gap:7px;padding:8px 11px;background:#f2f5f8;border-radius:8px;font-size:13px;font-weight:720}
#qb #qb-wires summary::-webkit-details-marker{display:none}
#qb #qb-wires summary b{color:var(--muted)}
#qb #qb-wires summary span{margin-left:auto;color:#09694e;font-size:12px}
#qb #qb-wires summary span.qn-alert,#qb .qn-row.qn-bad>span:last-child,#qb .qn-bad small{color:#bb0723}
#qb #qb-wires[open] summary svg:last-child{transform:rotate(180deg)}
#qb .qn-tools{display:flex;align-items:center;justify-content:flex-end;gap:6px;margin:9px 0}
#qb .qn-tools button{font-size:12px;min-height:29px;gap:4px;padding:4px 8px}
#qb #qb-wire-filter{margin-right:auto}
#qb #qb-wire-open,#qb #qb-wire-filter[aria-pressed=true]{color:#ba0822;background:#fff2f4;border-color:#ffc1ca}
#qb .qn-row{display:grid;grid-template-columns:1fr 1.65fr .84fr .87fr 1.7fr;align-items:center;gap:8px;padding:9px 12px;border-bottom:1px solid #e6e9ef;color:#425169;font-size:13px;overflow-wrap:anywhere}
#qb .qn-row:last-child{border-bottom:0}
#qb .qn-row>b{color:var(--ink)}
#qb .qn-row [data-wire]{min-height:23px;border:0;background:none;padding:0;gap:4px;text-align:left;font:inherit;color:inherit}
#qb .qn-row [data-wire]:hover{color:var(--red)}
#qb .qn-row [data-wire] svg{color:#7a8aa0}
#qb .qn-row i{display:inline-block;width:10px;height:10px;border:1px solid #20354a40;border-radius:50%;margin-right:5px}
#qb .qn-row.qn-head{position:sticky;top:0;background:#f1f3f6;font-weight:730;font-size:12px}
#qb .qn-row.qn-bad{box-shadow:inset 3px 0 var(--red);background:#fff8f9}
#qb .qn-list.qn-filter .qn-row:not(.qn-bad,.qn-head){display:none}
#qb .qn-list p{padding:10px;text-align:center}
#qb table{width:100%;border-collapse:separate;border-spacing:0;font:inherit;table-layout:fixed}
#qb th,#qb td{text-align:right;vertical-align:middle;padding:6px clamp(5px,.72vw,11px);font-size:13px;border-bottom:1px solid #e6e9ef;overflow-wrap:anywhere}
#qb th{position:sticky;top:0;background:#f1f3f6;z-index:1;color:#465367;padding-top:9px;padding-bottom:9px;font-weight:730;font-size:12px}
#qb th:nth-child(1){width:24%}
#qb th:nth-child(2){width:15%}
#qb th:nth-child(3){width:7%}
#qb th:nth-child(4){width:11%}
#qb th:nth-child(5){width:15%}
#qb th:nth-child(6){width:13%}
#qb th:nth-child(-n+2),#qb td:nth-child(-n+2){text-align:left}
#qb th button{border:0;background:none;color:inherit;padding:0;min-height:18px;font-size:inherit;gap:3px}
#qb th button:hover,#qb th button[aria-pressed=true]{color:var(--red)}
#qb th button[aria-pressed=true].qb-up svg{transform:rotate(180deg)}
#qb td:nth-child(5),#qb td:nth-child(7){font-weight:750}
#qb tbody tr:last-child td{border-bottom:0}
#qb tbody tr:hover{background:#f9fafc}
#qb tbody tr:focus-within{background:#fff7f8}
#qb tr.qb-balance{background:#f5f7fb}
#qb .qb-part{padding:0;background:transparent;border:0;min-height:30px;font-size:13px;letter-spacing:-.01em;line-height:1.18;display:flex;align-items:center;gap:9px;width:100%;justify-content:start}
#qb .qb-part span{min-width:0;overflow-wrap:anywhere}
#qb .qb-part svg{color:#67788d}
#qb .qb-part small{font-size:11px;margin-top:3px}
#qb .qb-part:hover span,#qb .qb-part:hover svg{color:var(--red)}
#qb .qb-part svg:last-child{margin-left:auto}
#qb .qb-brand{font-weight:625;font-size:12px;color:#526174;display:inline}
#qb a.qb-brand{display:inline-flex;gap:3px;align-items:center;color:#235eab;text-decoration:none}
#qb a.qb-brand:hover{text-decoration:underline}
#qb .qb-muted{color:#7b879b}
#qb .qb-line{display:flex;align-items:center;justify-content:flex-end;gap:6px}
#qb .qb-share{font-weight:600;color:#627187;font-size:11px;min-width:33px}
#qb .qb-stroke{background:#e8ebf1;border-radius:3px;overflow:hidden;display:block;height:4px;margin-top:4px}
#qb .qb-stroke i{display:block;background:var(--ink);height:100%;border-radius:inherit}
#qb input{width:100%;height:30px;font-weight:640;letter-spacing:0;font-size:13px;margin:0;padding:4px 8px;text-align:right}
#qb input[aria-invalid=true]{border:1px solid var(--red);background:#fff6f6}
#qb .qb-tip{font-size:12px;line-height:1.42;margin:10px 0 0;color:var(--grey)}
#qb .qb-error{font-size:13px;line-height:1.4;margin:8px 0;color:#bd0019}
#qb .actions{margin-top:13px;gap:9px}
#qb .actions button{font-size:14px}
#qb .actions button.primary{font-size:16px;min-height:42px}
#qb .actions button:first-child{margin-right:auto}
#qb tr[hidden]{display:none}
#qb #qb-empty{padding:22px;text-align:center;color:var(--grey)}
@media(max-width:980px){
 #qb .qb-metrics{gap:7px}
 #qb .qb-metrics>div{padding:1px 8px}
 #qb td,#qb th{padding:6px;font-size:12px}
 #qb .qb-share{min-width:0;font-size:10px}
 #qb .qb-line{gap:4px;flex-wrap:wrap}
 #qb .qb-part{gap:5px;font-size:12px}
 #qb .qb-part>svg{display:none}
 #qb input{padding:3px 4px;font-size:12px}
}
@media(max-width:760px){
 #qb .qb-metrics{grid-template-columns:1fr 1fr;gap:10px 5px}
 #qb .qb-metrics>div:nth-child(odd){padding:0;border-left:none}
 #qb .qb-details{gap:7px 12px}
 #qb .qb-details button{margin-left:0}
 #qb table,#qb tbody,#qb tr{display:block}
 #qb .qb-scroll,#qb .qn-list{max-height:clamp(155px,calc(92dvh - 520px),448px)}
 #qb .qn-row{font-size:12px;grid-template-columns:1fr 1fr;gap:5px;padding:9px}
 #qb .qn-row.qn-head{display:none}
 #qb .qn-row>b{grid-column:1/-1;grid-row:1;font-size:14px}
 #qb .qn-row>span:last-child{grid-row:2;grid-column:2;font-weight:710}
 #qb .qn-tools{flex-wrap:wrap;gap:4px}
 #qb .qn-tools button{font-size:11px;padding:4px 6px}
 #qb .qn-tools button svg{display:none}
 #qb #qb-wires summary{font-size:12px;padding:8px;gap:5px}
 #qb #qb-wires summary span{font-size:11px}
 #qb thead{display:none}
 #qb tbody tr{display:grid;grid-template-columns:.75fr .99fr 1.18fr 1.15fr;gap:6px;align-items:start;border-bottom:1px solid var(--line);padding:11px 9px}
 #qb tbody tr:last-child{border:0}
 #qb td{display:block;width:100%;min-width:0;text-align:left;border:none;padding:0;white-space:normal!important}
 #qb td:nth-child(1){grid-column:span 3}
 #qb td:nth-child(2){align-self:center;text-align:right}
 #qb td:nth-child(4){display:none}
 #qb .qb-brand{font-size:11px}
 #qb .qb-part{font-size:14px}
 #qb .qb-part>svg:first-child{display:block}
 #qb [data-lbl]:before{display:block;content:attr(data-lbl);font-size:11px;line-height:1.2;color:var(--grey);font-weight:580;margin-bottom:5px}
 #qb input{text-align:left;font-size:14px;padding:3px}
 #qb .qb-line{justify-content:flex-start;line-height:1}
 #qb .actions{display:grid;grid-template-columns:1fr 1fr;gap:7px}
 #qb .actions button,#qb .actions button:first-child{padding:7px 4px;margin:0;gap:4px;font-size:13px;min-height:37px}
 #qb .actions button.primary{font-size:14px;min-height:37px}
}
`;
const palette={real:'#227b78',estimated:'#5d76ae',balance:'#ba7820',cash:'#df0a27'};
const sourceKind=r=>r.balance?'balance':r.est?'estimated':'real';
function bar(v,total,color,approx=false,money=false){
 if(v==null)return '<span class="qb-muted">—</span>';
 const pct=total>0?v*100/total:0;
 const share=pct>0&&pct<1?'&lt;1%':Math.round(pct)+'%';
 return `<span class="qb-line">${approx?'≈ ':''}${money?cash(v):display(v)}${total>0?'<span class="qb-share">'+share+'</span>':''}</span>`+
 (total>0?`<span class="qb-stroke" aria-hidden="true"><i style="width:${Math.min(100,pct)}%;background:${color}"></i></span>`:'');
}
export function bill(dialog,b,modify,download,exportJson,importJson,jump){
 const title=b.name||models[b.id].name,s=stats(b),rows=billRows(b,s),purchasable=rows.filter(r=>!r.balance);
 const wires=wireLedger(b,s.circuit);
 const partial=s.massPartial||!s.full;
 const buckets=Object.entries({real:'По карточкам',estimated:'Оценка',balance:'Остаток'}).map(([k,label])=>{
  const sum=rows.reduce((v,r)=>v+(sourceKind(r)===k?r.mass||0:0),0);
  return sum?`<span><i style="--dot:${palette[k]}"></i>${label} <b>${display(sum)} г</b></span>`:'';
 }).join('');
 const content=rows.map((r,j)=>{
  const source=r.source?'<a class="qb-brand" href="'+esc(r.source)+'" target="_blank" rel="noopener noreferrer" title="Открыть источник">'+esc(r.brand)+' '+icon('link',12)+'</a>':'<span class="qb-brand">'+esc(r.brand)+'</span>';
  const label=esc(r.name)+'<small>'+esc(r.title)+'</small>';
  const part=r.balance?`<span class="qb-part">${icon('info',17)}<span>${label}</span></span>`:`<button class="qb-part" data-qgo="${r.k}" title="Открыть узел в мастерской">${icon(r.k==='extras'?'wrench':r.k,17)}<span>${label}</span>${icon('next',13)}</button>`;
  return `<tr data-qrow="${j}" class="${r.balance?'qb-balance':''}">
   <td>${part}</td><td>${source}</td>
   <td data-lbl="Кол-во">${r.balance?'—':r.qty+(r.kit?' к-т':'')}</td>
   <td data-lbl="За ед., г">${r.est&&r.unit!=null?'≈ ':''}${display(r.unit)}</td>
   <td data-lbl="Всего, г">${bar(r.mass,s.mass,palette[sourceKind(r)],r.est&&!r.balance)}</td>
   <td data-lbl="Цена, ₽">${r.balance?'—':`<input type="text" inputmode="decimal" autocomplete="off" maxlength="16" spellcheck="false" aria-label="Цена за ${r.kit?'комплект':'штуку'}, ₽ · ${esc(r.name)}" aria-describedby="qb-error" placeholder="—" value="${r.cents==null?'':String(r.cents/100).replace('.',',')}" data-qprice="${j}">`}</td>
   <td data-lbl="Сумма, ₽" data-qline="${j}">—</td></tr>`;
 }).join('');
 const sortButton=(key,name)=>`<button aria-pressed="false" data-qsort="${key}" title="Сортировать по столбцу">${name}${icon('down',12)}</button>`;
 dialog('Спецификация сборки',`<style>${css}</style><div id="qb">
  <div class="qb-metrics">
   <div><small>Сборка · позиций ${purchasable.length}</small><b title="${esc(title)}">${esc(title)}</b></div>
   <div><small>${partial?'Учтённая масса':s.mod?'Масса по расчёту':'Полётная масса'}</small><b>${massLabel(s)}</b></div>
   <div><small>Цены заполнены</small><b id="qb-missing"></b></div>
   <div aria-live="polite"><small id="qb-sumlabel">По указанным ценам</small><b id="qb-total"></b></div>
  </div>
  ${activeCut(b)?cutSummary(b.cutFrame):''}
  ${wirePanel(wires)}
  <div class="qb-details">${buckets}<button aria-pressed="false" id="qb-filter"></button></div>
  <div class="qb-scroll"><table aria-label="Состав и стоимость"><thead><tr>
   <th>Комплектующая</th><th>Источник</th><th>Кол-во</th><th>За ед., г</th><th>${sortButton('mass','Всего, г')}</th><th>Цена за ед., ₽</th><th>${sortButton('price','Сумма, ₽')}</th>
  </tr></thead><tbody>${content}</tbody></table><div id="qb-empty" hidden>Все цены заполнены</div></div>
  <div id="qb-error" class="qb-error" role="alert" hidden>Укажите цену от 0 до 9 999 999,99 ₽ или оставьте поле пустым.</div>
  <p class="qb-tip">${!s.full?'Установлено '+s.num+' из 9 основных узлов. ':''}${s.massPartial?'Часть масс неизвестна. Итог учитывает только строки с данными. ':''}${s.residual>0?'Остаток взят из игрового профиля. Масса штатной АКБ отдельно неизвестна. ':''}≈ означает оценку, прочерк — нет данных. Доли отражают заполненные строки. Enter — следующая цена.</p>
  <div class="actions">
   <button id="qb-load">${icon('library',17)}Открыть JSON</button>
   <button id="qb-json">${icon('save',17)}Сохранить JSON</button>
   <button id="qb-csv">${icon('file',17)}CSV для Excel</button>
   <button class="primary" data-act="close">К сборке</button>
  </div></div>`,true);
 const d=desk.querySelector('#dialog'); d.classList.add('proWide');
 const get=id=>d.querySelector('#qb-'+id),all=q=>[...d.querySelectorAll(q)];
 const inputs=all('[data-qprice]'),lines=all('[data-qline]'),table=d.querySelector('#qb tbody'),entries=all('[data-qrow]');
 let missingOnly=false,ordering='',up=false;
 function arrange(){
  const score=r=>ordering==='price'?(r.cents==null?null:r.cents*r.qty):r.mass;
  const sequence=entries.slice().sort((x,y)=>{
   if(!ordering)return 0;
   const a=score(rows[x.dataset.qrow]),b=score(rows[y.dataset.qrow]);
   return a==null||b==null?Number(a==null)-Number(b==null):(a-b)*(up?1:-1);
  });
  for(const entry of sequence){
   const r=rows[entry.dataset.qrow];
   entry.hidden=missingOnly&&(r.balance||r.cents!=null);
   table.append(entry);
  }
  get('empty').hidden=sequence.some(node=>!node.hidden);
  d.querySelector('.qb-scroll').scrollTop=0;
 }
 function total(){
  const {known,count,missing,cents}=quote(rows);
  get('missing').textContent=known+' из '+count;
  get('sumlabel').textContent=missing||!s.full?'По указанным ценам':'Стоимость сборки';
  get('total').textContent=cents==null?'—':cash(cents)+' ₽';
  const invalid=inputs.some(i=>i.getAttribute('aria-invalid')==='true');
  get('error').hidden=!invalid;
  get('csv').disabled=get('json').disabled=invalid;
  get('filter').textContent=missingOnly?'Все позиции · '+count:'Без цены · '+missing;
  get('filter').disabled=!missingOnly&&!missing;
  get('filter').setAttribute('aria-pressed',String(missingOnly));
  lines.forEach((line,j)=>{const r=rows[j];line.innerHTML=bar(r.cents==null?null:r.qty*r.cents,cents,palette.cash,false,true)});
 }
 function read(input){
  const v=input.value.replace(/\s/g,'').replace(',','.');
  const valid=!v||(/^\d{1,7}(?:\.\d{0,2})?$/.test(v)&&Number(v)<1e7);
  input.setAttribute('aria-invalid',String(!valid));
  rows[input.dataset.qprice].cents=!valid||!v?null:Math.round(Number(v)*100);
  return valid;
 }
 function commit(input){
  if(!read(input)){total();return false}
  const row=rows[input.dataset.qprice],val=row.cents==null?null:row.cents/100;
  input.value=val==null?'':String(val).replace('.',',');
  if((b.prices?.[row.key]??null)!==val)modify(build=>{build.prices??={};if(val==null)delete build.prices[row.key];else build.prices[row.key]=val});
  return true;
 }
 function savePrices(){
  for(const input of inputs)if(!commit(input)){get('wires').open=false;input.focus();return false}
  total();return true;
 }
 inputs.forEach(input=>{
  input.onfocus=()=>input.select();
  input.oninput=()=>{read(input);total()};
  input.onchange=()=>{commit(input);total()};
  input.onkeydown=e=>{
   if(e.key!=='Enter')return;
   e.preventDefault();if(!commit(input))return;
   const active=all('tr:not([hidden]) [data-qprice]');
   const next=active[active.indexOf(input)+(e.shiftKey?-1:1)];
   if(next)next.focus();else{input.blur();arrange()}
  };
 });
 get('filter').onclick=()=>{if(!savePrices())return;missingOnly=!missingOnly;arrange();total()};
 for(const button of all('[data-qgo]'))button.onclick=()=>{if(savePrices())jump(button.dataset.qgo)};
 for(const button of all('[data-qsort]'))button.onclick=()=>{
  if(!savePrices())return;
  const key=button.dataset.qsort;
  if(ordering===key&&up){up=false;ordering=''}else{up=ordering===key;ordering=key}
  for(const h of all('[data-qsort]')){h.setAttribute('aria-pressed',String(h.dataset.qsort===ordering));h.classList.toggle('qb-up',up)}
  arrange();
 };
 total();
 get('wire-open').onclick=()=>{if(savePrices())jump('solder')};
 for(const button of all('[data-wire]'))button.onclick=()=>{if(savePrices())jump('solder',...button.dataset.wire.split('.'))};
 if(wires.errors)get('wire-filter').onclick=()=>{
  const box=d.querySelector('.qn-list'),only=box.classList.toggle('qn-filter');
  box.scrollTop=0;get('wire-filter').setAttribute('aria-pressed',String(only));
  get('wire-filter').textContent=only?'Все провода':'Только ошибки';
 };
 get('wire-csv').onclick=()=>{
  if(!savePrices())return;
  const sheet=[['Сборка','Узел','Откуда','Вывод','Куда','Площадка по схеме','Площадка по факту','Цвет HEX','Маршрут','Пайка','Ошибка'],
   ...wires.lines.map(w=>[title,w.group,w.src,w.from,w.dst,w.to,w.target,w.color,w.route,w.quality,w.issue])];
  const csv=sheet.map(row=>row.map(csvVal).join(';')).join('\r\n')+'\r\n';
  download('QUADRO-'+b.id+'-wires.csv','\ufeff'+csv,'text/csv;charset=utf-8');
 };
 get('load').onclick=()=>{if(savePrices())importJson()};
 get('json').onclick=()=>{if(savePrices())exportJson()};
 get('csv').onclick=()=>{
  if(!savePrices())return;
  const {cents,missing}=quote(rows);
  const sheet=[['Сборка','Узел','Марка / тип','Комплектующая','Количество','Единица','Масса за ед., г','Масса за строку, г','Данные о массе','Доля массы, %','Цена за ед., ₽','Сумма, ₽','Доля сметы, %','Источник'],
   ...rows.map(r=>[title,r.title,r.brand,r.name,r.qty||null,r.balance?'':r.kit?'компл.':'шт.',r.unit==null?null:precision(r.unit,5),r.mass==null?null:precision(r.mass,5),r.balance?'Игровой профиль':r.mass==null?'Нет данных':r.est?'Оценка':'Карточка',s.mass&&r.mass!=null?precision(r.mass*100/s.mass):null,r.cents==null?null:r.cents/100,r.cents==null?null:r.cents*r.qty/100,cents&&r.cents!=null?precision(r.cents*r.qty*100/cents):null,r.source]),
   [title,missing||partial?'Итого по заполненным строкам':'Итого','','','','','',precision(s.mass,5),partial?'Частичная масса':s.mod?'По расчёту':'Профиль','','',cents==null?null:cents/100,'','']];
  const csv=sheet.map(row=>row.map(csvVal).join(';')).join('\r\n')+'\r\n';
  download('QUADRO-'+b.id+'-BOM.csv','\ufeff'+csv,'text/csv;charset=utf-8');
 };
}
