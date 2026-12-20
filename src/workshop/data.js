import {circuit} from './net.js'
import {newGear,fittings,derive,audit,qty,allowance,preview,differences} from './engineering.js';
import {droneSpec} from '../fleet/specs.js';
import {videoProfile} from '../betaflight/videoProfile.js';
export const slots={frame:'Рама',motor:'Моторы',prop:'Пропеллеры',fc:'Полётный контроллер',esc:'Регулятор ESC',cam:'Камера',vtx:'Видеопередатчик',rx:'Приёмник',bat:'Аккумулятор'};
export const keys=Object.keys(slots);
export const partsName={...slots,fc:'Контроллер',esc:'Регулятор',vtx:'Передатчик'};
const base={
 'type-r':['TYPE-R','Гоночный',1750,60,500,'#ff7917',1250,1800,18,4],
 void:['VOID','Гоночный',1750,60,500,'#8e63cb',1250,1800,18,4],
 pyro:['PYRO','Спек-класс',3300,20,250,'#08aca5',450,750,7,2],
 moth26:['MOTH26','Микродрон',20500,6,250,'#d72c49',400,600,1.3,1],
 vader:['VADER','Гоночный',600,45,250,'#505869',2000,2700,34,6],
 solovey:['Соловей','Учебный',2100,40,250,'#8ebc1c',1300,1800,15,3]
};
export const ids=Object.keys(base);
export const red='#e20b26';
export const models=Object.fromEntries(ids.map(id=>{
 const [name,style,kv,esc,hz,color,small,large,pg,unit]=base[id],s=droneSpec(id);
 return [id,{...s,name,style,kv,esc,hz,color,small,large,pg,unit,cap:s.capacityMah||1500,prop:s.propIn?s.propIn+'″':id==='moth26'?'40 мм':'Учебные',hd:videoProfile(id).hd}];
}));
export const mode=hd=>hd?'HDZero':'Аналог';
export const osd=hd=>hd?'53 × 20':'30 × 16';
export const classOf=m=>m.mm?m.mm+' мм':'Без класса';
export const n=a=>Number(a.toFixed(1)).toLocaleString('ru-RU');
export const signed=a=>a>0?'+'+n(a):n(a);
export const init=(id,blank=false)=>({...newGear(),id,p:keys.map((k,i)=>blank&&i>0?-1:0),name:'',custom:null});
export const index=k=>keys.indexOf(k);
export function parts(b,k){
 const m=models[b.id], c=m.color,u=m.unit,q=m.cells+'S',kv=m.kv, size=m.prop,pg=m.pg;
 const opt=(name,detail,color,d=0,extra={})=>({name,detail,color,d,...extra});
 const video=(hd,cam)=>opt((cam?'FPV ':'')+(hd?'HDZero':'Analog'),cam?(hd?'Цифровая камера':'Камера PAL'):(hd?'720p60 · 53 × 20':'PAL · 30 × 16'),hd?'#4769da':'#ce5528',hd===m.hd?0:(hd?1:-1)*u*(cam?.3:.8),{hd});
 const pack=(cap,color,d,name)=>opt(name||q+' · '+cap+' мА·ч',name?q+' · '+cap+' мА·ч':(d===0?'Штатный':d>0?'Больше ёмкость':'Облегчённый'),color,d,{cap});
 const options={
  frame:[opt(m.name,classOf(m)+' · '+m.style,c),opt(m.name+' Light','Лёгкая рама','#198f9b',-u*2),opt(m.name+' Pro','Усиленная рама','#285aca',u*2)],
  motor:[opt(kv+' KV','4 мотора · '+q,c),opt(Math.round(kv*1.1/10)*10+' KV','4 мотора · отклик','#2872ca',u,{pull:1.074,cost:1.1}),opt(Math.round(kv*.9/10)*10+' KV','4 мотора · экономия','#9080ca',-u,{pull:.91,cost:.92})],
  prop:[opt('Race · '+size,'3 лопасти · '+n(pg)+' г',c), opt('Flow · '+size,'3 лопасти · '+n(pg*.8)+' г','#1379cb',-pg*.2,{cost:.94,pull:.94}),opt('Grip · '+size,'3 лопасти · '+n(pg*1.12)+' г','#24ac86',pg*.12,{cost:1.085,pull:1.05})],
  fc:[opt('QUADRO FC','Betaflight SITL','#346556'),opt('QUADRO FC Lite','Компактная плата','#4a5484',-u*.28)],
  esc:[opt('4 в 1 · '+m.esc+' А',q+' · на канал','#384460'),opt('4 в 1 · '+(m.esc+(m.mm===75?2:10))+' А','Запас по току','#136a6e',u*.37)],
  cam:[video(m.hd,true),video(!m.hd,true)],
  vtx:[video(m.hd,false),video(!m.hd,false)],
  rx:[opt('ELRS · '+m.hz+' Гц','CRSF · 2,4 ГГц','#267969'),opt('ELRS · '+(m.hz===250?500:250)+' Гц','CRSF · 2,4 ГГц','#675697',-u*.11)],
  bat:[pack(m.cap,c,0),pack(m.small,'#0c8e79',-u*4),pack(m.large,'#3379ca',u*8)]
 }[k];
 if(k==='bat'&&b.custom) options.push(pack(b.custom.cap,'#ac3a88',b.custom.d,b.custom.label));
 if(b.real?.[k]) options[0]=derive(b,k,m,b.real[k],options[0]);
 return options;
}
export function other(b,k) {
 const m=models[b.id];
 if(k==='prop'||k==='frame'){
   const t=m.mm===330?'MOTH26 · 40 мм':'VADER · 7″';
   return {name:t,detail:k==='frame'?'Нужна новая сборка':m.mm===330?'Не подходит ступица':'Винты заденут друг друга',color:'#717681'};
 }
 if(k==='bat')return {name:m.cells===6?'PYRO · 3S':'VOID · 6S',detail:'Для этой сборки нужно '+m.cells+'S',color:'#647386'};
 return {name:'Другой формат',detail:'Не подходит крепление',color:'#566175'};
}
const roundMass=v=>+v.toFixed(6);
export function stats(b){
 const m=models[b.id],o={},weights={},extra=fittings(b);
 const checks=audit(b,m),{mismatch,videoUnknown}=checks;
 // Use one mass ledger for the workbench, comparison and bill of materials.
 const stock={};
 for(const k of keys)if(k!=='bat')stock[k]=allowance(b,k,m);
 const dryBase=roundMass(Object.entries(stock).reduce((sum,[k,u])=>sum+u*qty(k),0));
 let residual=0,massPartial=false;
 for(const [i,k] of keys.entries()){
  const a=o[k]=parts(b,k)[b.p[i]],count=a?qty(k):0;
  let unit=null,estimated=false;
  if(a?.real){
   if(Number.isFinite(a.real.mass)&&a.real.mass>0)unit=a.real.mass;
   else massPartial=true;
  }else if(a&&k==='bat'){
   // No pack measurement is available. The residual is tied to the simulation
   // profile only while this stock pack (or one of its delta variants) is present.
   estimated=true;
   residual=roundMass(m.massG-dryBase+a.d);
   if(residual<=0){
    checks.bad.push(['bat','Поправка массы выходит за пределы профиля']);
    residual=0;massPartial=true;
   }
  }else if(a){
   unit=roundMass(stock[k]+a.d/count);estimated=true;
   if(unit<=0){checks.bad.push([k,'Масса детали должна быть положительной']);unit=null;massPartial=true}
  }
  weights[k]={unit,qty:count,total:unit==null?null:a?.real?.cutId?unit:roundMass(unit*count),estimated};
 }
 const cutOnly=!!o.frame?.real?.cutId&&!extra.length&&keys.slice(1).every(k=>!o[k]);
 const mass=cutOnly?o.frame.real.mass:roundMass(extra.reduce((v,r)=>v+r[2],0)+residual+keys.reduce((sum,k)=>sum+(weights[k].total??0),0));
 const documented=keys.every(k=>o[k]?.real&&weights[k].unit!=null);
 const full=keys.every(k=>o[k]);
 const estimateOK=full&&mass>0&&!massPartial&&!['motor','prop','bat','frame'].some(k=>o[k]?.real);
 const power=(o.motor?.pull||1)*(o.prop?.pull||1);
 const ratio=estimateOK?m.thrustToWeight*m.massG*power/mass:0;
 const factor=estimateOK?((o.bat?.cap||m.cap)/m.cap)*Math.pow(m.massG/mass,1.18)/((o.motor?.cost||1)*(o.prop?.cost||1)):0;
 const t=[m.raceMin*factor,m.calmMin*factor];
 const harness=circuit(b);
 return {circuit:harness,o,mass,ratio,t,weights,residual,massPartial,documented,estimateOK,full,mismatch,videoUnknown,checks,
  ok:full&&harness.ok&&!mismatch&&!checks.bad.length&&mass>0,num:keys.filter(k=>o[k]).length,
  mod:extra.length>0||keys.some(k=>o[k]?.real)||b.p.some(i=>i>0),delta:roundMass(mass-m.massG)};
}
export function trial(b,p){
 const prev=stats(b),next=stats(preview(b,p));
 const {bad,unknown,good}=differences(prev.checks,next.checks,p.kind);
 const old=prev.weights[p.kind],item=next.weights[p.kind];
 // The stock battery's residual is not a measured weight. Do not present its
 // difference from a catalog pack as a physical mass saving.
 const delta=item.total==null||old.qty&&old.total==null?null:roundMass(item.total-(old.total??0));
 return {next,prev,bad,unknown,good,delta};
}
