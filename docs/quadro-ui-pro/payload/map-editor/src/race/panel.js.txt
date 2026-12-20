import {translate as tr} from '../i18n.js'
import {defs} from '../model.js'
import {parts} from './parts.js'
import {assign,issue,reverse,route,slots,transform,worldSteps} from './course.js'

const $=id=>document.getElementById(id)
const markers=[...document.querySelectorAll('#markers button')]
const names={start:'Старт',cp:'Чекпоинт',finish:'Финиш'}
export const roleName=role=>tr(names[role])
export const tag=p=>p.role==='cp'?tr('КП')+' '+p.number:roleName(p.role)
function localized(part,key){
  const suffix=({be:'Be',en:'En'})[document.documentElement.lang]||''
  return part[key+suffix]||tr(part[key])
}
export const label=type=>localized(defs[type],'label')
const metres=v=>Number(v.toFixed(3)).toLocaleString(document.documentElement.lang)
function side([x,y,z]){
  if(Math.abs(y)>.7)return tr(y<0?'Вход сверху':'Вход снизу')
  const s=Math.round(Math.atan2(-x,-z)*4/Math.PI)
  return tr('Вход')+' '+['+Z','+X +Z','+X','+X −Z','−Z','−X −Z','−X','−X +Z'][(s+8)%8]
}

export function racePanel({view,read,active,select,focus,choose,stop,snapshot,record,radius}){
  let current='',slot=0,routeOpen=false
  const save=fn=>{
    const before=snapshot()
    fn()
    record(before)
  }
  function focusPoint(p){
    stop()
    current=p.id
    slot=p.slot
    select([current])
    focus()
    $('inspector').scrollTop=0
  }
  function markersUI(){
    const doc=read()
    for(const n of markers){
      const role=n.dataset.role
      const assigned=doc.race?.[role]
      n.classList.toggle('exists',!!assigned)
      n.title=tr(assigned?'Показать на карте':'Поставить виртуальную метку без столкновений')
      n.onclick=()=>assigned?focusPoint(assigned):choose('race-marker',role)
    }
  }
  function list(){
    const doc=read(),box=$('routeList'),scroll=box.scrollTop
    const refs=route(doc)
    const byId=new Map(doc.list.map(o=>[o.id,o]))
    const items=[...refs]
    if(!doc.race?.start)items.unshift({role:'start'})
    if(!doc.race?.points.length)items.splice(1,0,{role:'cp'})
    if(!doc.race?.finish)items.push({role:'finish'})
    box.replaceChildren()
    for(const p of items){
      const row=document.createElement('div')
      const a=byId.get(p.id)
      const action=(name,tooltip,fn,disabled=false)=>{
        const b=document.createElement('button')
        b.textContent=name;b.title=tr(tooltip);b.disabled=disabled;b.onclick=fn
        b.setAttribute('aria-label',b.title+' · '+(a?tag(p):roleName(p.role)))
        row.append(b)
        return b
      }
      if(!a){
        action('+ '+roleName(p.role),'Поставить виртуальную метку без столкновений',
          ()=>choose('race-marker',p.role)).className='target missing'
      }else{
        const main=action(tag(p),'Показать на карте',()=>focusPoint(p))
        main.className='target'
        const detail=document.createElement('small')
        detail.textContent=(a.hidden?tr('Скрыто')+' · ':'')+label(a.type)+(slots(a.type).length>1?' / '+(p.slot+1):'')
        main.append(detail)
        row.classList.toggle('active',p.id===active()?.id&&slot===p.slot)
        const disabled=a.locked||a.hidden
        if(p.role==='cp'){
          const arr=doc.race.points,i=p.number-1
          for(const d of [-1,1]){
            const j=i+d,other=byId.get(arr[j]?.id)
            action(d<0?'↑':'↓',d<0?'На позицию выше':'На позицию ниже',()=>save(()=>{
              ;[arr[i],arr[j]]=[arr[j],arr[i]]
            }),disabled||!other||other.locked||other.hidden)
          }
        }
        action('×','Снять роль, оставить объект',()=>save(()=>assign(doc,a,p.slot,'')),disabled)
      }
      box.append(row)
    }
    box.scrollTop=scroll
    const problem=issue(doc,worldSteps(doc,view.ground),radius)
    $('routeInfo').textContent=tr(problem||'Таймер включится на нуле. Пролетите старт и следуйте стрелкам.')
    $('routeInfo').classList.toggle('danger',!!problem)
  }
  function summary(){
    const doc=read(),steps=worldSteps(doc,view.ground)
    let length=0
    for(let i=1;i<steps.length;i++){
      length+=Math.hypot(...steps[i].center.map((x,j)=>x-steps[i-1].center[j]))
    }
    $('courseLength').textContent=metres(Math.round(length*10)/10)+' '+tr('м')
    $('checkCount').textContent=String(doc.race?.points.length||0)
    const problem=issue(doc,steps,radius)
    $('readiness').textContent=tr(problem||'Трасса готова')
    $('readiness').classList.toggle('danger',!!problem)
    const box=$('summaryList')
    box.replaceChildren()
    const sample=steps.length>7?[...steps.slice(0,5),null,steps.at(-1)]:steps
    for(const p of sample){
      if(!p){
        const more=document.createElement('small')
        more.textContent='···  +'+(steps.length-6)
        box.append(more)
        continue
      }
      const row=document.createElement('button'),title=document.createElement('span'),entry=document.createElement('small')
      title.textContent=tag(p)
      entry.textContent=p.hidden?tr('Скрыто'):side(p.normal)
      row.dataset.kind=p.role
      row.onclick=()=>focusPoint(p)
      row.title=tr('Показать на карте')
      row.append(title,entry)
      box.append(row)
    }
  }
  function catalog(){
    const q=$('partSearch').value.toLowerCase().trim(),group=$('group').value
    $('parts').replaceChildren()
    for(const d of parts){
      const title=localized(d,'title')
      const data=[d.type,d.title,d.titleBe,d.titleEn,label(d.type),d.info,tr(d.group)].join(' ').toLowerCase()
      if((group&&d.group!==group)||!data.includes(q))continue
      const n=document.createElement('button')
      n.className='tile';n.draggable=true;n.dataset.type=d.type
      const code=d.type.slice(0,2)
      const size=d.nominalW?' · '+[d.nominalW,d.nominalH].map(metres).join(' × ')+' '+tr('м'):''
      n.title=code+' · '+tr(d.group)+' · '+title+size
      const img=new Image()
      img.src=view.thumbs[d.type];img.alt='';img.draggable=false
      const num=document.createElement('small')
      num.textContent=code
      n.append(img,num,label(d.type))
      n.onclick=()=>choose(d.type)
      n.ondragstart=e=>{e.dataTransfer.setData('text/plain',d.type);e.dataTransfer.effectAllowed='copy';choose(d.type)}
      n.ondragend=()=>{stop();n.classList.toggle('active',active()?.type===d.type)}
      n.classList.toggle('active',active()?.type===d.type)
      $('parts').append(n)
    }
    if(!$('parts').childElementCount)$('parts').textContent=tr('Нет совпадений')
  }
  function properties(a){
    const doc=read(),openings=slots(a?.type)
    $('paintPart').hidden=!!a&&(!!defs[a.type].group||a.type==='race-marker')
    $('gateProps').hidden=!openings.length
    if(!openings.length){current='';slot=0;return}
    const refs=route(doc).filter(p=>p.id===a.id)
    if(current!==a.id||slot>=openings.length){
      current=a.id;slot=refs[0]?.slot??0
      $('inspector').scrollTop=0
    }
    const p=refs.find(p=>p.slot===slot)
    $('slotLabel').hidden=openings.length===1
    $('slot').replaceChildren(...openings.map((g,i)=>{
      const r=refs.find(q=>q.slot===i)
      return new Option((i+1)+' · '+(r?tag(r):tr('Вне трассы')),String(i))
    }))
    $('slot').value=String(slot)
    // Reading another slot remains available on locked geometry.
    $('slot').disabled=false
    $('slot').onchange=()=>{
      slot=Number($('slot').value)
      properties(a);if(routeOpen)list()
      view.dirty=true
    }
    $('role').value=p?.role||''
    $('role').disabled=a.hidden||a.locked
    for(const opt of $('role').options){
      opt.disabled=!!doc.race?.[opt.value]&&p?.role!==opt.value
    }
    $('role').onchange=()=>save(()=>assign(doc,a,slot,$('role').value))
    $('gateDirection').hidden=!p
    if(p){
      const step=transform(a,p,view.ground)
      $('enterSide').textContent=side(step.normal)
      $('flip').onclick=()=>save(()=>reverse(doc,p))
      $('flip').setAttribute('aria-pressed',String(p.reverse))
      const wh=metres(step.w)+' × '+(isFinite(step.h)?metres(step.h):'∞')
      $('openingSize').textContent=tag(p)+' · '+wh+' '+tr('м')
    }
  }
  function show(routeMode){
    stop()
    routeOpen=routeMode
    $('showRoute').classList.toggle('active',routeOpen)
    $('showParts').classList.toggle('active',!routeOpen)
    $('partsPanel').hidden=routeOpen
    $('routePanel').hidden=!routeOpen
    if(routeOpen)list()
  }
  function update(onTab){
    const n=route(read()).length
    $('routeCount').textContent=String(n)
    const enabled=onTab||n>0
    $('raceGo').hidden=!enabled
    markersUI()
    if(onTab&&routeOpen)list()
    const visible=onTab&&!active()
    $('raceSummary').hidden=!visible
    $('empty').hidden=visible||!!active()
    if(visible)summary()
  }
  $('group').add(new Option(tr('Все элементы')+' · '+parts.length,''))
  for(const g of new Set(parts.map(p=>p.group))){
    $('group').add(new Option(tr(g)+' · '+parts.filter(d=>d.group===g).length,g))
  }
  $('partSearch').oninput=$('group').onchange=catalog
  $('showParts').onclick=()=>show(false)
  $('manageRoute').onclick=$('showRoute').onclick=()=>show(true)
  $('example').onclick=()=>{
    $('files').click()
    document.querySelector('[data-new=sprint]').focus()
  }
  $('launchPad').onclick=()=>choose('pad')
  $('aids').onclick=e=>{
    e.currentTarget.setAttribute('aria-pressed',String(e.currentTarget.classList.toggle('active')))
    view.dirty=true
  }
  catalog()
  return {properties,update,show,selectedSlot:()=>slot}
}
