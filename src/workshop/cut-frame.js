// Assembly data stays in millimetres until rendering.
import {ortho} from './ortho.js';
const good=(x,min=-10000,max=10000)=>Number.isFinite(x)&&x>=min&&x<=max;
const opt=(x,fallback=0)=>good(x)?x:fallback;
const color=(x,d='#343f4e')=>typeof x==='string'&&/^#[a-f0-9]{6}$/i.test(x)?x:d;
const label=(v,fallback,max=68)=>String(v??'').replace(/[<>\x00-\x1f]/g,'').trim().slice(0,max)||fallback;
const invalid=()=>{throw Error('Проверьте геометрию, крепёж и четыре посадочных места изготовленной рамы.')};

export const cutNumber=x=>Number(x).toLocaleString('ru-RU',{maximumFractionDigits:4});
const n=cutNumber;
const fmt=x=>+Number(x).toFixed(7);
const array=(a,n)=>Array.isArray(a)&&a.length<=n;
export function frameData(raw){
 if(!raw||!array(raw.items,512)||!raw.items.length||!good(raw.mm,1,4000)||!good(raw.mass,.0001,50000))invalid();
 let total=0;
 function poly(points){
   if(!Array.isArray(points)||points.length<3||(total+=points.length)>450000)invalid();
   return points.map(p=>{
    if(!Array.isArray(p)||!good(p[0])||!good(p[1]))invalid();
    return [p[0],p[1]]
   })
 }
 const f={id:label(raw.id,'cut-frame',99),name:label(raw.name,'Карбон · DXF',35),mm:raw.mm,mass:raw.mass};
 if(raw.printFrameKey!=null)f.printFrameKey=typeof raw.printFrameKey==='number'?raw.printFrameKey:label(raw.printFrameKey,'',160);
 if(raw.plastics!=null){
   const ids=new Set(),poses=['x','y','z','rx','ry','rz'];
   const pose=p=>Object.fromEntries(poses.map(k=>[k,opt(p?.[k])]));
   if(!array(raw.plastics,256))invalid();
   f.plastics=raw.plastics.map((v,i)=>{
    const id=typeof v?.id==='number'?v.id:label(v?.id,'',160);
    const model=label(v?.model,'',160);
    if(id===''||model===''||!good(v.mass,0,50000)||ids.has(String(id))||poses.some(k=>!good(v[k]??0)))throw Error('Проверьте номер экземпляра, модель и массу напечатанного обвеса.');
    ids.add(String(id));
    const attachment=['camera','antenna','led'].includes(v.attachment)?v.attachment:'';
    return {id,model,name:label(v.name,'Обвес '+(i+1)),color:color(v.color),opacity:good(v.opacity,0,1)?v.opacity:1,material:label(v.material,'FDM'),mass:v.mass,
      ...pose(v),attachment,light:color(v.light,'#00e9ff'),accessory:pose(v.accessory)};
   })
 }
 f.classMM=classFromSpan(f.mm);
 for(const k of ['bayH','bayW','bayL','mount','motorMount','hole','density','cost','maxProp'])if(good(raw[k],0,1e6))f[k]=raw[k];
 if(raw.source)f.source=label(raw.source,'');
 f.items=raw.items.map((row,i)=>{
  const p=row.part;
  if(!p||!array(p.holes??[],4096)||!good(row.t,.001,80)||!good(row.x)||!good(row.y)||!good(row.z))invalid();
  const part={outer:poly(p.outer),holes:(p.holes||[]).map(poly),w:opt(p.w),h:opt(p.h),area:opt(p.area),id:p.id??i+1};
  if(good(p.area,0,1e8))part.area=p.area;
  for(const k of ['cx','cy'])if(Number.isFinite(p[k]))part[k]=p[k];
  const item={id:row.id??i+1,part,x:row.x,y:row.y,z:row.z,t:row.t,angle:opt(row.angle),tilt:opt(row.tilt),flip:!!row.flip,
    mat:label(row.mat,'Карбон'),name:label(row.name||row.label||p.name||p.label,'Деталь '+(i+1)),color:color(row.color)};
  for(const k of ['level','mass','density','rho'])if(good(row[k],0,50000))item[k]=row[k];
  return item
 });
 if(!array(raw.hardware??[],512))invalid();
 f.hardware=(raw.hardware||[]).map((u,i)=>{
  if(![1,2,3].includes(+u.size)||!good(u.len,0,500)||!good(u.x)||!good(u.y)||!good(u.z))invalid();
  return {id:u.id??i+1,x:u.x,y:u.y,z:u.z,size:+u.size,len:u.len,color:color(u.color,'#a2adbe'),
    boltMass:opt(u.boltMass),columnMass:opt(u.columnMass),above:opt(u.above),below:opt(u.below),kind:label(u.kind,'post'),name:label(u.name,''),mass:opt(u.mass),angle:opt(u.angle),tilt:opt(u.tilt)};
 });
 if(!Array.isArray(raw.motors)||raw.motors.length!==4)invalid();
 let motors=raw.motors.map(v=>Array.isArray(v)?v:[v.x,v.y]);
 if(!motors.every(p=>good(p[0])&&good(p[1])))invalid();
 // M1…M4 are explicitly identified on the table. Preserve a hand-mapped asymmetric frame.
 f.motors=motors.map(([x,y])=>[x,y]);
 if(new Set(f.motors.map(([x,y])=>x+','+y)).size!==4)invalid();
 return f
}
export function localProject(it,u,v,h=0){
 const a=it.angle*Math.PI/180,r=it.tilt*Math.PI/180;
 const w=(it.flip?-u:u),x=w*Math.cos(r)+h*Math.sin(r);
 return [it.x+Math.cos(a)*x-Math.sin(a)*v,it.y+Math.sin(a)*x+Math.cos(a)*v,it.z-w*Math.sin(r)+h*Math.cos(r)]
}
function extents(f){
 let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const item of f.items)for(const p of item.part.outer)for(const h of [0,item.t]){
  const xyz=localProject(item,p[0],p[1],h);
  for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],xyz[i]);hi[i]=Math.max(hi[i],xyz[i])}
 }
 return {lo,hi}
}
export function cutCard(f){
 const {lo,hi}=extents(f);
 let minClearance=Infinity;
 for(let i=1;i<4;i++)for(let j=0;j<i;j++){
  const [x,y]=f.motors[i],[u,v]=f.motors[j];
  minClearance=Math.min(minClearance,Math.hypot(x-u,y-v))
 }
 const card={kind:'frame',id:'cut-'+f.id,cutId:f.id,name:f.name,brand:'DXF',wheelbase:f.mm, mass:f.mass,
  width:hi[0]-lo[0],length:hi[1]-lo[1],height:hi[2]-lo[2],
  partsRef:f.items.map(t=>[t.id,t.part.id,t.t]),summary:n(f.mm)+' мм · '+n(f.mass)+' г · деталей '+f.items.length,
  maxProp:Math.min(minClearance,f.maxProp||Infinity),color:'#334256'};
 for(const k of ['mount','motorMount','bayH','bayW','bayL','hole'])if(f[k]>0)card[k]=f[k];
 return card
}
export function activeCut(b){
 return b.cutFrame&&b.p[0]===0&&b.real?.frame?.cutId===b.cutFrame.id?b.cutFrame:null
}
export function classFromSpan(mm){
 return [75,130,200,330].find(size=>Math.abs(size-mm)<=size*.06)||0
}
export function cutClass(b,m){
 const f=activeCut(b);
 if(f)return classFromSpan(f.mm);
 return !b.real.frame||b.real.frame.wheelbase===m.mm?m.mm:0
}
const escape=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'})[c]);
export function cutSvg(f,rotors=null){
 const {lo,hi}=extents(f);
 const plastics=[...(f.plastics||[])].sort((a,b)=>a.z-b.z).map(p=>ortho(p)).filter(Boolean);
 for(const p of plastics){
  lo[0]=Math.min(lo[0],p.x);hi[0]=Math.max(hi[0],p.x+p.w);
  hi[1]=Math.max(hi[1],-p.y);lo[1]=Math.min(lo[1],-p.y-p.w)
 }
 const w=hi[0]-lo[0],h=hi[1]-lo[1],padding=(rotors?.diameter||0)*.51+Math.max(w,h)*.07;
 const path=(coords,i,z)=>'M'+coords.map(([a,b])=>{let [x,y]=localProject(i,a,b,z);return fmt(x)+' '+fmt(-y)}).join('L')+'Z';
 const shapes=[...f.items].sort((a,b)=>a.z-b.z).map(i=>{
  if(Math.abs(Math.cos(i.tilt*Math.PI/180))<.001){
   return '<path fill="'+i.color+'" d="M'+[[-1,0],[1,0],[1,1],[-1,1]].map(([v,d])=>{const [x,y]=localProject(i,0,v*i.part.h/2,d*i.t);return fmt(x)+' '+fmt(-y)}).join('L')+'Z"/>'
  }
  return '<path fill="'+i.color+'" fill-rule="evenodd" d="'+[i.part.outer,...i.part.holes].map(a=>path(a,i,i.t)).join('')+'"/>'
 }).join('');
 const bolts=f.hardware.map(a=>`<circle cx="${a.x}" cy="${-a.y}" r="${a.size}" fill="${a.color}"/><circle cx="${a.x}" cy="${-a.y}" r="${a.size*.5}" fill="#101825"/>`).join('');
 const tips=rotors?.motors?f.motors.map(([x,y])=>`<circle cx="${x}" cy="${-y}" r="${f.mm*.055}" fill="#566477"/>${rotors.diameter?`<circle cx="${x}" cy="${-y}" r="${rotors.diameter/2}" fill="#5b7ecd" fill-opacity=".09" stroke="#7186a4"/>`:''}`).join(''):'';
 return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="${lo[0]-padding} ${-hi[1]-padding} ${w+2*padding} ${h+2*padding}" role="img" aria-label="Проекция изготовленной рамы">${shapes+bolts+plastics.map(p=>p.html).join('')+tips}</svg>`
}
export function cutSummary(f){
 const kit=new Map();
 for(const h of f.hardware){
  const k=h.len?'стойка M'+h.size+' × '+n(h.len)+' мм':'винт M'+h.size;kit.set(k,(kit.get(k)||0)+1)
 }
 return `<details id="qb-frame" style="padding:8px 12px;border-radius:8px;background:#eff4f9;margin-block:8px"><summary style="cursor:pointer;font-weight:730;font-size:13px">Рама DXF · ${escape(f.name)} · ${n(f.mass)} г</summary>
 <div style="display:grid;grid-template-columns:30% auto;align-items:center;gap:12px;padding:10px 0"><div style="height:128px">${cutSvg(f)}</div>
 <div style="display:grid;gap:4px;max-height:150px;overflow:auto;font-size:12px"><b>${f.source?escape(f.source)+' · ':''}Комплект рамы · база ${n(f.mm)} мм</b>${f.items.map((p,j)=>`<span>${j+1}. ${escape(p.name)} <b>№ ${escape(p.id)}</b> · ${n(p.part.w)} × ${n(p.part.h)} мм · толщина ${n(p.t)} мм · ${escape(p.mat)}${p.rho?' · '+n(p.rho)+' г/см³':''}${p.mass?' · '+n(p.mass)+' г':''}</span>`).join('')}
 ${Array.from(kit,([label,count])=>`<span>Крепёж ${label} · ${count} шт.</span>`).join('')}
 ${(f.plastics||[]).length?'<b>Обвес из лаборатории 3D · отдельно в ведомости</b>'+f.plastics.map(p=>`<span><b style="color:${p.color}">■</b> ${escape(p.name)} · № ${escape(p.id)} · ${escape(p.material)} · ${n(p.mass)} г${p.attachment?' · место под '+({camera:'камеру',antenna:'антенну',led:'LED'})[p.attachment]:''}</span>`).join(''):''}
 <small>Пластины и крепёж учтены в позиции рамы один раз.</small></div></div></details>`
}


// Orthographic projection along X. Sheet position and thickness originate in the assembly.
export function cutSide(b,s){
 const f=activeCut(b), {lo,hi}=extents(f);
 let xmin=-hi[1],xmax=-lo[1],ymin=-hi[2],ymax=-lo[2];
 const rect=(x,y,w,h,fill,edge='#303e50')=>{
  xmin=Math.min(xmin,x);xmax=Math.max(xmax,x+w);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y+h);
  return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'" stroke="'+edge+'" stroke-width=".28"/>'
 };
 const side=[...f.items].sort((a,b)=>a.x-b.x).map(it=>{
  const box=extents({items:[it]});
  if(Math.abs(Math.cos(it.tilt*Math.PI/180))<1e-6&&Math.abs(Math.sin(it.angle*Math.PI/180))<1e-6){
   const path=ring=>'M'+ring.map(([x,y])=>{const [,v,h]=localProject(it,x,y);return fmt(-v)+' '+fmt(-h)}).join('L')+'Z';
   return '<path fill="'+it.color+'" fill-rule="evenodd" stroke="#1b3042" stroke-width=".26" d="'+[it.part.outer,...it.part.holes].map(path).join('')+'"/>';
  }
  return rect(-box.hi[1],-box.hi[2],box.hi[1]-box.lo[1],box.hi[2]-box.lo[2],it.color);
 }).join('');
 const posts=f.hardware.map(a=>{
   const s=a.size,h=.84*s,w=1.74*s,c=-a.y-w/2;
   return (a.len?rect(-a.y-s,-a.z-a.len,2*s,a.len,a.color):'')+
     rect(c,-a.z-a.len-a.above-h,w,h,'#94a4b7')+rect(c,-a.z+a.below,w,h,'#94a4b7');
 }).join('');
 let marker='';
 if(s.o.bat){
  const u=b.layout.batteryZ||0,w=b.real.bat?.length||.34*(xmax-xmin);
  marker=rect(u-w/2,ymax+1,w,Math.min(b.real.bat?.height||.11*(xmax-xmin),w*.55),'#386785','#1a4d75');
 }
 const plastics=[...(f.plastics||[])].sort((a,b)=>a.x-b.x).map(p=>ortho(p,true)).filter(Boolean);
 for(const p of plastics){
  xmin=Math.min(xmin,p.x);xmax=Math.max(xmax,p.x+p.w);
  ymin=Math.min(ymin,p.y);ymax=Math.max(ymax,p.y+p.w)
 }
 const scale=Math.min(268/(xmax-xmin),64/(ymax-ymin)),cx=(xmax+xmin)/2,cy=(ymax+ymin)/2;
 return '<svg class="sketchQuad" viewBox="0 0 300 96" role="img" aria-label="Боковая проекция рамы DXF"><g transform="translate(150 53) scale('+scale+') translate('+(-cx)+' '+(-cy)+')">'+posts+side+marker+plastics.map(p=>p.html).join('')+'</g><text x="10" y="12" font-size="10" fill="#647791">'+(f.plastics?.length?'+Y':'НОС')+'</text><text x="253" y="12" font-size="10" fill="#647791">'+(f.plastics?.length?'−Y':'ХВОСТ')+'</text></svg>';
}
