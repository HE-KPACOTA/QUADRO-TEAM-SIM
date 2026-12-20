import {normalized} from './exchange.js'
const LS='quadro.studio.4.',old='quadro.workshop.pro.v2';
export const copy=a=>typeof structuredClone==='function'?structuredClone(a):JSON.parse(JSON.stringify(a));
export const token=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
export async function makeVault(onError){
 let db=null;
 try{
  db=await new Promise((ok,no)=>{
   const rq=indexedDB.open('QUADRO-STUDIO-4',1);
   rq.onupgradeneeded=()=>rq.result.createObjectStore('v');
   rq.onsuccess=()=>ok(rq.result);rq.onerror=()=>no(rq.error);rq.onblocked=()=>no()
  })
 }catch{}
 const req=(key,value)=>new Promise((resolve,reject)=>{
  if(!db){
   try{if(value===undefined)resolve(JSON.parse(localStorage.getItem(LS+key)||'null'));else {localStorage.setItem(LS+key,JSON.stringify(value));resolve(true)}}catch(e){reject(e)}
   return
  }
  const t=db.transaction('v',value===undefined?'readonly':'readwrite'),st=t.objectStore('v');
  const r=value===undefined?st.get(key):st.put(value,key);
  t.oncomplete=()=>resolve(r.result);t.onabort=()=>reject(t.error);t.onerror=()=>reject(t.error);
 });
 let entries=[],draft;
 try{
  let saved=await req('hangar');
  if(!Array.isArray(saved)){let store=[];try{store=JSON.parse(localStorage.getItem(old)||'[]')}catch{}
   saved=Array.isArray(store)?store.map(build=>({id:token(),build,time:0,revision:1})):[]}
  for(const a of saved)try{entries.push({...a,build:normalized(a.build),past:(a.past||[]).slice(0,3).map(v=>({...v,build:normalized(v.build)}))})}catch{}
  const r=await req('last');
  if(r)draft={...r,build:normalized(r.build),base:normalized(r.base),steps:(r.steps||[]).map(st=>({...st,build:normalized(st.build)}))}
 }catch{onError()}
 function write(k,x){
  return req(k,x).then(()=>true).catch(()=>{onError();return false})
 }
 return {entries,draft,close:()=>db?.close(),store:async()=>{
  const ok=await write('hangar',entries);
  if(ok)try{localStorage.setItem(LS+'count',String(entries.length))}catch{}
  return ok
 },keep:s=>write('last',s)}
}
