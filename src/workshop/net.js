// Named logical connectors for the simulator. The coordinates and signal set
// are illustrative. No physical target pinout or power rating is implied.
export const palette=['#ed253d','#171d29','#ffc814','#13af6c','#1d77ef','#ff8124','#a15af4','#00c2cc','#ffffff'];
export const qualityNames={good:'Норма',cold:'Непропай',bridge:'Перемычка',burnt:'Перегрев'};
export const routeNames={direct:'Напрямую',left:'Слева',right:'Справа'};
export const deviceNames={rx:'Приёмник',fc:'Контроллер',esc:'Регулятор ESC',bat:'Питание АКБ',cam:'Камера',vtx:'Видеопередатчик',led:'Подсветка',gps:'GPS',cap:'Конденсатор',buzzer:'Зуммер',motor:'Мотор'};
const slots=['frame','motor','prop','fc','esc','cam','vtx','rx','bat'];
const [red,black,yellow,green,blue,orange,purple,cyan,white]=palette;
const groupIds=['rx','bat','stack','m1','m2','m3','m4','cam','vtx','gps','led','buzzer','cap'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export function validLoom(h){
 if(h==null)return null;
 const invalid=()=>{throw Error('Повреждены данные пайки. Проверьте файл сборки.')};
 if(h.rev!==1||!h.lines||Array.isArray(h.lines)||typeof h.lines!=='object')invalid();
 const lines={};
 if(Object.keys(h.lines).length>100)invalid();
 for(const [key,line] of Object.entries(h.lines)){
  const [g]=key.split('.');
  if(!groupIds.includes(g)||!/^\w{1,8}\.\w{1,12}$/.test(key)||!line||typeof line.target!=='string'||!/^[A-Z0-9+\-]{0,9}$/.test(line.target)
   ||typeof line.color!=='string'||!/^#[0-9a-f]{6}$/i.test(line.color)||typeof line.quality!=='string'||typeof line.route!=='string'||!own(qualityNames,line.quality)||!own(routeNames,line.route))invalid();
  lines[key]={target:line.target,color:line.color,route:line.route,quality:line.quality}
 }
 return {rev:1,lines}
}
export const wireKey=(g,k)=>g+'.'+k;
function typical(b){
 const present=k=>b.p[slots.indexOf(k)]>=0;
 const found=[],isDigital=k=>b.p[slots.indexOf(k)]===0&&b.real?.[k]?b.real[k].system==='HDZero':(b.p[slots.indexOf(k)]===1)!==(['moth26','vader','void','pyro'].includes(b.id));
 function group(id,name,src,dst,rows,pads=[]){
  if(!present(dst)||slots.includes(src)&&!present(src))return;
  const wires=rows.map(([k,from,to,defColor])=>({id:k,from,to,defColor}));
  const labels=[...new Set([...wires.map(w=>w.to),...pads])];
  found.push({id,name,src,dst,wires,pads:labels.map(id=>({id,label:id}))})
 }
 const serial=(key)=>{
  const port=b.ports[key]||0;
  const other=port===1?2:1;
  return {rx:'RX'+port,tx:'TX'+port,extra:['RX'+other,'TX'+other]}
 };
 const rx=serial('rx'),vt=serial('vtx'),gps=serial('gps');
 const power=[['plus','VCC','5V',red],['gnd','GND','GND',black]];
 const uart=u=>[['tx','TX',u.rx,green],['rx','RX',u.tx,yellow]];
 group('rx','Приёмник','rx','fc',[...power,...uart(rx)],rx.extra);
 group('bat','Питание АКБ','bat','esc',[['plus','BAT+','B+',red],['minus','BAT−','B-',black]]);
 group('stack','Стек ESC / FC','esc','fc',[['v','B+','VBAT',red],['g','GND','GND',black],['m1','M1','S1',blue],['m2','M2','S2',purple],['m3','M3','S3',orange],['m4','M4','S4',green],['cur','CUR','CUR',cyan]]);
 for(let j=1;j<=4;j++)group('m'+j,'Мотор M'+j,'motor','esc',[['a','A','M'+j+'A','#303a4d'],['b','B','M'+j+'B','#454d5b'],['c','C','M'+j+'C','#272e3c']]);
 if(isDigital('cam'))group('cam','Камера HD','cam','vtx',[['plus','VCC','CAM+',red],['gnd','GND','GND',black],['d1','D+','D+',green],['d2','D−','D-',white]]);
 else group('cam','Камера FPV','cam','fc',[...power,['vid','VIDEO','CAM',orange]],['VOUT']);
 const hd=isDigital('vtx');
 group('vtx',hd?'Видео HD':'Видео FPV','vtx','fc',hd?[['plus','VIN','VCC',red],power[1],...uart(vt)]:[['plus','VIN','VCC',red],power[1],['vid','VIDEO','VOUT',orange],['ctrl','CTRL',vt.tx,yellow]],hd?vt.extra:['CAM',vt.rx]);
 if(b.extras.gps)group('gps','GPS','gps','fc',[...power,...uart(gps)],gps.extra);
 if(b.led.type!=='none')group('led','Подсветка','led','fc',[...power,['data','DIN','LED',cyan]],['BUZ']);
 if(b.extras.buzzer)group('buzzer','Зуммер','buzzer','fc',[['plus','BZ+','5V',red],['minus','BZ−','BUZ',black]],['GND']);
 if(b.extras.cap)group('cap','Конденсатор','cap','esc',[['plus','C+','B+',red],['minus','C−','B-',black]]);
 return found
}
const fixed=w=>({target:w.to,color:w.defColor,quality:'good',route:'direct'});
function issueFor(g,w){
 if(!w.target)return ['open','Вывод '+w.from+' не припаян'];
 if(w.quality==='bridge')return ['bridge','Перемычка на площадке '+w.target];
 if(w.target!==w.to){
  const at=w.from+' → '+w.target;
  const pol=x=>['5V','VCC','B+','VBAT','CAM+'].includes(x)?1:['GND','B-'].includes(x)?-1:0;
  if(pol(w.to)*pol(w.target)===-1)return ['polarity','Перепутана полярность · '+at];
  if(pol(w.to)!==pol(w.target))return ['power','Ошибка питания · '+at];
  if(/^m[1-4]$/.test(g.id))return ['phase','Порядок фаз отличается от профиля · '+at];
  if(/^(TX|RX)\d/.test(w.to))return ['serial','Неверная линия UART · '+at];
  return ['wrong','Неверная площадка · '+at]
 }
 if(g.wires.some(u=>u!==w&&u.target===w.target))return ['shared','На '+w.target+' два провода'];
 if(/^([TR]X)0$/.test(w.target))return ['port','Назначьте UART во вкладке «Порты»'];
 if(w.quality!=='good')return [w.quality,qualityNames[w.quality]+' · '+w.from+' → '+w.target];
 return ['','']
}
export function circuit(b){
 const groups=typical(b),issues=[];let total=0,done=0,connected=0;
 for(const g of groups){
  for(const w of g.wires){
   const rec=b.harness?.lines[wireKey(g.id,w.id)];
   Object.assign(w,rec||(b.harness?{...fixed(w),target:''}:fixed(w)));
   if(w.target&&!g.pads.some(x=>x.id===w.target))g.pads.push({id:w.target,label:w.target});
  }
  g.done=0;
  for(const w of g.wires){
   total++;if(w.target)connected++;
   [w.code,w.issue]=issueFor(g,w);
   if(w.issue)issues.push({group:g.id,id:w.id,code:w.code,message:g.name+' · '+w.issue});
   else {done++;g.done++}
  }
 }
 // When a pad has two leads, point at the misplaced one first.
 issues.sort((a,b)=>Number(a.code==='shared')-Number(b.code==='shared'));
 return {groups,issues,total,done,connected,ok:!issues.length}
}
export function factory(b,empty=false){
 const lines={};
 for(const g of typical(b))for(const w of g.wires){
  const row=fixed(w);if(empty)row.target='';lines[wireKey(g.id,w.id)]=row
 }
 return {rev:1,lines}
}
export function sync(b,prev){
 if(!b.harness){b.harness=factory(b);return}
 // Keep the physical contact fixed if a logical UART assignment changes.
 // A new component needs new solder joints. Changing a plug-in battery
 // does not unsolder the power lead from the ESC.
 const change=k=>{
  const j=slots.indexOf(k);
  return prev&&j>=0&&k!=='bat'&&(b.p[j]!==prev.p[j]||JSON.stringify(b.real[k])!==JSON.stringify(prev.real[k]))
 };
 const lines={},old=prev?typical(prev):[];
 for(const g of typical(b)){
  const altered=prev&&(change(g.src)||change(g.dst)||(old.some(o=>o.id===g.id&&o.dst!==g.dst))||(g.id==='led'&&prev.led.type!==b.led.type));
  for(const w of g.wires){
   const key=wireKey(g.id,w.id),x=b.harness.lines[key]||{...fixed(w),target:''};
   lines[key]=altered?{...x,target:'',quality:'good'}:x
  }
 }
 b.harness={rev:1,lines}
}
export function restoreGroup(b,id,empty=false){
 if(!b.harness)b.harness=factory(b);
 for(const g of typical(b))if(!id||g.id===id)for(const w of g.wires){
  const k=wireKey(g.id,w.id),x=b.harness.lines[k]||fixed(w);
  b.harness.lines[k]={...x,target:empty?'':w.to,quality:'good'}
 }
}
export function solderWire(b,g,id,edit){
 if(!b.harness)b.harness=factory(b);
 const key=wireKey(g,id),prev=b.harness.lines[key];
 if(!prev)throw Error('Узел снят');
 b.harness.lines[key]={...prev,...edit}
}
