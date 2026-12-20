import {Vector3} from 'three'
import {worldSteps} from './course.js'
import {tag} from './panel.js'
import {translate as tr} from '../i18n.js'

const $=id=>document.getElementById(id)
const red='#e00019',black='#171b22'
const events={reverse:'Обратный вход',order:'Нарушен порядок',miss:'Мимо проёма',
  passed:'Зачёт',start:'Время пошло',finish:'Результат'}
function stamp(seconds){
  const ms=Math.round(seconds*1000)
  return [Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')+
    '.'+String(ms%1000).padStart(3,'0')
}
function scoreboard(timer){
  const {steps,index,elapsed,message,splits}=timer
  const p=steps[index]
  $('raceTarget').textContent=p?tag(p)+(p.role==='cp'?' / '+(steps.length-2):''):tr('Финиш')
  $('raceTime').textContent=stamp(elapsed)
  const split=message==='passed'?'  '+stamp(splits.at(-1)):''
  const feedback=message?tr(events[message])+split:''
  if($('raceEvent').textContent!==feedback)$('raceEvent').textContent=feedback
  $('raceEvent').classList.toggle('error',['reverse','order','miss'].includes(message))
  $('raceHud').dataset.next=p?.role||'done'
  $('raceHud').dataset.index=String(index)
}

// A screen-space layer keeps the annotations readable at every zoom and
// keeps guide geometry out of the editor's picking and collision queries.
export function guides(view,doc,active,slot,flying,timer){
  const layer=$('guides'),ctx=layer.getContext('2d')
  const w=view.canvas.clientWidth,h=view.canvas.clientHeight,k=Math.min(window.devicePixelRatio,2)
  if(layer.width!==Math.round(w*k)||layer.height!==Math.round(h*k)){
    layer.width=Math.round(w*k);layer.height=Math.round(h*k)
  }
  ctx.setTransform(k,0,0,k,0,0)
  ctx.clearRect(0,0,w,h)
  $('raceHud').hidden=!timer
  const counter=$('raceCountdown')
  counter.hidden=timer?.countdown==null
  if(!counter.hidden){
    const digit=String(timer.countdown)
    if(counter.textContent!==digit)counter.textContent=digit
    counter.dataset.go=String(timer.countdown===0)
  }
  if(timer)scoreboard(timer)
  if(!counter.hidden)return
  if(flying?!timer:!doc.race||!$('aids').classList.contains('active'))return
  const cam=flying?view.pilot:view.camera
  const list=flying?timer.steps.slice(timer.index,timer.index+1):worldSteps(doc,view.ground)
  const vec=new Vector3()
  function project(v){
    vec.fromArray(v)
    if(cam.projectLens)cam.projectLens(vec)
    else vec.project(cam)
    if(vec.z < -1||vec.z>1||!Number.isFinite(vec.x+vec.y))return null
    return [(1+vec.x)*w/2,(1-vec.y)*h/2]
  }
  function line(a,b,color,width,dash=[]){
    ctx.beginPath();ctx.setLineDash(dash);ctx.lineWidth=width;ctx.strokeStyle=color
    ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();ctx.setLineDash([])
  }
  function arrow(x,y,angle,len,selected){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle)
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-13,-8);ctx.lineTo(-11,-3.1)
    ctx.lineTo(-len,-3.1);ctx.lineTo(-len,3.1);ctx.lineTo(-11,3.1);ctx.lineTo(-13,8);ctx.closePath()
    ctx.lineWidth=2;ctx.strokeStyle='white';ctx.fillStyle=selected?black:red;ctx.fill();ctx.stroke();ctx.restore()
  }
  const badges=[]
  function badge(x,y,text,color){
    ctx.font='italic 800 12px Arial,sans-serif'
    const width=Math.ceil(ctx.measureText(text).width)+19
    x=Math.min(w-width/2-2,Math.max(width/2+2,x))
    y=Math.min(h-15,Math.max(14,y))
    for(let i=0;i<4&&badges.some(b=>Math.abs(b.x-x)<(b.width+width)/2+4&&Math.abs(b.y-y)<25);i++)y-=26
    if(y<12)return
    badges.push({x,y,width})
    ctx.beginPath();ctx.roundRect(x-width/2,y-11,width,22,5)
    ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.fillStyle=color;ctx.fill();ctx.stroke()
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='white';ctx.fillText(text,x,y+.5)
  }
  ctx.lineJoin=ctx.lineCap='round'
  const centers=list.map(p=>p.hidden?null:project(p.center))
  for(let i=1;i<list.length;i++){
    const a=centers[i-1],b=centers[i]
    if(a&&b){
      line(a,b,'#ffffffaa',3.3)
      line(a,b,'#ba0923',1.8,[6,6])
    }
  }
  for(const [i,p] of list.entries()){
    if(p.hidden)continue
    const a=centers[i],selected=active?.id===p.id&&slot===p.slot
    if(!a||a[0]<0||a[0]>w||a[1]<0||a[1]>h){
      if(flying){
        const {x,y,z}=vec.fromArray(p.center).applyMatrix4(cam.matrixWorldInverse)
        const angle=Math.atan2(-y,z>0?(Math.sign(x)||1)*Math.max(Math.abs(x),z):x)
        arrow(w/2+Math.cos(angle)*w*.41,h/2+Math.sin(angle)*h*.29,angle,32,false)
      }
      continue
    }
    const [x,y]=a
    const top=project([p.center[0],p.center[1]+(Math.abs(p.normal[1])>.7 ? .3 : Math.min(p.h,8)/2+.36),p.center[2]])
    const b=project(p.center.map((v,j)=>v-p.normal[j]*Math.max(1.7,p.w*.85)))
    const dist=b?Math.hypot(x-b[0],y-b[1]):0
    let text=tag(p).toUpperCase()
    const vertical=Math.abs(p.normal[1])>.7
    if(vertical)text+=p.normal[1]>0?' ↑':' ↓'
    if(flying){
      // Main FPV cameras are parented. Chase and LOS are offset from the pilot.
      const drone=view.dronePosition??cam.position
      const meters=vec.fromArray(p.center).distanceTo(drone)
      if(meters<1.2)continue
      text+='  ·  '+Math.round(meters)+' '+tr('м')
      // Mark the approach side visibly without covering the opening.
      const wrong=vec.fromArray(p.center).sub(drone).dot(new Vector3(...p.normal))<0
      if(wrong)text=tr('Обратный вход')+'  ·  '+text
      badge(x,Math.max(165,Math.min(y-32,top?top[1]-16:y-38)),text,wrong?black:red)
      if(b&&dist>10&&Math.abs(x-b[0])>12)arrow(x,y+21,Math.atan2(y-b[1],x-b[0]),26,false)
      continue
    }
    if(dist>1)arrow(x,y,Math.atan2(y-b[1],x-b[0]),Math.min(72,Math.max(dist,28)),selected)
    else{
      ctx.beginPath();ctx.arc(x,y,5,0,2*Math.PI)
      ctx.fillStyle=red;ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke()
    }
    badge(x,Math.min(y-24,top?top[1]-15:y-28),text,p.role==='cp'&&!selected?black:red)
  }
}
