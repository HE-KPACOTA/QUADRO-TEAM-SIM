export const KEY = 'quadro.osd.v1';
// Positions are percentages of the flight-safe rectangle. The last column
// selects the default profiles in which an item is enabled.
export const positions = {
  pilot: [50,8,'123'], mode:[91,8,'123'], cross:[50,50,'123'],
  timer1:[10,8,'123'], timer2:[10,17,'2'], speed:[12,50,'12'],
  alt:[89,50,'12'], voltage:[10,91,'123'], battery:[9,82,'12'],
  throttle:[91,91,'12'], home:[89,82,'1'], distance:[50,91,'2'],
  horizon:[50,50,'2'], state:[50,17,'12'], warning:[50,69,'123'],
  heading:[50,26,'2'], vario:[89,60,'2'], maxSpeed:[12,60,''],
  roll:[12,34,''], pitch:[88,34,''], cell:[10,73,''], camera:[92,17,''], device:[50,82,''],
};
export const ids=Object.keys(positions);
export const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
const num=(n,def,lo,hi)=>Number.isFinite(n)?clamp(n,lo,hi):def;
const bool=(n,def)=>typeof n==='boolean'?n:def;
const choice=(s,arr)=>arr.includes(s)?s:arr[0];
export function profile(index=0, source) {
  const pos={}, visible={};
  for(const [id,[x,y,list]] of Object.entries(positions)){
    const a=source?.pos?.[id];
    pos[id]=[num(a?.[0],x,0,100),num(a?.[1],y,0,100)];
    visible[id]=bool(source?.visible?.[id],list.includes(String(index+1)));
  }
  return {
    visible,pos,enabled:bool(source?.enabled,true),
    pilot:typeof source?.pilot==='string'?source.pilot.slice(0,16):'QUADRO.TEAM',
    font:choice(source?.font,['fpv','digital','sport']),
    scale:Math.round(num(source?.scale,100,70,145)),
    aspect:choice(source?.aspect,['auto','wide','classic']),
    units:choice(source?.units,['metric','imperial']),
    timers:['flight','session'].map((m,i)=>{
      const s=source?.timers?.[i];
      return {source:choice(s?.source,[m,'flight','session','armed']),prec:choice(s?.prec,[0,1,2]),alarm:Math.round(num(s?.alarm,0,0,59999))};
    }),
    limits:{voltage:num(source?.limits?.voltage,14,0,16.8),alt:num(source?.limits?.alt,120,0,10000),speed:num(source?.limits?.speed,180,0,1000)},
  };
}
export function normalize(raw) {
  return {version:1,active:choice(raw?.active,[0,1,2]),profiles:[0,1,2].map(n=>profile(n,raw?.profiles?.[n]))};
}
// No stored profile means the original HUD remains intact until the first save.
let memory=null;
export function load(){
  if(memory) return normalize(memory);
  try{
    const s=JSON.parse(localStorage.getItem(KEY));
    if(s?.version===1 && Array.isArray(s.profiles) && s.profiles.length===3)return normalize(s);
  }catch{}
  return null;
}
export function save(draft) {
  memory=normalize(draft);
  try{
    localStorage.setItem(KEY,JSON.stringify(memory));
    // Reload on every new session so changes saved in a second tab are visible.
    memory=null;
    return true;
  }catch{return false;}
}
export function language(){
  return ['en','be'].includes(document.documentElement.lang)?document.documentElement.lang:'ru';
}
