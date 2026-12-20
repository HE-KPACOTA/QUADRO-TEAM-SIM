import {catalog} from './assets.js'
import {terrainData,SIZE,RES} from './ground.js'
import {extraDefs,readRace,assign} from './race/course.js'
export const defs=Object.fromEntries([...catalog,...extraDefs].map(d=>[d.type,d]))
export const MAX=800, lim=SIZE/2
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const tenth=x=>Math.round(x*10)/10
export const rad=d=>d*Math.PI/180
export const turn=d=>((d%360)+360)%360
let serial=0
export function obj(type,x,z,extra={}){
  return {id: 'o'+(++serial),type,x:tenth(x),z:tenth(z),y:0,yaw:0,k:1,color:defs[type].color.toLowerCase(),locked:false,hidden:false,...extra}
}
export function generate(preset='demo',name='Промзона у озера',seed=1337){
  const heights=terrainData(preset==='demo'?'valley':preset,seed)
  const list=[],add=(...args)=>{const a=obj(...args);list.push(a);return a}
  const doc={format:'quadro.map',version:1,size:SIZE,res:RES,seed,preset,name,water:-2,sun:42,heights,list}
  if(preset!=='demo'){add('pad',0,0);return doc}
  add('slab',0,0,{k:.76,locked:true})
  add('warehouse',-20,-17,{k:.91})
  add('frame',24,-20,{k:1.04})
  add('mast',-45,-25,{k:.85})
  add('tank',-37,6)
  add('tank',-37,15)
  add('pipe',-23,9,{yaw:0})
  add('pad',0,31)
  add('gate',0,17)
  add('gate',0,1)
  add('gate',9,-20,{yaw:90})
  add('container',17,12,{color:'#d74831'})
  add('container',16,17,{color:'#286b91'})
  add('container',16,17,{y:2.6,color:'#e6a233'})
  add('container',32,10,{yaw:90,color:'#327475'})
  add('container',32,10,{yaw:90,color:'#b33323',y:2.6})
  add('container',27,24,{color:'#cb6726'})
  add('container',28,-4,{yaw:10,color:'#435e79'})
  add('container',-17,21,{yaw:16,color:'#457687'})
  for(const [x,z] of [[-30,20],[-27,20],[13,-7],[39,-1],[10,25],[-7,-1]])add('crate',x,z,{yaw:30})
  for(const [x,z] of [[-26,15],[-25,16],[-26,16],[22,4],[22,5],[21,5]])add('barrel',x,z)
  let s=seed
  const rand=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<440;i++){
    const x=(rand()-.5)*291,z=(rand()-.5)*271
    if(Math.abs(x)<53&&Math.abs(z)<41||Math.abs(x)<27&&z>37&&z<78)continue
    const ix=Math.round((x+lim)/2),iz=Math.round((z+lim)/2)
    if(heights[iz*RES+ix]<doc.water+.45)continue
    add(rand()>.15?'pine':'bush',x,z,{k:tenth(.73+rand()*.83),yaw:Math.round(rand()*359)})
  }
  return doc
}
export function parseMap(str){
  const a=JSON.parse(str)
  const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
  if(a?.format!=='quadro.map'||a.version!==1||a.size!==SIZE||a.res!==RES)throw Error('Нужна карта QUADRO версии 1 размером 384 м')
  if(typeof a.name!=='string'||!a.name.trim()||a.name.length>48||!valid(a.water,-30,30)||!valid(a.sun,5,85)||!Number.isSafeInteger(a.seed)||!['demo','flat','valley','hills'].includes(a.preset))throw Error('Ошибка в параметрах карты')
  if(!Array.isArray(a.heights)||a.heights.length!==RES*RES||!a.heights.every(v=>valid(v,-35,80)))throw Error('Повреждены высоты рельефа')
  if(!Array.isArray(a.list)||a.list.length>MAX||a.list.filter(o=>o?.type==='pad'&&!o.hidden).length!==1||a.list.filter(o=>o?.type==='pad').length!==1)throw Error('На карте должна быть одна стартовая площадка и не более '+MAX+' объектов')
  const ids=new Set(),list=a.list.map(o=>{
    if(!o||typeof o.type!=='string'||!Object.hasOwn(defs,o.type)||typeof o.id!=='string'||!/^o\d{1,9}$/.test(o.id)||ids.has(o.id)||!valid(o.x,-lim,lim)||!valid(o.z,-lim,lim)||!valid(o.y,-25,80)||!valid(o.k,.25,3)||!valid(o.yaw,-360,360)||typeof o.color!=='string'||!/^#[0-9a-f]{6}$/i.test(o.color)||typeof o.locked!=='boolean'||typeof o.hidden!=='boolean')throw Error('Недопустимый объект карты')
    ids.add(o.id)
    const {id,type,x,y,z,yaw,k,color,locked,hidden}=o
    return {id,type,x,y,z,yaw,k,color,locked,hidden}
  })
  const {format,version,size,res,seed,preset,name,water,sun,heights}=a
  const fresh=new Map(list.map(o=>[o.id,{...o,id:'o'+(++serial)}]))
  const doc={format,version,size,res,seed,preset,name,water,sun,heights,list:[...fresh.values()]}
  if(Object.hasOwn(a,'race'))doc.race=readRace(a.race,fresh)
  return doc
}
export function worldBoxes(a,y,shapes){
  const c=Math.cos(rad(a.yaw)),s=Math.sin(rad(a.yaw))
  return shapes.map(b=>{
    const yaw=rad(a.yaw)+(b.yaw||0)
    return {x:a.x+(c*b.x+s*b.z)*a.k,y:y+b.y*a.k,z:a.z+(c*b.z-s*b.x)*a.k,
      hx:b.hx*a.k,hy:b.hy*a.k,hz:b.hz*a.k,yaw,c:Math.cos(yaw),s:Math.sin(yaw),id:a.id}
  })
}
export function blocked(point,boxes,r=.2){
  return boxes.some(b=>{
    const x=point.x-b.x,z=point.z-b.z
    return Math.abs(x*b.c-z*b.s)<b.hx+r&&Math.abs(z*b.c+x*b.s)<b.hz+r&&Math.abs(point.y-b.y)<b.hy+r
  })
}

export function sprint(name='Спринт'){
  const doc=generate('flat',name)
  doc.list[0].z=19
  function place(type,x,z,extra){
    const o=obj(type,x,z,extra)
    doc.list.push(o)
    return o
  }
  assign(doc,place('35-mega-timing',0,12),0,'start')
  assign(doc,place('34-mega-gate',0,3),0,'cp')
  assign(doc,place('36-mega-utt9',0,-6),0,'cp')
  assign(doc,place('35-mega-timing',0,-15),0,'finish')
  for(const sign of [-1,1]){
    for(const z of [14,8,-11,-17])place('24-feather-flag',sign*4,z,{yaw:sign>0?0:180})
    for(const z of [4,0,-4])place('22-hurdle',sign*5,z,{yaw:90,k:.9})
    for(const z of [-32,-22,-12,0,15,28]){
      place('pine',sign*(19+Math.abs(z%7)),z,{k:1.1})
      place('bush',sign*17,z+1)
    }
  }
  return doc
}
