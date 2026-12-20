import { randomUUID } from 'node:crypto';
import { assert, Rejection, blocked, str, image } from './common.mjs';
import { buildHash,courseHash } from './projects-hash.mjs';

const allowed=['private','view','copy'];
const invalid='Проект недоступен.';
function unlocked(ctx,p){
 assert(!Object.values(ctx.s.events||{}).some(e=>e.projectId===p.id&&!e.cancelled&&e.end>ctx.now),'Трасса участвует в соревновании. До завершения создайте отдельную копию.');
}
const rid=id=>typeof id==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
const bytes=v=>Buffer.byteLength(JSON.stringify(v));
const kinds=['map','track','drone'];
const permitted=(p,uid,s)=>p.owner===uid || (!p.archived && p.visibility!=='private' && (!uid||!blocked(s,uid,p.owner)));

export function view({uid,s}){
 const projects={};
 for(const p of Object.values(s.projects)){
  if(!permitted(p,uid,s))continue;
  const {history,origin,localId,...publicData}=p;
  projects[p.id]=p.owner===uid ? p : publicData;
 }
 return {projects};
}

async function parse(b){
 assert(b.data && kinds.includes(b.kind) && bytes(b.data)<=3000000,'Укажите проект до 3 МБ.');
 const kind=b.kind;
 if(kind==='drone'){
  const [{normalized},{packFlightBuild,validateFlightBuild},{models,stats}]=await Promise.all([
   import('../../../../src/workshop/exchange.js'), import('../../../../src/workshop/contract.js'),import('../../../../src/workshop/data.js')
  ]);
  let build,details;
  try {
   if(!b.data.harness)throw Error();
   build=normalized(b.data);
   details=stats(build);
  }catch{throw new Rejection('Проверьте файл сборки и схему пайки в мастерской.')}
  const model=build.id,m=models[model];
  let spec;
  try { spec=validateFlightBuild(model,packFlightBuild(build,'profile')); } catch { /* editable draft */ }
  const tune=b.tune||null;
  if(tune)assert(Array.isArray(tune.profiles)&&tune.profiles.length<=8&&Number.isInteger(tune.active)&&bytes(tune)<18000,'Повреждён профиль PID.');
  const video=details.videoUnknown||details.mismatch||!details.o.vtx?'Не определено':details.o.vtx.hd?'HDZero':'Аналог · PAL';
  return {meta:{kind,model,video,mm:spec?.mm??m.mm,ready:!!spec,hasTune:!!tune,mass:Math.round(details.mass*10)/10,buildHash:await buildHash(build),name:str(build.name.trim()||m.name,35)},data:build,tune};
 }
 const {parseMap}=await import('../../../../map-editor/src/model.js');
 let doc;
 try{doc=parseMap(JSON.stringify(b.data));}catch{throw new Rejection('Нужна корректная карта из редактора QUADRO.')}
 const meta={kind,name:str(doc.name,48),objects:doc.list.length,mm:0};
 if(kind==='track'){
  const {worldSteps,issue}=await import('../../../../map-editor/src/race/course.js');
  const {droneSpec}=await import('../../../../src/fleet/specs.js');
  const model=({75:'moth26',130:'pyro',200:'void',330:'vader'})[b.mm];
  assert([75,130,200,330].includes(b.mm),'Укажите класс трассы.');
  const problem=issue(doc,worldSteps(doc,{getHeight:()=>0}),droneSpec(model).radius);
  assert(!problem,problem);
  Object.assign(meta,{courseHash:await courseHash(doc),mm:b.mm,gates:doc.race.points.length+2,ready:true});
 }
 return {meta,data:doc};
}
function link(s,p,key){
 if(!key)return;
 assert(rid(key),'Некорректный ключ мастерской.');
 for(const each of Object.values(s.projects))if(each.owner===p.owner&&each.kind===p.kind&&each.localId===key)delete each.localId;
 p.localId=key;
 if(p.kind==='drone')for(const f of Object.values(s.flights||{}))
  if(f.user===p.owner&&f.droneId==='local-'+key&&f.model===p.model)f.droneId=p.id;
}
function save(ctx,snap,p,origin,key){
 const {uid,s,now}=ctx;
 const fresh=!p;
 if(fresh){
  assert(Object.values(s.projects).filter(x=>x.owner===uid).length<250,'Достигнут лимит проектов.');
  p={id:randomUUID(),owner:uid,version:0,visibility:'private',history:[],archived:false,origin:origin||null};
  s.projects[p.id]=p;
 }
 const used=Object.values(s.projects).filter(x=>x.owner===uid).reduce((a,x)=>a+x.history.reduce((n,h)=>n+h.bytes,0),0);
 const size=bytes(snap);
 assert(used+size<=80*1024*1024,'Лимит версий пилота 80 МБ. Экспортируйте резервную копию.');
 const version=p.version+1;
 Object.assign(p,snap.meta,{version,updated:now,preview:snap.preview||''});
 p.history.push({version,name:p.name,updated:now,bytes:size,buildHash:p.buildHash,courseHash:p.courseHash});
 ((s.projectFiles??={})[p.id]??=[]).push(snap);
 link(s,p,key);
 return p.id;
}
export async function act(ctx,cmd,b={}){
 const {uid,s,me}=ctx;
 assert(uid&&me,'Войдите в профиль.');
 const p=Object.hasOwn(s.projects,b.id)?s.projects[b.id]:null;
 if(cmd==='projects.save'){
  if(b.id)assert(p&&p.owner===uid&&!p.archived&&p.kind===b.kind,invalid);
  const snap=await parse(b);
  if(b.preview)snap.preview=image(b.preview);
  const conflict=!!p && b.version!==p.version;
  const origin=conflict?{id:p.id,owner:uid,version:Number.isInteger(b.version)?b.version:null,conflict:true}:null;
  if(p&&!conflict)unlocked(ctx,p);
  const id=save(ctx,snap,conflict?null:p,origin,b.localId);
  return {id,conflict};
 }
 assert(p&&permitted(p,uid,s),invalid);
 if(cmd==='projects.copy'){
  assert(!p.archived&&(p.owner===uid||p.visibility==='copy'),'Автор запретил копирование.');
  assert(p.version===b.version,'Проект обновлён. Откройте карточку ещё раз.');
  const snap=structuredClone(s.projectFiles[p.id].at(-1));
  if(p.kind==='drone' && p.owner!==uid)snap.data.prices={};
  return {id:save(ctx,snap,null,{id:p.id,owner:p.owner,version:p.version})};
 }
 assert(p.owner===uid,invalid);
 const version=b.version??p.version;
 assert(Number.isInteger(version)&&version>=1&&version<=p.version,'Проверьте версию.');
 if(cmd==='projects.download')return s.projectFiles[p.id][version-1];
 assert(p.version===version,'Проект обновлён. Откройте карточку ещё раз.');
 unlocked(ctx,p);
 if(cmd==='projects.link'){
  assert(p.kind==='drone' && rid(b.localId),'Не найдена сборка.');
  link(s,p,b.localId);
 }else if(cmd==='projects.revert'){
  assert(Number.isInteger(b.target)&&b.target>0&&b.target<p.version&&!p.archived,invalid);
  return {id:save(ctx,structuredClone(s.projectFiles[p.id][b.target-1]),p)};
 }else if(cmd==='projects.privacy'){
  assert(allowed.includes(b.visibility)&&!p.archived,'Выберите режим доступа.');
  p.visibility=b.visibility;
 }else if(cmd==='projects.archive'){
  p.archived=!p.archived;
  p.visibility='private';
  if(me.favorite===p.id)me.favorite='';
 }else throw new Rejection('Неизвестная операция с проектом.');
 return {id:p.id};
}
