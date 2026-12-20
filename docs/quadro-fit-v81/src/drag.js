// Ss owns the WebGL renderer and its camera. This layer only borrows
// the selected mesh. It does not create another editor, renderer or clock.
const fitDrag=(()=>{
  let current=null
  const css=(el,rules)=>Object.assign(el.style,rules)
  const point=p=>new K(+p.x,+p.y,+p.z)
  const data=p=>({x:p.x,y:p.y,z:p.z})
  const valid=p=>p&&[p.x,p.y,p.z].every(Number.isFinite)
  const axes=['x','y','z']
  const unit=i=>new K().setComponent(i,1)
  const colors=['#ff656b','#69eaa3','#78baff']
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
  const xyz=['x','y','z','rx','ry','rz']
  const deg=Math.PI/180
  function attach(stage,canvas,cam,controls,pieces,options,repaint,explosion,stopLift,side) {
    if(wQ!=='fit'||!hA||t4==='device'||!stage||stage!==LA('#stage'))return null
    const piece=pieces.find(p=>p.id===options.selected)
    const solid=piece?.group.children.find(c=>c.isMesh)
    if(!solid)return null
    const ray=new n0()
    // Reuse the real vertex buffer. Never include a suggested seat in the
    // pickable array, printed stock, physical masses or clearance model.
    const preview=new CA(solid.geometry,new WQ({color:0x48f5b0,emissive:0x0c5d3c,transparent:true,opacity:.46,depthWrite:false,side:vA}))
    preview.visible=false
    piece.group.parent.add(preview)
    const svgNS='http://www.w3.org/2000/svg'
    const svg=(tag,attrs,parent)=>{
      const el=document.createElementNS(svgNS,tag)
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
      parent.appendChild(el)
      return el
    }
    const overlay=document.createElement('div')
    overlay.dataset.fitOverlay=''
    css(overlay,{position:'absolute',inset:'0',pointerEvents:'none',overflow:'hidden'})
    stage.appendChild(overlay)
    const vector=svg('svg',{width:'100%',height:'100%','aria-hidden':'true'},overlay)
    css(vector,{position:'absolute',inset:'0',filter:'drop-shadow(0 1px 2px #000b)',pointerEvents:'none'})
    const ring=svg('path',{'data-fit-ring':'','stroke-width':2.3,fill:'none'},vector)
    const handle=svg('circle',{r:5,stroke:'#151a20','stroke-width':1.2},vector)
    const arrows=axes.map((a,i)=>{
      const g=svg('g',{fill:colors[i],'data-fit-axis':a},vector)
      const path=svg('path',{stroke:colors[i],'stroke-width':2.5,'stroke-linecap':'round'},g)
      const head=svg('path',{},g)
      const tag=svg('text',{'font-family':'monospace','font-weight':'bold','font-size':12,'text-anchor':'middle'},g)
      tag.textContent=a.toUpperCase()
      return {g,path,head,tag}
    })
    const marks=document.createElement('div')
    overlay.appendChild(marks)
    let st={},buttons=[],dots=[],ringPts=[],axisPts=[],gesture=null,closed=false,dirty=true
    const events=new AbortController()
    const project=p=>{
      const q=p.clone().project(cam)
      return {x:(q.x+1)*canvas.clientWidth/2,y:(1-q.y)*canvas.clientHeight/2,z:q.z}
    }
    function marker(t,isLocal,i){
      const b=document.createElement(isLocal?'span':'button')
      const tone=isLocal?'#ffd17f':t.active?'#65f2b5':'#e9edf7'
      b.title=String(t.label||t.id||'Опора '+(i+1))
      css(b,{boxSizing:'border-box',position:'absolute',transform:'translate(-50%,-50%)',borderRadius:'50%',
        minHeight:'0',minWidth:'0',width:isLocal?'18px':'16px',height:isLocal?'18px':'16px',padding:'0',
        font:'bold 11px/1 monospace',display:'grid',placeItems:'center',color:tone,pointerEvents:isLocal?'none':'auto',
        background:isLocal?'#392612e0':t.active?'#12543973':'#141a2145',border:'2px solid '+tone,
        boxShadow:'0 0 0 1px #1119,0 1px 5px #0009',zIndex:t.active?'2':'1'})
      let label=null
      if(!isLocal){
        label=document.createElement('span')
        label.textContent=String(t.label||t.id).slice(0,8)
        css(label,{position:'absolute',color:tone,pointerEvents:'none',padding:'2px 4px',
          textOverflow:'ellipsis',whiteSpace:'nowrap',font:'bold 10px/13px monospace',background:'#0f141dee',
          borderRadius:'4px',boxShadow:'0 0 0 1px #ffffff35'})
        marks.appendChild(label)
        b.type='button'; b.dataset.fitTarget=String(t.id)
        b.setAttribute('aria-label',b.title)
        b.addEventListener('pointerdown',e=>e.stopPropagation())
        b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(!gesture&&!closed)fitApp.target(t.id)})
        b.addEventListener('pointerenter',()=>b.style.background='#14a571aa')
        b.addEventListener('pointerleave',()=>b.style.background=t.active?'#12543973':'#141a2145')
      }else b.textContent=String(i+1)
      marks.appendChild(b)
      return {node:b,p:point(t),label,active:!!t.active}
    }
    function redraw(){
      st=fitApp.state()||{}
      preview.visible=!!(st.preview&&!explosion()&&st.mode!=='orbit'&&st.mode!=='pick')
      if(preview.visible){preview.position.copy(point(st.preview));ks(preview,st.preview)}
      canvas.dataset.fitMode=st.mode||'orbit'
      marks.replaceChildren()
      const show=st.mode==='move'||st.mode==='pick'||st.mode==='target'
      buttons=show?(st.targets||[]).filter(valid).map((t,i)=>marker(t,false,i)):[]
      dots=show?(st.localPoints||[]).filter(valid).map((p,i)=>marker(p,true,i)):[]
      dirty=false
    }
    const lineDistance=(a,b,x,y)=>{
      const dx=b.x-a.x,dy=b.y-a.y
      const t=clamp(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1),0,1)
      return Math.hypot(a.x+t*dx-x,a.y+t*dy-y)
    }
    function paint(){
      if(closed)return
      if(dirty)redraw()
      const enabled=explosion()<.0001&&t4!=='device'&&st.mode!=='orbit'&&st.mode!=='none'
      overlay.hidden=!enabled
      if(!enabled)return
      const center=piece.group.position.clone(),O=project(center)
      const unitLen=(cam.right-cam.left)/Math.max(.001,cam.zoom*canvas.clientWidth)
      marks.style.visibility=gesture?'hidden':'visible'
      const occupied=[],labels=[]
      for(const [arr,local] of [[buttons,false],[dots,true]])for(const {node,p,label,active} of arr){
        const q=project(local?solid.localToWorld(p.clone()):p)
        node.style.left=q.x+'px';node.style.top=q.y+'px'
        node.style.visibility=gesture||q.z< -1||q.z>1||q.x<0||q.y<0||q.x>canvas.clientWidth||q.y>canvas.clientHeight?'hidden':'visible'
        if(label)label.style.visibility='hidden'
        if(node.style.visibility==='visible'){
          occupied.push([q.x-10,q.y-10,q.x+10,q.y+10])
          if(label)labels.push({q,label,active})
        }
      }
      for(const {q,label} of labels.sort((a,b)=>Number(b.active)-Number(a.active)).slice(0,6)){
        const w=10+6*label.textContent.length, h=17
        for(const [x,y] of [[q.x+12,q.y-h/2],[q.x-w-12,q.y-h/2],[q.x-w/2,q.y-h-12],[q.x-w/2,q.y+12]]){
          if(x<0||x+w>canvas.clientWidth||y<0||y+h>canvas.clientHeight)continue
          if(occupied.some(([l,t,r,b])=>x<r+2&&y<b+2&&x+w>l-2&&y+h>t-2))continue
          occupied.push([x,y,x+w,y+h]);css(label,{visibility:'visible',top:y+'px',left:x+'px'});break
        }
      }
      const rot=st.mode==='spin',ax=Math.max(0,axes.indexOf(st.axis))
      ring.style.display=handle.style.display=rot?'':'none'
      ringPts=[]
      if(rot){
        const box=solid.geometry.boundingBox
        const reach=box?box.getSize(new K()).length()*.53:18
        const radius=clamp(reach/unitLen,54,Math.max(58,Math.min(canvas.clientWidth,canvas.clientHeight)*.38))*unitLen
        for(let i=0;i<=72;i++){
          const a=i/72*Math.PI*2
          ringPts.push(project(center.clone().addScaledVector(unit((ax+1)%3),radius*Math.cos(a)).addScaledVector(unit((ax+2)%3),radius*Math.sin(a))))
        }
        ring.setAttribute('stroke',colors[ax]);ring.setAttribute('d','M'+ringPts.map(p=>p.x.toFixed(1)+' '+p.y.toFixed(1)).join('L'))
        handle.setAttribute('fill',colors[ax]);handle.setAttribute('cx',ringPts[0].x);handle.setAttribute('cy',ringPts[0].y)
      }
      axisPts=[]
      arrows.forEach(({g,path,head,tag},i)=>{
        const draw=st.mode==='move'
        g.style.display=draw?'':'none'
        if(!draw)return
        const b=project(center.clone().addScaledVector(unit(i),50*unitLen))
        const len=Math.hypot(b.x-O.x,b.y-O.y)
        if(len<11){g.style.display='none';return}
        const x=(b.x-O.x)/len,y=(b.y-O.y)/len
        path.setAttribute('d','M'+O.x+' '+O.y+'L'+b.x+' '+b.y)
        head.setAttribute('d','M'+b.x+' '+b.y+'l'+(-x*10-y*4)+' '+(-y*10+x*4)+'l'+(y*8)+' '+(-x*8)+'Z')
        tag.setAttribute('x',b.x+x*10);tag.setAttribute('y',b.y+y*10+4)
        axisPts.push({i,b,O,len})
      })
    }
    function projectRay(e){
      const r=canvas.getBoundingClientRect()
      const x=e.clientX-r.left,y=e.clientY-r.top
      cam.updateMatrixWorld()
      ray.setFromCamera({x:2*x/r.width-1,y:1-2*y/r.height},cam)
      return [x,y]
    }
    function plane(origin,index){
      const u=axes[index],v=ray.ray.direction[u]
      if(Math.abs(v)<.075)return null
      return ray.ray.at((origin[u]-ray.ray.origin[u])/v,new K())
    }
    function angle(origin,index){
      const p=plane(origin,index)?.sub(origin)
      if(!p||p.lengthSq()<.0001)return null
      return Math.atan2(p.getComponent((index+2)%3),p.getComponent((index+1)%3))
    }
    function block(e){e.stopImmediatePropagation();if(e.cancelable)e.preventDefault()}
    function down(e){
      if(gesture){block(e);return}
      if(e.button!==0||e.isPrimary===false||explosion()>.0001||closed)return
      if(dirty)redraw()
      if(!['move','spin','pick'].includes(st.mode))return
      const [x,y]=projectRay(e),spin=st.mode==='spin'
      const axisHit=axisPts.find(a=>Math.hypot(x-a.O.x,y-a.O.y)>12&&lineDistance(a.b,a.O,x,y)<6)
      const ringHit=spin&&ringPts.some((q,i)=>i>0&&lineDistance(q,ringPts[i-1],x,y)<9)
      const hit=ray.intersectObject(solid,false)[0]
      if(!hit&&!axisHit&&!ringHit)return
      if(st.mode==='pick'&&!hit)return
      block(e);stopLift()
      const pose=Object.fromEntries(xyz.map(k=>[k,Number(hA[k])||0]))
      const origin=point(pose),ax=Math.max(0,axes.indexOf(st.axis))
      if(canvas.setPointerCapture)try{canvas.setPointerCapture(e.pointerId)}catch{}
      gesture={id:e.pointerId,x:e.clientX,y:e.clientY,ax,pose,origin,start:plane(origin,2),
        dir:e.shiftKey?2:axisHit?.i,spin,moved:false,pick:st.mode==='pick',hit,
        angle:angle(origin,ax),delta:0,old:controls.enabled}
      controls.enabled=false;canvas.style.cursor=gesture.pick?'crosshair':'grabbing';repaint()
    }
    function move(e){
      const g=gesture
      if(!g||e.pointerId!==g.id)return
      block(e)
      const dx=e.clientX-g.x,dy=e.clientY-g.y
      if(!g.moved){
        if(Math.hypot(dx,dy)<2.5)return
        g.moved=true
        if(!g.pick)fitApp.begin()
      }
      if(g.pick)return
      projectRay(e)
      const p={...g.pose}
      if(g.spin){
        const next=angle(g.origin,g.ax)
        if(g.angle!=null&&next!=null){
          const d=next-g.angle;g.delta+=Math.atan2(Math.sin(d),Math.cos(d))/deg;g.angle=next
        }else g.delta=dx-dy
        const key='r'+axes[g.ax],a=p[key]+g.delta
        p[key]=Math.round((a%360)*10)/10
      }else if(g.dir!=null){
        const p0=project(g.origin),p1=project(g.origin.clone().add(unit(g.dir)))
        const vx=p1.x-p0.x,vy=p1.y-p0.y,l2=vx*vx+vy*vy
        p[axes[g.dir]]+=l2<.001?-dy*(cam.top-cam.bottom)/(cam.zoom*canvas.clientHeight):(dx*vx+dy*vy)/l2
      }else{
        const q=plane(g.origin,2)
        if(q&&g.start){p.x+=q.x-g.start.x;p.y+=q.y-g.start.y}
        else {
          const d=cam.position.clone().sub(controls.target).normalize()
          const k=(cam.right-cam.left)/(cam.zoom*canvas.clientWidth)
          p.x+=k*(-dx*d.y-dy*d.x);p.y+=k*(dx*d.x-dy*d.y)
        }
      }
      for(const k of axes)p[k]=clamp(Math.round(p[k]*1000)/1000,-600,600)
      fitApp.move(p);repaint()
    }
    function release(){
      const g=gesture
      if(g){
        gesture=null;controls.enabled=g.old;canvas.style.cursor='grab'
        if(canvas.hasPointerCapture?.(g.id))canvas.releasePointerCapture(g.id)
        repaint()
      }
      return g
    }
    function cancel(){
      const g=release()
      if(!g)return false
      if(g.moved&&!g.pick){fitApp.move(g.pose);fitApp.end()}
      return true
    }
    function up(e){
      if(!gesture||gesture.id!==e.pointerId)return
      block(e)
      if(e.type!=='pointerup'){cancel();return}
      const g=release()
      if(g.pick&&!g.moved&&g.hit?.face){
        const local=solid.worldToLocal(g.hit.point.clone()),normal=g.hit.face.normal.clone().normalize()
        if(valid(local)&&valid(normal))fitApp.pick(data(local),data(normal))
      }else if(!g.pick&&g.moved)fitApp.end()
    }
    const listen=(el,ev,fn)=>el.addEventListener(ev,fn,{capture:true,signal:events.signal,passive:false})
    listen(canvas,'pointerdown',down)
    listen(canvas,'pointermove',move)
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,ev,up)
    listen(window,'blur',cancel)
    const original=canvas.getAttribute('aria-label')
    canvas.setAttribute('aria-label','Перетащите деталь для перемещения. Shift меняет высоту. Тяните за фон для обзора.')
    const api={paint,side,cancel,refresh(){dirty=true;repaint()},dispose(){
      closed=true;events.abort();release();overlay.remove()
      preview.removeFromParent();preview.material.dispose()
      delete canvas.dataset.fitMode
      if(original)canvas.setAttribute('aria-label',original)
      if(current===api)current=null
    }}
    current=api
    return api
  }
  return {attach,refresh(){current?.refresh()},cancel(){return current?.cancel()||false},side(){current?.side()}}
})()
;
