import { defs, parseMap, rad } from '../../map-editor/src/model.js';
import { issue, worldSteps } from '../../map-editor/src/race/course.js';
import { Ground } from '../../map-editor/src/ground.js';

export function readChoice(type, raw, radius) {
  if (type !== 'file') throw new RangeError('Expected an imported course');
  const doc = parseMap(raw);
  // Match the exact triangles used by the editor without creating a GPU scene.
  const steps = worldSteps(doc, { heights:doc.heights, getHeight:Ground.prototype.getHeight });
  const fits = r => !issue(doc, steps, r);
  return { doc, course:{ steps, valid:fits(radius), fits } };
}

// Draw a north-up plan from this file. Fit the course and pad inside the
// unobscured region, leaving room below the preview for the title and filename.
export function drawPlan(canvas, {doc,course}) {
  const ctx=canvas.getContext('2d'), w=canvas.width, h=canvas.height;
  const items=doc.list.filter(o=>!o.hidden), pad=items.find(o=>o.type==='pad');
  const points=course.valid ? course.steps.map(p=>({x:p.center[0],z:p.center[2]})) : [];
  const focus=points.length ? [pad,...points] : items;
  const range=k=>[Math.min(...focus.map(o=>o[k])),Math.max(...focus.map(o=>o[k]))];
  const [x0,x1]=range('x'), [z0,z1]=range('z');
  const zoom=Math.min((w-94)/Math.max(x1-x0,80),(h-148)/Math.max(z1-z0,44));
  const X=x=>w/2+(x-(x0+x1)/2)*zoom, Z=z=>h*.39+(z-(z0+z1)/2)*zoom;
  ctx.fillStyle='#192e35';
  ctx.fillRect(0,0,w,h);
  const step=doc.size/(doc.res-1), half=doc.size/2;
  for(let i=0;i<doc.heights.length;i++) {
    const x=X((i%doc.res)*step-half), z=Z(Math.floor(i/doc.res)*step-half);
    if(x < -step*zoom || x>w || z < -step*zoom || z>h) continue;
    const y=doc.heights[i];
    ctx.fillStyle = y<doc.water ? '#287193' : 'hsl(165 24% '+(29+Math.floor(y/3)*1.6)+'%)';
    ctx.fillRect(x,z,step*zoom+1,step*zoom+1);
  }
  ctx.fillStyle='#c2dfd52b';
  for(let i=-190;i<=190;i+=10) {
    ctx.fillRect(X(i),0,1.2,h);
    ctx.fillRect(0,Z(i),w,1.2);
  }
  for(const a of items){
    const d=defs[a.type], tree=['pine','bush'].includes(a.type);
    const dx=Math.max(4,d.w*a.k*zoom),dz=Math.max(4,d.d*a.k*zoom);
    ctx.save();ctx.translate(X(a.x),Z(a.z));ctx.rotate(-rad(a.yaw));
    ctx.fillStyle=tree?'#17392e':a.color;
    if(tree){ctx.beginPath();ctx.arc(0,0,dx/2,0,2*Math.PI);ctx.fill();}
    else ctx.fillRect(-dx/2,-dz/2,dx,dz);
    ctx.restore();
  }
  ctx.lineWidth=5; ctx.strokeStyle='#ff4957';
  ctx.beginPath();ctx.moveTo(X(pad.x),Z(pad.z));
  for(const p of points) ctx.lineTo(X(p.x),Z(p.z));
  ctx.stroke();
  function mark(p,color,label){
    ctx.beginPath();ctx.arc(X(p.x),Z(p.z),16,0,2*Math.PI);
    ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();
    ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 19px system-ui';ctx.fillText(label,X(p.x),Z(p.z)-1,28);
  }
  mark(pad,'#14212a','P');
  points.forEach((p,i)=>mark(p,'#e30019', i===0?'S':i===points.length-1?'F':String(i)));
}
