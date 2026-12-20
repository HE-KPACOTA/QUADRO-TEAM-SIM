import {ids} from './settings.js';
import {readings} from './telemetry.js';
const marks={
 display:'M3 9V4h6m6 0h6v5m0 6v5h-6m-6 0H3v-5M8 12h8m-4-4v8',
 search:'M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
 eye:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
 expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
 drag:'M12 2v20M2 12h20M9 5l3-3 3 3m4 4 3 3-3 3M5 9l-3 3 3 3m4 4 3 3 3-3',
 reset:'M4 11a8 8 0 1 1 2.2 6.7M4 4v7h7',
 save:'M3 12l6 6L21 6',back:'M21 12H3m8-8-8 8 8 8',
 next:'M9 5l7 7-7 7',down:'M5 9l7 7 7-7',
 screen:'M2 5h20v13H2ZM8 21h8M12 18v3',
 timers:'M20 14a8 8 0 1 0-16 0 8 8 0 1 0 16 0M12 10v4l3 2M10 2h4M12 2v3M18 7l2-2',
 alarms:'M3 18h18l-2-3v-4a7 7 0 0 0-14 0v4zM10 21q2 2 4 0M12 2v2',
 speed:'M3 17a10 10 0 1 1 18 0H3Zm9-3 5-6M6 13h.5M8 9h.5M12 7h.5',
 alt:'M1 19 9 5l4 7 3-4 7 11H1zM6 11l3 1 2-1',
 home:'M2 11l10-9 10 9M5 9v12h5v-6h4v6h5V9',
 voltage:'M2 6h18v12H2zM22 10v4M5 9v6m4-6v6m4-6v6',
 battery:'M13 2 4 14h7l-1 8 10-13h-8z',
 throttle:'M3 19v-3m5 3v-7m5 7V8m5 11V4',
 distance:'M5 3v18m0-16h14l-2 4 2 4H5',
 heading:'M3 20 12 3l9 17-9-4-9 4z',
 vario:'M12 3v18M6 8l6-5 6 5M6 16l6 5 6-5',
 warning:'M12 3 2 21h20L12 3zM12 9v5m0 3v.5',cross:'M3 12h5m8 0h5M12 3v5m0 8v5M12 12h.1',
};
export function icon(name){
  if(name==='horizon')return '<svg viewBox="0 0 120 18" aria-hidden="true"><path d="M1 6v4h38v-4M13 10V7m13 3V7m55-1v4h38V6M94 10V7m13 3V7"/></svg>';
  return marks[name]?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+marks[name]+'"/></svg>':'';
}
const prefix={cell:'1S',roll:'R',pitch:'P',maxSpeed:'MAX',timer2:'T2'};
export function createOverlay(layer,interactive=false){
  const nodes=new Map();
  const observer=new ResizeObserver(entries=>{
    for(const entry of entries){
      const o=entry.target;
      o.style.setProperty('--hw',Math.ceil(o.offsetWidth/2+1)+'px');
      o.style.setProperty('--hh',Math.ceil(o.offsetHeight/2+1)+'px');
    }
  });
  for (const id of ids){
    const node=document.createElement('span');
    node.className='qosd-item';node.dataset.field=id;
    if(interactive){node.tabIndex=0;node.setAttribute('role','button');}
    node.innerHTML=(prefix[id]?'<b>'+prefix[id]+'</b>':icon(id==='timer1'?'timers':id))+'<span></span>';
    layer.append(node);observer.observe(node);
    nodes.set(id,node);
  }
  function position(id,coords){
    const el=nodes.get(id);
    el.style.setProperty('--x',coords[0]+'%');el.style.setProperty('--y',coords[1]+'%');
  }
  function layout(profile){
    layer.dataset.font=profile.font;
    layer.style.setProperty('--size',(profile.scale*.028)+'cqw');
    layer.parentElement.dataset.aspect=profile.aspect;
    for(const id of ids)position(id,profile.pos[id]);
  }
  function refresh(snapshot,profile,lang,placeholder=''){
    const {values,alarms,roll,pitch}=readings(snapshot,profile,lang);
    if(placeholder&&!values.warning)values.warning=placeholder;
    for(const id of ids){
      const node=nodes.get(id);
      const val=values[id]||'';
      const hide=(!profile.enabled&&!interactive)||!profile.visible[id]||(!val&&id!=='cross'&&id!=='horizon');
      if(node.hidden!==hide)node.hidden=hide;
      if(hide)continue;
      if(id==='battery' && profile.font==='fpv'){
        const level=String(Math.round(Math.min(1,Math.max(0,snapshot.battery))*6));
        if(node.dataset.level!==level)node.dataset.level=level;
      }
      if(node.lastChild.textContent!==val)node.lastChild.textContent=val;
      node.classList.toggle('qosd-alert',alarms.has(id));
      if(id==='horizon'){
        node.firstChild.style.transform='rotate('+(-roll).toFixed(1)+'deg) translateY('+Math.max(-2,Math.min(2,pitch/15)).toFixed(2)+'em)';
      }
    }
  }
  return {nodes,position,layout,refresh,destroy:()=>observer.disconnect()};
}
