import { desk } from './dom.js';
import {activeCut} from './cut-frame.js';
import {trims,lockTrim,weightFactors,num} from './engineering.js';
import {icon as i} from './icons.js';
import {printDialog} from './print.js';
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const hex=c=>/^#[a-f0-9]{6}$/i.test(c)?c:'#ff7917';
const colors=['#ff7917','#ff1e3d','#eb35ae','#864aff','#206bff','#00e9ff','#03babb','#a6fc1d','#fafafa','#292d37'];
const all=b=>[b.buildPrint,...(b.prints||[])].filter(Boolean).slice(0,4);
function apply(b,items){
 b.buildPrint=items[0]||null;
 b.prints=items.slice(1,4);
}
const paths={
 shoes:'M5 10 20 3l18 6v14l-17 8-16-7zM5 10l16 7 17-8M21 17v14M11 7l17 7m3-8L13 13',
 canopy:'M3 25 6 9 14 4h16l8 6 2 14-9 5-6-4V14H14v12l-5 3ZM7 9h20l4 4 1 16m-4-20 5-3',
 mount:'M5 21 22 14l17 6v5l-17 6-17-5ZM5 21l17 6 17-7M14 18V7l5-3 10 3v11l-5 2-10-2M14 7l10 3 5-3m-5 3v10',
 guard:'M3 12c0-12 37-12 37 0s-37 12-37 0zm0 0v9c0 12 37 12 37 0v-9M5 17l12-5m10 0 11 5M21 3v6m-5 2c0-3 11-3 11 0s-11 3-11 0z'
};
const actionIcon=type=>'<svg width="16" height="16" class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(type==='edit'?'M15 5l4 4M3 21l5-1L21 7a2 2 0 0 0-5-5L4 15z':'M3 16V4a1 1 0 0 1 1-1h12m-7 5h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z')+'"/></svg>';
const css=`
#qtm{display:flex;flex-direction:column;gap:clamp(7px,1.25vh,13px);width:100%;min-width:0;max-height:61vh}
#qtm .qtmhead{display:flex;align-items:center;justify-content:space-between;gap:5px}
#qtm h2{font-size:clamp(18px,1.45vw,22px);gap:7px}
#qtm .qtmtotal{font-size:12px;white-space:nowrap;color:#526074;border-radius:6px;padding:4px 7px;background:#f1f3f6}
#qtm .stackList{grid-template-columns:minmax(0,1fr);gap:5px}
#qtm .thing{padding:3px 8px;display:grid;grid-template-columns:37px minmax(0,1fr) 18px;width:100%;gap:7px;min-height:clamp(40px,5.55vh,51px);font-size:clamp(12.5px,1.01vw,14px)}
#qtm .thing small{font-size:11.5px}
#qtm .thing b,#qtm .qtminfo b,#qtm .qtminfo small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#qtm .palette{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));align-items:center;justify-items:center;gap:5px;padding:3px}
#qtm .palette>*{width:100%;max-width:23px}
#qtm .palette input{height:auto}
#qtm .palette button:focus-visible{outline-offset:3px}
#qtm .qtmstl{border-top:1px solid var(--line);padding-top:8px;display:flex;align-items:center;justify-content:space-between;gap:5px}
#qtm .qtmstl b{font-size:14px}
#qtm .qtmstl span{font-size:12px;font-weight:650;color:var(--grey);white-space:nowrap}
#qtm .qtmstl button{min-height:31px;font-size:13px;padding:5px 8px;gap:4px}
#qtm .qtmstl button:disabled{background:#f1f3f6;color:var(--grey);border-color:#e4e9ef}
#qtm .qtmscroll{min-height:50px;min-width:0;overflow:auto;scrollbar-width:thin;overscroll-behavior:contain}
#qtm .qtmrow{display:grid;min-width:0;grid-template-columns:minmax(0,1fr) 28px 28px;gap:3px;align-items:center;padding:1px 3px 1px 0}
#qtm .qtmrow+.qtmrow{border-top:1px solid #e6e9ef}
#qtm .qtmrow button{min-height:30px;font-size:13px;gap:7px;padding:3px;border:0;border-radius:6px;color:#535d70}
#qtm .qtmrow button:hover:enabled{color:var(--red)}
#qtm .qtmrow button:disabled{opacity:.35}
#qtm .qtmrow .qtmedit{min-width:0;display:grid;grid-template-columns:11px minmax(0,1fr) 17px;text-align:left;justify-content:stretch;min-height:43px;letter-spacing:-.01em}
#qtm .qtmedit:not(:hover) b{color:var(--ink)}
#qtm .qtminfo{min-width:0}
#qtm .qtminfo small{font-size:11.5px;line-height:1.35}
#qtm .qtmdot{height:20px;align-self:center;background:var(--tint);border-radius:3px;border:1px solid #23384e20}
#qtm .qtmempty{font-size:12.5px;color:var(--grey);line-height:1.45;overflow-wrap:anywhere}
@media(min-width:861px) and (max-height:820px){#qtm{gap:7px;max-height:59vh}#qtm .thing{min-height:38px;font-size:13px;padding-block:2px;line-height:1.15}#qtm .thing small{font-size:11px}#qtm .thing svg{max-height:29px}#qtm .stackList{gap:4px}}
@media(min-width:861px) and (max-width:1020px){#qtm .thing{grid-template-columns:29px minmax(0,1fr) 17px;padding-inline:5px;font-size:12.5px}#qtm .thing .sketch svg{width:30px}#qtm .palette{gap:4px}#qtm h2{font-size:17px}#qtm .qtmtotal{padding:3px;font-size:11px}}
@media(max-width:860px){#qtm{max-height:none}#qtm .thing{min-height:45px;font-size:13px}#qtm .qtmrow .qtmedit{min-height:47px}#qtm .qtmrow{grid-template-columns:minmax(0,1fr) 36px 36px}}
`;
export function trimPanel(b){
 const t=b.trim,c=hex(t.color),items=all(b);
 const prints=activeCut(b)?.plastics||[];
 let sum=[...prints,...items].reduce((s,o)=>s+o.mass,0);
 const bases=Object.entries(trims).map(([k,[name,g]])=>{
   const mass=g*weightFactors[b.id];
   if(lockTrim(b,k))return '<button class="thing" disabled title="Уже установлено на раме"><span>'+i('check',16)+'</span><span><b>'+esc(name)+'</b><small>Печатная деталь на раме</small></span></button>';
   if(t[k])sum+=mass;
   return '<button class="thing" data-thing="'+k+'" aria-pressed="'+!!t[k]+'" title="'+esc(name)+'"><span class="sketch"><svg viewBox="0 0 44 34" height="32" width="38" aria-hidden="true"><path fill="'+c+'" fill-opacity=".4" stroke="#374253" stroke-width="1.5" stroke-linejoin="round" d="'+paths[k]+'"/></svg></span><span><b>'+esc(name)+'</b><small>≈ '+num(mass)+' г'+(['shoes','guard'].includes(k)?' · 4 шт.':'')+'</small></span><i class="tick">'+i('check',14)+'</i></button>'
 }).join('');
 const palette=colors.map(v=>'<button data-rgb="'+v+'" style="--s:'+v+'" aria-label="Цвет '+v+'" aria-pressed="'+(v===c)+'"></button>').join('');
 const rows=items.map((o,j)=>{
   const label=esc(o.name);
   return '<div class="qtmrow"><button class="qtmedit" data-editprint="'+j+'" title="Изменить · '+label+'" aria-label="Изменить · '+label+'"><i class="qtmdot" style="--tint:'+hex(o.color)+'"></i><span class="qtminfo"><b>'+label+'</b><small>'+num(o.mass)+' г · '+num(o.scale*100)+'%'+(o.mirror?' · зеркало':'')+'</small></span>'+actionIcon('edit')+'</button>'+
   '<button data-copyprint="'+j+'" '+(items.length>=4?'disabled':'')+' title="Дублировать" aria-label="Дублировать · '+label+'">'+actionIcon('copy')+'</button>'+
   '<button data-dropprint="'+j+'" '+(j===0?'data-act="unprint"':'')+' title="Снять с рамы" aria-label="Снять с рамы · '+label+'">'+i('remove',16)+'</button></div>';
 }).join('');
 return '<style>'+css+'</style><section id="qtm"><div class="qtmhead"><h2>'+i('trim',20)+'Обвесы</h2><b class="qtmtotal" title="Общая масса обвесов с деталями STL">≈ '+num(sum)+' г</b></div>'+
 (prints.length?'<details><summary style="cursor:pointer;font-size:12px">На раме · '+num(prints.reduce((v,p)=>v+p.mass,0))+' г</summary><div style="max-height:110px;overflow:auto">'+prints.map(p=>'<p class="qtmempty"><b style="color:'+p.color+'">■</b> '+esc(p.name)+' · '+esc(p.material)+' · '+num(p.mass)+' г</p>').join('')+'</div></details>':'')+
 '<div class="stackList">'+bases+'</div><div class="pw"><b>Цвет штатных деталей</b><small>'+c.toUpperCase()+'</small></div><div class="palette">'+palette+'<input type="color" id="swatch" aria-label="Свой цвет обвесов" value="'+c+'"></div>'+
 '<div class="qtmstl"><b>Примерка STL &nbsp;<span>'+items.length+' / 4</span></b><button data-act="print" class="outline" '+(items.length>=4?'disabled':'')+'>'+i('plus',15)+'Добавить</button></div>'+
 (items.length?'<div class="qtmscroll">'+rows+'</div>':'<p class="qtmempty">Загрузите модель с диска или примерьте готовый образец. Каждую деталь можно повернуть и отразить.</p>')+'</section>';
}
export function editPrint(dialog,b,modify,j=-1){
 const items=all(b);
 if(j===-1?items.length>=4:!items[j])return;
 const prev=items.filter((o,n)=>n!==j);
 const opts={...b,buildPrint:items[j]||null,prints:[],otherPrints:prev};
 printDialog(dialog,opts,o=>{
   desk.querySelector('#qprint')?.closest('dialog')?.close();
   modify(a=>{
     const list=all(a);
     if(j===-1&&list.length<4)list.push(o);
     else if(j>=0&&list[j])list[j]=o;
     apply(a,list);
   });
   const row=desk.querySelector('[data-editprint="'+(j===-1?items.length:j)+'"]');
   if(row){
     const list=row.closest('.qtmscroll');
     list.scrollTop+=Math.max(0,row.getBoundingClientRect().bottom-list.getBoundingClientRect().bottom);
   }
 });
}
function duplicate(a,j){
 const items=all(a),o=items[j];
 if(items.length===4||!o)return;
 const suffix=' · '+(items.length+1),copy={...o,name:o.name.slice(0,42-suffix.length)+suffix};
 // Pair side-mounted parts by reflection in the central YZ plane.
 const free=x=>Math.abs(x)<=360&&!items.some(m=>Math.abs(m.x-x)<.05&&m.y===o.y&&m.z===o.z);
 if(free(-o.x)){
   copy.x=-o.x;copy.mirror=!o.mirror;copy.ry=-o.ry;copy.rz=-o.rz;
 }else{
   const offset=Math.min(75,Math.max(3,Math.round(39*o.scale)));
   copy.x=[1,-1,2,-2,3,-3].map(n=>n*offset).find(free)??0;
 }
 items.push(copy);apply(a,items);
}
export function trimBind(el,b,dialog,modify){
 const listen=(name,fn)=>el.querySelectorAll('[data-'+name+']').forEach(button=>{
  button.onclick=event=>{event.stopPropagation();fn(Number(button.dataset[name]))};
 });
 listen('editprint',j=>editPrint(dialog,b,modify,j));
 listen('copyprint',j=>{
  modify(a=>duplicate(a,j));
  const box=el.querySelector('.qtmscroll');
  if(box)box.scrollTop=box.scrollHeight;
 });
 listen('dropprint',j=>modify(a=>{const items=all(a);items.splice(j,1);apply(a,items)}));
}
