import * as T from 'three'
import {Ground,SIZE,RES} from './ground.js'
import {catalog,makeAsset} from './assets.js'
import {defs,clamp,rad,lim,worldBoxes} from './model.js'
import {extraDefs} from './race/course.js'
import {raceModel} from './race/models.js'
import {boxes} from './race/shapes.js'

const V=(...a)=>new T.Vector3(...a)
const sunColor=0xfff1de
// A virtual timing plane is a visual aid. It has no physical collisions.
// Batch the two-tone dashes into one pickable mesh, shared by every instance.
let markerMesh
function virtualMarker(){
  if(!markerMesh){
    const position=[],color=[],red=new T.Color(0xe00019),white=new T.Color(0xffffff)
    const unit=new T.BoxGeometry().toNonIndexed().attributes.position
    function dash(x,y,w,h,tint){
      for(let j=0;j<unit.count;j++){
        position.push(x+w*unit.getX(j),y+h*unit.getY(j),.04*unit.getZ(j))
        color.push(tint.r,tint.g,tint.b)
      }
    }
    for(let i=0;i<16;i++){
      const x=-1.875+i*.25,w=(i===0||i===15) ? .25 : .218
      dash(x,.035,w,.07,i%2?white:red)
      dash(x,2.965,w,.07,i%2?red:white)
    }
    for(let i=0;i<12;i++){
      const y=.07+(i+.5)*(2.86/12)
      dash(-1.965,y,.07,.208,i%2?red:white)
      dash(1.965,y,.07,.208,i%2?white:red)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(position,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
    geo.computeBoundingBox();geo.computeBoundingSphere()
    markerMesh=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true}))
  }
  const group=new T.Group()
  group.add(markerMesh.clone())
  return group
}
function raceAsset(type){
  const marker=type==='race-marker'
  const group=marker?virtualMarker():raceModel(type)
  if(group){
    group.userData.race=true
    group.userData.boxes=marker?[]:boxes(type)
  }
  return group
}
function light(scene){
  scene.add(new T.HemisphereLight(0xebf4ff,0xffe6c6,1.65))
  const sun=new T.DirectionalLight(sunColor,2.25)
  scene.add(sun)
  return sun
}
// Shared by the editor and the in-game flight scene. No editor UI required.
export function mapLighting(scene){
  scene.background=new T.Color(0xd0e7f6)
  scene.fog=new T.Fog(0xd2e6f4,110,440)
  const sun=light(scene)
  const shadow=sun.shadow
  shadow.mapSize.set(2048,2048)
  Object.assign(shadow.camera,{left:-117,right:117,bottom:-117,top:117,near:1,far:500})
  shadow.camera.updateProjectionMatrix()
  shadow.normalBias=.035;shadow.bias=-.00015
  sun.castShadow=true
  return sun
}
export function positionSun(sun,elevation){
  const theta=rad(elevation)
  sun.position.set(-132*Math.cos(theta),202*Math.sin(theta),155*Math.cos(theta))
}
export function mapNode(a,source){
  return raceAsset(a.type)??source?.(a.type,a.color)??makeAsset(a.type,a.color)
}
export function placeNode(node,a,ground){
  const y=ground.getHeight(a.x,a.z)+a.y
  node.position.set(a.x,y,a.z);node.rotation.y=rad(a.yaw);node.scale.setScalar(a.k)
  node.updateMatrixWorld()
  return worldBoxes(a,y,node.userData.boxes)
}
function thumbnails(renderer){
  // Use one WebGL context for the library and viewport.
  const scene=new T.Scene(),res={}
  const sun=light(scene);sun.position.set(-5,9,5)
  const cam=new T.OrthographicCamera(-1,1,1,-1,.1,1000)
  renderer.setSize(300,196,false)
  renderer.setClearColor(0,0)
  for(const d of [...catalog,...extraDefs]){
    const race=raceAsset(d.type),g=race??makeAsset(d.type,d.color)
    scene.add(g)
    const center=g.children[0].geometry.boundingBox.getCenter(V())
    const dir=race?V(7,7,24):V(15,13,24)
    if(d.type==='14-champ-launch'||d.type==='13-champ-dive')dir.set(7,28,21)
    if(d.type==='16-champ-offset90')dir.set(21,8,24)
    dir.normalize()
    cam.position.copy(center).addScaledVector(dir,300)
    cam.lookAt(center)
    cam.updateMatrixWorld()
    const bbox=g.children[0].geometry.boundingBox.clone().applyMatrix4(cam.matrixWorldInverse)
    const span=Math.max(bbox.max.x/1.53,bbox.max.y,-bbox.min.x/1.53,-bbox.min.y)*1.13
    cam.left=-span*1.53;cam.right=span*1.53;cam.top=span;cam.bottom=-span
    cam.updateProjectionMatrix()
    renderer.render(scene,cam)
    res[d.type]=renderer.domElement.toDataURL('image/png')
    scene.remove(g)
  }
  return res
}
export class Viewport{
 constructor(canvas,mini,doc,source){
   this.source=source
   this.canvas=canvas;this.mini=mini
   this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
   const R=this.renderer
   this.thumbs=thumbnails(R)
   R.setPixelRatio(Math.min(window.devicePixelRatio,1.5))
   R.shadowMap.enabled=true
   R.shadowMap.type=T.PCFSoftShadowMap
   R.shadowMap.autoUpdate=false
   const scene=this.scene=new T.Scene()
   this.sun=mapLighting(scene)
   this.ground=new Ground(doc.heights,doc.water);scene.add(this.ground.group)
   this.perspective=new T.PerspectiveCamera(49,1,.1,1400)
   this.top=new T.OrthographicCamera(-1,1,1,-1,.1,1200)
   this.pilot=new T.PerspectiveCamera(90,1,.045,900)
   this.plan=false
   this.focus=V()
   this.tools=new T.Group()
   this.marks=new T.Group()
   this.visuals=new T.Group()
   this.bounds=new T.Group()
   this.tools.add(this.marks,this.bounds)
   scene.add(this.tools,this.visuals)
   this.nodes=new Map()
   this.edges=new T.EdgesGeometry(new T.BoxGeometry(1,1,1))
   this.selMat=new T.LineBasicMaterial({color:0xffffff,depthTest:false,transparent:true,opacity:.94})
   this.boxMat=new T.LineBasicMaterial({color:0xffac20,depthTest:false,transparent:true,opacity:.68})
   this.ring=new T.LineLoop(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(80*3),3)),this.selMat)
   this.ring.frustumCulled=false;this.ring.renderOrder=10;this.ring.visible=false
   this.tools.add(this.ring)
   this.heading=new T.ArrowHelper(V(0,0,-1),V(),9,0xc50013,1.3,1)
   for(const m of this.heading.children){m.material.depthTest=false;m.material.transparent=true;m.renderOrder=12}
   this.axes=[ [1,0,0,0xff3025],[0,1,0,0x24d36b],[0,0,1,0x1580ff] ].map(([x,y,z,c])=>{
      const a=new T.ArrowHelper(V(x,y,z),V(),1,c)
      for(const m of a.children){m.material.depthTest=false;m.material.transparent=true;m.renderOrder=16}
      return a
   })
   this.ray=new T.Raycaster()
   this.miniBase=document.createElement('canvas')
   this.miniBase.width=this.miniBase.height=RES
   this.home()
   this.resize()
   this.sync(doc)
 }
 home(){
   this.focus.set(0,0,-1)
   this.distance=107;this.az=.56;this.elevation=.588;this.plan=false;this.updateCamera()
 }
 resize(){
   const w=Math.max(this.canvas.clientWidth,1),h=Math.max(this.canvas.clientHeight,1)
   this.renderer.setSize(w,h,false)
   this.aspect=w/h
   for(const c of [this.perspective,this.pilot]){c.aspect=w/h;c.updateProjectionMatrix()}
   this.updateCamera()
 }
 updateCamera(){
   const {focus:f,az,elevation:a,distance:d}=this
   if(this.plan){
     const c=this.camera=this.top
     c.position.copy(f).y+=400;c.up.set(0,0,-1);c.lookAt(f)
     c.left=-(c.right=d*.46*(this.aspect||1));c.bottom=-(c.top=d*.46)
     c.updateProjectionMatrix()
   }else{
     const c=this.camera=this.perspective
     c.position.set(Math.sin(az)*Math.cos(a),Math.sin(a),Math.cos(az)*Math.cos(a)).multiplyScalar(d).add(f)
     c.position.y=Math.max(c.position.y,this.ground.getHeight(c.position.x,c.position.z)+1)
     c.lookAt(f)
   }
   this.camera.updateMatrixWorld()
   const len=clamp(d*.069,.8,17)
   for(const a of this.axes)a.setLength(len,.195*len,.09*len)
   this.dirty=true
 }
 zoom(f){this.distance=clamp(this.distance*f,5,447);this.updateCamera()}
 look(x,z){
   this.focus.x=clamp(x,-lim,lim);this.focus.z=clamp(z,-lim,lim)
   this.focus.y=this.ground.getHeight(this.focus.x,this.focus.z)
   this.updateCamera()
 }
 pan(x,y){
   const f=this.distance*.91/Math.max(1,this.canvas.clientHeight),a=this.plan?0:this.az
   const u=-x*f,v=-y*f/(this.plan?1:Math.max(.32,Math.sin(this.elevation)))
   this.look(this.focus.x+u*Math.cos(a)+v*Math.sin(a),this.focus.z+v*Math.cos(a)-u*Math.sin(a))
 }
 aim(e){
   const r=this.canvas.getBoundingClientRect()
   this.ray.setFromCamera(new T.Vector2((e.clientX-r.left)*2/r.width-1,1-(e.clientY-r.top)*2/r.height),this.camera)
 }
 point(e){
   this.aim(e)
   return this.ray.intersectObject(this.ground.mesh,false)[0]?.point
 }
 // Screen-space hit testing keeps the handle target independent of zoom.
 axis(e){
   const b=this.canvas.getBoundingClientRect()
   for(let i=0;i<3;i++){
     const a=this.axes[i]
     if(!a.parent)continue
     const meters=clamp(this.distance*.069,.8,17)
     const end=a.position.clone()
     const prop=['x','y','z'][i]
     end[prop]+=meters
     const p=a.position.clone().project(this.camera), q=end.project(this.camera)
     const x=e.clientX-b.left-(p.x+1)*b.width/2,y=e.clientY-b.top-(1-p.y)*b.height/2
     const dx=(q.x-p.x)*b.width/2,dy=(p.y-q.y)*b.height/2
     const sq=dx*dx+dy*dy
     if(sq<180)continue
     const t=(dx*x+dy*y)/sq
     if(t>.34&&t<1.17&&Math.hypot(x-dx*t,y-dy*t)<8)return {prop,dx,dy,f:meters/sq}
   }
 }
 pick(e){
   this.aim(e)
   const hits=this.ray.intersectObjects(this.meshList,false)
   const hit=hits.find(h=>h.object.visible)
   if(hit||!this.plan)return hit?.object.userData.id
   // In plan view most fabric is thinner than a pixel. If the ray missed
   // everything, accept the closest race panel within five CSS pixels.
   const p=this.ray.ray.origin
   let best=5*(this.top.top-this.top.bottom)/Math.max(1,this.canvas.clientHeight),id
   for(const b of this.planTargets){
     const x=p.x-b.x,z=p.z-b.z
     const dx=Math.max(0,Math.abs(x*b.c-z*b.s)-b.hx)
     const dz=Math.max(0,Math.abs(z*b.c+x*b.s)-b.hz)
     const distance=Math.hypot(dx,dz)
     if(distance<best){best=distance;id=b.id}
   }
   return id
 }
 sync(doc){
   const keep=new Set()
   this.meshList=[];this.boxes=[];this.planTargets=[]
   for(const a of doc.list){
     let node=this.nodes.get(a.id)
     const key=a.type+a.color
     if(node?.key!==key){
       if(node)this.visuals.remove(node)
       node=mapNode(a,this.source)
       node.key=key;node.children[0].userData.id=a.id
       this.nodes.set(a.id,node);this.visuals.add(node)
     }
     keep.add(a.id);node.visible=!a.hidden
     if(a.hidden)continue
     const solids=placeNode(node,a,this.ground)
     this.meshList.push(node.children[0])
     this.boxes.push(...solids)
     if(a.type==='race-marker'){
       // Only the picking list includes the virtual marker.
       this.planTargets.push(...worldBoxes(a,node.position.y,[{x:0,y:1.5,z:0,hx:2,hy:1.5,hz:.02}]))
     }else if(node.userData.race)this.planTargets.push(...solids)
   }
   for(const [id,g] of this.nodes)if(!keep.has(id)){this.visuals.remove(g);this.nodes.delete(id)}
   positionSun(this.sun,doc.sun)
   if(this.showBoxes)this.showBounds(true)
   this.renderer.shadowMap.needsUpdate=true
   this.dirty=true
 }
 showBounds(on){
   this.bounds.clear();this.showBoxes=on
   if(on)for(const b of this.boxes){
     const wire=new T.LineSegments(this.edges,this.boxMat)
     wire.position.set(b.x,b.y,b.z);wire.scale.set(b.hx*2,b.hy*2,b.hz*2);wire.rotation.y=b.yaw
     wire.renderOrder=7;this.bounds.add(wire)
   }
   this.dirty=true
 }
 mark(items){
   this.marks.clear()
   for(const [i,a] of items.entries()){
     const g=this.nodes.get(a.id)
     if(!g?.visible)continue
     const d=defs[a.type],wire=new T.LineSegments(this.edges,this.selMat)
     wire.scale.set(d.w*a.k+.12,d.h*a.k+.12,d.d*a.k+.12)
     wire.rotation.y=g.rotation.y
     g.children[0].geometry.boundingBox.getCenter(wire.position).applyMatrix4(g.matrixWorld)
     wire.renderOrder=9;this.marks.add(wire)
     if(a.type==='pad'){
       this.heading.position.copy(wire.position)
       this.heading.setDirection(V(-Math.sin(g.rotation.y),0,-Math.cos(g.rotation.y)))
       this.marks.add(this.heading)
     }
     if(!i&&!a.locked)for(const ar of this.axes){
       ar.position.copy(wire.position);this.marks.add(ar)
     }
   }
   this.dirty=true
 }
 preview(type){
   if(this.ghost){
     const mat=this.ghost.children[0].material
     for(const m of Array.isArray(mat)?mat:[mat])m.dispose()
     this.tools.remove(this.ghost)
   }
   this.ghost=null
   if(type){
     const g=this.ghost=raceAsset(type)??makeAsset(type)
     const m=g.children[0]
     const fade=mat=>Object.assign(mat.clone(),{transparent:true,opacity:.63,depthWrite:false})
     m.material=Array.isArray(m.material)?m.material.map(fade):fade(m.material)
     m.castShadow=false;g.visible=false;this.tools.add(g)
   }
   this.dirty=true
 }
 cursor(p,radius=0){
   if(this.ghost){
     this.ghost.visible=!!p
     if(p)this.ghost.position.copy(p)
   }
   this.ring.visible=!!p&&radius>0
   if(this.ring.visible){
     const pos=this.ring.geometry.attributes.position
     for(let i=0;i<pos.count;i++){
       const a=i/pos.count*2*Math.PI,x=p.x+Math.sin(a)*radius,z=p.z+Math.cos(a)*radius
       pos.setXYZ(i,x,this.ground.getHeight(x,z)+.1,z)
     }
     pos.needsUpdate=true
   }
   this.dirty=true
 }
 overview(doc,selected){
   const ctx=this.miniBase.getContext('2d')
   const im=ctx.createImageData(RES,RES)
   for(let i=0;i<doc.heights.length;i++){
     const y=doc.heights[i],v=clamp(y*2,-20,60)
     const [r,g,b]=y<doc.water?[71,165,208]:[160+v,189+v*.45,123+v]
     im.data.set([r,g,b,255],4*i)
   }
   ctx.putImageData(im,0,0)
   for(const o of doc.list)if(!o.hidden){
     const d=defs[o.type]
     ctx.save();ctx.translate((o.x+lim)/2,(o.z+lim)/2);ctx.rotate(-rad(o.yaw))
     const w=Math.max(o.k*d.w/2,1.3),h=Math.max(o.k*d.d/2,1.3)
     ctx.fillStyle=o.color;ctx.fillRect(-w/2,-h/2,w,h)
     ctx.restore()
   }
   this.selected=selected?.hidden?null:selected;this.dirty=true
 }
 drawMini(){
   const c=this.mini,ctx=c.getContext('2d'),w=c.width,h=c.height
   ctx.drawImage(this.miniBase,0,0,w,h)
   const x=(this.focus.x+lim)/SIZE*w,y=(this.focus.z+lim)/SIZE*h
   ctx.save();ctx.scale(w/SIZE,h/SIZE);ctx.translate(this.focus.x+lim,this.focus.z+lim)
   ctx.rotate(this.plan?0:-this.az)
   const v=this.distance*.9
   ctx.strokeStyle='#fff';ctx.lineWidth=3.1;ctx.strokeRect(-v*this.aspect/2,-v/2,v*this.aspect,v);ctx.restore()
   ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill()
   if(this.selected){
     ctx.fillStyle='#e50920';ctx.strokeStyle='#fff';ctx.lineWidth=2.6
     ctx.beginPath();ctx.arc((this.selected.x+lim)/SIZE*w,(this.selected.z+lim)/SIZE*h,7,0,Math.PI*2);ctx.fill();ctx.stroke()
   }
 }
 render(flying){
   if(!this.dirty&&!flying)return
   this.tools.visible=!flying
   this.renderer.render(this.scene,flying?this.pilot:this.camera)
   if(!flying)this.drawMini()
   this.dirty=false
 }
}
