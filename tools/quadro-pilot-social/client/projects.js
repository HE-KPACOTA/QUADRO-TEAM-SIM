import {fleet} from '../fleet/catalog.js';
export {buildHash,courseHash} from './projects-hash.js';
const pictures=import.meta.glob('./media/*.webp',{query:'?url',import:'default',eager:true});
const stock=fleet.map(d=>({...d,id:'stock-'+d.id,model:d.id,kind:'drone',ready:true,version:1,stock:true,video:d.id==='type-r'?'Аналог · PAL':'HDZero'}));
const names={drone:'Дрон',track:'Трасса',map:'Карта'};
const visibility={private:'Только я',view:'Только просмотр',copy:'Можно копировать'};
const date=t=>new Date(t).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'});
let prefs=new WeakMap();
function options(ui){
 const key=ui.state.me?.id;
 if(!prefs.has(ui.root)||prefs.get(ui.root)?.key!==key)prefs.set(ui.root,{key,filter:'all',kind:'all'});
 return prefs.get(ui.root);
}
function choice(ui,title,items,selected,action,id=''){
 return '<label>'+title+'<select data-change="projects.'+action+'" data-id="'+ui.esc(id)+'">'+Object.entries(items).map(([v,t])=>
   '<option value="'+ui.esc(v)+'" '+(selected===v?'selected':'')+'>'+ui.esc(t)+'</option>').join('')+'</select></label>';
}
const find=(ui,id)=>ui.state.projects[id]||stock.find(d=>d.id===id);
const spec=p=>[p.mm?p.mm+' мм':'',p.video,p.mass?p.mass+' г':'',p.objects?p.objects+' объектов':'',p.gates?p.gates+' ворот':''].filter(Boolean).join(' · ');
function cover(ui,p){
 const img=p.preview||(p.kind==='drone'?(pictures['./media/'+p.model+'.webp']||new URL('../fleet/images/solovey.png',import.meta.url).href):new URL('./media/track.jpg',import.meta.url).href);
 return `<div class="pr-cover ${p.kind}"><b>${p.mm||names[p.kind]}</b><img alt="" src="${ui.esc(img)}"><span>${p.stock?'Заводская':'v'+p.version}</span>${!p.archived&&ui.state.me?.favorite===p.id?'<em>В шапке</em>':''}</div>`;
}
function card(ui,p){
 const {esc,state:s}=ui;
 const st=(p.owner&&p.owner!==s.me?.id?s.publicDroneStats:s.droneStats)?.[p.id]||{};
 const sec=Math.floor(st.seconds||0);
 const metrics=[['Вылеты',st.flights||0],['Налёт',sec>=3600?Math.floor(sec/3600)+' ч '+Math.floor(sec%3600/60)+' м':sec>=60?Math.floor(sec/60)+' м':sec+' с'],['Победы',st.wins||0],['Краши',st.crashes||0]];
 const show=p.kind==='drone' && (p.stock||s.me?.id===p.owner||s.publicTotals?.[p.owner]);
 return `<article class="pr-card"><button class="pr-link" data-go="projects" data-id="${p.id}">
 ${cover(ui,p)}<div class="pr-head"><h2>${esc(p.name)}</h2><p>${esc(spec(p))}</p>
 <span class="muted">${p.archived?'В архиве':p.stock?'Базовая модель':(!p.ready&&p.kind==='drone'?'Черновик · ':'')+visibility[p.visibility]}</span></div></button>
 ${show?`<button class="pr-log" data-go="log" data-id="${p.id}"><span class="pr-cells">${metrics.map(([n,v])=>`<span>${n}<b>${v}</b></span>`).join('')}</span>Статистика дрона →</button>`:''}</article>`;
}
function detail(ui,p){
 const {state:s,esc,btn}=ui, own=!!s.me&&(p.stock||s.me.id===p.owner),source=p.origin;
 const access=own&&!p.stock&&!p.archived;
 const where=p.kind==='drone'?'garage':'projects';
 const privacy=access?choice(ui,'Доступ',visibility,p.visibility,'visibility',p.id):'';
 return `<div class="row"><button class="btn ghost" data-go="${where}" data-id="${own?'':p.owner||''}">← ${where==='garage'?'Дроны':'Проекты'}</button>
 ${p.owner?`<button class="btn ghost" data-go="home" data-id="${p.owner}">${esc(s.users[p.owner]?.name||'Пилот')}</button>`:''}</div>
 <h1>${esc(p.name)}</h1>
 <div class="grid2"><div>${card(ui,p)}</div>
 <section class="pane"><h2>${names[p.kind]} · v${p.version}</h2><p>${esc(spec(p))}</p>
 ${p.kind==='drone'?'<p>'+(p.ready?'Проверка сборки пройдена':'Черновик. Завершите сборку в мастерской.')+'</p>':''}
 ${source?'<p class="muted">'+(source.conflict?'Сохранена конфликтная версия':'Копия · '+esc(s.users[source.owner]?.name||'Пилот'))+' · v'+(source.version||'—')+'</p>':''}
 ${privacy}
 <div class="row">${own&&!p.stock?btn('projects.export','Скачать JSON',p.id):''}
 ${access?btn('projects.local',p.kind==='drone'?'В мастерскую':'В редактор',p.id,'primary'):''}
 ${access&&p.hasTune?btn('projects.tune','Применить PID и Rates',p.id):''}
 ${!p.stock&&!p.archived&&s.me&&(own||p.visibility==='copy')?btn('projects.copy',own?'Дублировать':'В мои проекты',p.id,own?'soft':'primary'):''}
 ${s.me&&!p.stock&&!p.archived&&p.visibility!=='private'?'<button class="btn soft" data-go="chat" data-id="share:'+p.id+'">Поделиться</button>':''}
 ${own&&p.kind==='drone'&&!p.archived?btn('projects.star',s.me.favorite===p.id?'Убрать из шапки':'В шапку профиля',p.id):''}
 ${own&&!p.stock?btn('projects.archive',p.archived?'Вернуть из архива':'В архив',p.id,'ghost'):''}</div>
 <p class="muted">${p.stock?'Выберите модель в меню полёта.':p.kind==='drone'?'В мастерскую добавляется отдельная копия. Выберите её в списке сборок перед полётом.': 'В редакторе откройте сохранённую копию. Для полёта загрузите JSON через «Выбрать карту с компьютера».'}</p>
 ${access?'<div class="row">'+btn('projects.device','Новая версия с устройства',p.id)+btn('projects.file','Версия из файла',p.id)+'</div>':''}
 </section></div>
 ${own&&!p.stock?`<section class="pane"><h2>История версий</h2>${p.history.slice().reverse().map(v=>`<div class="pr-hist"><b>v${v.version} · ${esc(v.name)}</b><span class="muted">${date(v.updated)} · ${Math.ceil(v.bytes/1024)} КБ</span>${btn('projects.export','JSON',p.id+':'+v.version)}${access&&v.version!==p.version?btn('projects.revert','Восстановить',p.id+':'+v.version):''}</div>`).join('')}</section>`:''}`;
}
export function render(ui,page,id){
 const {state:s,btn,esc}=ui, isGarage=page==='garage', pref=options(ui);
 const p=id&&find(ui,id);
 if(p)return detail(ui,p);
 const owner=id||s.me?.id;
 if(!owner)return '<h1>Мои проекты</h1><p>Войдите, чтобы сохранить копии сборок и карт.</p><button class="btn primary" data-go="login">Войти</button>';
 if(id&&!s.users[id])return '<h1>Проект недоступен</h1><button class="btn soft" data-go="projects">Мои проекты</button>';
 const own=owner===s.me?.id;
 let rows=Object.values(s.projects).filter(v=>v.owner===owner).sort((a,b)=>b.updated-a.updated);
 if(isGarage){
  rows=rows.filter(v=>!v.archived&&v.kind==='drone');
  if(own&&pref.filter!=='custom')rows.push(...stock);
  if(own&&pref.filter==='stock')rows=rows.filter(v=>v.stock);
 }else rows=rows.filter(v=>own&&pref.kind==='archive'?v.archived:!v.archived&&(!own||pref.kind==='all'||pref.kind===v.kind));
 return `<div class="row"><h1>${own?isGarage?'Мои дроны':'Мои проекты':(isGarage?'Дроны пилота':'Проекты пилота')+' · '+esc(s.users[id]?.name||'')}</h1>
 ${own?btn('projects.device','С устройства','','primary')+btn('projects.file','Импорт JSON'):''}</div>
 ${own?`<div class="row">${isGarage?choice(ui,'Сборки',{all:'Все',custom:'Из мастерской',stock:'Заводские'},pref.filter,'filter'):choice(ui,'Вид',{all:'Все проекты',...names,archive:'Архив'},pref.kind,'kind')}<span class="muted">Локальные данные остаются на устройстве. Добавьте нужные копии в профиль вручную.</span></div>`:''}
 <div class="grid3 pr-catalog">${rows.map(p=>card(ui,p)).join('')||'<section class="pane">Здесь пока нет проектов.</section>'}</div>`;
}

function dbOpen(name,store,opts){
 return new Promise((ok,no)=>{
  const req=indexedDB.open(name,1);
  req.onupgradeneeded=()=>req.result.createObjectStore(store,opts);
  req.onsuccess=()=>ok(req.result);
  req.onerror=req.onblocked=()=>no(Error('Хранилище занято. Закройте другие окна редактора или скачайте JSON.'));
 });
}
async function transact(map,write,fn){
 const table=map?'maps':'v';
 const db=map?await dbOpen('quadro.maps.collection',table,{keyPath:'id',autoIncrement:true}):await dbOpen('QUADRO-STUDIO-4','v');
 try{
  return await new Promise((ok,no)=>{
   const tx=db.transaction(table,write?'readwrite':'readonly');
   const st=tx.objectStore(table);
   tx.onerror=tx.onabort=()=>no(Error('Не удалось записать копию. Проверьте свободное место.'));
   const req=fn(st,tx);
   tx.oncomplete=()=>ok(req.result);
  });
 }finally{db.close();}
}
async function device(){
 const {makeVault}=await import('../workshop/vault.js');
 let warning=false;
 const vault=await makeVault(()=>warning=true);
 vault.close();
 const items=vault.entries.map(r=>({name:r.build.name||r.build.id,localId:r.id,data:r.build,kind:'drone',preview:r.image,revision:r.revision}));
 try{
  const {parseMap}=await import('../../map-editor/src/model.js');
  const pages=await transact(true,false,st=>st.getAll());
  const draft=localStorage.getItem('quadro.editor.v1.draft');
  if(draft)pages.push({id:'draft',data:draft});
  for(const entry of pages.reverse()){
   try{
    const data=parseMap(entry.data);
    items.push({name:data.name+(entry.id==='draft'?' · черновик':''),localId:'map-'+entry.id,data,kind:'map',preview:entry.preview});
   }catch{warning=true;}
  }
 }catch{warning=true;}
 return {items,warning};
}
function importBox(ui,row,target){
 const pref=options(ui);
 const kind=target?.kind || (row.kind==='map'&&row.data.race?.finish?'track':row.kind);
 if(target && (target.kind==='drone')!==(row.kind==='drone'))throw Error('Выберите файл того же типа.');
 pref.upload={...row,target};
 const choiceKind=row.kind==='map'&&!target?`<label>Сохранить как<select name="kind"><option value="map">Карта</option><option value="track" ${kind==='track'?'selected':''}>Гоночная трасса</option></select></label>`:'';
 ui.pop(target?'Новая версия · '+target.name:'Добавить в профиль',`<form class="pr-upload" data-form="projects.upload">
 <h3>${ui.esc(row.name)}</h3>
 ${choiceKind}
 ${row.kind==='drone'?'<label><input type="checkbox" name="tune"> Включить игровые PID и Rates модели с этого устройства</label>':`<label>Класс для гонки<select name="mm">${[75,130,200,330].map(n=>'<option value="'+n+'" '+((target?.mm||200)===n?'selected':'')+'>'+n+' мм</option>').join('')}</select></label>`}
 <p class="muted">${target?'Текущая версия останется в истории. Видимость новой версии сохраняется.':'Новый проект будет доступен только вам.'}</p>
 <div class="row"><button class="btn primary" type="submit">${target?'Сохранить версию':'Создать копию'}</button>${target?ui.btn('projects.fork','Отдельный проект'):''}</div></form>`);
}
function pick(ui,item,target){
 const existing=target||Object.values(ui.state.projects).find(p=>!p.archived&&p.owner===ui.state.me.id&&item.localId&&p.localId===item.localId);
 importBox(ui,item,existing);
}
async function appendLocal(p,snap){
 if(p.kind==='drone'){
  const {normalized}=await import('../workshop/exchange.js');
  const {token}=await import('../workshop/vault.js');
  const build=normalized(snap.data);
  const localId=token();
  const entry={id:localId,revision:1,time:Date.now(),build,history:[],past:[],socialCopy:true,
   image:snap.preview?.startsWith('data:image/jpeg;base64,')?snap.preview:''};
  let count;
  await transact(false,true,(st,tx)=>{
   const req=st.get('hangar');
   req.onsuccess=()=>{
    if(req.result!==undefined&&!Array.isArray(req.result))return tx.abort();
    let old=[];
    try{if(req.result===undefined)old=JSON.parse(localStorage.getItem('quadro.workshop.pro.v2')||'[]').map(b=>({id:token(),revision:1,time:0,build:b,past:[]}));}catch{return tx.abort();}
    const rows=[entry,...(req.result||old)];
    count=rows.length;
    st.put(rows,'hangar');
   };
   return req;
  });
  try{localStorage.setItem('quadro.studio.4.count',String(count));localStorage.setItem('quadro.studio.4.selected',localId);}catch{}
  return localId;
 }
 const {parseMap}=await import('../../map-editor/src/model.js');
 const data=JSON.stringify(parseMap(JSON.stringify(snap.data)));
 await transact(true,true,st=>st.add({name:p.name,data,preview:snap.preview||new URL('./media/track.jpg',import.meta.url).href,time:Date.now()}));
}
export function reset(){prefs=new WeakMap();}
export async function handle(ui,a,id,el){
 const pref=options(ui), {call,toast,go,close,btn,esc,state:s}=ui;
 const [key,ver]=String(id||'').split(':');
 const p=find(ui,key);
 const cmd=a.slice('projects.'.length);
 const member=s.me?.id;
 if(!member)throw Error('Войдите в профиль.');
 const check=()=>{if(ui.state.me?.id!==member||options(ui)!==pref)throw Error('Профиль сменился. Повторите действие.');};
 if(cmd==='filter'||cmd==='kind'){pref[cmd]=el.value;ui.redraw();return;}
 if(cmd==='device'){
  const {items,warning}=await device();check();
  pref.items=items.filter(item=>!p||(p.kind==='drone')===(item.kind==='drone'));
  pref.target=p;
  return ui.pop('На этом устройстве',`<p>Выберите сборку или карту. Локальные оригиналы сохранятся. На общем компьютере переносите только свои проекты.</p>${warning?'<p>Часть данных недоступна. Можно загрузить JSON.</p>':''}${pref.items.map((row,i)=>`<div class="pr-hist"><b>${esc(row.name)}</b><span>${names[row.kind]} ${row.revision?'v'+Number(row.revision):''}</span>${btn('projects.pick','Выбрать',String(i))}</div>`).join('')||'<p class="muted">Нет сохранённых проектов данного типа.</p>'}${btn('projects.file','Из файла',p?.id||'')}`);
 }
 if(cmd==='pick')return pick(ui,pref.items[Number(id)],pref.target);
 if(cmd==='fork')return importBox(ui,pref.upload,null);
 if(cmd==='file')return ui.pop('Импорт JSON',`<p>Выберите файл из мастерской или редактора карт QUADRO до 3 МБ.</p><input type="file" accept=".json,application/json" data-change="projects.read" data-id="${key}">`);
 if(cmd==='read'){
  const f=el.files?.[0];if(!f)return;
  if(f.size>3000000)throw Error('Файл больше 3 МБ.');
  const raw=JSON.parse(await f.text());
  let data,kind;
  if(raw?.format==='quadro.map'){
   const {parseMap}=await import('../../map-editor/src/model.js');
   data=parseMap(JSON.stringify(raw));kind='map';
  }else if(/^quadro-workshop\/[234]$/.test(raw?.format)){
   if(raw.format.endsWith('4')&&!raw.build?.harness)throw Error('В файле нет схемы пайки.');
   const {normalized}=await import('../workshop/exchange.js');
   data=normalized(raw.build);kind='drone';
  }else throw Error('Формат проекта не поддерживается.');
  check();
  return pick(ui,{data,kind,name:data.name||data.id},p);
 }
 if(cmd==='upload'){
  const {target,data,localId,preview,kind}=pref.upload;
  const f=new FormData(el);
  const tune=f.has('tune')?(await import('../tune/profiles.js')).loadBank(data.id):null;
  check();
  const snap={id:target?.id,version:target?.version,data,localId,kind:target?.kind||f.get('kind')||kind,mm:Number(f.get('mm')),tune,
   preview:typeof preview==='string'&&preview.length<=245000&&/^data:image\/(jpeg|png|webp);base64,/.test(preview)?preview:''};
  const item=await call('projects.save',snap);
  check();pref.upload=null;pref.items=[];close();go('projects',item.id);toast(item.conflict?'На другом устройстве есть изменения. Обе версии сохранены отдельно.':'Проект сохранён в профиле.');return;
 }
 if(!p)throw Error('Проект недоступен.');
 const req={id:p.id,version:p.version};
 if(cmd==='star'){await call('profile.favorite',{id:s.me.favorite===p.id?'':p.id});ui.redraw();return;}
 if(cmd==='visibility'){await call('projects.privacy',{...req,visibility:el.value});ui.redraw();toast('Доступ обновлён');return;}
 if(cmd==='copy'){const copy=await call('projects.copy',req);go('projects',copy.id);toast('Создана личная копия');return;}
 if(cmd==='archive'||cmd==='revert'){
  if(!await ui.confirm(cmd==='revert'?'Добавить содержимое версии '+ver+' новой версией?':p.archived?'Вернуть проект в личный раздел?':'Скрыть проект и переместить в архив?'))return;
  check();await call(a,{...req,target:Number(ver)});ui.redraw();return;
 }
 if(cmd==='export'||cmd==='local'||cmd==='tune'){
  const snap=await call('projects.download',{...req,version:Number(ver)||p.version});
  check();
  if(cmd==='export'){
   const {download}=await import('../workshop/exchange.js');
   const payload=p.kind==='drone'?{format:'quadro-workshop/4',build:snap.data}:snap.data;
   const safeName=(snap.meta.name||'project').replace(/[^a-zA-Zа-яА-Я0-9._-]/g,'-');
   return download(safeName+'-v'+(ver||p.version)+(p.kind==='drone'?'.workshop.quadro.json':'.quadro.json'),JSON.stringify(payload),'application/json');
  }
  if(cmd==='tune'){
   if(!snap.tune||!await ui.confirm('Заменить банк PID и Rates для всех локальных сборок модели '+p.model.toUpperCase()+'? Прежняя версия сохранится на этом устройстве.'))return;
   const {loadBank,saveBank}=await import('../tune/profiles.js');check();
   const old=loadBank(p.model);
   localStorage.setItem('quadro.pilot.backup.'+p.model+'.'+Date.now(),JSON.stringify(old));
   if(!saveBank(p.model,snap.tune)){saveBank(p.model,old);throw Error('Не удалось сохранить банк PID.');}
   toast('Настройки модели сохранены.');return;
  }
  if(!await ui.confirm('Добавить отдельную копию на это устройство? Она будет видна всем местным пользователям игры.'))return;
  check();const localId=await appendLocal(p,snap);
  if(localId){
   check();await call('projects.link',{...req,localId});toast('Копия добавлена в мастерскую и выбрана для полёта.');
  }else toast('Карта добавлена в сохранённые копии редактора.');
  return;
 }
}
