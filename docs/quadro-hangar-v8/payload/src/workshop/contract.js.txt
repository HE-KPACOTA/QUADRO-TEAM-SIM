// Shared by the game and the local SITL bridge. Only simulated assemblies.
// The bridge reconstructs every circuit and recomputes mass; no 'ready' flag,
// CLI commands, HTML, paths, photos, meshes or UI labels are transmitted.
import { ids, keys, models, stats, init } from './data.js';
import { validLoom } from './net.js';
import { leds, extras, trims } from './engineering.js';
import { droneSpec } from '../fleet/specs.js';
import { validateHangar } from '../hangar/contract.js';
import { activeCut, frameData, cutCard, classFromSpan } from './cut-frame.js';

const fail = message => { throw new RangeError(message || 'Некорректная сборка мастерской'); };
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const number = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
const integer = (v, min, max) => Number.isInteger(v) && number(v, min, max);
const short = v => typeof v === 'string' && v.length <= 110;
const numeric = ('mass width length height bayW bayL bayH hole mount motorMount wheelbase maxProp ' +
  'diameter shaft cellsMin cellsMax amps kv uart bec cap voltageMin voltageMax').split(' ');
const fields = [...numeric,'led','uartIds','plug','system','protocol'];
const flags = (source, names) => Object.fromEntries(Object.keys(names).filter(k=>source[k] === true).map(k=>[k,true]));

// Never upload a DXF, a toolpath or the STL vertex buffers to the FC. Only
// the four axis centres, physical envelopes and the mass ledger are needed.
const fixtures = ['', 'camera', 'antenna', 'led'];
function packFrame(build, components) {
  const active = activeCut(build);
  if (!active && build.p[0]===0 && build.real.frame?.cutId) fail('Сборка потеряла исходную раму');
  if (!active) return {};
  const frame = frameData(active);
  const card = cutCard(frame);
  if (Math.abs(card.wheelbase-components.frame.wheelbase) > .002 ||
      Math.abs(card.mass-components.frame.mass) > 1e-5) fail('Обновите паспорт рамы в ангаре');
  components.frame = Object.fromEntries(fields.filter(k=>card[k]!=null).map(k=>[k,card[k]]));
  const parts = (frame.plastics || []).map(p=>[p.mass,fixtures.indexOf(p.attachment)]);
  return { cad:{ motors:frame.motors, parts } };
}

function installFrame(b, cad) {
  const frame = b.real.frame;
  if (!frame || !object(cad) || Object.keys(cad).some(k=>k!=='parts' && k!=='motors') ||
      !Array.isArray(cad.motors) || cad.motors.length!==4 ||
      cad.motors.some(p=>!Array.isArray(p) || p.length!==2 || p.some(x=>!number(x,-1000,1000))) ||
      !Array.isArray(cad.parts) || cad.parts.length>256) fail('Неполная геометрия рамы');
  const { motors, parts } = cad;
  const distance = (i,j) => Math.hypot(motors[i][0]-motors[j][0], motors[i][1]-motors[j][1]);
  const span = Math.max(distance(0,3),distance(1,2));
  let clearance = Infinity;
  for (let i=1;i<4;i++) for (let j=0;j<i;j++) clearance = Math.min(clearance,distance(i,j));
  if (!number(span,20,1999) || !number(frame.wheelbase,span-.002,span+.002) ||
      clearance<5 || !number(frame.maxProp,.001,clearance+.002) ||
      !number(frame.mass,.001,10000) || !['width','length','height'].every(k=>number(frame[k],.001,2000))) {
    fail('Проверьте размеры рамы и расстояние между осями моторов');
  }
  const assigned = new Set();
  const plastics = parts.map((p,i)=>{
    if (!Array.isArray(p) || p.length!==2 || !number(p[0],.000001,10000) ||
        !integer(p[1],0,fixtures.length-1)) fail('Некорректная деталь из лаборатории печати');
    const attachment = fixtures[p[1]];
    if (attachment && assigned.has(attachment)) fail('Устройство назначено двум креплениям');
    assigned.add(attachment);
    return { id:i, mass:p[0], attachment };
  });
  frame.cutId = 'installed';
  frame.wheelbase = span;
  frame.maxProp = Math.min(frame.maxProp,clearance);
  b.cutFrame = { id:frame.cutId, mm:span, motors, items:[], plastics };
}

export function packFlightBuild(build, buildKey) {
  const {id, p, custom, real, led, layout, ports, stackGap, harness} = build;
  if (!harness) fail('В сборке нет схемы пайки');
  const components = {};
  for (const k of keys) if (real[k] && p[keys.indexOf(k)] === 0) {
    components[k] = Object.fromEntries(fields.filter(f=>real[k][f]!=null).map(f=>[f,real[k][f]]));
  }
  return {
    version:1, buildKey, id, p, custom:custom && {cap:custom.cap,d:custom.d}, real:components,
    ...packFrame(build, components),
    led:{type:led.type, brightness:led.brightness}, ports, stackGap, fcYaw:layout.fcYaw,
    trim:flags(build.trim,trims), extras:flags(build.extras,extras),
    prints:[build.buildPrint,...(build.prints||[])].filter(Boolean).map(v=>v.mass), harness,
  };
}

export function validateFlightBuild(id, packet) {
  if (!object(packet) || !ids.includes(id) || id !== packet.id || packet.version !== 1 ||
      !short(packet.buildKey) || !/^[a-zA-Z0-9_-]{1,64}$/.test(packet.buildKey) ||
      JSON.stringify(packet).length>32768) fail();
  const b = init(id), m = models[id], base = droneSpec(id);
  const {p, real, led, ports, custom, stackGap, prints, fcYaw, buildKey} = packet;
  if (!Array.isArray(p) || p.length!==9 || !object(real) || !object(led) ||
      !object(ports) || !object(packet.extras) || !object(packet.trim) ||
      !number(stackGap,0,15) || ![0,90,180,270].includes(fcYaw)) fail();
  b.p = p.map((j,k)=>{
    if (!integer(j,0,[2,2,2,1,1,1,1,1,3][k])) fail('Установите все компоненты');
    return j;
  });
  if (p[8]===3) {
    if (!object(custom) || !integer(custom.cap,1,20000) || !number(custom.d,-120,120)) fail('Проверьте параметры АКБ');
    b.custom = {cap:custom.cap,d:custom.d,label:'АКБ'};
  }
  for (const [k,v] of Object.entries(real)) {
    if (!keys.includes(k) || p[keys.indexOf(k)]!==0 || !object(v)) fail();
    const o = {kind:k};
    for (const [field,x] of Object.entries(v)) {
      if (!fields.includes(field)) fail();
      if (numeric.includes(field)) {
        if (!number(x,0,250000)) fail();
      } else if (field==='uartIds') {
        if (!Array.isArray(x) || x.length>12 || x.some(n=>!integer(n,1,12))) fail();
      } else if (field==='led' ? typeof x!=='boolean' : !short(x)) fail();
      o[field]=x;
    }
    b.real[k]=o;
  }
  if (!Array.isArray(prints) || prints.length>4 || prints.some(x=>!number(x,.01,500))) fail();
  b.prints=prints.map(mass=>({mass}));
  b.stackGap=stackGap;
  b.layout={fcYaw};
  for (const k of Object.keys(b.ports)) {
    if (!integer(ports[k],0,12)) fail('Неверный UART');
    b.ports[k]=ports[k];
  }
  if (!short(led.type) || !Object.hasOwn(leds,led.type) || !number(led.brightness,0,1)) fail();
  Object.assign(b.led, {type:led.type, brightness:led.brightness});
  b.trim=flags(packet.trim,trims);
  b.extras=flags(packet.extras,extras);
  b.harness=validLoom(packet.harness);
  if (!b.harness) fail('Отсутствует проводка');
  if (Object.hasOwn(packet,'cad')) installFrame(b,packet.cad);
  const s=stats(b);
  if (!s.ok) fail(s.circuit.issues[0]?.message || s.checks.bad[0]?.[1] || 'Сборка не прошла проверку');
  if (Object.keys(b.harness.lines).length!==s.circuit.total) fail('В схеме есть лишние провода');
  const {frame,prop,bat,motor,esc:controller}=b.real;
  const capacityMah=bat?bat.cap:s.o.bat.cap;
  const cells=bat?bat.cellsMax:m.cells;
  const wheelbase=frame?frame.wheelbase:(m.mm||null);
  const mm=b.cutFrame?classFromSpan(wheelbase):wheelbase===m.mm?m.mm:0;
  const propIn=prop?.diameter?prop.diameter/25.4:m.propIn;
  const span=b.cutFrame?Math.max(...b.cutFrame.motors.map(([x,y])=>2*Math.hypot(x,y))):wheelbase;
  const radius=span?(span+(propIn?propIn*25.4:40))/2000:base.radius;
  const motorScale=[1,1.1,.9][p[1]];
  const kv=motor?.kv || (p[1] ? Math.round(m.kv*motorScale/10)*10 : m.kv);
  const esc=controller?.amps || (m.esc+(p[4]===1?(m.mm===75?2:10):0));
  const dryG=s.mass-(s.weights.bat.total||s.residual);
  if (!integer(capacityMah,1,20000) || !integer(cells,1,14) || !number(dryG,1,s.mass-.001) ||
      !number(s.mass,5,10000) || !number(radius,.01,1) || !number(kv,1,250000) ||
      !number(esc,.01,1500) || s.videoUnknown || s.massPartial) fail('Уточните массу, АКБ и параметры электроники');
  return {...base, buildKey, hd:s.o.vtx.hd, massG:s.mass, dryG:+dryG.toFixed(5),
    ...(Object.hasOwn(packet,'hangar')?{hangar:validateHangar(packet.hangar)}:{}),
    // Convert DXF right/forward millimetres into SITL forward/right/down metres.
    ...(b.cutFrame?{motorAxes:b.cutFrame.motors.map(([x,y])=>[y/1000,x/1000,0])}:{}),
    mm, wheelbase, propIn, radius, kv, esc, cells, capacityMah,
    raceMin:s.t[0]||base.raceMin, calmMin:s.t[1]||base.calmMin,
    thrustToWeight:s.ratio||base.thrustToWeight};
}
