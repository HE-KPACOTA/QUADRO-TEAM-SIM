import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { config } from '../../src/config.js';
import { Rendering } from '../../src/render/Renderer.js';
import { makeStadium } from '../../src/luzhniki/world.js';

const by = id => document.getElementById(id);
const poses = [
  ['Панорама', [0,114,357], [0,48,0], 41, 'Москва · Вечер'],
  ['Кровля', [83,181,137], [0,21,0], 70, 'Светодиодная кровля'],
  ['Трибуны', [-72,32,55], [8,11,0], 75, 'Верхний ярус'],
  ['Поле', [-41,2.4,8], [0,9,0], 72, 'Штрафная площадь'],
  ['Балкон', [0,17.1,66.4], [0,9,0], 77, 'Центральная ложа'],
  ['Фасад', [3,5,178], [0,15,0], 54, 'Большая спортивная арена'],
  ['Галерея', [26,7,118.15], [7,7,120], 72, 'За колоннадой'],
];

function start() {
  const view = by('view'), scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42,1,.05,6000);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  config.graphics.quality = innerWidth<640 ? 'medium' : 'high';
  config.graphics.fpvPass.noise = 0;
  const output = new Rendering(view,scene,config);
  const arena = makeStadium('field',config);
  arena.attach(scene,output.renderer);
  output.setCamera(camera);
  const controls = new OrbitControls(camera,view);
  controls.enablePan = false;
  controls.autoRotateSpeed = .83;
  controls.enableDamping = false;
  controls.enableZoom = false;
  const target = new THREE.Vector3();
  let active = 0, fov = 40, dirty = true, last = 0, phase = 12;
  const render = () => {
    arena.update(phase,camera.position);
    output.update(phase,0,false);
    output.render();
    dirty = false;
  };
  const nav = document.querySelector('nav');
  const buttons = poses.map(([name],index) => {
    const button = document.createElement('button');
    button.textContent = name;
    button.addEventListener('click',()=>select(index));
    nav.append(button);
    return button;
  });
  const switchOrbit = on => {
    controls.autoRotate = on;
    by('orbit').setAttribute('aria-pressed',String(on));
    dirty = true;
  };
  function project() {
    camera.aspect=innerWidth/innerHeight;
    const k=active<2 ? Math.max(1,1.48/camera.aspect) : Math.max(1,1.05/camera.aspect);
    camera.fov=Math.min(110,2*Math.atan(Math.tan(fov*Math.PI/360)*k)*180/Math.PI);
    camera.updateProjectionMatrix();
    dirty=true;
  }
  function select(index) {
    active=(index+poses.length)%poses.length;
    const [,pos,aim,degrees,title] = poses[active];
    by('label').textContent = ' · '+title;
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===active)));
    switchOrbit(false);
    camera.position.set(...pos);
    target.set(...aim);
    camera.lookAt(target);
    fov=degrees;
    controls.enabled=active<2;
    controls.target.copy(target);
    controls.minPolarAngle=.01;
    controls.maxPolarAngle=active===0 ? 1.53 : 1.26;
    if (controls.enabled) controls.update();
    project();
  }
  // Exterior presets orbit the stadium. Inside, rotate in place to keep
  // an observer on the chosen seat instead of swinging through the stands.
  const fingers = new Map();
  const gap = () => {
    const [a,b]=[...fingers.values()];
    return Math.hypot(a.x-b.x,a.y-b.y);
  };
  function zoom(ratio) {
    fov=THREE.MathUtils.clamp(fov*ratio,15,96);
    project();
  }
  view.addEventListener('wheel',e=>{
    e.preventDefault();
    zoom(Math.exp(THREE.MathUtils.clamp(e.deltaY*.001,-.24,.24)));
  },{passive:false});
  view.addEventListener('pointerdown',e=>{
    switchOrbit(false);
    view.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  });
  view.addEventListener('pointermove',e=>{
    const f=fingers.get(e.pointerId);
    if (!f) return;
    const before=fingers.size===2 ? gap() : 0;
    const dx=e.clientX-f.x, dy=e.clientY-f.y;
    f.x=e.clientX; f.y=e.clientY;
    if (before>0) { zoom(before/Math.max(1,gap())); return; }
    if (!controls.enabled) {
      const rate=camera.fov*Math.PI/(180*innerHeight);
      const angles=new THREE.Euler().setFromQuaternion(camera.quaternion,'YXZ');
      angles.y+=dx*rate;
      angles.x=THREE.MathUtils.clamp(angles.x+dy*rate,-1.55,1.55);
      angles.z=0;
      camera.quaternion.setFromEuler(angles);
      dirty=true;
    }
  });
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    view.addEventListener(event,e=>fingers.delete(e.pointerId));
  }
  controls.addEventListener('change',()=>{ dirty=true; });
  by('reset').onclick = () => select(active);
  by('orbit').onclick = () => {
    if (active>1) select(0);
    switchOrbit(!controls.autoRotate);
  };
  by('full').hidden = !document.fullscreenEnabled;
  by('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { by('full').hidden=true; }
  };
  by('hide').onclick = by('restore').onclick = () => document.body.classList.toggle('clean');
  window.addEventListener('keydown',e=>{
    if (e.altKey||e.ctrlKey||e.metaKey) return;
    if (e.code==='ArrowLeft') select(active-1);
    if (e.code==='ArrowRight') select(active+1);
    if (e.code==='KeyR') select(active);
    if (e.code==='KeyH') by('hide').click();
    if (e.code==='KeyF') by('full').click();
    if (/^Digit[1-7]$/.test(e.code)) select(Number(e.code.slice(-1))-1);
  });
  addEventListener('resize',project);
  addEventListener('visibilitychange',()=>{ last=0; dirty=true; });
  function tick(ms) {
    const dt=last ? ms-last : 40;
    if (!document.hidden && (dirty || dt>=40 && (controls.autoRotate || active<2 && !reduced))) {
      last=ms;
      if (controls.enabled) controls.update(Math.min(.1,dt/1000));
      if (!reduced) phase+=Math.min(.1,dt/1000);
      render();
    }
    requestAnimationFrame(tick);
  }
  select(0);
  render();
  by('ready').hidden=true;
  requestAnimationFrame(tick);
}

try { start(); }
catch (err) {
  console.error(err);
  by('ready').textContent='Для просмотра нужен WebGL 2. Скачайте HTML и откройте его в Safari или Chrome с аппаратным ускорением.';
}
