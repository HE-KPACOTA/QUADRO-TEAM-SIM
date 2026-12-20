import { desk } from './dom.js';
import {board} from './board.js';
import {stats} from './data.js';
import {routing,portNames,ledsFor,num} from './engineering.js';
import {miniature} from './miniatures.js';
import {icon} from './icons.js';

const css=`
#qWire{--w-ink:#1f2938;--w-soft:#eef2f7;--w-ok:#08785d;font-size:14px}
#qWire .w-head,#qWire .w-device,#qWire .w-portbar,#qWire .w-pair,#qWire .w-key,#qWire .w-status,#qWire .w-result,#qWire .w-limit,#qWire .w-extra{display:flex;align-items:center;gap:8px;min-width:0}
#qWire .w-head,#qWire .w-pair,#qWire .w-status,#qWire .w-limit,#qWire .w-extra{justify-content:space-between}
#qWire button.w-pic,#qWire button.w-cpu{margin-inline:0;padding:0;min-height:0;border:0;background:transparent;pointer-events:auto}
#qWire button.w-pic:hover,#qWire button.w-cpu:hover{box-shadow:0 0 0 2px var(--red);background:#fffaf6}
#qWire .w-wirefoot{display:flex;align-items:center;gap:14px;justify-content:space-between;margin-top:8px}
#qWire .w-wirefoot .w-note{margin-top:0;font-size:12px}
#qWire .w-wirefoot button{border:0;min-height:29px;font-size:13px;color:var(--red);padding:4px 6px}
#qWire .w-wirefoot .w-note{flex:1}
#qWire .w-wirefoot button.w-solder{gap:6px;color:var(--green);background:#e8f7f0;border:1px solid #b1dbce;padding:5px 9px}
#qWire .w-wirefoot button.w-solder.w-broken{color:#c4001e;background:#fff2f4;border-color:#f6bac4}
#qWire .w-wirefoot button.w-solder.w-blank{color:var(--grey);background:#f4f6fa;border-color:#dbe0e6}
#qWire .w-device.w-broken{border-color:#eb7386;background:#fff7f9}
#qWire .w-device.w-broken:after{background:white;border-color:white;box-shadow:0 0 0 2px var(--red)}
#qWire button.w-joint{position:absolute;bottom:3px;left:4px;min-height:20px;gap:3px;padding:2px 6px;border-radius:6px;font-size:11px;font-weight:780;line-height:1;background:#e6f8ef;color:#07694f;border-color:#bce4d0}
#qWire button.w-joint.w-broken{color:white;background:#d30021;border-color:white}
#qWire button.w-joint:hover,#qWire button.w-solder:hover{box-shadow:0 0 0 2px currentColor}
#qWire .w-device.w-wired .w-pic{transform:translateY(-7px)}
#qWire .w-device small.w-signal{font-size:11.5px;color:var(--wc);font-weight:730}
#qWire .w-uncertain{color:#94641b}
#qWire .w-device.w-fault small.w-signal{color:var(--red)}
#qWire .w-head{flex-wrap:wrap;gap:12px;margin:0 0 14px}
#qWire .w-head>div:first-child{min-width:0;flex:1}
#qWire .w-head b{font-size:19px;letter-spacing:-.03em;display:block;margin-bottom:3px}
#qWire .w-head b,#qWire .w-head small{overflow-wrap:anywhere;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
#qWire .w-portbar{flex-wrap:wrap;gap:5px;font-size:12px;font-weight:650;color:var(--grey)}
#qWire .w-portbar span{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;min-width:29px;height:29px;border-radius:6px;border:1px solid var(--line);font-size:13px;font-weight:760;color:#7a8394;background:#f8f9fb}
#qWire .w-portbar .w-used{background:var(--wc);color:white;border-color:var(--wc)}
#qWire .w-grid{position:relative;isolation:isolate;display:grid;grid-template-columns:30% 40% 30%;border:1px solid #dfe4eb;border-radius:13px;overflow:hidden;background:radial-gradient(ellipse,#fff,#f3f6f9);padding:0 13px}
#qWire .w-grid:before{content:'';position:absolute;inset:0;background-image:linear-gradient(90deg,#6e82a312 1px,transparent 1px),linear-gradient(#6e82a312 1px,transparent 1px);background-size:21px 21px;background-position:center;z-index:-3}
#qWire .w-lines{position:absolute;inset:0 13px;z-index:-1;pointer-events:none}
#qWire .w-lines svg{display:block;width:100%;height:100%;position:absolute}
#qWire .w-branch{display:grid;grid-template-rows:repeat(3,1fr);align-content:space-around;min-width:0}
#qWire .w-device{align-self:center;gap:6px;min-height:80px;padding:8px 11px 8px 4px;box-shadow:0 2px 6px #0f172910;border:1px solid var(--line);background:white;border-radius:10px;position:relative}
#qWire .w-device:after{content:'';position:absolute;width:8px;height:8px;right:-6px;background:var(--wc);border:2px solid white;box-shadow:0 0 0 1px var(--wc);border-radius:50%}
#qWire .w-peripheral .w-device:after{left:-6px;right:auto}
#qWire .w-device.w-fault{border-color:var(--red);background:#fff7f8}
#qWire .w-device.w-fault select{color:var(--red);border-color:#f298a1}
#qWire .w-device .w-pic{width:22%;flex:none;display:grid;place-items:center}
#qWire .w-device .w-pic svg{display:block;width:100%;height:auto}
#qWire .w-device.w-off .w-pic{opacity:.55;filter:grayscale(.95)}
#qWire .w-device .w-inner{flex:1;min-width:0}
#qWire .w-device small,#qWire .w-device b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
#qWire .w-device small{margin-top:3px;font-size:12px}
#qWire .w-device b{font-size:14px;letter-spacing:-.025em}
#qWire .w-device select{margin:0;border-radius:6px;font-size:12px;font-weight:740;width:91px;max-width:45%;padding:5px 1px 5px 5px;line-height:1.2}
#qWire .w-cpu{pointer-events:none;align-self:center;justify-self:center;aspect-ratio:1;width:70%;margin-block:14px;max-width:288px;min-width:0;display:grid;place-items:center}
#qWire .w-cpu>svg{width:100%;height:auto;transform:rotate(var(--yaw,0deg))}
#qWire .w-grid.w-missing .w-lines,#qWire .w-grid.w-missing .w-device:after{display:none}
#qWire .w-nocpu{font-size:13px;max-width:160px;color:var(--grey);text-align:center}
#qWire .w-nocpu svg{margin:0 auto 10px;color:var(--red)}
#qWire .w-toggle{padding:0;background:#b4bdca;position:relative;border:0;width:36px;border-radius:18px;min-height:21px;height:21px}
#qWire .w-toggle[aria-checked=true]{background:var(--red)}
#qWire .w-toggle:before{content:'';background:white;width:15px;height:15px;border-radius:50%;position:absolute;left:3px;box-shadow:0 1px 3px #16213745;top:3px}
#qWire .w-toggle[aria-checked=true]:before{left:18px}
#qWire .w-toggle:hover{box-shadow:0 0 0 3px #d00b2526}
#qWire .w-toggle[aria-checked=false]:hover{background:#8491a8}
#qWire .w-extra{margin-top:5px}
#qWire .w-extra small{margin:0}
#qWire .w-rail{border:1px solid var(--line);border-radius:11px;padding:12px 16px;margin-top:12px}
#qWire .w-meter{display:flex;width:100%;background:#e8ecf1;border-radius:6px;height:8px;margin:10px 0;overflow:hidden;gap:1px}
#qWire .w-meter span,#qWire .w-key i{background:var(--wc)}
#qWire .w-key i{width:8px;height:8px;border-radius:50%;margin-right:5px}
#qWire .w-key{justify-content:space-between;flex-wrap:wrap;color:var(--grey);font-size:12px}
#qWire .w-key span{display:flex;align-items:center;white-space:nowrap}
#qWire .w-key span b{margin-left:5px;color:var(--ink);font-weight:680}
#qWire .w-limit{font-size:14px;flex-wrap:wrap}
#qWire .w-limit strong{font-size:16px;letter-spacing:-.02em}
#qWire .w-limit small{margin-left:auto;font-size:12px;border-right:1px solid var(--line);padding-right:10px}
#qWire .w-status{margin:14px 0 0;gap:13px}
#qWire .w-status button{font-size:14px;min-height:39px;padding:8px 13px}
#qWire .w-result{font-size:13px;line-height:1.38;color:var(--w-ok);font-weight:690}
#qWire .w-result span{min-width:0}
#qWire .w-result button.w-open{white-space:normal;overflow-wrap:anywhere;max-width:100%;display:block;font:inherit;min-height:26px;padding:0 2px;border:0;color:inherit}
#qWire .w-result button.w-open:hover{text-decoration:underline}
#qWire .w-result.w-fault,#qWire .w-fault{color:#d30018}
#qWire .w-result.w-caution{color:#945913}
#qWire .w-auto{margin-left:auto}
#qWire .w-auto svg{color:var(--red)}
#qWire .w-note{font-size:12.5px;color:#616c7c;margin-top:12px;line-height:1.45}
#qWire .w-device .w-dim{font-size:12px;display:flex;align-items:center;gap:8px}
#qWire .w-device input[type=range]{cursor:pointer;accent-color:var(--red);height:12px;flex:1;min-width:0;margin:6px 0 2px;padding:0}
@media(min-width:761px) and (max-height:740px){
 #qWire .w-head,#qWire .w-rail{margin:0 0 8px}
 #qWire .w-cpu{margin-block:4px}
 #qWire .w-rail{padding:10px 14px;margin-top:8px}
 #qWire .w-meter{margin-block:6px}
 #qWire .w-status,#qWire .w-note{margin-top:8px}
 #qWire .w-note{font-size:12px}
}
@media(min-width:761px) and (max-width:1000px){
 #qWire .w-portbar{max-width:55%}
 #qWire .w-device{gap:4px;padding-right:8px;min-height:73px}
 #qWire .w-device .w-pic{width:18%}
 #qWire button.w-joint{left:2px;padding:2px;gap:1px}
 #qWire .w-device b{font-size:12px}
 #qWire .w-device select{max-width:51%;font-size:11px}
 #qWire .w-device small{font-size:11px}
 #qWire .w-grid{min-height:265px}
 #qWire .w-status{gap:8px}
 #qWire .w-status button{font-size:13px;padding:7px 10px}
}
@media(max-width:760px){
 #qWire .w-grid{display:flex;flex-direction:column;padding:10px;gap:8px}
 #qWire .w-lines,#qWire .w-device:after{display:none}
 #qWire .w-cpu{order:-1;width:150px;margin:0}
 #qWire .w-branch{gap:8px;grid-template-rows:auto}
 #qWire .w-wirefoot{flex-wrap:wrap;gap:5px}
 #qWire .w-wirefoot .w-note{flex-basis:100%}
 #qWire button.w-joint{left:3px;bottom:1px;min-height:18px;padding:1px 5px}
 #qWire .w-device{min-height:62px;padding:7px;gap:7px;border-left:3px solid var(--wc)}
 #qWire .w-device .w-pic{width:47px}
 #qWire .w-portbar{flex-wrap:wrap;width:100%}
 #qWire .w-portbar span{height:25px;min-width:25px}
 #qWire .w-head b{font-size:17px}
 #qWire .w-key{display:grid;grid-template-columns:auto auto;gap:7px;font-size:11px}
 #qWire .w-rail{padding:10px}
 #qWire .w-limit small{margin-left:0;padding-right:0;border-right:none}
 #qWire .w-status{flex-wrap:wrap;justify-content:flex-end;gap:9px}
 #qWire .w-result{width:100%}
 #qWire .w-status button{font-size:13px;padding:7px 9px}
}
`;

const safe=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'})[c]);
const rgb={rx:'#2271c9',vtx:'#8b55bf',gps:'#087e75',esc:'#667487',led:'#d89617',buzzer:'#dd6930',error:'#e4001b',off:'#a5afbd'};
const glyph=(k,c)=> {
  if(['rx','vtx','esc'].includes(k))return miniature(k,c);
  const led=Array.from({length:4},(_,i)=>'<g transform="translate('+i*23+' 0)"><rect width="17" height="19" fill="#b9c9d2" rx="3"/><rect x="1" y="1" width="15" height="16" fill="white" rx="2"/><circle cx="8.5" cy="9" r="5.6" fill="'+c+'"/></g>').join('');
  return '<svg viewBox="0 0 120 100" aria-hidden="true">'+
   (k==='gps'?'<g transform="translate(60 51) rotate(-17) skewX(9)"><rect x="-37" y="-35" width="74" height="74" rx="7" fill="#172334"/><rect x="-37" y="-41" width="74" height="74" rx="7" fill="#385e6a"/><rect x="-30" y="-37" width="60" height="60" rx="5" fill="#b99161"/><rect x="-30" y="-42" width="60" height="60" rx="5" fill="#f3e7d2" stroke="#828792"/><rect x="-24" y="-36" width="48" height="48" rx="3" fill="#cfaa76"/><circle cy="-11" r="5" fill="#dce0db" stroke="#8c887f" stroke-width="2"/><path d="M-19 27H18" stroke="#edb955" stroke-width="4" stroke-dasharray="4 3"/></g>':
   k==='led'?'<g transform="translate(60 50) rotate(-26)"><rect x="-54" y="-14" width="108" height="34" rx="4" fill="#657584"/><rect x="-54" y="-17" width="108" height="33" rx="4" fill="#222b37"/><path d="M-51 -10V12M50 -10V12" stroke="#eeb763" stroke-width="4" stroke-dasharray="5 3"/><g transform="translate(-43 -10)">'+led+'</g></g>':
   '<path d="M56 77v18m18-18v15" stroke="#8695aa" stroke-width="4"/><ellipse cx="60" cy="61" rx="37" ry="25" fill="#181d27"/><path fill="#242a39" d="M23 33h74v28a37 23 0 0 1-74 0Z"/><path d="M29 40v31" stroke="#596578" stroke-width="5"/><ellipse cx="60" cy="34" rx="37" ry="24" fill="#424e60"/><ellipse cx="60" cy="34" rx="31" ry="19" fill="#222b38"/><ellipse cx="60" cy="34" rx="10" ry="7" fill="#070d12" stroke="#586377" stroke-width="3"/><path d="M77 29v11m-5-5h10" stroke="white" stroke-width="2"/>')+'</svg>';
};

// Keep valid assignments when possible. Assign unclaimed ports in display order.
export function suggest(b,r){
  const taken=new Set(),next={...b.ports};
  for(const k of r.active){
    const p=b.ports[k];
    if(r.available.includes(p)&&!taken.has(p))taken.add(p);
    else next[k]=0;
  }
  for(const k of r.active)if(!next[k]){
    next[k]=r.available.find(x=>!taken.has(x))||0;
    taken.add(next[k]);
  }
  return next;
}

// Physical wiring and logical UART allocation are independent in the simulator.
// Keep the navigation payload in the DOM so replacing a module cannot reuse an
// outdated wire index from a previous render.
export function wireTarget(issue){
  return issue?' data-joint-group="'+safe(issue.group)+'" data-joint-wire="'+safe(issue.id)+'"':'';
}
export function wireTitle(c){
  return 'Пайка'+(c?.total?' · '+c.done+'/'+c.total:'');
}

export function wiring(dialog,b,modify,jump){
  dialog('Подключения','<style>'+css+'</style><section id="qWire"></section>',true);
  const d=desk.getElementById('dialog');
  d.classList.add('proWide');
  const root=d.querySelector('#qWire');
  const refresh=(focus='')=>{
    const s=stats(b),o=s.o,r=s.checks.route,fc=o.fc?.real,exists=!!o.fc;
    const uncertain=r.uncertain??(fc&&!fc.uartIds);
    const rx=o.rx?.real,vtx=o.vtx?.real;
    const rxProtocol=rx?rx.protocol||'Протокол не указан':'CRSF';
    const video=vtx?vtx.system:o.vtx?.hd?'HDZero':'Analog';
    const videoMode=video==='HDZero'?'HDZero · OSD':video==='Analog'?'Аналог · управление VTX':'Видеосистема не указана';
    const labels={...portNames,rx:'Приёмник · '+rxProtocol,vtx:'Видео / OSD'};
    const circuit=s.circuit,issues=circuit?.issues||[],first=issues[0];
    const problems=s.checks.bad.length+Number(!!s.mismatch)+Number(!s.full)+issues.length;
    const group=k=>circuit?.groups.find(g=>g.id===(k==='esc'?'stack':k));
    const problem=k=>issues.find(x=>x.group===(k==='esc'?'stack':k));
    const path=(key,label)=>jump?' data-w-jump="'+key+'" title="'+safe(label)+'" aria-label="'+safe(label)+'"':' disabled';
    const active=k=>exists&&(k==='esc'?!!o.esc:k==='buzzer'?b.extras.buzzer:k==='led'?b.led.type!=='none':r.active.includes(k));
    const failed=k=>active(k)&&(r.conflicts.includes(k)||r.bad.includes(k)||k==='led'&&fc?.led===false);
    const color=k=>failed(k)?rgb.error:active(k)?rgb[k]:rgb.off;
    const led=ledsFor(b)[b.led.type];
    const pills=r.available.map(n=>{
      const users=r.active.filter(k=>b.ports[k]===n),which=users.length?users.map(k=>labels[k]).join(' + '):'Свободен';
      return '<span class="'+(users.length?'w-used':'')+'" style="--wc:'+color(users[0])+'" title="UART '+safe(n)+' · '+safe(which)+'">'+safe(n)+'</span>';
    }).join('');
    const free=r.available.filter(n=>!r.active.some(k=>b.ports[k]===n)).length;
    const head='<div class="w-head"><div><b title="'+safe(o.fc?.name)+'">'+safe(o.fc?.name||'Контроллер не установлен')+'</b><small>'+safe([fc?.chip,fc?.gyro,exists&&b.layout?.fcYaw?'FC '+b.layout.fcYaw+'°':'',exists?(uncertain?'Нумерация UART условная':'Виртуальная схема'):'Поставьте плату в разделе сборки'].filter(Boolean).join(' · '))+'</small></div><div class="w-portbar">'+(exists&&pills?'Свободно UART '+free+' из '+r.available.length+' '+pills:exists?'Нет списка UART':'')+'</div></div>';
    const toggle=(k,label)=>'<button role="switch" class="w-toggle" data-wire-toggle="'+k+'" aria-checked="'+!!b.extras[k]+'" aria-label="'+label+'" title="'+label+'"></button>';
    const picker=k=>{
      const n=b.ports[k];
      const options=active(k)&&r.available.length?[...r.available]:[];
      if(n&&options.length&&!options.includes(n))options.push(n);
      return '<select aria-label="'+safe(labels[k])+'" data-wire="'+k+'" '+(!active(k)||!r.available.length?'disabled':'')+'><option value="0">Нет</option>'+options.map(p=>'<option value="'+safe(p)+'" '+(n===p?'selected':'')+' '+(r.available.includes(p)?'':'disabled')+'>UART '+safe(p)+'</option>').join('')+'</select>';
    };
    const device=(k,name,detail,extra='',input='',protocol='')=>{
      const code=color(k);
      const note=r.conflicts.includes(k)&&exists?'Этот порт уже занят':r.bad.includes(k)&&exists?'Выберите другой порт':protocol;
      const to=k==='gps'||k==='buzzer'?'extras':k;
      const g=group(k),fault=problem(k),total=g?.wires.length||0;
      const count=g?.done??g?.wires.filter(w=>!w.issue).length??0;
      const caption='Пайка · '+(fault?.message||((g?.name||name)+' · '+count+' из '+total));
      const badge=total?'<button class="w-joint'+(fault?' w-broken':'')+'"'+path('solder',caption)+wireTarget(fault||{group:g.id,id:g.wires[0].id})+'>'+icon(fault?'alert':'check',12)+count+'/'+total+'</button>':'';
      return '<div class="w-device '+(failed(k)?'w-fault':!active(k)?'w-off':'')+(badge?' w-wired':'')+(fault?' w-broken':'')+'" style="--wc:'+code+'"><button class="w-pic"'+path(to,'Выбрать · '+name)+'>'+glyph(k,k==='led'&&/^#[a-f0-9]{6}$/i.test(b.led.color)?b.led.color:code)+'</button>'+badge+'<div class="w-inner"><div class="w-pair"><b>'+name+'</b>'+input+'</div><small title="'+safe(detail)+'">'+safe(detail)+'</small>'+(note?'<small class="w-signal" title="'+safe(note)+'">'+safe(note)+'</small>':'')+extra+'</div></div>';
    };
    const gps=!!b.extras.gps,buzz=!!b.extras.buzzer;
    const left=device('rx','Приёмник',o.rx?.name||'Не установлен','',picker('rx'),o.rx?rxProtocol:'')+
      device('vtx','Видео / OSD',o.vtx?.name||'Нет передатчика','',picker('vtx'),o.vtx?videoMode:'')+
      device('gps','Модуль GPS',gps?'≈ 85 мА · 6,5 г':'Добавить в сборку',gps?'<div class="w-extra"><small>Порт</small>'+picker('gps')+'</div>':'',toggle('gps','Модуль GPS'));
    const ledText=led[1]?led[0]+' · '+led[1]+' RGB'+(fc?.led===false?' · Нет выхода':fc&&fc.led==null?' · Выход неизвестен':''):'Не установлена';
    const right=device('esc','Регулятор ESC',o.esc?.name||'Не установлен','','',o.esc?.real?.protocol||'')+
      device('led','LED-подсветка',ledText,led[1]?'<div class="w-dim"><input type="range" min="0" max="100" step="1" data-wire-level aria-label="Яркость LED" value="'+Math.round(b.led.brightness*100)+'"><span>'+Math.round(b.led.brightness*100)+'%</span></div>':'')+
      device('buzzer','Зуммер',buzz?'≈ 60 мА · 2,7 г':'Добавить в сборку','',toggle('buzzer','Зуммер'));
    const leads=['rx','vtx','gps','esc','led','buzzer'].map((k,i)=>{
      const x=i>=3?700:300,y=[50,150,250][i%3],sign=i>=3?-1:1;
      const path='M'+x+' '+y+' h'+sign*28+' l'+sign*48+' '+[48,0,-48][i%3]+' h'+sign*88;
      const broken=!!problem(k);
      return '<path d="'+path+'" stroke="'+(broken?rgb.error:color(k))+'" '+(broken?'stroke-dasharray="8 5"':active(k)?'':'stroke-dasharray="4 5"')+' vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3" fill="none"/>';
    }).join('');
    const art=exists?board(fc||{brand:'QUADRO',name:o.fc.name,color:o.fc.color},true):'<div class="w-nocpu">'+icon('fc',48)+'Установите контроллер</div>';
    const graph='<div class="w-grid '+(exists?'':'w-missing')+'"><div class="w-lines"><svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">'+leads+'</svg></div><div class="w-branch">'+left+'</div><button class="w-cpu"'+path('fc','Выбрать контроллер')+' style="--yaw:'+([90,180,270].includes(b.layout?.fcYaw)?b.layout.fcYaw:0)+'deg">'+art+'</button><div class="w-branch w-peripheral">'+right+'</div></div>';
    const base=r.baseAmps??.45,extra=(r.peripheralAmps??(r.amps-base-r.ledAmps))-(gps?.085:0)-(buzz?.06:0);
    const levels=[['База',base,rgb.esc],['LED',r.ledAmps,rgb.led],['GPS',gps?.085:0,rgb.gps],['Зуммер',buzz?.06:0,rgb.buzzer]];
    if(extra>.0005)levels.push(['Прочее',extra,rgb.rx]);
    const overloaded=exists&&r.bec!=null&&r.amps>r.bec;
    const limit=r.bec==null?'Лимит неизвестен':overloaded?'Превышение на '+num(r.amps-r.bec)+' А':'Запас '+num(r.bec-r.amps)+' А';
    const rail=exists?'<div class="w-rail"><div class="w-limit"><b>Нагрузка BEC · 5 В</b><small>'+limit+'</small><strong class="'+(overloaded?'w-fault':'')+'">≈ '+num(r.amps)+(r.bec!=null?' / '+num(r.bec):'')+' А</strong></div><div class="w-meter">'+levels.filter(x=>x[1]).map(([,amps,c])=>'<span style="--wc:'+c+';width:'+amps/Math.max(r.amps,r.bec||0)*100+'%"></span>').join('')+'</div><div class="w-key">'+levels.map(([t,v,c])=>'<span><i style="--wc:'+c+'"></i>'+t+' <b>'+Math.round(1000*v)+' мА</b></span>').join('')+'</div></div>':'';
    const conflict=r.conflicts.length>0,missing=r.bad.length>0,disabled=!exists||!r.available.length||!r.active.length;
    const err=!!first||exists&&(conflict||missing||overloaded||failed('led')||!!s.mismatch);
    const caution=!exists||!r.available.length||r.bec==null||!!(fc&&(uncertain||led[1]&&fc.led==null))||s.videoUnknown||!!(rx&&!rx.protocol);
    const status=!exists?'Назначения появятся после установки контроллера.':
      conflict?'UART '+safe(b.ports[r.conflicts[0]])+' занят несколькими устройствами.':
      !r.available.length?'В карточке платы не указаны доступные UART.':
      r.active.length>r.available.length?'Для всех модулей не хватает портов UART.':
      missing?'Назначьте доступные UART выделенным модулям.':
      failed('led')?'У выбранного контроллера нет выхода для LED.':
      overloaded?(r.ledAmps>0&&r.amps-r.ledAmps<=r.bec?'Нагрузка выше лимита. Уменьшите яркость LED или снимите модуль.':'Нагрузка выше лимита. Проверьте модули и параметры платы.'):
      s.mismatch?'Камера и передатчик используют разные видеосистемы.':
      first?'<button class="w-open"'+path('solder',first.message)+wireTarget(first)+'>'+safe(first.message)+'</button>':
      s.videoUnknown?'Проверьте видеосистемы камеры и передатчика.':
      fc&&led[1]&&fc.led==null?'Выход LED требует проверки по документации.':
      uncertain?'Уточните номера доступных UART у производителя.':
      r.bec==null?'Укажите лимит BEC по линии 5 В в карточке платы.':
      rx&&!rx.protocol?'Протокол приёмника не указан. Назначение условное.':
      focus==='[data-wire-auto]'?'Порты UART назначены.':'Назначения UART не конфликтуют.';
    const solder='<button class="w-solder'+(first?' w-broken':!circuit?.total?' w-blank':'')+'"'+path('solder',first?.message||'Открыть пайку')+wireTarget(first)+'>'+icon(first?'alert':circuit?.total?'ok':'link',16)+wireTitle(circuit)+icon('next',13)+'</button>';
    const foot='<div class="w-status"><div role="status" class="w-result '+(err?'w-fault':caution?'w-caution':'')+'">'+icon(err?'alert':caution?'info':'ok',22)+'<span>'+status+'</span></div><button class="w-auto" title="Распределить свободные порты без пайки проводов" data-wire-auto '+(disabled?'disabled':'')+'>'+icon('ports',17)+'Назначить UART</button><button data-act="close" class="primary">К сборке</button></div><div class="w-wirefoot"><div class="w-note">Токи расчётные. Назначение UART не подключает провода. Нажмите на счётчик, чтобы перейти к пайке.</div>'+solder+'<button'+path('test','Проверить сборку')+'>'+icon(problems?'alert':'ok',16)+'Проверка'+(problems?' · '+problems:'')+'</button></div>';
    root.innerHTML=head+graph+rail+foot;
    if(focus)root.querySelector(focus)?.focus({preventScroll:true});
  };
  root.onchange=ev=>{
    const input=ev.target,key=input.dataset.wire;
    if(key&&Object.hasOwn(portNames,key)){
      modify(x=>{x.ports[key]=+input.value});
      refresh('[data-wire="'+key+'"]');
    }else if(input.hasAttribute('data-wire-level')){
      modify(x=>{x.led.brightness=+input.value/100});
      refresh('[data-wire-level]');
    }
  };
  root.oninput=ev=>{
    if(ev.target.hasAttribute('data-wire-level'))ev.target.nextElementSibling.textContent=ev.target.value+'%';
  };
  root.onclick=ev=>{
    const btn=ev.target.closest('button');
    if(!btn||btn.disabled)return;
    if(btn.dataset.jointGroup&&jump)return jump('solder',btn.dataset.jointGroup,btn.dataset.jointWire);
    if(btn.dataset.wJump&&jump)return jump(btn.dataset.wJump);
    const k=btn.dataset.wireToggle;
    if(k==='gps'||k==='buzzer'){
      modify(x=>{x.extras[k]=!x.extras[k]});
      refresh('[data-wire-toggle="'+k+'"]');
    }else if(btn.hasAttribute('data-wire-auto')){
      const next=suggest(b,routing(b));
      if(JSON.stringify(next)!==JSON.stringify(b.ports))modify(x=>{x.ports=next});
      refresh('[data-wire-auto]');
    }
  };
  refresh();
}
