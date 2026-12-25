import { rigProfile } from './rig.js';
import { simulate } from './engine.js';
import { clamp } from '../energy/model.js';

export const faults = Object.freeze([
  ['none','—'], ['rc_crc','CRSF · CRC'], ['imu_miso','IMU · MISO'],
  ['dshot_m3','M3 · DShot'], ['gcr_m3','M3 · GCR'], ['kiss_m3','M3 · KISS'],
  ['power_vtx','VTX · OFF'], ['camera','CAM · OFF'], ['osd_crc','OSD'], ['blade_m3','M3 · Prop'],
].map(([id,label])=>Object.freeze({id,label})));

const four = make => Array.from({length:4}, (_,i)=>make(i));
const good = {ok:0,warn:1,error:2};
const electrical = new Set(['bridge','burnt','power','polarity','shared']);
const components = ['pilot','fc','esc','motor','prop','bat','frame','rx','cam','vtx'];

function wiring(stats, p, fault) {
  const {o,circuit} = stats;
  const hd = o.vtx?.hd ?? o.cam?.hd ?? false;
  const bad = (group,...ids) => circuit.issues.some(e=>e.group===group && (!ids.length || ids.includes(e.id)));
  const defect = (...ids) => ids.some(d=>p.defects.has(d));
  const port = name => !stats.checks?.route?.conflicts?.includes(name) &&
    !stats.checks?.route?.bad?.includes(name);
  const on = (group,...ids) => !!o[group] && !bad(group,...ids);
  const stack = !bad('stack','v','g');
  const vtx = on('vtx','plus','gnd') && fault!=='power_vtx';
  const camera = on('cam','plus','gnd') && fault!=='camera' && (!hd || vtx) && !defect('V01','V07','V09','V10');
  const compatible = camera && !stats.videoUnknown && !stats.mismatch && o.cam.hd===hd;
  const generic = o.cam?.real && !/MIPI|HD Composite/i.test(o.cam?.real?.summary || '');
  const connector = !hd ? 'CVBS' : p.optics?.port==='HD Composite' ? 'HD-Comp.' :
    p.optics?.port==='MIPI' ? 'MIPI' : generic ? 'HD' :
    /HD Composite/i.test(o.cam?.real?.summary || '') ? 'HD-Comp.' : 'MIPI';
  return {
    stack, hd, vtx, camera, connector,
    rf:p.spectrum?.active!==false && !defect('V16','V18','V22','V23','V25'),
    tramp:p.spectrum?.profile==='tramp',
    carrier:compatible && (hd ? !bad('cam','d1','d2') : !bad('cam','vid') && !bad('vtx','vid')),
    canvas:!hd || port('vtx') && !bad('vtx','rx'),
    control:port('vtx') && !defect('V13') && !bad('vtx',hd?'tx':'ctrl'),
    radioPower:on('rx','plus','gnd'), tx:port('rx') && !bad('rx','tx') && !defect('V28','V30','V32','V37','X10','F19','D42'),
    imu:stack && fault!=='imu_miso',
    phase:four(i=>!bad('m'+(i+1))), signal:four(i=>!bad('stack','m'+(i+1))),
    powered:stack && !p.packError && !bad('bat') && !circuit.issues.some(e=>electrical.has(e.code)) &&
      ['fc','esc','motor','prop','frame','bat'].every(k=>!!o[k]),
  };
}

function empty() {
  const values = () => four(()=>null);
  return {events:[],metrics:{
    volts:null,amps:null,escAmps:null,reportedAmps:null,kissAmps:values(),rpm:values(),
    measuredRpm:values(),thrustN:null,videoMs:null,cellV:[],osd:'',usedMah:null,
    gyro:null,angle:null,shots:0,requests:0,readings:0,
  }};
}

// Read-only snapshot. An incomplete craft never borrows a factory harness,
// a spare battery, a canned telemetry stream or a flight authorization.
export function runBoard(ctx, opts = {}) {
  const {A:{stats},s:{b}} = ctx;
  const {o,circuit} = stats;
  const {language, fault='none', throttle=35, roll=0} = opts;
  if (!faults.some(x=>x.id===fault) || !Number.isFinite(throttle) || !Number.isFinite(roll))
    throw new RangeError('Virtual Board input');
  const t = (ru,be,en) => language==='en' ? en : language==='be' ? be : ru;
  const p = rigProfile(ctx,opts);
  const a = wiring(stats,p,fault);
  const {hd} = a;
  const blocked = !a.powered || !!ctx.fcFailed || p.driveError;
  const {events, metrics} = blocked ? empty() : simulate(p,a,{
    fault, throttle:clamp(throttle,0,100), roll:clamp(roll,-100,100),
  },t);
  const issues = [];
  const pack = p.packId || t('Расчётная АКБ','Разліковая АКБ','Model pack');
  const detail = [
    '',
    'IMU · SPI / 8 kHz · '+p.yaw+'° · '+t('Стендовый микшер','Стэндавы мікшар','Bench mixer')+' 4 kHz',
    p.esc+' A · DShot300 · '+(p.drive?'Drive Lab':'R-L')+' · '+t('Тестовый TLM','Тэставы TLM','Test TLM'),
    '4 × '+p.kv+' KV · '+p.pairs+' pp · R '+p.r+' Ω',
    (p.D*1000).toFixed(1)+' mm × '+p.blades+' · '+(p.drive?'CCBlade':'CT / CP'),
    pack+' · '+p.cells.length+'S · '+p.cap+' mAh',
    (p.mass*1000).toFixed(1)+' g · '+t('Ось крена','Вось нахілу','Roll axis'),
    'ELRS · '+p.speed+' Hz · CRSF · UART'+b.ports.rx,
    a.connector+' · '+(hd?'720p60':'PAL 50i'),
    (hd?'HD · MSP + DisplayPort':a.tramp?'PAL · SPI OSD / Tramp':'PAL · SPI OSD / SmartAudio')+' · UART'+b.ports.vtx,
  ];
  const nodes = components.slice(1).map((k,i)=>({
    id:i+1, name:o[k]?.name || k, detail:detail[i+1], status:'ok', reason:'',
  }));
  function mark(id, reason, status='error') {
    const n = nodes[id-1];
    if (good[n.status] < good[status]) {
      n.status = status;
      n.reason = reason;
    }
  }
  const link = (from,to,label) => ({from,to,label,status:blocked?'warn':'ok'});
  const links = [
    link(7,1,'CRSF'), link(1,2,'DShot300'), link(2,1,'GCR / KISS'),
    link(2,3,'A/B/C'), link(3,4,'ω · Q'), link(4,6,'T · τ'),
    link(6,1,'IMU · SPI'), link(5,2,'VBAT'), link(5,1,'BEC · ADC'),
    link(6,8,'φ'), link(8,9,a.connector), link(1,9,hd?'MSP DP':a.tramp?'Tramp / SPI':'SA / SPI'),
    link(5,9,'VTX PWR'), link(9,0,'FPV'), link(0,7,'ELRS'),
  ];
  function signal(from,to,status) {
    const l = links.find(w=>w.from===from && w.to===to);
    if (l && good[l.status]<good[status]) l.status=status;
  }
  for (const n of nodes) {
    if (o[components[n.id]]) continue;
    const message = t('Не установлено','Не ўсталявана','Not installed');
    n.detail='—';
    mark(n.id,message);
    issues.push('0'+n.id+' · '+message);
  }
  if (p.packError) {
    const msg = t('Проверьте АКБ в Energy Lab','Праверце АКБ у Energy Lab','Check pack in Energy Lab');
    mark(5,msg);
    issues.push(msg);
  }
  if (p.damaged) mark(5,'D35','warn');
  if (ctx.fcFailed) mark(1,'FC ×');
  if (stats.mismatch || stats.videoUnknown) {
    const msg = t('Проверить совместимость видео','Праверыць сумяшчальнасць відэа','Check video compatibility');
    mark(8,msg);
    mark(9,msg);
    issues.push(msg);
  }
  if (p.driveError) {
    mark(2,'Drive Lab ×');
    issues.push('Drive Lab ×');
  }
  if (blocked) {
    const msg = t('Расчёт остановлен','Разлік спынены','Test inhibited');
    issues.push(msg);
    events.push({us:0,from:5,to:1,label:'STOP',detail:msg,status:'error',hex:''});
    for (const n of nodes) mark(n.id,msg,'warn');
  }
  const endpoint = {
    rx:[7,1], stack:[1,2], bat:[5,2], cam:[8,9], vtx:[1,9],
    m1:[2,3], m2:[2,3], m3:[2,3], m4:[2,3],
  };
  for (const issue of circuit.issues) {
    const {group,id,code} = issue;
    const [from,to] = group==='vtx' && ['plus','gnd'].includes(id) ? [5,9] :
      group==='stack' && ['v','g','cur'].includes(id) ? [5,1] :
      group==='rx' && ['plus','gnd'].includes(id) ? [0,7] : endpoint[group] || [5,1];
    const reason = group+'.'+id+' · '+code;
    mark(from || to, reason);
    signal(from,to,'error');
    events.unshift({us:0,from,to,label:'PAD',hex:'',status:'error',detail:reason});
  }
  const first = circuit.issues[0];
  if (first) issues.push((language==='ru' || !language ? first.message :
    first.group+'.'+first.id+' · '+first.code) + (circuit.issues.length>1 ? ' +'+(circuit.issues.length-1) : ''));
  if (!blocked) {
    if (!a.vtx) mark(9,'VTX PWR ×');
    if ((!a.camera || !a.carrier) && a.vtx) mark(8,a.connector+' ×');
    if (!a.rf) mark(9,'RF ×');
    if (!a.canvas) mark(9,'MSP ×','warn');
    if (!a.radioPower || !a.tx || fault==='rc_crc') mark(7,'CRSF ×');
    if (!a.imu) mark(1,'MISO ×');
    if (!metrics.shots) mark(1,'DShot300 ×','warn');
    if (fault==='dshot_m3') {
      mark(2,'M3 · CRC ×');
      mark(3,'M3 · 0 RPM','warn');
    }
    if (fault==='gcr_m3' || fault==='kiss_m3') mark(2,fault==='gcr_m3'?'M3 · GCR ×':'M3 · KISS ×');
    if (fault==='osd_crc') mark(9,'OSD ×','warn');
    if (fault==='blade_m3' || p.rotor.some(r=>r?.shake || r?.thrust<.99))
      mark(4,t('Повреждение винта','Пашкоджанне шрубы','Prop damage'),'warn');
    if (metrics.videoMs===null) mark(9,'FPV ×','warn');
    if (!a.control) {
      events.unshift({us:0,from:1,to:9,label:'CTRL',hex:'',status:'warn',detail:'TX ×'});
      mark(9,'CTRL ×','warn');
    }
    if (!metrics.shots) signal(2,1,'warn');
    if (metrics.cellV.some(v=>v<2.98)) mark(5,t('Просадка','Прасадка','Voltage sag'),'warn');
  }
  for (const e of events) signal(e.from,e.to,e.status);
  return {version:1,id:p.id, hd, nodes, links, metrics, events, issues,
    contact:first ? {group:first.group,id:first.id} : null};
}
