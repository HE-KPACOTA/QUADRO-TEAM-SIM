// A bounded, data-only configuration. The native process receives model values,
// never a UI document, HTML, paths, executable settings or arbitrary fault commands.
const reject = label => { throw new RangeError('Ангар PRO · проверьте ' + label); };
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const n = (value, min, max, label='настройки') =>
  Number.isFinite(value) && value>=min && value<=max ? value : reject(label);
const integer = (v, min, max) => Number.isInteger(v) ? n(v,min,max) : reject('числа');
const bool = v => typeof v === 'boolean' ? v : reject('режим');
const node = v => typeof v==='string' && /^(?:frame|cam|lens|wire|bat|fc|fw|imu|bec|rc|vtx|rx|aux|gps|(?:motor|prop|esc)[1-4])$/.test(v) ? v : reject('состав');
const list = (v,length) => Array.isArray(v)&&v.length===length?v:reject('количество деталей');
function blade(b) {
  if(!object(b))reject('лопасть');
  return {
    extent:n(b.extent,0,100),bend:n(b.bend,-90,90),twist:n(b.twist,-90,90),
    hinge:n(b.hinge,0,1),drift:n(b.drift,-90,90),crack:n(b.crack,0,100),
  };
}
function optics(c) {
  if(!object(c)||typeof c.id!=='string'||!/^[a-zA-Z0-9_-]{1,28}$/.test(c.id))reject('камеру');
  const [h,v,d]=list(c.angles,3);
  if(!(d>h&&h>v))reject('порядок углов объектива');
  return {
    id:c.id,angles:[n(h,75,160),n(v,50,145),n(d,76,190)],shape:integer(c.shape,0,2),
    hfov:n(c.hfov,70,165),tilt:n(c.tilt,-120,180),strength:n(c.strength,0,125),
    edge:n(c.edge,-30,30),fall:n(c.fall,0,100),video:integer(c.video,0,3),
  };
}
export function validateHangar(h) {
  if(!object(h)||h.enabled!==true||h.v!==8||JSON.stringify(h).length>21000)reject('версию паспорта');
  if(!object(h.wear)||!Array.isArray(h.issues)||h.issues.length>64)reject('историю');
  const wear={};
  for(const [k,p] of Object.entries(h.wear)){
    if(!object(p))reject('состояние узла');
    wear[node(k)]={secs:n(p.secs,0,1e9),hits:integer(p.hits,0,1e8),rev:integer(p.rev,0,1e8),stress:n(p.stress,0,1e13)};
  }
  for(const key of ['bat','frame','fc','wire','cam','lens','vtx','rx','imu','motor','prop','esc']){
    for(const k of ['motor','prop','esc'].includes(key)?[1,2,3,4].map(i=>key+i):[key])if(!wear[k])reject('состав сборки');
  }
  const issues=h.issues.map(p=>{
    if(!object(p)||!wear[node(p.k)]||typeof p.id!=='string'|| !/^(?:D(?:0[1-9]|[1-3]\d|4[0-6])|F(?:0[1-9]|[1-3]\d|40)|V(?:0[1-9]|[1-3]\d|40)|X(?:0[1-9]|1[0-4]))$/.test(p.id))reject('код неисправности');
    return {k:p.k,id:p.id};
  });
  const blades=integer(h.blades,1,12);
  const rotors=list(h.rotors,4).map(r=>{
    if(!object(r))reject('винты');
    return {thrust:n(r.thrust,0,6),torque:n(r.torque,0,10),shake:n(r.shake,0,100),geometry:list(r.geometry,blades).map(blade)};
  });
  if(![10,25,50,100,250,500,1000].includes(h.rc))reject('мощность RC');
  if(![0,.1].includes(h.vtx))integer(h.vtx,2,2000);
  return {enabled:true,v:8,seed:integer(h.seed,0,4294967295),age:n(h.age,0,1e9),hd:bool(h.hd),
    wear,issues,rotors,blades,guard:bool(h.guard),pitch:n(h.pitch,.05,30),propMass:n(h.propMass,.01,500),
    protection:list(h.protection,4).map(x=>n(x,.75,1)),vtx:h.vtx,rc:h.rc,lossV:bool(h.lossV),lossR:bool(h.lossR),optics:optics(h.optics)};
}

