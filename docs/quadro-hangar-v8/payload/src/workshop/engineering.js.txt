import {activeCut,cutClass,cutNumber} from './cut-frame.js';
export const titles={frame:'Рама',motor:'Мотор',prop:'Пропеллер',fc:'Полётный контроллер',esc:'Регулятор ESC',cam:'FPV-камера',vtx:'Видеопередатчик',rx:'Радиоприёмник',bat:'Аккумулятор'};
export const leds={none:['Без подсветки',0,0],arm:['На лучах',16,4.6],rear:['Хвостовая',6,2.1],ring:['Кольца',48,10]};
export const trims={shoes:['Защита моторов',5.2],canopy:['Кожух камеры',3.4],mount:['Держатель антенны',2.1],guard:['Защита винтов',18]};
export const extras={gps:['Модуль GPS',6.5],buzzer:['Зуммер',2.7],cap:['Конденсатор',4.2],strap:['Второй ремень АКБ',3.6],action:['Экшн-камера',38],leads:['Доп. проводка и разъёмы',4.5],antenna:['Запасная антенна',2.3],hardware:['Проставки и крепёж',2.2]};
export const ledFx={solid:'Свет',chase:'Волна',pulse:'Дыхание'};
export const newGear=()=>({trim:{shoes:false,guard:false,mount:false,canopy:false,color:'#ff7917'},led:{type:'none',effect:'solid',color:'#00e9ff',brightness:.8,night:false},extras:{},ports:{rx:2,vtx:1,gps:3},real:{},prices:{},buildPrint:null,prints:[],stackGap:3});
export const num=f=>Number(f.toFixed(2)).toLocaleString('ru-RU');
export const qty=k=>['motor','prop'].includes(k)?4:1;
export const weightFactors={'type-r':1,void:1,pyro:.48,moth26:.115,vader:1.55,solovey:.73};
const slots=Object.keys(titles);
const installed=(b,k)=>b.p[slots.indexOf(k)]>=0;
const part=(b,k)=>b.p[slots.indexOf(k)]===0?b.real?.[k]:undefined;
const positive=v=>Number.isFinite(v)&&v>0;
const differs=(x,y)=>Math.abs(x-y)>.001;
export function ledsFor(b){
  return activeCut(b)?.plastics?.some(p=>p.attachment==='led')?{...leds,rear:['На обвесе',4,1.4/weightFactors[b.id]]}:leds
}
export function lockTrim(b,k){
 const mode=({canopy:'camera',mount:'antenna'})[k];
 return mode&&activeCut(b)?.plastics?.some(p=>p.attachment===mode)
}
export function fittings(b){
 const rows=[];
 for(const [k,[name,g]] of Object.entries(trims))if(b.trim[k]&&!lockTrim(b,k))rows.push(['trim-'+k,name,g*weightFactors[b.id],'TPU']);
 if(b.led.type!=='none'){const [type,pixels,g]=ledsFor(b)[b.led.type];rows.push(['led','LED · '+type,g*weightFactors[b.id],pixels+' RGB'])}
 for(const [k,[name,g]] of Object.entries(extras))if(b.extras[k])rows.push(['extra-'+k,name,g,'Макет']);
 for(const p of activeCut(b)?.plastics||[])rows.push(['print-fdm-'+p.id,p.name+' · № '+p.id,p.mass,p.material]);
 if(b.buildPrint)rows.push(['buildPrint',b.buildPrint.name,b.buildPrint.mass,'STL']);
 (b.prints||[]).forEach((p,i)=>{if(p)rows.push(['print-'+i,p.name,p.mass,'STL'])});
 return rows;
}
// Virtual frame tolerances for the six simulation presets, NOT measured dimensions.
// Pitch, bay W/L/H, max prop diameter, stock board heights and ESC mass estimate.
const decks={
 'type-r':[30.5,46,48,23,131,8,7.8,20],void:[30.5,46,48,23,131,8,7.8,20],
 pyro:[20,31,34,17,78,4.1,5,12],moth26:[25.5,33,33,12,40,2.5,3.8,2],vader:[30.5,50,54,30,182,9,9,25],solovey:[20,33,39,19,65,6,6,10]
};
export function bay(b,m){
 const [mount,width,length,height,prop,fc,esc,reg]=decks[b.id],f=part(b,'frame'),board=part(b,'fc'),pack=part(b,'bat');
 const yaw=b.layout?.fcYaw||0,swap=yaw===90||yaw===270;
 return {mount:f?f.mount:mount,width:f?f.bayW:width,length:f?f.bayL:length,height:f?f.bayH:height,prop:f?f.maxProp:prop,fc,esc,reg,custom:!!f,
  cells:!installed(b,'bat')?null:pack?pack.cellsMax||null:m.cells,span:f?f.wheelbase:m.mm,
  fcWidth:(swap?board?.length:board?.width)||null,fcLength:(swap?board?.width:board?.length)||null,fcYaw:yaw};
}
// The simulator knows a dry mass, not the weight of each factory part. Distribute
// that total over the existing visual estimates. Keep the known prop-kit estimate.
// Do not present the unexplained difference in the flight profile as a real pack.
const stockCache=new WeakMap();
export function allowance(b,k,m){
 if(k==='bat')return null;
 if(stockCache.has(m))return stockCache.get(m)[k];
 const scale=weightFactors[b.id];
 const draft={frame:58*scale,motor:29*scale,fc:decks[b.id][5],esc:decks[b.id][7],cam:7*scale,rx:1.1*scale,vtx:8.8*scale};
 const sum=Object.entries(draft).reduce((a,[j,v])=>a+v*qty(j),0);
 const factor=m.dryG?(m.dryG-m.pg)/sum:1;
 for(const j of Object.keys(draft))draft[j]=+(draft[j]*factor).toFixed(3);
 draft.prop=m.pg/4;
 // Let the frame absorb rounding under 0.01 g. The same values feed each
 // component's preview and the assembly's bill of materials.
 if(m.dryG)draft.frame=+(m.dryG-Object.entries(draft).reduce((a,[j,v])=>j==='frame'?a:a+v*qty(j),0)).toFixed(6);
 stockCache.set(m,draft);
 return draft[k];
}
export function derive(b,k,m,real,stock){
 const ref=allowance(b,k,m),d=!positive(real.mass)||ref==null?0:(real.mass-ref)*qty(k);
 const hd=real.system?real.system==='HDZero':m.hd;
 return {...stock,name:[real.brand,real.name].filter(Boolean).join(' '),detail:real.summary||real.brand,color:real.color||'#38717e',d,hd,cap:real.cap||stock.cap,real};
}
export const portNames={rx:'Приёмник · CRSF',vtx:'Видео / OSD',gps:'GPS'};
export function routing(b){
 const exists=installed(b,'fc'),fc=part(b,'fc');
 const explicit=Array.isArray(fc?.uartIds)&&fc.uartIds.length>0;
 const available=!exists?[]:explicit?[...new Set(fc.uartIds)]:Array.from({length:Math.min(12,fc?fc.uart||0:4)},(_,j)=>j+1);
 const active=['rx','vtx',...(b.extras.gps?['gps']:[])].filter(k=>k==='gps'||installed(b,k));
 const conflicts=exists?active.filter(k=>active.some(j=>j!==k&&b.ports[j]&&b.ports[k]===b.ports[j])):[];
 const bad=available.length?active.filter(k=>!b.ports[k]||!available.includes(b.ports[k])):[];
 // Illustrative 5V loads for the UI, not bench measurements. The base includes peripherals.
 const ledAmps=ledsFor(b)[b.led.type][1]*.045*b.led.brightness,baseAmps=exists?.45:0;
 const peripheralAmps=(b.extras.gps?.085:0)+(b.extras.buzzer?.06:0);
 const amps=+(baseAmps+ledAmps+peripheralAmps).toFixed(7);
 const bec=!exists?null:fc?fc.bec??null:2;
 return {available,active,conflicts,bad,amps,bec,ledAmps,baseAmps,peripheralAmps,uncertain:!exists||!!fc&&!explicit};
}

const norm=s=>typeof s==='string'?s.trim().replace(/[\s._-]/g,'').toUpperCase():'';
const xt=s=>norm(s).match(/^XT(30|60|90)(?:H|U|S|I)?(?:F|M|FEMALE|MALE)?$/)?.[1];
function video(b,m,k){
 if(!installed(b,k))return null;
 const p=part(b,k);
 if(p)return ['HDZero','Analog'].includes(p.system)?p.system:null;
 return (b.p[slots.indexOf(k)]===1?!m.hd:m.hd)?'HDZero':'Analog';
}
export function audit(b,m){
 const D=bay(b,m),route=routing(b),bad=[],unknown=[],good=[];
 const fail=(k,t)=>bad.push([k,t]),ask=(k,t)=>unknown.push([k,t]),pass=(k,t)=>good.push([k,t]);
 const on=k=>installed(b,k),real=Object.fromEntries(slots.map(k=>[k,part(b,k)]).filter(x=>x[1]));
 const {frame,fc,esc,motor,prop,bat,cam,vtx,rx}=real;
 const check=(test,k,yes,no)=>test?pass(k,yes):fail(k,no);
 const step=k=>real[k]?real[k].mount:decks[b.id][0];
 for(const [k,p] of Object.entries(real)){
  if(p.mass==null)fail(k,'Для полёта укажите массу детали');
  else if(!positive(p.mass))fail(k,'Масса должна быть положительной');
  if(p.voltageMin&&p.voltageMax&&p.voltageMin>p.voltageMax)fail(k,'Минимальное напряжение выше максимального');
  if(p.cellsMin&&p.cellsMax&&p.cellsMin>p.cellsMax)fail(k,'Неверный диапазон числа ячеек');
 }
 if(frame){
  if(!frame.wheelbase)ask('frame','Не указана диагональ рамы');
  else if(!cutClass(b,m))ask('frame','Другая диагональ · только свободный полёт');
  if([['bayW','width'],['bayL','length'],['bayH','height']].some(([inside,out])=>positive(frame[out])&&frame[inside]>frame[out]))
    fail('frame','Внутренний отсек больше рамы');
  if(activeCut(b))pass('frame','Рама из DXF · '+b.cutFrame.items.length+' дет. · '+cutNumber(frame.mass)+' г · база '+cutNumber(frame.wheelbase)+' мм');
  else ask('frame','Крепёж и форма рамы требуют сверки');
 }
 for(const k of ['fc','esc']){
  if(!on(k))continue;
  const p=real[k],spacing=step(k);
  if(!spacing||!D.mount)ask(k,'Шаг креплений платы или рамы');
  else check(!differs(spacing,D.mount),k,'Крепление '+num(spacing)+' мм','Шаг '+num(spacing)+' мм, на раме '+num(D.mount)+' мм');
  if(!p){
   if(frame)ask(k,'Габариты штатной платы в новой раме');
   continue;
  }
  const w=k==='fc'?D.fcWidth:p.width,l=k==='fc'?D.fcLength:p.length;
  if((w&&D.width&&w>D.width)||(l&&D.length&&l>D.length)){
   const rotated=k==='fc'&&w&&l&&l<=D.width&&w<=D.length;
   fail(k,'Плата не входит в отсек по '+(w>D.width?'ширине':'длине')+(rotated?' · поверните её на 90°':''));
  }else if(!w||!l||!D.width||!D.length)ask(k,'Габариты отсека или платы');
  else pass(k,'Плата в пределах отсека '+num(D.width)+' × '+num(D.length)+' мм');
  if(p.mount&&[p.width,p.length].some(side=>side&&p.mount+(p.hole||0)>side+.001))fail(k,'Отверстия выходят за границу платы');
  if(p.hole&&frame?.hole&&differs(p.hole,frame.hole))ask(k,'Диаметры отверстий различаются · сверьте втулки');
  if(!p.height)ask(k,'Высота платы');
 }
 if(on('fc')&&on('esc')&&!D.mount&&step('fc')&&step('esc')&&differs(step('fc'),step('esc')))fail('fc','Платы имеют разный шаг крепления в стеке');
 const fh=fc?fc.height:D.fc,eh=esc?esc.height:D.esc;
 const stack=on('fc')&&on('esc')&&fh&&eh&&Number.isFinite(b.stackGap)?+(fh+eh+b.stackGap).toFixed(5):null;
 const clearance=stack!=null&&D.height?+(D.height-stack).toFixed(5):null;
 if(clearance==null){
  ask('fc','Недостаточно данных о стеке');
  for(const [k,h] of [['fc',fh],['esc',eh]])if(on(k)&&D.height&&h>D.height)fail(k,'Высота платы превышает размер отсека');
 }
 else if(clearance<0)fail('fc','Стек выше отсека на '+num(-clearance)+' мм');
 else pass('fc','Запас по высоте '+num(clearance)+' мм');
 if(on('fc')&&on('esc')&&b.stackGap===0)ask('fc','Нулевой зазор · проверьте изоляцию и выступы');
 if((fc||esc)&&on('fc')&&on('esc'))ask(fc?'fc':'esc','Распиновка шлейфа между FC и ESC');

 if(bat){
  if(!D.cells)fail('bat','Число ячеек батареи');
  else check(D.cells===m.cells,'bat','Профиль '+m.cells+'S','Профиль рассчитан на '+m.cells+'S, выбрано '+D.cells+'S');
  if(!Number.isInteger(bat.cap)||bat.cap<1||bat.cap>20000)fail('bat','Ёмкость АКБ для SITL · 1–20 000 мА·ч');
  if(bat.plug&&esc?.plug){
   if(xt(bat.plug)&&xt(esc.plug)&&xt(bat.plug)!==xt(esc.plug))fail('bat','Силовые разъёмы XT'+xt(bat.plug)+' и XT'+xt(esc.plug)+' несовместимы');
   else if(norm(bat.plug)===norm(esc.plug))pass('bat','Совпадают обозначения силового разъёма');
   else ask('bat','Разные обозначения разъёмов · уточните силовой кабель');
  }else ask('bat','Тип силового разъёма и кабеля');
  ask('bat','Фиксация и зазоры аккумулятора');
 }
 for(const k of ['fc','esc','motor']){
  const p=real[k]; if(!p)continue;
  const {cellsMin:lo,cellsMax:hi}=p;
  if(!D.cells)ask(k,'Не задана батарея для проверки питания');
  else if((lo&&D.cells<lo)||(hi&&D.cells>hi))fail(k,'Питание '+(lo===hi?lo+'S':lo&&hi?lo+'–'+hi+'S':lo?'от '+lo+'S':'до '+hi+'S')+', в сборке '+D.cells+'S');
  else if(!lo||!hi)ask(k,'Уточните диапазон питания в S');
  else pass(k,'Допустимо питание '+D.cells+'S');
 }
 if(on('motor')&&(motor||frame)){
  if(motor?.mount&&frame?.motorMount)check(!differs(motor.mount,frame.motorMount),'motor','Шаг мотора совпадает','Шаг крепления мотора не совпадает с рамой');
  else ask('motor','Крепление мотора на луче');
 }
 if(on('esc')&&on('motor')&&(motor||prop||bat||esc)){
  const maxAmps=esc?esc.amps:m.esc+(b.p[4]===1?(m.mm===75?2:10):0);
  if(motor?.amps&&maxAmps)check(motor.amps<=maxAmps,'esc','Ток на канал в пределах номинала','Ток мотора выше номинала канала ESC');
  else ask('esc','Ток мотора с выбранными винтами и АКБ');
 }
 if(on('prop')&&(prop||frame)){
  const diameter=prop?prop.diameter:m.propIn?m.propIn*25.4:b.id==='moth26'?40:null;
  if(diameter&&D.prop)check(diameter<=D.prop+.001,'prop','Диаметр в пределах рамы','Винт больше допуска '+num(D.prop)+' мм');
  else ask('prop','Диаметр и зазор винта');
 }
 if(on('motor')&&on('prop')&&(prop||motor)){
  if(motor?.shaft&&prop?.shaft)check(!differs(motor.shaft,prop.shaft),'prop','Диаметры вала и ступицы совпадают','Отверстие винта и вал различаются');
  else ask('prop','Посадка винта на вал');
 }
 const cameraSystem=video(b,m,'cam'),vtxSystem=video(b,m,'vtx');
 const mismatch=!!cameraSystem&&!!vtxSystem&&cameraSystem!==vtxSystem;
 const videoUnknown=(on('cam')&&!cameraSystem)||(on('vtx')&&!vtxSystem);
 if(cameraSystem&&vtxSystem&&!mismatch)pass('vtx','Видеосистема совпадает · '+cameraSystem);
 for(const [k,p] of [['cam',cam],['vtx',vtx],['rx',rx]]){
  if(!p)continue;
  if(k!=='rx'&&!video(b,m,k))fail(k,'Видеосистема не указана');
  if(p.voltageMin&&p.voltageMax)ask(k,'Сверьте линию питания · '+num(p.voltageMin)+(p.voltageMin===p.voltageMax?'':'–'+num(p.voltageMax))+' В');
  else ask(k,'Линия питания модуля');
 }
 if((cam||vtx)&&on('cam')&&on('vtx')){
  if(cam?.plug&&vtx?.plug&&norm(cam.plug)===norm(vtx.plug))pass('vtx','Обозначения разъёмов совпадают');
  else ask('vtx',cam?.plug&&vtx?.plug?'Различаются разъёмы видео · сверьте кабель':'Тип кабеля между камерой и передатчиком');
 }
 if(vtx)ask('vtx','Отдельная площадка и крепление передатчика');
 if(rx&&norm(rx.protocol)!=='CRSF')ask('rx','Протокол приёмника и вход контроллера');
 if(on('fc')){
  if(route.conflicts.length)fail('ports','Один UART назначен двум устройствам');
  if(fc?.uartIds&&fc.uart&&fc.uartIds.length>fc.uart)fail('fc','Список UART длиннее заявленного количества');
  if(!route.available.length)ask('ports','Список UART платы');
  else if(route.active.length>route.available.length)fail('ports','Не хватает UART · отключите модуль или смените плату');
  else if(route.bad.length)fail('ports','Назначьте доступные UART');
  else if(!route.conflicts.length)pass('ports','Порты не повторяются');
  if(route.uncertain&&route.available.length)ask('ports','Уточните номера доступных UART');
  if(b.led.type!=='none'&&fc&&fc.led!==true)(fc.led===false?fail:ask)('led',fc.led===false?'У платы нет выхода LED':'Наличие выхода LED');
  if(route.bec==null)ask('ports','Лимит тока 5 В');
  else if(route.amps>route.bec)fail(route.ledAmps?'led':'ports','Превышен бюджет линии 5 В');
  else pass('ports','Расчётная нагрузка 5 В в пределах лимита');
 }
 const prints=(b.buildPrint?1:0)+(b.prints?.length||0);
 const plastics=activeCut(b)?.plastics||[];
 if(plastics.length){
  pass('trim','Напечатанные детали · '+plastics.length+' шт. · '+cutNumber(plastics.reduce((v,p)=>v+p.mass,0))+' г');
  if(plastics.some(p=>p.model&&!globalThis.printGeometry?.(p.model)?.length))ask('trim','Модель STL отсутствует в этой сессии. Показаны доступные детали, масса сохранена.');
  if(new Set(plastics.filter(p=>p.attachment).map(p=>p.attachment)).size<plastics.filter(p=>p.attachment).length)ask('trim','Повторное назначение. Камера, антенна и LED используют первое место своего типа.');
 }
 if(prints)ask('trim','Зазоры моделей STL · '+prints+' шт.');
 if(b.trim.guard||b.led.type==='ring')ask(b.trim.guard?'trim':'led','Зазор между винтами и обвесом');
 return {bad,unknown,good,route,clearance,stack,D,mismatch,videoUnknown};
}

// Non-mutating projection. Keep the same replacement semantics as the workbench.
export function preview(b,p){
 const j=slots.indexOf(p?.kind);
 if(j<0)throw new TypeError('Неизвестный тип детали');
 const next={...b,p:[...b.p],real:{...b.real,[p.kind]:p}};
 next.p[j]=0;if(p.kind==='frame'&&!activeCut(next))delete next.cutFrame;
 return next;
}
export function differences(prev,next,k,includeSlot=false){
 const pick=(group,include)=>next[group].filter(([key,msg])=>
   (include&&key===k)||!prev[group].some(([oldKey,oldMsg])=>key===oldKey&&msg===oldMsg)
 ).map(([key,msg])=>key===k?msg:(titles[key]||({ports:'Порты',led:'Подсветка',trim:'Обвес'})[key])+' · '+msg);
 const bad=pick('bad',includeSlot);
 if(next.mismatch&&(!prev.mismatch||includeSlot&&['cam','vtx'].includes(k)))bad.push('Камера и передатчик используют разные видеосистемы');
 return {bad,unknown:pick('unknown',true),good:pick('good',true)};
}
export function fit(b,p,m){
 return differences(audit(b,m),audit(preview(b,p),m),p.kind,true);
}
