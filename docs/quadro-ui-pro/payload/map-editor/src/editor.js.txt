import {attachCollection} from './library.js'
import {localize, translate} from './i18n.js'
import {catalog} from './assets.js'
import {Viewport} from './viewport.js'
import {icon} from './icons.js'
import {MAX,defs,clamp,tenth,turn,generate,sprint,parseMap,obj,lim,blocked} from './model.js'
import {startFlight,hint,pilotRadius} from './native.js'

import {prepareModels} from './race/models.js'
import {assign,autoRole,dropRefs,worldSteps,issue,route} from './race/course.js'
import {racePanel,label,roleName} from './race/panel.js'
import {RaceTimer} from './race/timer.js'
import {guides} from './race/guides.js'
import {stock} from './stock.js'
const native = true, source = stock
const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)]
const storeKey='quadro.editor.v1.draft'
const transferKey='quadro.pro.editor.transfer.v1'
const cv=$('view')
for(const n of all('[data-icon]')){
  n.insertAdjacentHTML('afterbegin',icon(n.dataset.icon))
  if(!n.textContent.trim())n.classList.add('icononly')
  if(!n.textContent&&n.title)n.setAttribute('aria-label',n.title)
}
let panel,placementRole,clock=null
const bodyRadius=native ? pilotRadius : .22
let doc,view,flight=null,autosave,notice,loadIssue=false
let unsaved=false
let tab='objects',mode='move',brush='raise',placing='',snap=true
let selected=[],drag=null,rangeStart=null
const past=[],future=[]
const selectedObjects=()=>selected.map(id=>doc.list.find(a=>a.id===id)).filter(Boolean)
const active=()=>doc.list.find(a=>a.id===selected[0])
const editable=()=>selectedObjects().filter(a=>!a.locked&&!a.hidden)
const status=(n,msg)=>{$(n).textContent=msg;$(n).hidden=!msg}
function toast(msg){
  clearTimeout(notice)
  status('toast',msg)
  notice=setTimeout(()=>status('toast',''),3500)
}
function writeDraft(){
  clearTimeout(autosave);autosave=null
  try{
    localStorage.setItem(storeKey,JSON.stringify(doc))
    unsaved=false
    $('saving').textContent='Черновик сохранён'
    $('saving').className='ok'
  }catch{
    $('saving').textContent='Браузер не сохранил черновик. Скачайте карту.'
    $('saving').className=''
  }
}
function changed(){
  unsaved=true
  clearTimeout(autosave)
  $('saving').textContent='Сохранение…';$('saving').className=''
  autosave=setTimeout(writeDraft,500)
}
function snapshot(){return {map:structuredClone(doc),sel:[...selected]}}
function record(before){
  past.push(before)
  if(past.length>38)past.shift()
  future.length=0
  changed()
  refresh()
}
function applyMap(a,sel=[]){
  doc=a;selected=sel;rangeStart=null;drag=null
  stopPlacing()
  view.ground.reset(doc.heights,doc.water)
  $('title').value=doc.name
  $('water').value=doc.water;$('sun').value=doc.sun
  meters()
  view.updateCamera()
  refresh()
}
function undo(redo=false){
  if(drag||flight)return
  const from=redo?future:past
  if(!from.length)return
  const a=from.pop()
  ;(redo?past:future).push(snapshot())
  applyMap(a.map,a.sel);changed()
}
function replaceMap(a){
  const before=snapshot()
  applyMap(a,a.preset==='demo'?[a.list.find(o=>o.type==='container')?.id].filter(Boolean):[])
  setTab(a.race?'race':'objects');homeView();setPlan(false)
  record(before)
}
function homeView(){
  view.home()
  if(!doc.race)return
  const steps=worldSteps(doc,view.ground).filter(p=>!p.hidden)
  if(!steps.length)return
  const pad=doc.list.find(o=>o.type==='pad')
  const locations=steps.map(p=>p.center)
  if(Math.hypot(pad.x-steps[0].center[0],pad.z-steps[0].center[2])<16){
    locations.push([pad.x,view.ground.getHeight(pad.x,pad.z)+pad.y,pad.z])
  }
  const axes=[0,1,2].map(i=>locations.map(p=>p[i]))
  const mid=axes.map(v=>(Math.min(...v)+Math.max(...v))/2)
  const span=axes.map(v=>Math.max(...v)-Math.min(...v))
  view.focus.set(...mid)
  view.az=.71;view.elevation=.52
  view.distance=clamp(Math.hypot(...span)*Math.max(1.02,1.08/view.aspect)+9,15,440)
  view.updateCamera()
}
function refresh(){
  view.sync(doc)
  selectionUI()
  $('undo').disabled=!past.length;$('redo').disabled=!future.length
  $('count').textContent='Объектов · '+doc.list.length+' / '+MAX
}
function selectionUI(){
  view.mark(selectedObjects());view.overview(doc,active())
  inspector()
  panel.update(tab==='race')
  if(tab==='scene')sceneList()
  for(const n of all('.tile'))n.classList.toggle('active',n.dataset.type===(placing||active()?.type))
}
function select(ids){
  selected=[...new Set(ids)]
  selectionUI()
}
function setMode(m){
  stopPlacing()
  mode=m
  for(const n of all('[data-mode]'))n.classList.toggle('active',n.dataset.mode===m)
  if(tab==='terrain')setTab('objects')
  cv.style.cursor=m==='move'?'default':'crosshair'
}
function stopPlacing(){
  placing='';placementRole=''
  view.preview('')
  view.cursor(null)
  status('canvasTip','')
}
function choose(type,role=''){
  setMode('move')
  if(type==='pad'&&doc.list.some(a=>a.type==='pad'&&a.locked))return toast('Снимите замок со стартовой площадки')
  placing=type;placementRole=role
  view.preview(type)
  select([])
  status('canvasTip',(type==='pad'?'Перенести площадку':role?roleName(role):label(type))+' · щелчок по земле · Esc для отмены')
  cv.style.cursor='crosshair'
}
function locate(v){
  return clamp(snap?Math.round(v):tenth(v),-lim,lim)
}
function snapped(p){
  if(!p)return
  p.x=locate(p.x);p.z=locate(p.z);p.y=view.ground.getHeight(p.x,p.z);return p
}
function put(p){
  if(!p||!placing)return toast('Выберите участок внутри карты')
  const before=snapshot()
  let a
  if(placing==='pad'){
    a=doc.list.find(o=>o.type==='pad')
    a.x=p.x;a.z=p.z;a.y=0
  }else{
    if(doc.list.length>=MAX)return toast('Лимит объектов на этой карте достигнут')
    a=obj(placing,p.x,p.z);doc.list.push(a)
    const role=placementRole||(tab==='race'?autoRole(doc,a.type):'')
    if(role)assign(doc,a,0,role)
  }
  selected=[a.id]
  setMode('move')
  record(before)
}
function catalogUI(){
  const q=$('search').value.toLowerCase().trim(),cat=$('category').value
  $('catalog').replaceChildren()
  for(const d of catalog){
    if((cat&&d.category!==cat)||!translate(d.label).toLowerCase().includes(q))continue
    const n=document.createElement('button')
    n.className='tile';n.dataset.type=d.type;n.draggable=true
    n.title=d.type==='pad'?'Перенести точку старта':d.label+' · '+d.w+' × '+d.d+' м'
    const img=new Image()
    img.src=view.thumbs[d.type];img.alt='';img.draggable=false
    n.append(img,d.label)
    n.onclick=()=>choose(d.type)
    n.ondragstart=e=>{e.dataTransfer.setData('text/plain',d.type);e.dataTransfer.effectAllowed='copy';choose(d.type)}
    n.ondragend=()=>{if(placing){setMode('move');selectionUI()}}
    n.classList.toggle('active',d.type===(placing||active()?.type))
    $('catalog').append(n)
  }
  if(!$('catalog').childElementCount)$('catalog').textContent='Нет совпадений'
}
function setTab(t){
  stopPlacing()
  tab=t
  for(const n of all('[data-tab]'))n.classList.toggle('active',n.dataset.tab===t)
  for(const n of all('[data-page]'))n.hidden=n.dataset.page!==t
  if(t==='terrain'){select([]);setBrush(brush)}
  if(t==='scene')sceneList()
  if(t==='objects')catalogUI()
  selectionUI()
}
function sceneList(){
  const scroll=$('sceneList').scrollTop,q=$('filter').value.toLowerCase().trim()
  const frag=document.createDocumentFragment(),nums={}
  for(const a of doc.list){
    const t=a.type
    nums[t]=(nums[t]||0)+1
    const itemLabel=label(t)+' '+nums[t]
    if(!translate(itemLabel).toLowerCase().includes(q))continue
    const row=document.createElement('div')
    row.className='sceneRow'+(selected.includes(a.id)?' active':'')
    const name=document.createElement('button')
    name.textContent=itemLabel;name.title='Показать на карте'
    name.onclick=e=>{pickSelection(e,a.id);if(!e.metaKey&&!e.ctrlKey)focus()}
    row.append(name)
    for(const [prop,graphic,title] of [['hidden',a.hidden?'off':'eye','Видимость в сцене и полёте'],['locked',a.locked?'lock':'unlock','Замок']]){
      const b=document.createElement('button')
      b.className='icononly';b.innerHTML=icon(graphic);b.title=title
      b.disabled=prop==='hidden'&&(a.type==='pad'||a.locked)
      b.onclick=()=>{const before=snapshot();a[prop]=!a[prop];record(before)}
      row.append(b)
    }
    frag.append(row)
  }
  $('sceneList').replaceChildren(frag)
  $('sceneList').scrollTop=scroll
}
function pickSelection(e,id){
  const multi=e.ctrlKey||e.metaKey
  select(!multi?[id]:selected.includes(id)?selected.filter(x=>x!==id):[id,...selected])
  if(!multi&&e.detail===2)focus()
}
function inspector(){
  const a=active()
  $('empty').hidden=!!a;$('ins').hidden=!a
  $('focus').disabled=!a;$('unselect').disabled=!a
  if(!a){panel.properties(null);return}
  const d=defs[a.type],many=selected.length>1,disabled=a.locked||a.hidden
  $('thumb').src=view.thumbs[a.type]
  $('what').textContent=many?'Выбрано · '+selected.length:label(a.type)
  const size=v=>Number((v*a.k).toFixed(v*a.k<.1?3:2)).toLocaleString(document.documentElement.lang)
  $('dims').textContent=many?'Сдвиг и копирование':[d.w,d.d,d.h].map(size).join(' × ')+' '+translate('м')
  $('dims').title=$('dims').textContent
  $('lock').innerHTML=icon(a.locked?'lock':'unlock')
  $('lock').title=a.locked?'Снять замок':'Закрепить'
  $('lock').classList.toggle('active',a.locked)
  $('values').hidden=many
  for(const n of all('#values input,#values button'))n.disabled=disabled
  for(const n of all('[data-prop]'))n.value=a[n.dataset.prop]
  $('angle').value=a.yaw
  for(const n of all('#swatches button'))n.classList.toggle('active',n.dataset.hex===a.color)
  $('tint').value=a.color
  panel.properties(many?null:a)
  $('delete').disabled=$('copy').disabled=!editable().some(o=>o.type!=='pad')
}
function setValue(key,value){
  const a=active()
  if(!a||a.locked||a.hidden||a[key]===value)return
  const before=snapshot()
  a[key]=value
  record(before)
}
function props(){
  for(const n of all('[data-prop]')){
    n.onchange=()=>{
      if(!Number.isFinite(n.valueAsNumber))return inspector()
      const v=n.valueAsNumber
      setValue(n.dataset.prop,n.dataset.prop==='yaw'?turn(v):clamp(v,+n.min,+n.max))
    }
  }
  for(const hex of ['#d74831','#e6a233','#47785a','#286b91','#435064','#b4c3ce']){
    const b=document.createElement('button')
    b.style.setProperty('--swatch',hex);b.title=hex;b.dataset.hex=hex
    b.onclick=()=>setValue('color',hex);$('swatches').append(b)
  }
  const tint=document.createElement('input')
  tint.type='color';tint.id='tint';tint.title='Свой цвет';tint.onchange=()=>setValue('color',tint.value)
  $('swatches').append(tint)
  $('land').onclick=()=>setValue('y',0)
  $('lock').onclick=()=>{
    if(!active())return
    const before=snapshot(),value=!active().locked
    for(const a of selectedObjects())a.locked=value
    record(before)
  }
  $('copy').onclick=duplicate
  $('delete').onclick=remove
  $('unselect').onclick=()=>select([])
}
function duplicate(){
  const items=editable().filter(a=>a.type!=='pad')
  if(!items.length)return
  if(doc.list.length+items.length>MAX)return toast('Не хватает места на карте')
  const before=snapshot()
  const add=items.map(a=>({...a,id:obj(a.type,0,0).id,x:clamp(a.x+3,-lim,lim),z:clamp(a.z+4,-lim,lim)}))
  doc.list.push(...add);selected=add.map(o=>o.id)
  if(doc.race){
    const refs=route(doc)
    for(const [i,old] of items.entries()){
      for(const p of refs)if(p.id===old.id){
        // A duplicated opening becomes a new checkpoint, never a second start.
        doc.race.points.push({id:add[i].id,slot:p.slot,reverse:p.reverse})
      }
    }
  }
  setMode('move');record(before)
}
function remove(){
  const ids=new Set(editable().filter(a=>a.type!=='pad').map(a=>a.id))
  if(!ids.size)return
  const before=snapshot()
  dropRefs(doc,ids)
  doc.list=doc.list.filter(o=>!ids.has(o.id))
  selected=[];record(before)
}
function meters(){
  for(const key of ['radius','strength','target','water','sun']){
    $(key+'Out').textContent=$(key).value+({strength:'%',sun:'°'}[key]||' м')
  }
}
function setBrush(b){
  brush=b
  for(const n of all('[data-brush]'))n.classList.toggle('active',b===n.dataset.brush)
  $('heightLabel').hidden=b!=='level'
  $('brushTip').textContent=b==='forest'?'Кисть сажает сосны и кусты на суше. Сила задаёт густоту.':b==='erase'?'Убирает незакреплённые деревья, кусты и траву.':'Проведите кистью по карте. Один мазок можно отменить за один шаг.'
}
function stroke(p){
  if(!p)return
  const r=+$('radius').value,v=+$('strength').value/100
  if(drag.prev&&p.distanceTo(drag.prev)<(brush==='forest'?r*.27:.48))return
  drag.prev=p.clone()
  if(brush==='forest'){
    for(let i=0;i<Math.ceil(r*r*v/32);i++){
      const a=Math.random()*Math.PI*2,l=Math.sqrt(Math.random())*r
      const x=p.x+l*Math.cos(a),z=p.z+l*Math.sin(a)
      if(doc.list.length>=MAX){toast('Достигнут лимит объектов');break}
      if(Math.max(Math.abs(x),Math.abs(z))>lim-1||view.ground.getHeight(x,z)<=doc.water+.1||doc.list.some(o=>Math.hypot(x-o.x,z-o.z)<3))continue
      doc.list.push(obj(Math.random()>.15?'pine':'bush',x,z,{k:tenth(.7+Math.random()*.74),yaw:Math.floor(Math.random()*360)}))
      drag.change=true
    }
  }else if(brush==='erase'){
    const n=doc.list.length
    doc.list=doc.list.filter(o=>o.locked||o.hidden||defs[o.type].category!=='Природа'||Math.hypot(p.x-o.x,p.z-o.z)>r)
    if(doc.list.length!==n)drag.change=true
  }else if(view.ground.brush(brush,p.x,p.z,r,v,+$('target').value))drag.change=true
  if(drag.change)view.sync(doc)
}
function ranges(){
  for(const key of ['radius','strength','target'])$(key).oninput=meters
  for(const key of ['water','sun','angle']){
    const n=$(key)
    n.oninput=()=>{
      rangeStart??=snapshot()
      if(key==='angle'){
        if(!active())return
        active().yaw=+n.value
        document.querySelector('[data-prop="yaw"]').value=n.value
      }else doc[key]=+n.value
      if(key==='water')view.ground.setWater(doc.water)
      meters();view.sync(doc);view.mark(selectedObjects())
      if(key==='angle')panel.properties(active())
    }
    n.onchange=()=>{if(rangeStart)record(rangeStart);rangeStart=null}
  }
}
function setPlan(top){
  view.plan=top;view.updateCamera()
  $('plan').classList.toggle('active',top);$('persp').classList.toggle('active',!top)
}
function focus(){
  const o=active()
  if(!o)return
  const d=defs[o.type]
  view.distance=clamp(Math.max(d.w,d.h,d.d)*o.k*2.35,13,310)
  view.look(o.x,o.z)
  view.focus.y+=o.y+d.h*o.k*.45
  view.updateCamera()
}
function dragStart(e){
  if(flight||drag)return
  cv.focus()
  cv.setPointerCapture(e.pointerId)
  const p=view.point(e)
  const state={id:e.pointerId,x:e.clientX,y:e.clientY,p}
  if(e.button===2||e.altKey||e.shiftKey||e.button===1){
    drag={...state,action:e.shiftKey||e.button===1?'pan':'orbit'}
    return
  }
  if(e.button!==0)return
  if(placing){put(snapped(p));return}
  if(tab==='terrain'){
    drag={...state,action:'paint',before:snapshot()}
    stroke(p);return
  }
  if(mode==='move'&&!e.ctrlKey&&!e.metaKey){
    const axis=view.axis(e)
    if(axis){
      const items=editable()
      drag={...state,action:'axis',axis,before:snapshot(),items,base:structuredClone(items)}
      return
    }
  }
  const id=view.pick(e)
  if(!id){select([]);return}
  if(e.ctrlKey||e.metaKey||!selected.includes(id))pickSelection(e,id)
  if(e.ctrlKey||e.metaKey||mode==='select'||!editable().length||!p||doc.list.find(a=>a.id===id)?.locked)return
  const items=editable()
  drag={...state,action:mode,before:snapshot(),items,base:structuredClone(items)}
}
function dragMove(e){
  if(flight)return
  const p=view.point(e)
  if(p)$('pos').textContent='X '+tenth(p.x)+'   ·   Y '+tenth(p.y)+'   ·   Z '+tenth(p.z)+' м'
  if(tab==='terrain'||placing)view.cursor(placing?snapped(p):p,tab==='terrain'?+$('radius').value:0)
  if(!drag||drag.id!==e.pointerId)return
  const x=e.clientX-drag.x,y=e.clientY-drag.y
  if(drag.action==='paint'){stroke(p);return}
  if(['pan','orbit'].includes(drag.action)){
    if(drag.action==='pan'||view.plan)view.pan(x,y)
    else{
      view.az-=x*.007
      view.elevation=clamp(view.elevation+y*.006,.12,1.52)
      view.updateCamera()
    }
    drag.x=e.clientX;drag.y=e.clientY
    return
  }
  if(!p||(!drag.change&&Math.hypot(x,y)<3))return
  drag.change=true
  drag.items.forEach((a,i)=>{
    const from=drag.base[i]
    if(drag.action==='axis'){
      const {prop,dx,dy,f}=drag.axis
      const val=from[prop]+(dx*x+dy*y)*f
      a[prop]=prop==='y'?clamp(tenth(val),-25,80):locate(val)
    }else if(drag.action==='move'){
      a.x=locate(from.x+p.x-drag.p.x)
      a.z=locate(from.z+p.z-drag.p.z)
    }else if(drag.action==='rotate'){
      const d=turn(from.yaw+x)
      a.yaw=snap?turn(15*Math.round(d/15)):tenth(d)
    }else if(drag.action==='scale')a.k=clamp(Math.round(from.k*Math.exp((x-y)*.008)*100)/100,.25,3)
  })
  view.sync(doc);view.mark(selectedObjects());inspector()
}
function endDrag(e){
  if(!drag||drag.id!==e.pointerId)return
  const d=drag
  drag=null
  if(d.change)record(d.before)
}
function input(){
  cv.oncontextmenu=e=>e.preventDefault()
  cv.onpointerdown=dragStart
  cv.onpointermove=dragMove
  cv.onpointercancel=cv.onlostpointercapture=cv.onpointerup=endDrag
  cv.onpointerleave=()=>view.cursor(null)
  cv.ondblclick=e=>{if(!flight&&active()&&tab!=='terrain'&&view.pick(e)===active().id)focus()}
  cv.addEventListener('wheel',e=>{
    e.preventDefault()
    if(!flight)view.zoom(Math.exp(clamp(e.deltaY*(e.deltaMode===1?.025:.0018),-.4,.4)))
  },{passive:false})
  cv.ondragover=e=>{
    if(!placing)return
    e.preventDefault();e.dataTransfer.dropEffect='copy'
    view.cursor(snapped(view.point(e)))
  }
  cv.ondrop=e=>{e.preventDefault();if(placing)put(snapped(view.point(e)))}
  $('mini').onclick=e=>{
    const r=e.currentTarget.getBoundingClientRect()
    view.look(((e.clientX-r.left)/r.width-.5)*lim*2,((e.clientY-r.top)/r.height-.5)*lim*2)
  }
  $('focus').onclick=focus;$('home').onclick=()=>{homeView();setPlan(false)}
  $('plan').onclick=()=>setPlan(true);$('persp').onclick=()=>setPlan(false)
  $('closer').onclick=()=>view.zoom(.77);$('farther').onclick=()=>view.zoom(1.3)
  $('undo').onclick=()=>undo();$('redo').onclick=()=>undo(true)
  $('grid').onclick=e=>{
    view.ground.grid.visible=e.currentTarget.classList.toggle('active')
    view.dirty=true
  }
  $('magnet').classList.toggle('active',snap)
  $('magnet').onclick=e=>{snap=e.currentTarget.classList.toggle('active');toast(snap?'Привязка включена · 1 м и 15°':'Свободное перемещение и поворот')}
  $('boxes').onclick=e=>view.showBounds(e.currentTarget.classList.toggle('active'))
  $('title').onchange=e=>{
    const name=e.target.value.trim()||doc.name
    e.target.value=name
    if(name!==doc.name){const b=snapshot();doc.name=name;record(b)}
  }
  $('title').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
  $('filter').oninput=sceneList
  $('search').oninput=$('category').onchange=catalogUI
  for(const n of all('[data-tab]'))n.onclick=()=>setTab(n.dataset.tab)
  for(const n of all('[data-mode]'))n.onclick=()=>setMode(n.dataset.mode)
  for(const n of all('[data-brush]'))n.onclick=()=>setBrush(n.dataset.brush)
  window.addEventListener('keydown',e=>{
    if(flight){if(e.code==='Escape')back();return}
    if(document.querySelector('dialog[open]'))return
    if(e.target.matches('input,select')){
      if(e.key==='Escape')e.target.blur()
      return
    }
    if(e.code==='Escape'){
      if(drag){
        const d=drag;drag=null
        if(d.before)applyMap(d.before.map,d.before.sel)
      }else if(placing||tab==='terrain'){setMode('move');selectionUI()}
      else select([])
      return
    }
    if(drag)return
    if(e.metaKey||e.ctrlKey){
      if(!['KeyZ','KeyD','KeyS','KeyO','KeyY'].includes(e.code))return
      e.preventDefault()
      if(e.code==='KeyD')duplicate()
      if(e.code==='KeyZ'||e.code==='KeyY')undo(e.shiftKey||e.code==='KeyY')
      if(e.code==='KeyS')download()
      if(e.code==='KeyO')$('import').click()
      return
    }
    const key={KeyV:'select',KeyG:'move',KeyR:'rotate',KeyS:'scale'}[e.code]
    if(key)setMode(key)
    if(e.code==='KeyF')focus()
    if(e.code==='KeyH')$('home').click()
    if(e.code==='Backspace'||e.code==='Delete'){e.preventDefault();remove()}
  })
}
function download(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(doc)],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download=doc.name.replace(/[^\p{L}\p{N}\s._-]/gu,'_')+'.quadro.json'
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),4000)
}
// Flush the last edit before navigation. Never overwrite an unreadable draft
// with the fallback scene merely because the user returned to the menu.
function leaveEditor(withMap=false){
  if(drag||flight||(withMap&&!doc))return
  if(unsaved)writeDraft()
  if(unsaved){
    $('discardDraft').onclick=()=>{
      $('discardDlg').close()
      navigateToGame(withMap)
    }
    $('discardDlg').showModal()
    return
  }
  navigateToGame(withMap)
}
function navigateToGame(withMap){
  if(withMap){
    const raw=JSON.stringify(doc)
    if(new Blob([raw]).size>3000000)return toast('Файл больше 3 МБ')
    try{sessionStorage.setItem(transferKey,raw)}
    catch{return toast('Не удалось передать карту. Скачайте её и откройте в ангаре.')}
  }
  location.assign(new URL(withMap?'../?quadroMap=1':'../',location.href))
}
$('mainMenu').onclick=()=>leaveEditor()
function files(){
  attachCollection(()=>({doc,preview:view.miniBase.toDataURL()}),replaceMap)
  $('help').onclick=()=>$('guide').showModal()
  $('save').onclick=$('download').onclick=download
  $('upload').onclick=()=>$('import').click()
  $('returnGame').hidden=!native
  $('returnGame').onclick=e=>{e.preventDefault();leaveEditor()}
  for(const n of all('[data-close]'))n.onclick=()=>n.closest('dialog').close()
  for(const n of all('[data-new]'))n.onclick=()=>{
    const preset=n.dataset.new
    $('filesDlg').close()
    replaceMap(preset==='sprint'?sprint(translate('Спринт')):preset==='demo'?generate():generate(preset,n.textContent,Math.floor(Math.random()*1e7)))
  }
  $('import').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    $('filesDlg').close()
    e.target.value=''
    try{
      if(file.size>3000000)throw Error('Файл больше 3 МБ')
      const a=parseMap(await file.text())
      if(flight)return
      replaceMap(a)
      toast('Карта открыта')
    }catch(err){
      toast(err instanceof SyntaxError?'Не удалось прочитать JSON':err.message)
    }
  }
  window.addEventListener('pagehide',()=>{if(autosave)writeDraft()})
}
function fly(timed=false){
  if(flight||drag)return
  const steps=timed?worldSteps(doc,view.ground):[]
  const problem=timed&&issue(doc,steps,bodyRadius)
  if(problem){
    setTab('race');panel.show(true);toast(problem);return
  }
  const a=doc.list.find(o=>o.type==='pad')
  const spawn={x:a.x,z:a.z,y:view.ground.getHeight(a.x,a.z)+a.y+.14*a.k,yaw:a.yaw}
  const error=text=>{setTab('objects');select([a.id]);focus();toast(text)}
  if(spawn.y<=doc.water||spawn.y<view.ground.getHeight(a.x,a.z))return error('Старт под водой или землёй. Переместите площадку.')
  if(Math.max(Math.abs(a.x),Math.abs(a.z))>lim-1)return error('Старт слишком близко к краю карты')
  const solid=view.boxes.filter(b=>b.id!==a.id)
  if([.2,.55,.9,1.25,1.5].some(dy=>blocked({...spawn,y:spawn.y+dy},solid,.22)))return error('Старт перекрыт. Освободите место над площадкой.')
  stopPlacing()
  if(autosave)writeDraft()
  const b=$('grid').classList.contains('active')
  view.ground.grid.visible=false
  try{
    clock=timed?new RaceTimer(steps,bodyRadius,{countdown:3}):null
    flight=startFlight({camera:view.pilot,ground:view.ground,boxes:view.boxes,spawn,water:doc.water,timer:clock})
  }catch(err){
    clock=null;view.ground.grid.visible=b;console.error(err);toast('Не удалось запустить полёт');return
  }
  document.body.classList.add('fpv')
  $('flying').hidden=false
  for(const n of [$('top'),$('left'),$('right'),document.querySelector('footer')])n.inert=true
  $('controls').textContent=hint
  cv.focus();view.resize()
}
function back(){
  if(!flight)return
  flight.stop();flight=null;clock=null;$('raceHud').hidden=true;$('raceCountdown').hidden=true
  view.ground.grid.visible=$('grid').classList.contains('active')
  document.body.classList.remove('fpv');$('flying').hidden=true
  for(const n of [$('top'),$('left'),$('right'),document.querySelector('footer')])n.inert=false
  view.resize();cv.focus();selectionUI()
}
function init(){
  try{
    const draft=localStorage.getItem(storeKey)
    if(draft)doc=parseMap(draft)
  }catch{loadIssue=true}
  doc??=native?generate():sprint(translate('Спринт'))
  if(doc.preset==='demo')selected=doc.list.filter(a=>a.type==='container').slice(0,1).map(a=>a.id)
  view=new Viewport(cv,$('mini'),doc,source)
  panel=racePanel({view,read:()=>doc,active,select,focus,choose,stop:()=>setMode('move'),snapshot,record,radius:bodyRadius})
  props();ranges();input();files()
  applyMap(doc,selected);setTab(doc.race?'race':'objects');setMode('move')
  if(doc.race)homeView()
  $('raceGo').onclick=()=>fly(true)
  $('fly').onclick=()=>fly(false);$('back').onclick=back;$('restart').onclick=()=>flight?.reset()
  new ResizeObserver(()=>view.resize()).observe($('stage'))
  if(loadIssue)toast('Черновик недоступен. Открыта демонстрационная карта.')
  $('saving').textContent=loadIssue?'Сохраните карту в файл':'Локальный черновик'
  $('load').hidden=true
  $('toFlight').disabled=false
  $('toFlight').onclick=()=>leaveEditor(true)
  const section=new URL(location.href).searchParams.get('section')
  if(['objects','terrain','race','scene'].includes(section))setTab(section)
  if(section==='files')$('files').click()
  let last=performance.now()
  function frame(time){
    const dt=(time-last)*.001
    last=time
    if(flight){
      const f=flight.update(dt)
      $('speed').textContent=Math.round(f.speed)+' км/ч'
      $('alt').textContent=f.altitude.toFixed(1)+' м'
      $('state').textContent=f.status
    }
    if(view.dirty||flight){
      view.render(!!flight)
      guides(view,doc,active(),panel.selectedSlot(),!!flight,clock)
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
localize()
async function boot(){
  try{
    await prepareModels((n,total)=>status('load',translate('Загрузка моделей')+' · '+n+' / '+total))
  }catch(e){
    console.error(e);status('load','Ошибка загрузки моделей. Проверьте файлы GLB.');return
  }
  try{init()}catch(e){console.error(e);status('load','Не удалось открыть 3D-сцену. Проверьте поддержку WebGL 2 в браузере.')}
}
boot()
