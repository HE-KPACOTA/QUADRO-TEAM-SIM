import { desk } from './dom.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {getParts} from './parts/parts.js';
import {makeEquipment} from './accessory-view.js';
import {fcMesh} from './fc-mesh.js';
import {auxMesh} from './aux-mesh.js';
import {rigFor,frameMesh,propMesh,motorMesh,batteryMesh,cameraMesh} from './catalog-mesh.js';
import {models,parts,keys as slots} from './data.js';
import {icon} from './icons.js';

// The preview is local and never needs a remote parser or a URL.
const LIMIT=4000;
const format=v=>v.toLocaleString('ru-RU',{maximumFractionDigits:2});
const numeric=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
const fails=t=>{throw Error(t)};
const limitText='Для мастерской уменьшите сетку до 4 000 треугольников.';
const keys=['x','y','z','rx','ry','rz'];
function checkFaces(a){
  if(!a.length||a.length%9||a.length>LIMIT*9||!a.every(x=>numeric(x,-10000,10000)))return false;
  const u=new T.Vector3(),v=new T.Vector3(),w=new T.Vector3();
  for(let i=0;i<a.length;i+=9){
    u.fromArray(a,i);v.fromArray(a,i+3);w.fromArray(a,i+6);
    if(v.sub(u).cross(w.sub(u)).lengthSq()>1e-14)return true;
  }
  return false;
}
function decode(s){
  if(typeof s!=='string'||!s.length||s.length%48||s.length>LIMIT*48)fails('Некорректная геометрия');
  const bytes=atob(s);
  if(bytes.length!==s.length*.75)fails('Ожидался массив треугольников');
  const a=new Float32Array(Uint8Array.from(bytes,c=>c.charCodeAt(0)).buffer);
  if(!checkFaces(a))fails('Пустая сетка');
  return a;
}
function parseSTL(buffer){
  const dv=new DataView(buffer);
  const n=buffer.byteLength>=84?dv.getUint32(80,true):0;
  let a;
  if(n&&84+50*n===buffer.byteLength){
    if(n>LIMIT)fails(limitText);
    a=new Float32Array(n*9);
    for(let i=0;i<n;i++)for(let j=0;j<9;j++)a[9*i+j]=dv.getFloat32(96+50*i+4*j,true);
  }else{
    const txt=new TextDecoder('utf-8').decode(buffer);
    const bad='Выберите целый STL в двоичном или текстовом формате.';
    if(!/^\s*solid\b/i.test(txt)||!/\bendsolid\b/i.test(txt)||txt.includes('\0'))fails(bad);
    let list=[],inside=false,count=0;
    for(const row of txt.split(/\r\n?|\n/)){
      const [tag,...val]=row.trim().toLowerCase().split(/\s+/);
      if(tag==='facet'){
        if(inside)fails(bad);
        inside=true;count=0;
      }else if(tag==='endfacet'){
        if(!inside||count!==3)fails(bad);
        inside=false;
      }else if(tag==='vertex'){
        if(!inside||++count>3||val.length!==3||!val.every(x=>/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/.test(x)))fails(bad);
        if(list.length>=LIMIT*9)fails(limitText);
        list.push(...val.map(Number));
      }
    }
    if(inside)fails(bad);
    a=new Float32Array(list);
  }
  if(!checkFaces(a))fails('Проверьте размер и координаты треугольников.');
  // A conventional STL is Z-up. The game is Y-up.
  for(let i=0;i<a.length;i+=3){const y=a[i+1]; a[i+1]=a[i+2];a[i+2]=-y}
  let s='';for(const byte of new Uint8Array(a.buffer))s+=String.fromCharCode(byte);
  return btoa(s);
}
export function validPrint(o){
  if(!o||typeof o!=='object'||Array.isArray(o)||typeof o.name!=='string'||!o.name.trim()||o.name.length>42||
     typeof o.color!=='string'||!/^#[\da-f]{6}$/i.test(o.color)||!numeric(o.mass,.01,500)||
     !numeric(o.scale,.01,10)||!keys.every(k=>numeric(o[k],-360,360)))return false;
  if(o.mirror!==undefined&&typeof o.mirror!=='boolean')return false;
  if(o.sample!==undefined&&![0,1,2].includes(o.sample))return false;
  try{
    if(o.vertices===null)return true;
    const a=decode(o.vertices),size=new T.Box3().setFromArray(a).getSize(new T.Vector3());
    return Math.max(...size.toArray())*o.scale<=500;
  }catch{return false}
}

// Procedural sample only, not a production or manufacturing file.
function sample(id=0){
  const pieces=[];
  function shape(pts,thickness,holes,orient,x,y,z){
    const s=new T.Shape(pts.map(([a,b])=>new T.Vector2(a,b)));
    for(const [a,b,r] of holes){
      const cut=new T.Path();cut.absarc(a,b,r,0,Math.PI*2,false);s.holes.push(cut);
    }
    const g=new T.ExtrudeGeometry(s,{depth:thickness,steps:1,bevelSegments:2,bevelSize:.28,bevelThickness:.3,curveSegments:7});
    g.translate(0,0,-thickness*.5);
    if(orient==='base')g.rotateX(-Math.PI/2);
    if(orient==='side')g.rotateY(Math.PI/2);
    g.translate(x,y,z);
    g.deleteAttribute('uv');pieces.push(g);
  }
  if(id===1){
    shape([[-16,-5],[-11,-10],[11,-10],[16,-5],[16,5],[11,8],[-11,8],[-16,5]],2.8,
          [[-11,1,1.8],[11,1,1.8],[0,-3,3]],'base',0,1.4,0);
    for(const z of [-5,5]){
      const head=[[ -8,2 ],[8,2]];
      for(let j=0;j<=18;j++)head.push([7.5*Math.cos(j*Math.PI/18),12+7.5*Math.sin(j*Math.PI/18)]);
      shape(head,4,[[0,12,4],[-3,5,1.25],[3,5,1.25]],'front',0,0,z);
    }
    for(const sign of [-1,1])shape([[-5,2],[5,2],[6,9],[3,11],[-3,11],[-6,9]],2.4,[[0,6,2.4]],'side',sign*6,0,0);
  }else if(id===2){
    shape([[-14,-8],[-10,-13],[10,-13],[14,-8],[14,9],[10,12],[-10,12],[-14,9]],2.4,
          [[-9,8,1.8],[9,8,1.8],[-9,-8,1.8],[9,-8,1.8],[0,0,7]],'base',0,1.2,0);
    for(const sign of [-1,1]){
      shape([[-11,1],[11,1],[10,9],[7,13],[-7,13],[-10,9]],2.3,[[-4,7,2.7],[4,7,2.7]],'side',sign*12.6,0,0);
      shape([[-9,-4],[9,-4],[11,-2],[11,3],[-11,3],[-11,-2]],2.2,[[0,0,1.6]],'base',0,12,sign*4);
    }
  }else{
  shape([[-18,-9],[-14,-13],[14,-13],[18,-9],[18,8],[14,12],[-14,12],[-18,8]],3,
    [[-13,-8,1.9],[13,-8,1.9],[-13,7,1.9],[13,7,1.9],[0,0,6]],'base',0,1.5,0);
  for(const x of [-10.2,0,10.2]){
    const outline=[[-10,2],[9,2],[8,6]];
    for(let i=0;i<=16;i++){const a=i*Math.PI/16;outline.push([-1+7.5*Math.cos(a),13+7.5*Math.sin(a)])}
    outline.push([-9,7]);
    shape(outline,3.8,[[-1,13,3],[3.6,6.8,1.35],[-5.5,6.8,1.35]],'side',x,0,0);
  }
  }
  const combined=mergeGeometries(pieces);
  for(const g of pieces)g.dispose();
  return combined;
}
function geom(o){
  const g=o.vertices===null?sample(o.sample):new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(decode(o.vertices),3));
  if(!g.attributes.normal)g.computeVertexNormals();
  g.center();
  return g;
}
function apply(mesh,o){
  mesh.material.color.set(o.color);
  mesh.rotation.set(o.rx*Math.PI/180,o.ry*Math.PI/180,o.rz*Math.PI/180,'YXZ');
  mesh.scale.setScalar(o.scale*.001);if(o.mirror)mesh.scale.x*=-1;
  mesh.position.set(0,0,0);
  // Measure in the frame coordinates. The preview parent also rotates and
  // scales to fit the canvas, and must never affect mounting height.
  mesh.updateMatrix();
  const bb=new T.Box3(),point=new T.Vector3(),attr=mesh.geometry.attributes.position;
  for(let i=0;i<attr.count;i++)bb.expandByPoint(point.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrix));
  mesh.position.set(o.x/1000,o.y/1000-bb.min.y,o.z/1000);
  mesh.updateMatrix();
  return bb.getSize(new T.Vector3()).multiplyScalar(1000);
}
export function printMesh(o){
  const group=new T.Group();
  const mesh=new T.Mesh(geom(o),new T.MeshStandardMaterial({roughness:.52,metalness:.07,side:T.DoubleSide}));
  mesh.userData.slot=group.userData.slot='trim';
  group.name=mesh.name='TPU • '+o.name;
  apply(mesh,o); group.add(mesh);
  return group;
}
const css=`
#qprint{font-size:14px}
#qprint .qpbody{display:grid;grid-template-columns:1.04fr 1fr;gap:22px}
#qprint .qpanel{position:relative;background:radial-gradient(ellipse,#fff,#edf1f7);border:1px solid var(--line);border-radius:11px;overflow:hidden;isolation:isolate}
#qprint .qpanel:before{content:"";position:absolute;inset:0;background-image:linear-gradient(90deg,#304b7110 1px,transparent 1px),linear-gradient(#304b7110 1px,transparent 1px);background-size:18px 18px;pointer-events:none;mask-image:linear-gradient(transparent,black 30%,black 75%,transparent);z-index:-1}
#qprint .switch{margin:11px 12px 0}
#qprint canvas{width:100%;height:clamp(170px,28vh,245px);display:block;touch-action:none;cursor:grab}
#qprint canvas:active{cursor:grabbing}
#qprint .qsize{text-align:center;padding:0 6px 12px;line-height:1.45}
#qprint .qsize b{font-size:17px}
#qprint .qline,#qprint .qgrid{display:grid;gap:9px;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end}
#qprint .qline{grid-template-columns:1fr 1fr;margin:10px 0}
#qprint .qline button{padding:7px;min-height:36px;font-size:13px}
#qprint #qfilebtn{border-color:var(--red);color:var(--red)}
#qprint .qbodylabel,#qprint label{font-size:13px;letter-spacing:-.02em;color:#303947;display:block;margin:0 0 9px}
#qprint input{min-width:0;height:37px;font-size:14px;padding:7px;margin:5px 0 0}
#qprint input[type=color]{padding:4px;cursor:pointer}
#qprint [hidden]{display:none}
#qprint .qpheading{display:block;color:#20242f;font-weight:780;font-size:14px;margin:9px 0 7px}
#qprint .qpnote{font-size:12px;line-height:1.45;color:#58657b}
#qprint .qpfoot{border-top:1px solid var(--line);padding-top:12px;margin-top:14px;display:flex;align-items:center;gap:10px}
#qprint .qpfoot span{font-size:12px;color:#516078;flex:1}
#qprint .qpfoot button{font-size:15px;min-height:41px;padding:9px 18px}
#qprint #qperr{margin:8px 0;line-height:1.3;font-size:13px;color:#bb1029}
#qprint .qpanel.qover{outline:2px solid var(--red);outline-offset:-2px}
#qprint .qpanel canvas{height:clamp(170px,29vh,291px)}
#qprint .qpbody{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr)}
#qprint .qpbody>*{min-width:0}
#qprint .qpline{display:flex;align-items:center;justify-content:center;gap:6px;margin:0 0 9px}
#qprint .qpline button{font-size:12px;min-height:29px;padding:4px 8px;gap:4px}
#qprint .qpline button[aria-pressed=true]{color:var(--red);border-color:var(--red);background:#fff5f6}
#qprint .qpline.opts button{flex:1;padding-inline:5px}
#qprint .qsize small{font-size:12px}
#qprint #qpsample{min-width:0;padding:7px 4px;min-height:36px;font-size:13px;font-weight:650;margin:0}
#qprint .qline{grid-template-columns:auto minmax(0,1fr)}
#qprint .qline button{padding-inline:10px}
#qprint .qpfoot button.primary:disabled{background:#e2e8ef;color:#788296}
#qprint .qpfoot span{line-height:1.45}
#qprint .qptest{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:7px 0}
#qprint .qptest .qpheading{margin:0}
#qprint .qptest button{font-size:12px;min-height:24px;padding:0 5px;border:none;color:#b60e22}
#qprint .qpnote{font-weight:525}
#qprint .qpline.qpviews{flex-wrap:wrap}
#qprint .qpline.qpviews button{font-weight:680;min-width:29px;padding-inline:6px}
#qprint .qpline.qpviews button:disabled{opacity:.57}
#qprint .qpbody .qphide{visibility:hidden}
#qprint .qpfoot button{font-weight:760}
#qprint .qpfoot .primary{font-style:italic}
@media(min-width:671px) and (max-height:785px){dialog:has(#qprint){padding-block:15px}dialog:has(#qprint) .dh{margin-bottom:10px;padding-bottom:8px}#qprint .qpanel canvas{height:clamp(170px,26vh,201px)}#qprint .qpheading,#qprint .qptest{margin:5px 0}#qprint input{height:32px}#qprint label{margin-bottom:6px}#qprint .qpline{margin-bottom:6px}#qprint .qpfoot{margin-top:9px;padding-top:9px}}
@media(max-width:670px){#qprint .qpbody{grid-template-columns:1fr;gap:12px}#qprint .qpfoot{flex-wrap:wrap}#qprint .qpfoot span{flex-basis:100%}#qprint .qpanel canvas{height:185px}}
`;
const sampleNames=['Крепление камеры','Держатель антенны','Защитный кожух'];
function sampleFor(id,kind=0){
  const [scale,y,z]=({'type-r':[1,19,10],void:[.8,19,9],moth26:[.38,18.5,4],pyro:[.63,23,6],vader:[1.2,27,6],solovey:[.6,34,-17]})[id]||[1,19,0];
  return {name:'TPU · '+sampleNames[kind],mass:+([6.8,4.2,5.1][kind]*scale**3).toFixed(2),color:['#ff6d17','#00afa1','#7860ed'][kind],
   sample:kind,vertices:null,scale,x:0,y,z:kind===1?+((id==='solovey'?0:z)+scale*13).toFixed(2):z,rx:0,ry:0,rz:0,mirror:false};
}
function preview(canvas,b){
  let r;
  try{r=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true})}catch{
    canvas.hidden=true;return null;
  }
  r.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  const scene=new T.Scene(),group=new T.Group(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,18);
  cam.position.z=8;
  const sun=new T.DirectionalLight(0xffefdf,2.1),rim=new T.DirectionalLight(0xd2ecff,2.3);
  sun.position.set(-2,4,4);rim.position.set(4,3,-4);
  scene.add(group,sun,rim,new T.HemisphereLight(0xfafcff,0xd1d4de,1.6));
  const context=new T.Group();
  context.visible=false;group.add(context);
  const visible=[];
  let model,yaw=Math.PI-.75,pitch=.52,start,zoom=1;
  // Build the display rig once. Keep the current STL separate to avoid a ghost
  // duplicate of it while editing, but show every other installed user part.
  function fill(){
    if(context.children.length)return;
    const groups=getParts(b.id),m=models[b.id],pick={};
    for(const [j,key] of slots.entries()){
      const variant=b.p?.[j]??0,option=parts(b,key)[variant];
      if(option?.real)pick[key]=option.real;
      else if(variant>0&&option)pick[key]={...option,kind:key,brand:'QUADRO',variant,system:option.hd?'HDZero':'Analog',kv:key==='motor'?parseInt(option.name):undefined};
    }
    const rig=rigFor(b.id,groups,pick,m.cap),eq=makeEquipment(b.id,groups,rig);
    if(pick.frame)groups.frame=frameMesh(pick.frame,rig);
    if(pick.motor||pick.frame)groups.motor=motorMesh(pick.motor||{color:m.color,kv:m.kv},rig);
    if(pick.prop||pick.motor||pick.frame)groups.prop=propMesh(pick.prop||{color:m.color,blades:3},rig);
    if(pick.bat)groups.bat=batteryMesh(pick.bat,rig,m.cells);
    if(pick.cam)groups.cam=cameraMesh(pick.cam,rig);
    if(pick.fc)groups.fc=fcMesh(pick.fc,groups.fc);
    for(const k of ['esc','vtx','rx'])if(pick[k])groups[k]=auxMesh(k,pick[k],groups[k],b.id);
    const a=T.MathUtils.degToRad(b.layout?.tilt||0),{cy,cz}=rig.cam;
    groups.cam.rotation.x=a;
    groups.cam.position.set(0,.001*(cy*(1-Math.cos(a))+cz*Math.sin(a)),.001*(cz*(1-Math.cos(a))-cy*Math.sin(a)));
    groups.bat.position.z=.001*(b.layout?.batteryZ||0);
    groups.fc.rotation.y=T.MathUtils.degToRad(b.layout?.fcYaw||0);
    groups.fc.position.y=.001*((b.stackGap??3)-3);
    for(const [j,key] of slots.entries()){
      groups[key].visible=b.p?.[j]!==-1;
      if(groups[key].visible)context.add(groups[key]);
    }
    eq.update({...b,led:{...b.led,night:false}},0);
    eq.positionPack(groups.bat);
    for(const o of b.otherPrints||[])if(validPrint(o))context.add(printMesh(o));
    visible.push(...context.children,...eq.active());
    context.add(eq.root);
  }
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h||!model)return;
    if(canvas.width!==Math.floor(w*r.getPixelRatio())||canvas.height!==Math.floor(h*r.getPixelRatio()))r.setSize(w,h,false);
    cam.top=h/w;cam.bottom=-h/w;cam.updateProjectionMatrix();
    group.position.set(0,0,0);group.scale.setScalar(1);group.rotation.set(pitch,yaw,0);
    group.updateMatrixWorld(true);
    const box=new T.Box3().setFromObject(model,true),detail=box.getCenter(new T.Vector3());
    if(context.visible)for(const obj of visible)box.expandByObject(obj,true);
    const size=box.getSize(new T.Vector3());
    const k=Math.min(1.7*zoom/Math.max(.00001,size.x),1.72*zoom*h/w/Math.max(.00001,size.y),8/Math.max(.00001,size.z));
    const look=box.getCenter(new T.Vector3()).lerp(detail,Math.min(1,(zoom-1)/1.3));
    group.scale.setScalar(k);group.position.copy(look).multiplyScalar(-k);r.render(scene,cam);
  }
  function show(o){
    if(!model){model=printMesh(o);group.add(model)}
    else apply(model.children[0],o);
    draw();
  }
  function clear(){
    if(!model)return;
    group.remove(model);model.children[0].geometry.dispose();model.children[0].material.dispose();model=null;
  }
  function view(key){
    if(key==='top'){yaw=0;pitch=Math.PI/2}
    if(key==='side'){yaw=Math.PI/2;pitch=0}
    if(key==='home'){yaw=Math.PI-.75;pitch=.52;zoom=1}
    if(key==='in'||key==='out')zoom=Math.max(1,Math.min(3.4,zoom*(key==='in'?1.3:1/1.3)));
    draw();
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);start=[e.clientX,e.clientY,yaw,pitch]};
  canvas.onpointermove=e=>{if(start){yaw=start[2]+(e.clientX-start[0])*.017;pitch=start[3]+(e.clientY-start[1])*.017;draw()}};
  canvas.onlostpointercapture=canvas.onpointerup=()=>start=null;
  canvas.ondblclick=()=>view('home');
  canvas.onwheel=e=>{e.preventDefault();view(e.deltaY<0?'in':'out')};
  const ro=new ResizeObserver(draw);ro.observe(canvas);
  return {show,clear,view,frame(on){if(on)fill();if(context.visible!==on)zoom=1;context.visible=on;draw()},dispose(){
    ro.disconnect();clear();context.traverse(x=>{x.geometry?.dispose();x.material?.map?.dispose();x.material?.dispose()});r.dispose();r.forceContextLoss();
  }};
}
export function printDialog(dialog,b,install){
  const triple=rot=>keys.slice(rot?3:0,rot?6:3).map(k=>'<label>'+k.at(-1).toUpperCase()+'<input type="number" step="any" name="'+k+'" min="-360" max="360" required></label>').join('');
  const count=b.otherPrints?.length||0;
  dialog(b.buildPrint?'Изменить обвес · STL':'Свой обвес · STL',`<style>`+css+`</style><form id="qprint">
    <div class="qpbody">
      <div>
        <div class="qpanel">
          <div class="switch"><button type="button" id="qpsolo" aria-pressed="true">Деталь</button><button type="button" id="qpframe" aria-pressed="false">Примерка</button></div>
          <canvas aria-label="Предпросмотр. Вращайте мышью или пальцем"></canvas>
          <div class="qpline qpviews"><button type="button" data-qview="top">Сверху</button><button type="button" data-qview="side">Сбоку</button>
            <button type="button" data-qview="out" title="Отдалить" aria-label="Отдалить">`+icon('minus',15)+`</button><button type="button" data-qview="in" title="Приблизить" aria-label="Приблизить">`+icon('plus',15)+`</button>
            <button type="button" data-qview="home" title="Начальный ракурс" aria-label="Начальный ракурс">`+icon('home',15)+`</button>
          </div>
          <div class="qsize"><small>Ширина × высота × глубина</small><b id="qpdims"></b><small id="qpcount"></small></div>
        </div>
        <div class="qline"><button type="button" id="qfilebtn">+ Загрузить STL</button>
         <select aria-label="Готовые образцы" id="qpsample"><option value="" disabled selected>Образцы TPU</option>`+
          sampleNames.map((name,j)=>'<option value="'+j+'">'+name+'</option>').join('')+`</select>
        </div>
        <input hidden type="file" id="qprintfile" accept=".stl,model/stl">
        <p class="qpnote">Перетащите STL в область просмотра. Файл останется на устройстве. До 1 МБ и 4 000 треугольников, ось Z вверх, размеры в мм.</p>
      </div>
      <div>
        <label>Название детали<input name="label" required maxlength="42" autocomplete="off"></label>
        <div class="qgrid">
          <label>Масса, г<input type="number" name="mass" min="0.01" max="500" step="any" required></label>
          <label>Масштаб, %<input type="number" name="scale" min="1" max="1000" step="any" required></label>
          <label>Цвет<input type="color" name="color"></label>
        </div>
        <p class="qpnote">Укажите массу по слайсеру с учётом заполнения. У образцов масса оценочная.</p>
        <div class="qptest"><b class="qpheading">Установка на раму</b><button type="button" id="qpreset">Сбросить</button></div>
        <div class="qpline opts"><button type="button" data-qloc="-1">Слева</button><button type="button" data-qloc="0">Сверху</button><button type="button" data-qloc="1">Справа</button></div>
        <b class="qpheading">Смещение от центра, мм</b>
        <div class="qgrid">`+triple(false)+`</div>
        <div class="qptest"><b class="qpheading">Поворот, °</b><button type="button" id="qpyaw">+90° по Y</button></div>
        <div class="qgrid">`+triple(true)+`</div>
        <div class="qpline opts"><button id="qpmirror" type="button" aria-pressed="false">Отразить по X</button><button type="button" id="qpcolor">Цвет обвесов</button></div>
        <p class="qpnote">В игре Y направлена вверх, нос вдоль −Z. Отсчёт высоты ведётся от низа детали.</p>
      </div>
    </div>
    <div id="qperr" role="alert" hidden></div>
    <div class="qpfoot"><span>Визуальная примерка. Зазоры и крепления проверьте отдельно.</span><button type="button" data-act="close">Отмена</button><button class="primary" type="submit">`+(b.buildPrint?'Применить':'На раму')+`</button></div>
  </form>`,true);
  const f=desk.querySelector('#qprint'), el=f.elements,q=s=>f.querySelector(s),file=q('#qprintfile'),canvas=q('canvas');
  const modal=f.closest('dialog'),err=q('#qperr'),main=q('[type=submit]');
  const render=preview(canvas,b);
  let part,mesh,massScale=null,pending=false,closed=false;
  const message=s=>{err.hidden=!s;err.textContent=s};
  const dispose=()=>{if(closed)return;closed=true;obs.disconnect();modal.removeEventListener('close',dispose);render?.dispose();mesh?.geometry.dispose();mesh?.material.dispose()};
  const obs=new MutationObserver(()=>{if(!f.isConnected)dispose()});obs.observe(modal,{childList:true});
  modal.addEventListener('close',dispose,{once:true});
  function mode(on){
    q('#qpsolo').setAttribute('aria-pressed',String(!on));q('#qpframe').setAttribute('aria-pressed',String(on));
    render?.frame(on);
  }
  function reset(o){
    part={name:o.name,mass:o.mass,color:o.color,scale:o.scale,vertices:o.vertices,mirror:!!o.mirror,sample:o.sample??0};
    for(const k of keys)part[k]=o[k];
    render?.clear();mesh?.geometry.dispose();mesh?.material.dispose();
    mesh=printMesh(o).children[0];
    el.label.value=o.name;el.mass.value=o.mass||'';el.scale.value=+(o.scale*100).toFixed(3);
    for(const k of [...keys,'color'])el[k].value=o[k];
    massScale=el.scale.valueAsNumber;
    mode(false);update();
  }
  function update(){
    const values={name:el.label.value.trim(),mass:el.mass.valueAsNumber,scale:el.scale.valueAsNumber/100,color:el.color.value};
    for(const k of keys)values[k]=el[k].valueAsNumber;
    q('#qpmirror').setAttribute('aria-pressed',String(part.mirror));
    if(numeric(values.scale,.01,10)&&keys.every(k=>numeric(values[k],-360,360))){
      const changeMass=massScale!==el.scale.valueAsNumber;
      Object.assign(part,values);
      const size=apply(mesh,part).toArray();
      q('#qpdims').textContent=size.map(format).join(' × ')+' мм';
      q('#qpcount').textContent=(part.vertices===null?'Образец · ':'STL · ')+format(mesh.geometry.attributes.position.count/3)+' треуг.'+(count?' · На раме ещё '+count:'');
      render?.show(part);
      const note=!render?'Просмотр 3D требует WebGL. ':'';
      const large=Math.max(...size)>500;
      message(note+(large?'Габарит детали превышает 500 мм. Уменьшите масштаб.':changeMass?'После изменения масштаба обновите массу из слайсера.':''));
      main.disabled=pending||large||changeMass;
      return;
    }
    main.disabled=true;message('Проверьте масштаб и поворот. Допустимое смещение от −360 до 360 мм.');
  }
  q('#qpsolo').onclick=()=>mode(false);q('#qpframe').onclick=()=>mode(true);
  q('#qfilebtn').onclick=()=>file.click();
  q('#qpsample').onchange=e=>{const type=+e.target.value;e.target.value='';reset(sampleFor(b.id,type))};
  q('#qpmirror').onclick=()=>{
    if(!['x','ry','rz'].every(k=>Number.isFinite(el[k].valueAsNumber)))return;
    part.mirror=!part.mirror;for(const k of ['x','ry','rz'])el[k].value=-el[k].valueAsNumber;
    mode(true);update();
  };
  q('#qpyaw').onclick=()=>{const a=(el.ry.valueAsNumber||0)+90;el.ry.value=a>180?a-360:a;mode(true);update()};
  q('#qpcolor').onclick=()=>{el.color.value=b.trim?.color||'#ff7917';update()};
  q('#qpreset').onclick=()=>{const t=sampleFor(b.id,part.sample);for(const k of keys)el[k].value=t[k];part.mirror=false;mode(true);update()};
  f.querySelectorAll('[data-qview]').forEach(x=>{x.disabled=!render;x.onclick=()=>render?.view(x.dataset.qview)});
  f.querySelectorAll('[data-qloc]').forEach(x=>x.onclick=()=>{
    const s=+x.dataset.qloc,t=sampleFor(b.id,part.sample);
    el.x.value=s*Math.round(t.scale*16);
    el.y.value=t.y;el.z.value=t.z;
    mode(true);update();
  });
  f.oninput=e=>{
    if(e.target===file||e.target===q('#qpsample'))return;
    if(e.target===el.mass)massScale=el.scale.valueAsNumber;
    if(keys.includes(e.target.name))mode(true);
    update();
  };
  async function load(chosen){
    if(!chosen||pending)return;
    file.value='';
    try{
      pending=true;main.disabled=true;q('#qfilebtn').disabled=q('#qpsample').disabled=true;
      if(chosen.size>1000000||!chosen.size)fails('Выберите непустой STL до 1 МБ.');
      const vertices=parseSTL(await chosen.arrayBuffer());
      if(closed)return;
      pending=false;
      reset({...sampleFor(b.id),vertices,name:chosen.name.replace(/\.stl$/i,'').trim().slice(0,42)||'Обвес',mass:0,scale:1});
      el.mass.focus();
    }catch(error){if(!closed){pending=false;update();message(error.message||'Не удалось прочитать файл. Текущая деталь сохранена.')}}
    finally{pending=false;q('#qfilebtn').disabled=q('#qpsample').disabled=false}
  }
  file.onchange=()=>load(file.files[0]);
  const zone=q('.qpanel');
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('qover')};
  zone.ondragleave=e=>{if(!zone.contains(e.relatedTarget))zone.classList.remove('qover')};
  zone.ondrop=e=>{e.preventDefault();zone.classList.remove('qover');load(e.dataTransfer?.files[0])};
  f.onsubmit=e=>{
    e.preventDefault();update();
    if(main.disabled)return;
    if(!validPrint(part)){message('Проверьте название, массу и размеры детали.');return}
    const result={...part};dispose();install(result);
  };
  reset(validPrint(b.buildPrint)?b.buildPrint:sampleFor(b.id,count%3));
  if(b.buildPrint||count)mode(true);
}
