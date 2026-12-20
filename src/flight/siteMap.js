import { buildings, roads } from '../savok/plan.js';
import { courts } from '../luzhniki/courts.js';
import { worldSteps } from '../../map-editor/src/race/course.js';

// Coordinates are the same X / Z metres used for spawn and collision. The
// active class has three distinct sites. Nothing is stacked under another pin.
export function plan(canvas, type, sites) {
  const c = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  const stadium = type==='luzhniki';
  const lines = sites.map(site => [
    [site.spawn.x,site.spawn.z],
    ...worldSteps(site.doc, {getHeight:()=>0}).map(({center:[x,,z]})=>[x,z]),
  ]);
  const points = lines.flat();
  const axis = i => points.map(p=>p[i]);
  const centre = i => (Math.max(...axis(i))+Math.min(...axis(i)))/2;
  const span = i => Math.max(...axis(i))-Math.min(...axis(i));
  const ox = stadium ? 0 : centre(0), oz = stadium ? 0 : centre(1);
  const k = stadium ? Math.min(w/746,h/648) :
    Math.min((w-212)/Math.max(300,span(0)),(h-195)/Math.max(260,span(1)));
  const xy = ([x,z]) => [w/2+(x-ox)*k,h/2+(z-oz)*k];
  c.fillStyle='#111b26';
  c.fillRect(0,0,w,h);
  c.save();
  c.translate(...xy([0,0]));
  c.scale(k,k);
  function rect(x,z,a,b,colour) {
    c.fillStyle = colour;
    c.fillRect(x-a/2,z-b/2,a,b);
  }
  function oval(x,z,a,b,colour) {
    c.beginPath();
    c.ellipse(x,z,a,b,0,0,Math.PI*2);
    c.fillStyle=colour;
    c.fill();
  }
  function pitch(x,z,a,b) {
    rect(x,z,a,b,'#245858');
    c.strokeStyle='#76a9a7';
    c.lineWidth=1.5/k;
    c.strokeRect(x-a*.45,z-b*.45,a*.9,b*.9);
    c.beginPath(); c.moveTo(x,z-b*.45); c.lineTo(x,z+b*.45);
    c.moveTo(x+b*.12,z); c.arc(x,z,b*.12,0,Math.PI*2); c.stroke();
  }
  if (stadium) {
    for (const s of [-1,1]) {
      rect(190*s,0,7,800,'#293c45');
      rect(0,185*s,900,8,'#293c45');
      rect(0,119*s,900,5,'#293c45');
      rect(142*s,0,5,800,'#233a42');
    }
    rect(0,0,25,800,'#2d444b');
    rect(0,0,900,28,'#2d444b');
    for (const [x,z] of courts) {
      rect(x,z,94,67,'#314450');
      rect(x,z-30,55,5,'#798e98');
      pitch(x,z,80,54);
    }
    for (const [a,b,tint] of [[184,160,'#334c58'],[177,153,'#192e33'],[146,122,'#627987'],
      [139,115,'#304250'],[121,97,'#5b373f'],[101,77,'#875055'],[95,71,'#56323c'],[80,55,'#1b3338']]) {
      oval(0,0,a,b,tint);
    }
    for (let i=0;i<48;i++) {
      const t=i*Math.PI/24;
      c.beginPath(); c.moveTo(81*Math.cos(t),56*Math.sin(t)); c.lineTo(140*Math.cos(t),116*Math.sin(t));
      c.strokeStyle='#9caabc77'; c.lineWidth=1.6; c.stroke();
    }
    pitch(0,0,111,72);
  } else {
    for (const {axis,c:at,from,to,w:width,main} of roads) {
      const mid = (from+to)/2, len=Math.abs(to-from);
      const dim = axis==='x' ? [mid,at,len,width] : [at,mid,width,len];
      rect(...dim,main ? '#455a66' : '#2c4651');
    }
    for (const b of buildings) rect(b.x,b.z,b.w,b.d,'#2a404b');
    oval(56,-83,51,74,'#45666a');
    pitch(56,-83,78,126);
    pitch(-134,-42,18,36);
  }
  c.restore();
  c.fillStyle='#cefff810';
  for(let i=0;i<w;i+=46) { c.fillRect(i,0,1.3,h); c.fillRect(0,i,w,1.3); }
  c.lineJoin=c.lineCap='round';
  for (const points of lines) {
    c.beginPath();
    points.forEach((p,i)=> i ? c.lineTo(...xy(p)) : c.moveTo(...xy(p)));
    c.strokeStyle='#0c192c'; c.lineWidth=9; c.stroke();
    c.strokeStyle='#64ffda'; c.lineWidth=5; c.stroke();
  }
  return lines.map(points=>{
    const [x,y]=xy(points[0]);
    return [100*x/w,100*y/h];
  });
}
