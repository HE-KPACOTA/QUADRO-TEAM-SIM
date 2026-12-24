// Deliberately separate from the FC EEPROM and workshop assemblies.
export const ranges = Object.freeze({timing:[10,42],pwm:[16,48],start:[50,150],brake:[1,10]});
export const defaults = () => ({blades:3,motors:Array.from({length:4},()=>({timing:26,pwm:24,start:100,brake:10}))});
const exact = (obj,keys) => !!obj && typeof obj==='object' && !Array.isArray(obj) &&
  Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k));
export function parseDrive(value) {
  if (!exact(value,['blades','motors']) || ![2,3,4].includes(value.blades) ||
    !Array.isArray(value.motors) || value.motors.length!==4) throw Error('Invalid ESC profile');
  const keys=Object.keys(ranges);
  const motors=Array.from(value.motors, m=>{
    if (!exact(m,keys) || !keys.every(k=>Number.isInteger(m[k]) &&
      m[k]>=ranges[k][0] && m[k]<=ranges[k][1])) throw Error('Invalid AM32 parameters');
    return Object.fromEntries(keys.map(k=>[k,m[k]]));
  });
  return {blades:value.blades,motors};
}
export function accepts(id, build, blades) {
  if (!build) return ['type-r','void'].includes(id);
  if (!(Math.abs((build.propIn??0)-5)<.0001)) return false;
  // The damage journal owns each physical blade. A bench selection must
  // never create, discard or repair a blade on a dispatched H8 assembly.
  const installed=build.hangar;
  return !installed || ([2,3,4].includes(installed.blades) &&
    (blades===undefined || installed.blades===blades));
}
export function trainingOnly(hangar,drive) {
  return !!drive || !!(hangar && (!hangar.lossR || !hangar.lossV));
}
export function driveKey(id,slot) {
  if (!/^[\w-]{1,64}$/.test(id) || !/^[\w-]{1,78}$/.test(slot)) throw Error('Invalid slot');
  return 'quadro.drive.4.'+id+'.'+slot;
}
function decode(data) {
  if (!data) return {settings:defaults(),enabled:false,backup:null};
  const v=JSON.parse(data);
  if (v.version!==4 || typeof v.enabled!=='boolean') throw Error('Invalid version');
  return {settings:parseDrive(v.settings),enabled:v.enabled,
    backup:v.backup ? {settings:parseDrive(v.backup.settings),enabled:v.backup.enabled===true} : null};
}
export function record(raw) { return decode(raw); }
export function commit(store,key,prior,settings,enabled) {
  if (store.getItem(key)!==prior) throw Error('conflict');
  const before=decode(prior);
  const raw=JSON.stringify({version:4,settings:parseDrive(settings),enabled:!!enabled,
    backup:{settings:before.settings,enabled:before.enabled}});
  store.setItem(key,raw);
  if (store.getItem(key)!==raw) throw Error('storage');
  return raw;
}
export function driveFor(id,spec,store) {
  const build=spec?.workshop;
  if (!accepts(id,build?spec:null)) return;
  const slot = build ? build.buildKey : 'h8-'+id;
  const v=decode(store.getItem(driveKey(id,slot)));
  if (v.enabled) return build && spec.hangar
    ? {...v.settings,blades:spec.hangar.blades} : v.settings;
}
export function moment(rows,index) {
  const [t,q]=rows[29], [other,drag]=rows[index];
  const arm=.1/Math.SQRT2;
  return [3*t+other,arm*(t-other)*1000,arm*(other-t)*1000,(drag-q)*1000];
}
