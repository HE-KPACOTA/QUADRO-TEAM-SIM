import {parts} from './parts.js'
import {openings} from './shapes.js'

export const extraDefs=[...parts,{type:'race-marker',label:'Метка',category:'Трасса',w:4,h:3,d:.04,color:'#e00019'}]
const cache=new Map(parts.map(p=>[p.type,openings(p.type)]))
for(const [type,w,h] of [['gate',5.2,4.6],['race-marker',4,3]]){
  cache.set(type,[{center:[0,h/2,0],normal:[0,0,-1],right:[1,0,0],w,h}])
}
export const slots=type=>cache.get(type)||[]
const empty=()=>({start:null,points:[],finish:null})
const match=(a,b)=>a?.id===b.id&&a.slot===b.slot
export function route(doc){
  const {start,points,finish}=doc.race||empty()
  const list=points.map((p,i)=>({...p,role:'cp',number:i+1}))
  if(start)list.unshift({...start,role:'start'})
  if(finish)list.push({...finish,role:'finish'})
  return list
}

// Roles belong to individual openings. Reassigning one cannot displace
// another start or finish. A caller may clear that role explicitly first.
export function assign(doc,obj,slot,role){
  const track=doc.race||empty(),ref={id:obj.id,slot}
  if(!['','start','cp','finish'].includes(role)||!slots(obj.type)[slot]||obj.hidden||obj.locked)return false
  if(track[role]&&!match(track[role],ref))return false
  const old=route(doc).find(a=>match(a,ref))
  if((old?.role||'')===role)return true
  const point={...ref,reverse:old?.reverse??false}
  if(old?.role==='cp')track.points.splice(old.number-1,1)
  else if(old)track[old.role]=null
  if(role==='cp')track.points.push(point)
  else if(role)track[role]=point
  doc.race=track
  return true
}
export function reverse(doc,ref){
  const track=doc.race
  const p=track&&[track.start,...track.points,track.finish].find(p=>match(p,ref))
  if(p)p.reverse=!p.reverse
}
export function dropRefs(doc,ids){
  const r=doc.race
  if(!r)return
  for(const key of ['start','finish'])if(ids.has(r[key]?.id))r[key]=null
  r.points=r.points.filter(p=>!ids.has(p.id))
}
export function autoRole(doc,type){
  if(!slots(type).length)return ''
  if(type.endsWith('-timing')){
    if(!doc.race?.start)return 'start'
    if(!doc.race?.finish)return 'finish'
  }
  return 'cp'
}

// The editor regenerates object IDs on import. Remap references in the
// same transaction and reject corrupt races before replacing the draft.
export function readRace(raw,objectMap){
  const invalid=()=>{throw Error('Повреждён маршрут гонки')}
  if(!raw||!Array.isArray(raw.points)||raw.points.length>objectMap.size*3)invalid()
  const used=new Set()
  function parse(p){
    const o=objectMap.get(p?.id)
    if(!o||!Number.isInteger(p.slot)||!slots(o.type)[p.slot]||typeof p.reverse!=='boolean')invalid()
    const key=o.id+'/'+p.slot
    if(used.has(key))invalid()
    used.add(key)
    return {id:o.id,slot:p.slot,reverse:p.reverse}
  }
  return {start:raw.start===null?null:parse(raw.start),points:raw.points.map(parse),
    finish:raw.finish===null?null:parse(raw.finish)}
}
export function transform(o,point,ground){
  const g=slots(o.type)[point.slot],yaw=o.yaw*Math.PI/180
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const rotate=([x,y,z],k=1)=>[k*(c*x+s*z),k*y,k*(c*z-s*x)]
  const [x,y,z]=rotate(g.center,o.k)
  const base=ground.getHeight(o.x,o.z)+o.y
  return {...point,center:[o.x+x,base+y,o.z+z],normal:rotate(g.normal,point.reverse?-1:1),
    right:rotate(g.right),w:g.w*o.k,h:g.h*o.k,hidden:o.hidden,
    bottom:g.bottom===undefined?undefined:base+g.bottom*o.k}
}
export function worldSteps(doc,ground){
  const byId=new Map(doc.list.map(o=>[o.id,o]))
  return route(doc).map(p=>transform(byId.get(p.id),p,ground))
}
export function issue(doc,steps,radius){
  if(!doc.race?.start)return 'Назначьте старт гонки'
  if(!doc.race.points.length)return 'Добавьте хотя бы один чекпоинт'
  if(!doc.race.finish)return 'Назначьте финиш'
  if(steps.some(p=>p.hidden))return 'Включите видимость всех точек трассы'
  if(steps.some(p=>Math.min(p.w,p.h)<=2*radius))return 'Проём слишком мал для дрона. Увеличьте масштаб.'
  if(steps.some(p=>Math.max(Math.abs(p.center[0]),Math.abs(p.center[2]))>=doc.size/2))return 'Верните точки трассы в границы карты'
  return ''
}
