import {activeCut,cutSvg} from './cut-frame.js';
import {attachCutFrame,builtFrame,seatCamera,cameraOnPrint,attachAntenna} from './cut-mesh.js';
import { desk } from './dom.js';
import * as T from 'three';
import {getParts} from './parts/parts.js';
import {models,partsName,index,keys,parts} from './data.js';
import {makeEquipment} from './accessory-view.js';
import {fcMesh} from './fc-mesh.js';
import {printMesh} from './print.js';
import {auxMesh} from './aux-mesh.js';
import {rigFor,frameMesh,propMesh,motorMesh,batteryMesh,cameraMesh} from './catalog-mesh.js';
import media from './media.json';
const {shots}=media;
import {circuit} from './net.js';
import {loomFor} from './loom.js';

export function makeView(choose){
 const $=s=>desk.querySelector(s),host=$('#host'),canvas=$('#model'),leader=$('#pointer'),tag=$('#tag'),line=$('#lead');
 let renderer;
 try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true});}catch{
  host.classList.add('still');return {show(b){const cut=activeCut(b);$('#still').src=cut?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(cutSvg(cut,{motors:b.p[1]>=0,diameter:b.p[2]>=0?(b.real.prop?.diameter||models[b.id].propIn*25.4||40):0})):shots[b.id]},control(){return false},thumb(){return ''},trace(){},testSpin(){return false}};
 }
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
 const scene=new T.Scene(),zoomCam=new T.OrthographicCamera(-1,1,1,-1,.1,18);
 zoomCam.position.z=5;
 const root=new T.Group();scene.add(root,new T.HemisphereLight(0xfffcf8,0xb7c7eb,1.55));
 for(const [color,power,x,y,z] of [[0xfff8ec,2.52,-3,6,-5],[0xd8eaff,1.16,4,1,-3],[0xf5faff,2.38,1,2,4]]){
  const light=new T.DirectionalLight(color,power); light.position.set(x,y,z);scene.add(light);
 }
 const lamps=scene.children.filter(a=>a.isLight).map(l=>({l,intensity:l.intensity,color:l.color.clone()}));
 const shade=new T.Mesh(new T.PlaneGeometry(2.2,1.25),new T.ShaderMaterial({
  transparent:true,depthWrite:false,vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 p;void main(){gl_FragColor=vec4(.04,.08,.14,.275*pow(max(0.,1.-dot(p,p)),3.));}'
 }));scene.add(shade);
 let id,groups,sel='prop',yaw=Math.PI-.49,pitch=.59,zoom=1,spread=0,goal=0,drag,req,current,baseSpan;
 let focus=false,assemblyKey='',printed=[],equipment,rig,original,selection,lastLED=0,frameLED,singles={},cacheStamp='',zoomAnchor=0;
 let loom,chains=[],traced=null,spinning=null;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const cached=new Map(),normal=new WeakMap(),ray=new T.Raycaster(),v=new T.Vector3(),v2=new T.Vector3(),bounds=new T.Box3();
 const radians=T.MathUtils.degToRad;
 const inFocus=()=>focus&&keys.includes(sel)&&current.p[index(sel)]>=0;
 
 const reverseFace=()=>rig?.id==='vader'&&rig.cutBody?.plastics?.length&&(
    rig.fdm?.camera?rig.fdm.camera.at.z>0:rig.fdm?.antenna?rig.fdm.antenna.at.z<0:true
 );
 const rotateDefault=()=>{
  const front=()=>{yaw=Math.PI-.49;pitch=.59};
  front();
  if(sel==='solder'&&goal){yaw=Math.PI-.294;pitch=.546}
  if(focus){
   if(['fc','esc','vtx','rx'].includes(sel)){yaw=-.48;pitch=1.05}
   else if(sel==='prop'){pitch=.82;yaw=Math.PI-.42}
   else if(sel==='motor'){pitch=.47;yaw=-.48}
   else if(sel==='bat'){pitch=.36;yaw=1.13}
   else if(sel==='cam'){pitch=.47;yaw=Math.PI-.51}
   else if(sel==='frame'){pitch=.67;yaw=Math.PI-.48}
  }
  if(reverseFace()&&(!focus||sel==='frame'||sel==='cam'))yaw-=Math.PI;
  zoom=1;zoomAnchor=0
 };
 function redrawLED(now){
  frameLED=0;
  if(!canvas.clientWidth||focus||!equipment?.animated())return;
  frameLED=requestAnimationFrame(redrawLED);
  if(now-lastLED<32||req||spinning||!canvas.clientWidth||desk.querySelector('dialog[open]'))return;
  lastLED=now;equipment.tick(now);renderer.render(scene,zoomCam)
 }
 function lightMode(night){
  lamps.forEach(({l,intensity,color},i)=>{
   l.intensity=night?[.51,1.9,.8,.99][i]:intensity;l.color.copy(color);
   if(night) l.color.lerp(new T.Color([0x86aaff,0x5386ff,current.led?.color||'#acefff',0xc6d8ff][i]),[.7,.93,.8,.49][i]);
  });
 }
 function tint(g,key,plain){
  const inner=['fc','esc','rx','vtx','cam','bat'].includes(sel)&&current.p[index(sel)]>=0;
  const faded=inner&&!plain&&spread<.36&&(key==='prop'||key==='motor');
  g.traverse(o=>{
   if(!o.isMesh)return;
   const mat=o.material;
   if(!mat.emissive){
    if(key==='frame')o.visible=plain||sel!=='solder'||spread<.1;
    return
   }
   const oldTransparent=mat.transparent;
   if(!normal.has(mat))normal.set(mat,{col:mat.color.clone(),opacity:mat.opacity,em:mat.emissive.clone(),power:mat.emissiveIntensity,trans:mat.transparent,write:mat.depthWrite});
   const org=normal.get(mat);
   mat.color.copy(org.col);mat.opacity=org.opacity;mat.emissive.copy(org.em);mat.emissiveIntensity=org.power;
   mat.transparent=org.trans;mat.depthWrite=org.write;
   if(key==='frame'&&mat.userData.lamp){mat.color.multiplyScalar(.25);mat.emissiveIntensity=0}
   if(faded){
    mat.transparent=true;mat.depthWrite=false;mat.opacity=key==='prop'?.19:.76
   }
   if(!plain&&sel==='solder'&&spread>.02&&key==='frame'){
    mat.transparent=true;mat.depthWrite=false;mat.opacity=org.opacity*(1-.938*spread)
   }
   if(!plain&&sel===key&&inner&&!mat.userData.lamp){
    mat.emissive.set(0xfb0519);mat.emissiveIntensity=.08
   }
   if(oldTransparent!==mat.transparent)mat.needsUpdate=true;
  });
 }
 function release(group) {
  if(!group)return;
  group.removeFromParent();
  group.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose?.()})
 }
 function clearMeshes(){
  if(!groups)return;
  stopSpin(false);loom?.dispose();
  for(const [k,obj] of Object.entries(groups))if(obj!==original[k])release(obj);
  for(const obj of Object.values(singles))release(obj);
  singles={};release(equipment.root);
 }
 function prepare(b){
  const selected={},m=models[b.id];
  for(const key of keys){
   const variant=b.p[index(key)],p=parts(b,key)[variant];
   if(p?.real)selected[key]=p.real;
   else if(variant>0&&p)selected[key]={...p,kind:key,brand:'QUADRO',variant,system:p.hd?'HDZero':'Analog',kv:key==='motor'?parseInt(p.name):undefined}
  }
  const stamp=JSON.stringify([b.id,selected,activeCut(b)]);
  if(assemblyKey===stamp)return;
  clearMeshes();root.clear();
  assemblyKey=stamp;id=b.id;selection=selected;zoomAnchor=0;
  if(!cached.has(id))cached.set(id,getParts(id));
  original=cached.get(id);
  groups={...original};
  rig=rigFor(id,original,selected,m.cap);if(activeCut(b))attachCutFrame(rig,b.cutFrame);baseSpan=rig.span*.001;
  if(selected.frame)groups.frame=rig.cutBody?builtFrame(rig):frameMesh(selected.frame,rig);
  if(selected.motor||selected.frame)groups.motor=motorMesh(selected.motor||{...rig.stockMotor,kv:m.kv},rig);
  if(selected.prop||selected.motor||selected.frame)groups.prop=propMesh(selected.prop||rig.stockProp,rig);
  if(selected.bat)groups.bat=batteryMesh(selected.bat,rig,m.cells);
  if(rig.fdm?.camera&&!selected.cam?.kind)groups.cam=cameraOnPrint();
  else if(rig.fdm?.camera&&selected.cam?.brand==='QUADRO')groups.cam=cameraOnPrint();
  else if(selected.cam)groups.cam=cameraMesh(selected.cam,rig);
  if(selected.fc)groups.fc=fcMesh(selected.fc,original.fc);
  for(const key of ['esc','vtx','rx']){
   if(key==='vtx'&&rig.fdm?.antenna){
    groups.vtx=auxMesh('vtx',selected.vtx||{},original.vtx,id,true);
    attachAntenna(groups.vtx,rig.fdm.antenna)
   }else if(selected[key])groups[key]=auxMesh(key,selected[key],original[key],id)
  }
  equipment=makeEquipment(id,original,rig);
  loom=loomFor(groups,rig,selected);
  root.add(...Object.values(groups),equipment.root,loom.root);
 }
 function solo(key){
  if(!['prop','motor','rx','vtx'].includes(key))return groups[key];
  if(singles[key])return singles[key];
  const m=models[id];
  const one={...rig,nodes:[rig.nodes.find(([x,,z])=>x>0&&z>0)||rig.nodes[0]]};
  if(key==='prop')singles[key]=propMesh(selection[key]||rig.stockProp,one);
  if(key==='motor')singles[key]=motorMesh(selection[key]||{...rig.stockMotor,kv:m.kv},one);
  if(['rx','vtx'].includes(key)){
   if(!selection[key])return groups[key];
   singles[key]=auxMesh(key,selection[key],null,id)
  }
  root.add(singles[key]);return singles[key]
 }
 function show(b,k=sel){
  const was=sel;
  current=b;sel=k;
  if(was==='solder'&&k!=='solder'){traced=null;stopSpin(false)}
  if(b.p[index('prop')]<0||b.p[index('motor')]<0)stopSpin(false);
  const reset=b.id!==id||activeCut(b)?.id!==rig?.cutBody?.id;
  prepare(b);
  chains=circuit(b).groups;
  if(reset||traced&&!chains.some(g=>g.id===traced.groupId))traced=null;
  if(reset||focus&&!inFocus()){
   focus=false;rotateDefault()
  } else if(focus&&was!==k)rotateDefault();
  if((sel==='solder')!==(was==='solder')){zoomAnchor=0;if(goal&&sel==='solder')rotateDefault()}
  const inputs=[b.buildPrint,...(b.prints||[])].filter(Boolean);
  for(let i=0;i<Math.max(printed.length,inputs.length);i++){
   const p=inputs[i],prev=printed[i];
   if(prev&&p&&['vertices','sample','color','scale','x','y','z','rx','ry','rz','mirror','name'].every(k=>prev.data[k]===p[k]))continue;
   if(prev)release(prev.mesh);
   if(p)printed[i]={mesh:printMesh(p),data:{...p}};
   zoomAnchor=0
  }
  printed.length=inputs.length;
  for(const {mesh} of printed)if(mesh.parent!==root)root.add(mesh);
  const rec=JSON.stringify([b.p,b.extras,b.trim,b.led?.type,b.layout,b.stackGap,printed.map(p=>p.data.name)]);
  if(cacheStamp!==rec){zoomAnchor=0;cacheStamp=rec}
  equipment.update(b,performance.now());
  if(!frameLED&&equipment.animated()&&!focus)frameLED=requestAnimationFrame(redrawLED);
  draw()
 }
 const offset={frame:[0,0,0],motor:[0,.295,0],prop:[0,.86,0],fc:[.155,.63,.015],esc:[.105,.365,0],cam:[.24,-.078,-.42],vtx:[-.635,.50,.109],rx:[-.77,.31,.105],bat:[0,-.32,0]};
 // The wiring bench keeps connectors facing the camera with the control
 // stack in the middle and the two radio boards on separate sides.
 const bench={frame:[0,0,0],motor:[0,.088,0],prop:[0,.26,0],fc:[.026,.482,.015],esc:[.023,.21,0],cam:[.416,.424,-.108],vtx:[-.428,.351,.104],rx:[-.469,.066,.025],bat:[0,-.178,.062]};
 const chart=document.createElement('div');chart.id='layout';chart.hidden=true;host.append(chart);
 const links={};
 for(const k of keys){
  const button=document.createElement('button');button.textContent=({fc:'Контроллер',esc:'ESC',bat:'АКБ',prop:'Винты ×4',motor:'Моторы ×4',vtx:'Видеопередатчик'}[k]||partsName[k]);button.onclick=()=>choose(k);
  chart.insertAdjacentHTML('beforeend','<svg><path/><circle r="3.3"/></svg>');
  const svg=chart.lastElementChild;
  chart.append(button);links[k]={button,svg};
 }
 function diagram(w,h){
  const expanded=sel!=='solder'&&spread>.99&&w>=496&&h>=205&&zoom<=1.05;
  chart.hidden=!expanded;
  if(!expanded)return false;
  const lists=[[],[]];
  const rots=groups.prop.children.filter(t=>t.isGroup);
  for(const [k,g] of Object.entries(groups)){
   const {button,svg}=links[k];
   button.hidden=!g.visible;svg.style.display=g.visible?'block':'none';
   if(!g.visible)continue;
   let p;
   if(k==='prop'||k==='motor'){
    p=rots.map(a=>g.localToWorld(a.position.clone().add(new T.Vector3(0,k==='motor'?-baseSpan*.055:0,0))).project(zoomCam)).sort((a,b)=>a.x-b.x)[k==='prop'?0:3];
   } else if(k==='frame'){
    p=rots.map(a=>g.localToWorld(a.position.clone().multiplyScalar(.69).setY(-.04*baseSpan)).project(zoomCam)).sort((a,b)=>b.x-a.x)[0];
   } else if(k==='bat'&&id!=='solovey'){
    p=g.localToWorld(new T.Vector3(0,rig.pack.y*.001,0)).project(zoomCam);
   } else p=bounds.setFromObject(g,true).getCenter(new T.Vector3()).project(zoomCam);
   const side=k==='fc'?0:k==='esc'?0:p.x>0?1:0;
   lists[side].push({button,svg,k,x:(p.x+1)*w/2,y:(1-p.y)*h/2});
  }
  for(const [side,arr] of lists.entries()){
   arr.sort((a,b)=>a.y-b.y);
   for(const [{k,svg,button,x,y},idx] of arr.map((item,k)=>[item,k])){
    const cx=side?w-12:12;
    const cy=arr.length>1?Math.round(h*(.10+.80*idx/(arr.length-1))):Math.max(14,Math.min(h-14,y));
    button.style[side?'right':'left']='12px';button.style[side?'left':'right']='auto';button.style.top=cy+'px';
    const chosen=sel===k;
    svg.style.color=chosen?'#df001c':'#768399';button.classList.toggle('chosen',chosen);
    const bend=(x+cx)*.5;
    svg.firstElementChild.setAttribute('d','M'+cx+' '+cy+' H'+bend+' L'+x+' '+y);
    const pin=svg.lastElementChild;pin.setAttribute('cx',x);pin.setAttribute('cy',y);pin.setAttribute('r',chosen?4.7:3.2);
   }
  }
  return true;
 }

 function visibleObjects(){
  if(focus)return [solo(sel)];
  return [...Object.values(groups).filter(g=>g.visible),...equipment.active(),...printed.map(r=>r.mesh),...loom.visible()]
 }
 function fit(w,h,snapshot=false){
  const f=!snapshot&&inFocus(),t=snapshot?0:spread,work=!snapshot&&sel==='solder';
  lightMode(current.led?.night&&!f);
  if(work&&current.led?.night)lamps[0].l.intensity+=.67*t;
  zoomCam.top=h/w;zoomCam.bottom=-h/w;zoomCam.updateProjectionMatrix();
  root.position.set(0,0,0);root.scale.setScalar(1);
  root.rotation.set(snapshot?.57:pitch,snapshot?(reverseFace()?0:Math.PI)-.51:yaw,0,'XYZ');
  const obj=f?solo(sel):null;
  for(const [key,g] of Object.entries(groups)){
   g.visible=current.p[index(key)]>=0&&(!f||obj===g)&&!(work&&key==='prop'&&t>.08);
   g.position.fromArray(work?bench[key]:key==='bat'&&id==='solovey'?[0,.7,0]:offset[key]).multiplyScalar(baseSpan*t);
   g.rotation.set(0,0,0);
   if(key==='fc'){
    g.rotation.y=radians(current.layout?.fcYaw||0);
    g.position.y+=((current.stackGap??3)-3)*.001
   }
   if(key==='bat')g.position.z+=(current.layout?.batteryZ||0)*.001;
   if(key==='cam'){
    const a=radians(current.layout?.tilt||0),{cy,cz}=rig.cam;
    if(rig.fdm?.camera)seatCamera(g,rig.fdm.camera,a);else g.rotation.x=a;
    g.position.y+=.001*(cy*(1-Math.cos(a))+cz*Math.sin(a));
    g.position.z+=.001*(cz*(1-Math.cos(a))-cy*Math.sin(a))
   }
   tint(g,key,snapshot||!!f)
  }
  for(const k of Object.keys(singles))singles[k].visible=singles[k]===obj;
  equipment.root.visible=!f;
  equipment.positionPack(groups.bat);
  for(const {mesh} of printed)mesh.visible=!f;
  loom.update(chains,current,t,work,snapshot?null:traced,f);
  if(spinning)spinning.disk.visible=!snapshot&&groups.prop.visible;
  root.updateMatrixWorld(true);
  bounds.makeEmpty();
  if(f)bounds.expandByObject(obj,true);
  else{
   for(const g of Object.values(groups))if(g.visible){
    if(work&&g===groups.prop){
     // Frame the swept circles, not the instantaneous blade angles. This
     // prevents camera pulsing during the stand's closing transition.
     const radius=rig.propD*.0005;
     for(const pivot of g.children.filter(o=>o.isGroup)){
      for(let j=0;j<24;j++){
       const a=Math.PI*j/12;
       v.set(radius*Math.cos(a),0,radius*Math.sin(a)).add(pivot.position);
       bounds.expandByPoint(v.applyMatrix4(g.matrixWorld))
      }
     }
    }else bounds.expandByObject(g,true);
   }
   for(const a of equipment.active())bounds.expandByObject(a,true);
   for(const {mesh} of printed)bounds.expandByObject(mesh,true);
   if(work&&t>0)for(const m of loom.visible())if(!m.isInstancedMesh)bounds.expandByObject(m,true);
  }
  const mid=bounds.getCenter(v),size=bounds.getSize(v2);
  const xfit=(1.82-t*(!work&&w>495?.58:0))/Math.max(.0001,size.x);
  const yfit=(1.70+t*.12)*h/w/Math.max(.0001,size.y);
  const limit=f?1.82/Math.max(.0001,size.x*.68,size.y*.68,size.z*.68):(1.44+(work?.74*t:0))/baseSpan;
  const target=Math.min(xfit,yfit,limit);
  if(!snapshot&&(!zoomAnchor||t>0||req))zoomAnchor=target;
  const scale=snapshot?target:zoom*(t>0?target:Math.min(target,zoomAnchor));
  if(work&&traced&&zoom>1){
   // Keep the selected route between the two relevant parts when zooming.
   bounds.makeEmpty();
   for(const m of loom.visible()){
    const tag=m.userData;
    if(tag.groupId===traced.groupId&&(!traced.wireId||traced.wireId===tag.wireId))bounds.expandByObject(m,true)
   }
   if(!bounds.isEmpty())mid.lerp(bounds.getCenter(new T.Vector3()),Math.min(1,(1-1/zoom)*1.57))
  }
  root.scale.setScalar(scale);root.position.copy(mid).multiplyScalar(-scale);
  shade.position.set(0,-size.y*scale/2+.011,-2);
  shade.scale.set(size.x*scale*.67,.33,1);
 }
 function thumb(){
  if(!groups)return '';
  const c=document.createElement('canvas');c.width=320;c.height=190;
  const ctx=c.getContext('2d',{alpha:false}),night=current.led?.night;
  const bg=ctx.createRadialGradient(153,89,6,155,94,186);
  bg.addColorStop(0,night?'#263755':'#fff');bg.addColorStop(1,night?'#0c1220':'#e0e6f0');ctx.fillStyle=bg;ctx.fillRect(0,0,320,190);
  const old=renderer.getViewport(new T.Vector4());
  const dpr=renderer.getPixelRatio(),k=Math.min(canvas.width/320,canvas.height/190);
  const w=Math.floor(k*320),h=Math.floor(k*190);
  try{
   renderer.setViewport(0,0,w/dpr,h/dpr);
   fit(w,h,true);renderer.render(scene,zoomCam);
   ctx.imageSmoothingQuality='high';
   ctx.drawImage(canvas,0,canvas.height-h,w,h,0,0,320,190);
   return c.toDataURL('image/jpeg',.91)
  } finally{
   renderer.setViewport(old);
   draw()
  }
 }
 function draw(){
  if(!groups)return;
  const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
  if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio())){
   renderer.setSize(w,h,false);zoomAnchor=0
  }
  fit(w,h);
  renderer.render(scene,zoomCam);
  leader.hidden=diagram(w,h)||sel==='solder'||focus||!groups[sel]?.visible||zoom>1.3||w<310;
  if(!leader.hidden){
   const o=groups[sel];
   let anchor;
   if(sel==='motor'||sel==='prop'){
    const rots=groups.prop.children.filter(t=>t.isGroup);
    const positions=rots.map(a=>o.localToWorld(a.position.clone().add(new T.Vector3(0,sel==='motor'?-baseSpan*.055:0,0))).project(zoomCam));
    anchor=positions.reduce((best,p)=>p.x*.95+p.y>best.x*.95+best.y?p:best);
   } else anchor=bounds.setFromObject(o,true).getCenter(v).project(zoomCam);
   const x=(anchor.x+1)*w/2,y=(1-anchor.y)*h/2;
   tag.textContent=partsName[sel]+(['motor','prop'].includes(sel)?' ×4':'');
   const left=x<w*.39;
   const tx=left?12:w-tag.offsetWidth-12;
   const ty=Math.max(2,Math.min(h-tag.offsetHeight-1,y-(sel==='bat'&&id!=='solovey'?-42:70)));
   tag.style.transform='translate('+tx+'px,'+ty+'px)';
   const x2=left?tx+tag.offsetWidth*.75:tx+tag.offsetWidth*.25,y2=ty+tag.offsetHeight/2;
   line.setAttribute('d','M'+x+' '+y+' L'+(x+(x2-x)*.6)+' '+y2+' H'+x2);
   $('#pin').setAttribute('cx',x);$('#pin').setAttribute('cy',y);
  }
 }
 function advance(){
  zoomAnchor=0;spread+=(goal-spread)*.235;
  if(Math.abs(spread-goal)<.01)spread=goal;
  draw();req=spread===goal?0:requestAnimationFrame(advance);
 }
 function control(mode){
  if(mode==='split'||mode==='isolate'||mode==='focusFC')stopSpin(false);
  if(mode==='focusFC'||mode==='isolate'){
   const k=mode==='focusFC'?'fc':sel;
   if(!groups||!keys.includes(k)||current.p[index(k)]<0)return false;
   cancelAnimationFrame(req);focus=true;spread=goal=req=0;sel=k;
   rotateDefault();show(current,sel);return true
  }
  if(mode==='rear'){pitch=.39;yaw=(reverseFace()?Math.PI:0)-.39;zoom=1;zoomAnchor=0}
  if(mode==='top'){pitch=Math.PI/2;yaw=reverseFace()?0:Math.PI;zoom=1;zoomAnchor=0}
  if(mode==='home')rotateDefault();
  if(mode==='in'||mode==='out')zoom=Math.max(.56,Math.min(3.2,zoom*(mode==='in'?1.18:1/1.18)));
  if(mode==='split'||mode==='whole'){
   if(focus){focus=false;rotateDefault();show(current,sel)}
   goal=mode==='split'?1:0;zoom=1;zoomAnchor=0;
   if(goal&&sel==='solder')rotateDefault();
   else if(goal&&pitch>.54)pitch=.39;
   if(matchMedia('(prefers-reduced-motion: reduce)').matches)spread=goal;
   cancelAnimationFrame(req);advance();
  } else draw();
 }
 function trace(groupId,wireId='',previewColor='',previewTarget='',route=''){
  const next=groupId?{groupId,wireId,previewColor,previewTarget,route}:null;
  if(JSON.stringify(traced)===JSON.stringify(next))return;
  traced=next;draw()
 }
 function stopSpin(refresh=true){
  if(!spinning)return;
  const {disk,rotors,raf}=spinning;spinning=null;
  cancelAnimationFrame(raf);
  for(const {node,home} of rotors)node.rotation.y=home;
  release(disk);if(refresh)draw()
 }
 function testSpin(ms=3000){
  stopSpin(false);
  if(!Number.isFinite(ms)||ms<=0||!groups||focus||goal||current.p[index('prop')]<0||current.p[index('motor')]<0){
   draw();return false
  }
  // Only spin the four independent rotor pivots. A separate translucent
  // trace indicates swept discs; it does not participate in picking or fit.
  const rotors=groups.prop.children.filter(o=>o.isGroup).map(node=>({
   node,home:node.rotation.y,hand:Math.sign(node.position.x*node.position.z)||1
  }));
  if(rotors.length!==4){draw();return false}
  const disk=new T.Group(),r=rig.propD*.0005;
  for(const {node} of rotors){
   const base=node.children[0]?.material?.color||0x8be4dd;
   for(const [a,b,color,opacity] of [[.145,.99,base,.125],[.958,1,0x24dbba,.49],[.68,.707,base,.39]]){
    const ring=new T.Mesh(new T.RingGeometry(a*r,b*r,64),new T.MeshBasicMaterial({color,opacity,transparent:true,side:T.DoubleSide,depthWrite:false}));
    ring.position.copy(node.position);ring.rotation.x=-Math.PI*.5;disk.add(ring)
   }
  }
  root.add(disk);disk.visible=groups.prop.visible;
  const duration=Math.min(ms,30000),start=performance.now(),cycles=Math.max(1,Math.round(duration*.001*2.83));
  const state=spinning={disk,rotors,raf:0};
  function tick(now){
   if(spinning!==state)return;
   const t=Math.max(0,(now-start)/duration);
   if(t>=1){stopSpin();return}
   disk.position.copy(groups.prop.position);
   if(!reduced.matches){
    const ease=.15,run=t<ease?.5*t*t/ease:t>1-ease?1-ease-.5*(1-t)*(1-t)/ease:t-ease*.5;
    for(const {node,home,hand} of rotors)node.rotation.y=home+hand*Math.PI*2*cycles*run/(1-ease)
   }
   if(equipment?.animated())equipment.tick(now);
   renderer.render(scene,zoomCam);state.raf=requestAnimationFrame(tick)
  }
  tick(start);return true
 }
 function hit(e){
  const r=canvas.getBoundingClientRect();
  ray.setFromCamera({x:(e.clientX-r.left)*2/r.width-1,y:1-(e.clientY-r.top)*2/r.height},zoomCam);
  const touched=ray.intersectObjects(visibleObjects(),true);
  const h=touched.find(a=>a.object.userData.slot==='solder'||a.object.userData.ids||!(a.object.material?.opacity<.3))||touched[0];
  if(!h)return;
  const data=h.object.userData.ids?.[h.instanceId]||h.object.userData;
  return data.slot==='solder'?['solder',data.groupId,data.wireId]:data.slot?[data.slot]:null
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,yaw,pitch};
 };
 canvas.onpointermove=e=>{
  if(!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.abs(dx)+Math.abs(dy)<4&&!drag.moved)return;
  drag.moved=true;yaw=drag.yaw+dx*.012;pitch=Math.max(-1.57,Math.min(1.57,drag.pitch+dy*.013));draw();
 };
 canvas.onpointerup=e=>{if(drag&&!drag.moved){const k=hit(e);if(k)choose(...k)}drag=null};
 canvas.onlostpointercapture=()=>drag=null;
 canvas.ondblclick=()=>control('home');
 canvas.onwheel=e=>{e.preventDefault();const dy=e.deltaY*(e.deltaMode===1?17:e.deltaMode===2?120:1);zoom=T.MathUtils.clamp(zoom*Math.exp(-T.MathUtils.clamp(dy,-120,120)*.00265),.56,3.2);draw()};
 canvas.onkeydown=e=>{
  if(e.key==='Home')control('home');
  else if(e.key==='ArrowRight')yaw+=.18;
  else if(e.key==='ArrowLeft')yaw-=.18;
  else if(e.key==='ArrowUp')pitch+=.15;
  else if(e.key==='ArrowDown')pitch-=.15;
  else return;
  e.preventDefault();draw();
 };
 new ResizeObserver(draw).observe(host);
 return {show,control,thumb,trace,testSpin};
}
