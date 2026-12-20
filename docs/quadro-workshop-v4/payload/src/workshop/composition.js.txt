import {n,signed,models,keys,slots,index,parts,stats,mode,osd} from './data.js'
import {num,titles} from './engineering.js'
import {icon as i} from './icons.js'
import {e} from './cards.js'
export function assertLayout(b){
 const lim=Math.floor((b.real.frame?.wheelbase||models[b.id].mm||115)*.14);
 return Math.max(4,Math.min(50,lim))
}
export function geometry(b,s){
 const v=b.layout,cap=assertLayout(b),r=s.checks;
 const shift=(s.weights?.bat?.total>0&&s.full&&s.mass>0&&!s.massPartial)?v.batteryZ*s.weights.bat.total/s.mass:null;
 const room=r.clearance;
 const clearance=room==null?'—':signed(room)+' мм';
 return {v,cap,shift,room,clearance};
}
export function landscape(b,s){
 const {v,cap,shift}=geometry(b,s),dx=v.batteryZ*36/cap,hasBat=b.p[8]>=0,dy=Math.round(v.tilt);
 const label=shift===null?(s.weights.bat.total==null?'Масса АКБ неизвестна':'Нужна полная сборка'):'Δ центра масс   '+signed(shift)+' мм';
 return `<div class="sketchFrame">
 <svg class="sketchQuad" viewBox="0 0 300 96" role="img" aria-label="Боковая проекция смещения батареи">
 <defs><pattern id="notches" width="10" height="4" patternUnits="userSpaceOnUse"><rect width="1" height="4" fill="#758598"/></pattern></defs>
 <rect x="10" y="83" width="280" height="4" fill="url(#notches)"/>
 <g fill="#28374d">
 <path d="M37 43h77l9-13h57l7 13h78v6H37z"/>
 <rect x="89" y="41" height="11" width="123" rx="3"/>
 <path d="M88 42l9-19h101l6 19H193l-4-13h-86l-5 13Z"/>
 <path d="M84 23h120v4H84z" fill="#647791"/>
 <g fill="#596b82"><rect x="103" y="33" width="74" height="3"/><rect x="102" y="38" width="78" height="3"/></g>
 ${b.p[5]===-1?'':'<g transform="rotate('+dy+' 93 33)"><path d="M89 31H39L18 24V40L39 35H89Z" fill="#08a7a4" opacity=".19"/><path d="M89 33H21" stroke="#009995" stroke-dasharray="4 2"/><rect x="84" y="26" width="15" height="14" rx="4" fill="#0c8190"/><rect x="79" y="28" width="6" height="10" rx="2" fill="#22a9b5"/></g>'}
 ${b.p[1]<0?'':[40,260].map(x=>'<g transform="translate('+x+' 0)"><rect x="-11" y="31" width="22" height="12" rx="3"/><rect x="-4" y="24" width="8" height="7" rx="2"/><rect x="-11" y="39" width="22" height="3" fill="#e4001b"/>'+(b.p[2]<0?'':'<rect x="-29" y="24" width="58" height="3" rx="2" fill="#596b82"/>')+'</g>').join('')}
 </g>
 ${!hasBat?'':'<g transform="translate('+dx+' 0)"><rect x="109" y="53" width="82" height="24" rx="4" fill="#34455b"/><rect x="117" y="53" width="7" height="24" fill="#8fa1b8"/><rect x="176" y="53" width="7" height="24" fill="#8fa1b8"/><text x="150" y="69" fill="white" text-anchor="middle" font-size="12" font-weight="800">'+(b.real.bat?.cellsMax||models[b.id].cells)+'S</text></g>'}
 <path d="M150 8V90" stroke="#a9b6c4" stroke-dasharray="3 3"/>
 <g transform="translate(${dx} 0)"><path d="M150 69V88" stroke="#e40221"/><path d="M144 89H156L150 81Z" fill="#e40221"/></g>
 <text x="11" y="13" fill="#647791" font-size="10">НОС</text>
 <text x="289" y="13" text-anchor="end" fill="#647791" font-size="10">ХВОСТ</text>
 </svg><div class="pw"><small>Вид сбоку</small><b title="Относительно положения АКБ по центру">${hasBat?label:'Нет АКБ'}</b></div></div>`
}
const slide=(key,title,val,unit,min,max,step,icon,off=false)=>`<div class="railControl"><span>${i(icon,17)}${title}<button title="Ввести точное значение" class="precision" data-precise="${key}" id="v-${key}" ${off?'disabled':''}>${off?'—':(key==='batteryZ'?signed(val):n(val))+unit}</button></span><input type="range" id="r-${key}" data-tune="${key}" aria-label="${title}" min="${min}" max="${max}" step="${step}" value="${val}" ${off?'disabled':''}></div>`;
export function compose(b,s){
 const {cap,clearance,room,v}=geometry(b,s);
 return `<div class="between"><h2>${i('layout')}Компоновка</h2><button class="plain" data-act="resetPos" title="Штатное положение" aria-label="Сброс компоновки">${i('undo',18)}</button></div>
 <div id="sketch">${landscape(b,s)}</div>
 ${slide('batteryZ','Смещение АКБ',v.batteryZ,' мм',-cap,cap,1,'bat',!s.o.bat)}
 ${slide('tilt','Наклон камеры',v.tilt,'°',0,60,1,'cam',!s.o.cam)}
 <div class="rowLabel">${i('fc',17)}Поворот контроллера</div>
 <div class="switch yaw">${[0,90,180,270].map(x=>'<button data-yaw="'+x+'" aria-pressed="'+(x===v.fcYaw)+'" '+(!s.o.fc?'disabled':'')+'>'+x+'°</button>').join('')}</div>
 ${slide('gap','Зазор между платами',b.stackGap,' мм',0,15,.5,'layers',!s.o.fc||!s.o.esc)}
 <button class="room" data-act="test"><span>Запас по высоте</span><strong class="${room==null?'amber':room<0?'red':'green'}">${clearance}</strong>${i('next',16)}</button>
 <small class="fine">Сдвиг центра масс рассчитан от исходного положения АКБ. Нажмите на число для точного ввода.</small>`
}
export function videoTitle(s,full=false){
 if(!s.o.cam||!s.o.vtx)return 'Видеопара не собрана';
 if(s.mismatch)return 'Разные видеосистемы';
 if(s.videoUnknown)return 'Видео не задано';
 return mode(s.o.vtx.hd)+(full?' · OSD '+osd(s.o.vtx.hd):'')
}
export function titleFor(b){return b.name||models[b.id].name}
export function massTitle(s){return s.massPartial||!s.full?'Учтено':s.documented?'Масса деталей':'Полётная масса'}
export function massValue(s){return s.mass>0?(s.massPartial||s.mod||!s.full?'≈ ':'')+n(s.mass)+' г':'—'}
export function changeLabel(before,after){
 if(before.id!==after.id)return 'Основа · '+models[after.id].name;
 const diff=(a,b)=>a!==b&&JSON.stringify(a)!==JSON.stringify(b);
 const ks=keys.filter((k,j)=>before.p[j]!==after.p[j]||diff(before.real[k],after.real[k])||k==='bat'&&diff(before.custom,after.custom));
 if(ks.length>1)return 'Изменено узлов · '+ks.length;
 if(ks.length){
  const k=ks[0],j=index(k);
  return after.p[j]<0?'Снято · '+titles[k]:titles[k]+' · '+parts(after,k)[after.p[j]]?.name
 }
 if(diff(before.layout,after.layout)||before.stackGap!==after.stackGap)return 'Настройка компоновки';
 if(diff(before.led,after.led))return 'Настройка подсветки';
 if(diff(before.trim,after.trim)||diff(before.prints,after.prints)||diff(before.buildPrint,after.buildPrint))return 'Изменены обвесы';
 if(diff(before.ports,after.ports))return 'Назначение портов';
 if(diff(before.extras,after.extras))return 'Изменено оснащение';
 if(diff(before.prices,after.prices))return 'Цены комплектующих';
 if(diff(before.start,after.start))return 'Карта и точка старта';
 if(diff(before.harness,after.harness))return 'Изменение проводки';
 return 'Изменение сборки'
}
