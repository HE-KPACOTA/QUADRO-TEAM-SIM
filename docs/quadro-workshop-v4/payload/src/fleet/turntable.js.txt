import * as T from 'three';
import { DroneModel } from '../drone/DroneModel.js';

// A single on-demand WebGL context, independent of the simulator. No game
// input listeners, sounds, physics steps or perpetual render loop here.
export function turntable(canvas) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1,1,1,-1,.1,20);
  const pivot = new T.Group();
  scene.add(pivot,new T.HemisphereLight(0xfffcf8,0xb6c4df,1.52));
  function light(color,power,x,y,z) {
    const lamp = new T.DirectionalLight(color,power);
    lamp.position.set(x,y,z);
    scene.add(lamp);
  }
  light(0xfff8eb,2.4,-3,6,-5);
  light(0xe4eeff,1.16,4,1,-3);
  light(0xf5faff,2.0,1,2,4);
  const shade = new T.Mesh(new T.PlaneGeometry(2.2,1.25),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 p;void main(){gl_FragColor=vec4(.04,.08,.14,.23*pow(max(0.,1.-dot(p,p)),3.));}',
  }));
  shade.position.set(0,-.44,-2);
  scene.add(shade);
  let current, currentBuild, yaw, elevation, drag, disposed=false;
  camera.position.z=5;

  function draw() {
    if (disposed || !current || canvas.hidden) return;
    const w=canvas.clientWidth, h=canvas.clientHeight;
    if (!w || !h) return;
    const scale=renderer.getPixelRatio();
    if (canvas.width!==Math.floor(w*scale) || canvas.height!==Math.floor(h*scale)) renderer.setSize(w,h,false);
    const half=Math.max(1.09*h/w,.68);
    camera.top=half;camera.bottom=-half;camera.right=half*w/h;camera.left=-camera.right;
    camera.updateProjectionMatrix();
    pivot.rotation.set(elevation,yaw,0,'XYZ');
    // Keep silhouettes inside the frame even when inspecting the underside.
    pivot.scale.setScalar(1);
    pivot.position.set(0,0,0);
    const bounds=new T.Box3().setFromObject(pivot,true);
    const size=bounds.getSize(new T.Vector3()), center=bounds.getCenter(new T.Vector3());
    const fit=Math.min(1.32,1.79*camera.right/size.x,1.82*half/size.y);
    pivot.scale.setScalar(fit);
    pivot.position.copy(center).multiplyScalar(-fit);
    pivot.position.y+=.035;
    shade.position.y=-size.y*fit/2+.055;
    shade.scale.set(size.x*fit*.63,.36,1);
    renderer.render(scene,camera);
  }
  function home() { yaw=Math.PI-.57; elevation=.56; draw(); }
  function release() {
    if (!current) return;
    const resources=new Set();
    current.group.traverse(o=>{
      if (!o.isMesh) return;
      resources.add(o.geometry);
      if (o.isInstancedMesh) resources.add(o);
      for (const mat of [o.material].flat()) {
        resources.add(mat);
        if (mat.map) resources.add(mat.map);
      }
    });
    resources.forEach(o=>o.dispose());
    pivot.clear();
    current=null;
    currentBuild=null;
    delete canvas.dataset.workshop;
  }
  function show(id, build=null) {
    if (current?.id===id && currentBuild===build) { draw(); return; }
    release();
    current=new DroneModel({},id,null,build);
    currentBuild=build;
    if (build) canvas.dataset.workshop=build.name || id;
    const box=new T.Box3().setFromObject(current.group,true);
    const span=box.getSize(new T.Vector3());
    const zoom=1.97/Math.max(span.x,span.z);
    current.group.scale.setScalar(zoom);
    current.group.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-zoom);
    pivot.add(current.group);
    canvas.dataset.model=current.id;
    home();
  }
  const life = new AbortController();
  const listen = (event,fn)=>canvas.addEventListener(event,fn,{signal:life.signal});
  listen('pointerdown', e=>{
    if(e.button!==0 || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,yaw,elevation,id:e.pointerId};
  });
  listen('pointermove', e=>{
    if (!drag || drag.id!==e.pointerId) return;
    yaw=drag.yaw+(e.clientX-drag.x)*.014;
    elevation=drag.elevation+(e.clientY-drag.y)*.014;
    draw();
  });
  listen('lostpointercapture',()=>{drag=null;});
  listen('dblclick',home);
  listen('keydown',e=>{
    if (e.key==='Home') home();
    else if (e.key==='ArrowRight') yaw+=.23;
    else if (e.key==='ArrowLeft') yaw-=.23;
    else if (e.key==='ArrowUp') elevation+=.20;
    else if (e.key==='ArrowDown') elevation-=.20;
    else return;
    e.preventDefault();draw();
  });
  const observer=new ResizeObserver(draw);
  observer.observe(canvas);
  return {show,dispose(){
    disposed=true;observer.disconnect();life.abort();release();
    shade.geometry.dispose();shade.material.dispose();
    renderer.dispose();
  }};
}
