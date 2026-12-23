import {frameData,cutCard} from './cut-frame.js';
import {validLoom,sync} from './net.js'
import {init,ids,keys,parts} from './data.js'
import {realParts,sanitize} from './cards.js'
import {leds,trims,extras,ledFx} from './engineering.js'
import {validPrint} from './print.js'
export function showcase(){
 const b=init('type-r');
 b.name='TYPE-R · Neon';b.real.fc={...realParts[1]};
 Object.assign(b.trim,{shoes:true,canopy:true,mount:true,color:'#03babb'});
 Object.assign(b.led,{night:true,type:'arm',brightness:.9});
 return b;
}
export function normalized(t){
 if(!t||!ids.includes(t.id)||!Array.isArray(t.p)||t.p.length!==9||typeof t.name!=='string')throw Error('Файл другой версии или повреждён');
 const b=prepare(init(t.id));
 const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
 const rgb=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
 b.name=t.name.slice(0,35);
 if(t.custom&&typeof t.custom.label==='string'&&num(t.custom.cap,1,20000)&&num(t.custom.d,-120,120))b.custom={label:t.custom.label.slice(0,30),d:t.custom.d,cap:t.custom.cap};
 b.p=t.p.map((v,j)=>{if(!Number.isInteger(v)||v<(j?-1:0)||v>=parts(b,keys[j]).length)throw Error('Не найдена деталь');return v});
 if(t.cutFrame){
  if(b.p[0]!==0)throw Error('Геометрия не соответствует установленной раме.');
  b.cutFrame=frameData(t.cutFrame);b.real.frame=cutCard(b.cutFrame)
 }
 for(const k of keys)if(t.real?.[k]&&!(k==='frame'&&b.cutFrame)){
   const p=sanitize(t.real[k]);if(!p||p.kind!==k||b.p[keys.indexOf(k)]!==0)throw Error('Ошибка карточки детали');
   const original=realParts.find(o=>!p.mine&&p.brand===o.brand&&p.kind===o.kind&&p.name===o.name);
   if(original&&JSON.stringify(sanitize(original))===JSON.stringify(p))b.real[k]={...original};
   else b.real[k]={...p,mine:true};
 }
 for(const [k,obj] of [['extras',extras],['trim',trims]])for(const key of Object.keys(obj))if(t[k]?.[key]===true)b[k][key]=true;
 if(rgb(t.trim?.color))b.trim.color=t.trim.color;
 if(rgb(t.led?.color))b.led.color=t.led.color;
 if(Object.keys(leds).includes(t.led?.type))b.led.type=t.led.type;
 if(Object.keys(ledFx).includes(t.led?.effect))b.led.effect=t.led.effect;
 if(num(t.led?.brightness,0,1))b.led.brightness=t.led.brightness;
 if(t.led?.night===true)b.led.night=true;
 if(num(t.stackGap,0,15))b.stackGap=t.stackGap;
 for(const k of Object.keys(b.ports))if(Number.isInteger(t.ports?.[k])&&num(t.ports[k],0,12))b.ports[k]=t.ports[k];
 for(const [k,v] of Object.entries(t.prices||{}).slice(0,250))if(k.includes(':')&&k.length<300&&num(v,0,10000000))b.prices[k]=v;
 if(t.buildPrint){if(!validPrint(t.buildPrint))throw Error('Не удалось проверить STL');b.buildPrint=t.buildPrint}
 if(t.prints!=null){
  if(!Array.isArray(t.prints)||t.prints.length>3||t.prints.some(o=>!validPrint(o)))throw Error('Проверьте пользовательские обвесы');
  b.prints=t.prints.slice();if(!b.buildPrint&&b.prints.length)b.buildPrint=b.prints.shift();
 }
 const L=t.layout||{};
 if(num(L.batteryZ,-50,50))b.layout.batteryZ=L.batteryZ;
 if(num(L.tilt,0,60))b.layout.tilt=L.tilt;
 if([0,90,180,270].includes(L.fcYaw))b.layout.fcYaw=L.fcYaw;
 if(t.start&&[0,2,3].includes(t.start.venue)&&typeof t.start.spot==='string')b.start={venue:t.start.venue,spot:t.start.spot.slice(0,40)};
 b.harness=validLoom(t.harness);sync(b);
 return b;
}
export function prepare(b){
 b.layout??={batteryZ:0,tilt:0,fcYaw:0};b.prints??=[];if(![0,2,3].includes(b.start?.venue))b.start={venue:0,spot:'free'};return b
}
export function download(filename,text,mime){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type:mime||'text/plain'}));a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
}
export function share(b){
 download('QUADRO-'+(b.name||b.id).replace(/[^a-zа-я0-9._-]+/ig,'-')+'.workshop.quadro.json',JSON.stringify({format:'quadro-workshop/4',build:b},null,b.cutFrame?0:2),'application/json')
}
export function receive(done,fail){
 const picker=document.createElement('input');picker.type='file';picker.accept='.json,application/json';
 picker.onchange=async()=>{
  const f=picker.files[0];if(!f)return;
  try{
   if(f.size>32000000)throw Error('Максимальный размер файла — 32 МБ');
   const obj=JSON.parse(await f.text());
   if(obj?.format==='quadro-workshop/4'&&!obj?.build?.harness)throw Error('В файле отсутствуют данные пайки');
   if(!['quadro-workshop/2','quadro-workshop/3','quadro-workshop/4'].includes(obj?.format))throw Error('Нужен файл из Мастерской Pro');
   done(normalized(obj.build));
  }catch(err){fail(err instanceof SyntaxError?'Ошибка JSON':err.message)}
 };picker.click()
}
export function referenceBuild(n){
 const tiny=n===1, b=init(tiny?'moth26':'void');
 b.name=tiny?'MOTH26 · Halo':'VOID · Catalog';
 const choices=tiny?[8,13,28,30]:[2,6,11,1,18,21,24,27,29];
 for(const index of choices){const p=realParts[index];b.real[p.kind]={...p}}
 Object.assign(b.led,{night:true,type:tiny?'ring':'rear',color:tiny?'#eb35ae':'#00e9ff',brightness:tiny?.42:.82});
 if(!tiny)Object.assign(b.trim,{shoes:true,color:'#864aff'});
 return b
}
