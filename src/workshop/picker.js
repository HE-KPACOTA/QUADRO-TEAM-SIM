import { desk } from './dom.js';
import {stats,parts,partsName,slots,index,models,keys,n,signed,trial} from './data.js'
import {titles,num,qty,differences} from './engineering.js'
import {e,partImage,realParts} from './cards.js'
import {miniature} from './miniatures.js'
import {icon as i} from './icons.js'
import {massValue} from './composition.js'
import {copy} from './vault.js'

export const fullPool=cats=>[...cats.mine,...realParts];
export const removeReal=(b,k)=>{const a={...b,real:{...b.real}};delete a.real[k];return a};
const partID=p=>p?.id||p?.brand+'·'+p?.name;
export function preview(b,k,part,ix){
 const j=index(k),next=removeReal(b,k);next.p=[...b.p];next.p[j]=part?0:ix;
 if(part)next.real[k]=part;
 const opt=parts(next,k)[next.p[j]];
 const r=part?trial(b,part):null;
 const s=stats(next),old=stats(b);
 const feedback=differences(old.checks,s.checks,k,true);
 const delta=part?r.delta:k==='bat'&&(b.real.bat||!old.weights.bat.qty)||old.massPartial||s.massPartial||!s.full||!old.full?null:s.mass-old.mass;
 return {b:next,s,part,opt,delta,bad:feedback.bad,unknown:feedback.unknown,ix}
}
function thumbnail(k,opt,ix=0){return opt.real?partImage(opt.real,true):miniature(k,opt.color,ix%3)}
function statusLabel(v){
 const k=v.part?.kind;
 if(v.bad.length)return [i('alert',14)+'Конфликт', 'red'];
 if(v.unknown.length)return [i('info',14)+'Уточнить','amber'];
 if(k)return [i('ok',14)+'Без конфликта','green'];
 return ['Игровая',''];
}
const valueDelta=d=>d==null?'':Math.abs(d)<.005?'±0 г':signed(d)+' г';
function activeSlot(b,k,s){
 const ix=b.p[index(k)],opt=s.o[k];
 if(!opt)return '<div class="vacant">'+i('plus',17)+'Выберите деталь для установки</div>';
 const p=b.real[k],sub=p?p.summary:opt.detail;
 return '<button class="installed" data-act="'+(p?'pass':'zoom')+'"><span class="thumb-sm">'+thumbnail(k,opt,ix)+'</span><span class="prodName"><small>'+i('check',13)+'Установлено'+(p?' · '+e(p.brand):'')+'</small><b>'+e(p?.name||opt.name)+'</b><small>'+e(sub)+'</small></span>'+i(p?'info':'scan',17)+'</button>'
}
export function side(b,s,k,cats,filter,t){
 const installed=b.real[k],ix=b.p[index(k)],pool=fullPool(cats),opts=parts(removeReal(b,k),k);
 const title='<div class="between"><h2>'+i(k,21)+partsName[k]+'</h2><button class="plain" data-act="addSlot" title="Создать свою деталь" aria-label="Создать свою деталь">'+i('plus',19)+'</button></div>';
 if(t){
  const item=t.part||t.opt,q=qty(k),wt=t.part?.mass,why=t.bad[0]||t.unknown[0]||'По известным параметрам конфликтов нет';
  return title+`<div class="previewPic">${thumbnail(k,t.opt,t.ix)}<span>Примерка</span></div>
  <div class="previewName"><small>${e(t.part?.brand||'QUADRO · Игровая деталь')}</small><b>${e(item.name)}</b><small>${e(t.part?.summary||item.detail)}</small></div>
  <div class="pDelta"><div><small>${wt?'Масса '+(q>1?'×4':'детали'):'Изменение'}</small><b>${wt?num(wt*q)+' г':valueDelta(t.delta)||'—'}</b></div><div><small>${s.full?'Сборка':'Учтено'}</small><b>${massValue(s)}</b></div></div>
  <div class="cause ${t.bad.length?'red':t.unknown.length?'amber':'green'}">${i(t.bad.length?'alert':t.unknown.length?'info':'ok',18)}<span>${e(why)}</span></div>
  <div class="miniRow">${t.part?'<button data-act="passport">'+i('info',16)+'Карточка</button>':''}<button data-act="discard">Отмена</button></div>
  <button class="primary previewYes" data-act="commit">${t.bad.length?'Установить в черновик':'Установить'}${!t.bad.length&&t.delta!=null&&Math.abs(t.delta)>.05?' · '+valueDelta(t.delta):''}</button>`
 }
 const list=pool.flatMap((p,j)=>{
   if(p.kind!==k||installed&&partID(p)===partID(installed)&&p.brand===installed.brand&&JSON.stringify(p)===JSON.stringify(installed))return [];
   return [{...preview(b,k,p,0),uid:j}]
 });
 list.sort((a,c)=>Number(!!a.bad.length)-Number(!!c.bad.length)||Number(!!c.part.mine)-Number(!!a.part.mine));
 const sim=opts.flatMap((o,j)=>!installed&&ix===j?[]:[preview(b,k,null,j)]);
 const rows=(filter==='game'?sim:filter==='fit'?[...list,...sim].filter(t=>!t.bad.length):[...list,...sim]);
 const content=rows.map(t=>{
  const p=t.part,opt=t.opt,[info,col]=statusLabel(t);
  const mark=t.delta!=null?valueDelta(t.delta):p?.mass?num(p.mass*qty(k))+' г':'';
  return `<button class="cand" ${p?'data-actual="'+t.uid+'"':'data-option="'+t.ix+'"'} title="${e((p?.brand||'QUADRO')+' · '+opt.name+' · '+(t.bad[0]||t.unknown[0]||opt.detail))}">
  <span class="thumb-sm">${thumbnail(k,opt,t.ix)}</span>
  <span class="prodName"><small>${e(p?(p.mine?'Моя · ':'')+p.brand:'QUADRO')}</small><b>${e(p?.name||opt.name)}</b><span class="candNote ${col}">${info}${mark?'<em>'+mark+'</em>':''}</span></span>${i('next',15)}</button>`
 }).join('');
 const edge=(label,action,icon)=>'<button data-act="'+action+'">'+i(icon,15)+label+'</button>';
 return title+activeSlot(b,k,s)+
 '<div class="switch chooseFilter">'+[['all','Все'],['fit','Без конфликтов'],['game','Игровые']].map(([id,t])=>'<button data-filter="'+id+'" aria-pressed="'+(filter===id)+'">'+t+'</button>').join('')+'</div>'+
 '<div id="options">'+(content||'<small class="note">Замен не найдено. Измените фильтр или создайте деталь.</small>')+(k==='bat'&&filter==='game'?'<button class="more" data-act="custom">Параметры игровой АКБ</button>':'')+'</div>'+
 '<div class="miniRow">'+edge('Каталог','category','grid')+(k==='frame'||installed||ix>0?edge(k==='frame'&&!installed&&ix===0?'Сменить':'Штатная',k==='frame'&&!installed&&ix===0?'blank':'original',k==='frame'&&!installed&&ix===0?'frame':'undo'):'')+(ix>=0&&k!=='frame'?edge('Снять','remove','remove'):'')+'</div>'
}
// Build a reversible proposal. Never overwrite an installed part.
export function completePlan(b,preferReal,cats){
 let next=copy(b),items=[],candidates=fullPool(cats),m=models[b.id];
 for(const k of ['bat','fc','esc','motor','prop','cam','vtx','rx']){
  const j=index(k);if(next.p[j]>=0)continue;
  const opts=parts(next,k);
  let picked;
  if(preferReal){
   const list=candidates.filter(p=>p.kind===k).map(p=>preview(next,k,p,0)).filter(a=>!a.bad.length);
   const score=({part:p,unknown})=>{
    const power=p.cellsMax&&p.cellsMax!==m.cells?80:0;
    const mount=p.mount&&['esc','fc'].includes(k)&&p.mount!==next.real.fc?.mount?4:0;
    const kv=k==='motor'?Math.abs((p.kv||0)-m.kv)/m.kv*24:0;
    const cap=k==='bat'?Math.abs((p.cap||0)-m.cap)/m.cap*32:0;
    const dia=k==='prop'?Math.abs((p.diameter||0)-(m.propIn?m.propIn*25.4:40))*.7:0;
    const hd=['cam','vtx'].includes(k)&&(!p.system||p.system!==(m.hd?'HDZero':'Analog'))?4:0;
    const wt=m.mm===75?(p.mass||0)*.35:0;
    return power+mount+kv+cap+dia+hd+wt+unknown.length*.25
   };
   picked=list.sort((a,b)=>score(a)-score(b))[0];
  }
  if(!picked)picked=opts.map((_,ix)=>preview(next,k,null,ix)).find(a=>!a.bad.length);
  if(picked){next=picked.b;items.push({k,info:picked.opt.name,real:!!picked.part})}
  else items.push({k,info:'Подобрать вручную',skip:true})
 }
 return {next,items}
}
export function planDialog(dialog,b,cats,accept,preferReal=true){
 const {next,items}=completePlan(b,preferReal,cats),s=stats(next);
 dialog('Заполнить свободные места',`
 <p>Установленные узлы останутся на месте. После добавления можно отменить весь подбор одним действием.</p>
 <div class="switch planToggle"><button id="realplan" aria-pressed="${preferReal}">Сначала из каталога</button><button id="gameplan" aria-pressed="${!preferReal}">Игровые детали</button></div>
 <div class="plans">${items.map(a=>'<div>'+i(a.k,19)+'<span>'+titles[a.k]+(qty(a.k)>1?' ×4':'')+'</span><b>'+e(a.info)+'</b><small class="'+(a.skip?'red':a.real?'green':'')+'">'+(a.skip?'Пропущено':a.real?'Каталог':'Профиль')+'</small></div>').join('')}</div>
 <p class="note">${s.checks.unknown.length?'Параметров для сверки — '+s.checks.unknown.length+'. ':''}Подбор опирается на известные параметры. Для деталей без подходящей замены в каталоге используются варианты из игры.</p>
 <div class="actions"><button data-act="close">Отмена</button><button id="goPlan" class="primary" ${items.every(a=>a.skip)?'disabled':''}>Добавить · ${items.filter(a=>!a.skip).length}</button></div>`,true);
 desk.querySelector('#realplan').onclick=()=>planDialog(dialog,b,cats,accept,true);
 desk.querySelector('#gameplan').onclick=()=>planDialog(dialog,b,cats,accept,false);
 desk.querySelector('#goPlan').onclick=()=>accept(next)
}
