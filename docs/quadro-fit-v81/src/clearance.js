// Millimetres in the assembled frame. This is a bounded, sampled check, never a
// guarantee of a fit. The exploded view, equipment and motion are not solids here.
const fitClearance = (() => {
  const rad = Math.PI / 180;
  const finite = Number.isFinite;
  const eps = 1e-5;
  const contact = 0.12;
  const incomplete = 'Проверка зазоров неполная. Осмотрите посадку сверху и сбоку.';
  const label = (id, fallback) => /^[\w.-]{1,28}$/.test(String(id || '')) ? String(id) : fallback;

  // Same ZYX Euler convention as the Lab renderer. Kernel input can also be
  // a typed buffer from a different browsing context.
  function world(part, src, budget) {
    if (!src?.length || src.length % 9) throw Error('missing mesh');
    if ((budget.triangles -= src.length / 9) < 0) throw Error('large mesh');
    const [x,y,z,rx,ry,rz] = ['x','y','z','rx','ry','rz'].map(k => Number(part[k] ?? 0));
    if (![x,y,z,rx,ry,rz].every(finite)) throw Error('invalid pose');
    const sx = Math.sin(rx*rad), cx = Math.cos(rx*rad);
    const sy = Math.sin(ry*rad), cy = Math.cos(ry*rad);
    const sz = Math.sin(rz*rad), cz = Math.cos(rz*rad);
    const v = new Float64Array(src.length);
    let x0=Infinity, x1=-Infinity, y0=Infinity, y1=-Infinity, z0=Infinity, z1=-Infinity;
    for (let i=0; i<src.length; i+=3) {
      const a=src[i], b=src[i+1], c=src[i+2];
      const p=cy*a+sy*(sx*b+cx*c), q=cx*b-sx*c;
      const X=x+cz*p-sz*q, Y=y+sz*p+cz*q, Z=z-sy*a+cy*(sx*b+cx*c);
      v[i]=X; v[i+1]=Y; v[i+2]=Z;
      x0=Math.min(x0,X); x1=Math.max(x1,X);
      y0=Math.min(y0,Y); y1=Math.max(y1,Y);
      z0=Math.min(z0,Z); z1=Math.max(z1,Z);
    }
    if (![x0,x1,y0,y1,z0,z1].every(finite)) throw Error('invalid coordinates');
    return {v,x0,x1,y0,y1,z0,z1};
  }

  // Parallel +Z rays over the projected part. Project triangles only into
  // covered cells. Separate disjoint intervals preserve sleeve bores and slots.
  function raster(mesh, g, budget) {
    const {v}=mesh, {nx,ny,x0,y0,dx,dy}=g;
    const columns = new Array(nx*ny);
    for (let n=0; n<v.length; n+=9) {
      const ax=v[n], ay=v[n+1], az=v[n+2];
      const bx=v[n+3], by=v[n+4], cx=v[n+6], cy=v[n+7];
      const ux=bx-ax, uy=by-ay, vx=cx-ax, vy=cy-ay;
      const det=ux*vy-uy*vx;
      if (Math.abs(det)<1e-10) continue;
      const i0=Math.max(0,Math.ceil((Math.min(ax,bx,cx)-x0)/dx));
      const i1=Math.min(nx-1,Math.floor((Math.max(ax,bx,cx)-x0)/dx));
      const j0=Math.max(0,Math.ceil((Math.min(ay,by,cy)-y0)/dy));
      const j1=Math.min(ny-1,Math.floor((Math.max(ay,by,cy)-y0)/dy));
      if (i0>i1 || j0>j1) continue;
      if ((budget.steps-=(i1-i0+1)*(j1-j0+1))<0) throw Error('raster limit');
      for (let j=j0; j<=j1; ++j) {
        const y=y0+j*dy-ay;
        for (let i=i0; i<=i1; ++i) {
          const x=x0+i*dx-ax;
          const u=(x*vy-y*vx)/det, w=(y*ux-x*uy)/det;
          if (u < -1e-8 || w < -1e-8 || u+w>1+1e-8) continue;
          const k=j*nx+i, col=columns[k] || (columns[k]=[]);
          if (col.length>96 || --budget.hits<0) throw Error('mesh complexity');
          col.push(az+u*(v[n+5]-az)+w*(v[n+8]-az));
        }
      }
    }
    let odd=0, count=0;
    for (let i=0; i<columns.length; ++i) {
      const c=columns[i]; if (!c) continue;
      c.sort((a,b)=>a-b);
      let m=1;
      for(let j=1; j<c.length; ++j) if(c[j]-c[m-1]>eps)c[m++]=c[j];
      c.length=m;
      if (m%2) {columns[i]=null; odd++} else count++;
    }
    return {columns, count, ambiguous: !count || odd > Math.max(2,count*.01)};
  }

  // Slice actual DXF outlines in the plate's local plane. A spatial index
  // keeps work proportional to nearby boundaries, even for detailed cutouts.
  function plate(piece,budget) {
    const p=piece.part;
    if(!p?.outer?.length || !(piece.t>0))throw Error('missing plate');
    const theta=(piece.angle||0)*rad, tilt=(piece.tilt||0)*rad;
    const co=Math.cos(theta), si=Math.sin(theta), ct=Math.cos(tilt), st=Math.sin(tilt);
    const px=piece.x||0, py=piece.y||0, pz=piece.z||0;
    const flip=piece.flip?-1:1, t=Number(piece.t);
    const buckets=Array.from({length:64},()=>[]);
    let lo=Infinity,hi=-Infinity;
    for(const q of p.outer){lo=Math.min(lo,q[1]);hi=Math.max(hi,q[1])}
    if(!(lo<hi))throw Error('flat path');
    const bin=y=>Math.max(0,Math.min(63, Math.floor(64*(y-lo)/(hi-lo))));
    for (const path of [p.outer,...p.holes||[]]) {
      if((budget.edges-=path.length)<0) throw Error('path complexity');
      let prev=path.at(-1);
      for(const point of path){
        if(point[1]!==prev[1]){
          const a=Math.min(point[1],prev[1]), b=Math.max(point[1],prev[1]);
          const e=[a,b,prev[0]*flip,prev[1],flip*(point[0]-prev[0])/(point[1]-prev[1])];
          for(let k=bin(a);k<=bin(b);++k)buckets[k].push(e);
        }
        prev=point;
      }
    }
    const cut=[];
    return (x,y,visit) => {
      const X=co*(x-px)+si*(y-py), Y=-si*(x-px)+co*(y-py);
      if(Y<lo||Y>=hi)return;
      const edges=buckets[bin(Y)];
      if((budget.steps-=edges.length)<0)throw Error('path limit');
      cut.length=0;
      for(let i=0;i<edges.length;i++){
        const e=edges[i];
        if(e[0]<=Y&&Y<e[1])cut.push(e[2]+(Y-e[3])*e[4]);
      }
      cut.sort((a,b)=>a-b);
      // Local x = X cos(tilt) - z sin(tilt), local z = X sin(tilt) + z cos(tilt).
      for(let i=0; i+1<cut.length; i+=2) {
        const a=cut[i], b=cut[i+1];
        if(Math.abs(st)<1e-8){
          if(X*ct>a && X*ct<b)visit(pz+Math.min(0,t/ct),pz+Math.max(0,t/ct));
          continue;
        }
        const u=(X*ct-a)/st, v=(X*ct-b)/st;
        let l=Math.min(u,v), h=Math.max(u,v);
        if(Math.abs(ct)<1e-8){
          if(X*st<0||X*st>t)continue;
        }else{
          const w=-X*st/ct,r=(t-X*st)/ct;
          l=Math.max(l,Math.min(w,r));h=Math.min(h,Math.max(w,r));
        }
        if(l<h)visit(pz+l,pz+h);
      }
    };
  }

  function check(frame,part,positions,others=[],gapMm=0) {
    const block=[],warn=[];
    const budget={triangles:260000, hits:230000, steps:8000000, edges:110000};
    if (!part || !positions?.length || positions.length%9) {
      return {block:['Для проверки нужна исходная сетка STL.'],warn};
    }
    const gap=finite(+gapMm)?Math.min(50,Math.max(0,+gapMm)):0;
    try {
      const m=world(part,positions,budget), w=m.x1-m.x0,h=m.y1-m.y0;
      if(!(w>eps&&h>eps&&m.z1-m.z0>eps))return {block:['У детали нет объёма. Проверьте STL.'],warn};
      const nx=Math.min(80,Math.max(16,Math.ceil(w/.36))), ny=Math.min(80,Math.max(16,Math.ceil(h/.36)));
      const dx=w/nx,dy=h/ny,cell=dx*dy;
      const g={nx,ny,dx,dy,x0:m.x0+dx*.48913,y0:m.y0+dy*.51547};
      const partScan=raster(m,g,budget);
      if(partScan.ambiguous)warn.push('Не удалось однозначно определить объём STL. Проверьте замкнутость сетки.');
      if(Math.max(dx,dy)>1.25)warn.push('Крупная деталь. Проверьте мелкие зазоры вручную.');
      const points=[];
      let foot=0, support=0, touches=0;
      for(let i=0;i<partScan.columns.length;i++) {
        const z=partScan.columns[i];if(!z)continue;
        const low=z[0]<=m.z0+contact;
        if(low)foot++;
        points.push({x:g.x0+(i%nx)*dx,y:g.y0+Math.floor(i/nx)*dy,z,i,low,base:false,contact:false});
      }
      // Only a measurable, repeated penetration of solid intervals blocks
      // placement. Edge contact, tolerances and uncertain meshes only warn.
      function compare(name,probe,soft=false,advisory=false) {
        if((budget.steps-=points.length)<0)throw Error('pair limit');
        let deep=0,near=0,volume=0,peak=0,current=null,depth=0;
        function visit(a,b) {
          const p=current;
          for(let i=0;i<p.z.length;i+=2) {
            const l=p.z[i],h=p.z[i+1];
            const overlap=Math.min(b,h)-Math.max(a,l);
            depth=Math.max(depth,overlap);
            if(Math.abs(l-b)<=contact || Math.abs(l-b-gap)<=contact) {
              p.contact=true;if(i===0&&p.low)p.base=true;
            }
            if(Math.abs(h-a)<=contact || Math.abs(h+gap-a)<=contact)p.contact=true;
          }
        }
        for(const p of points) {
          current=p;depth=0;probe(p.x,p.y,visit,p.i);
          if(depth>.07)near++;
          if(depth>(soft?.45:.29)) {deep++;volume+=depth*cell;peak=Math.max(peak,depth)}
        }
        const credible=!advisory&&!partScan.ambiguous&&deep>=4&&deep*cell>=(soft?2.5:1.2)&&volume>=(soft?2:1);
        if(credible)block.push(name+' — пересечение с обвесом по высоте до '+peak.toFixed(1).replace('.',',')+' мм.');
        else if(near>=2)warn.push(name+' — возможен контакт. Проверьте зазор.');
      }
      for(const [i,p] of (frame?.items||[]).entries()) {
        if(!p.tilt&&((p.z||0)>m.z1+gap+contact||(+p.t+(p.z||0))<m.z0-gap-contact))continue;
        compare('Пластина '+label(p.id,i+1),plate(p,budget));
      }
      for(const [i,p] of (frame?.hardware||[]).entries()) {
        const s=Math.min(3,Math.max(1,Number(String(p.size||2).replace(/^m/i,''))||2));
        const l=Math.max(0,Number(p.len??8)),z=p.z||0;
        if(p.x<m.x0-s*1.16||p.x>m.x1+s*1.16||p.y<m.y0-s*1.16||p.y>m.y1+s*1.16)continue;
        const id=label(p.id,i+1);
        if(l>0&&!p.postOff) {
          // Hex across flats is 2s. Only the inscribed core, away from the
          // bevel and a soft-fit allowance, can veto the installation.
          const f=Math.min(.09*l,.185*s),core=s*.86;
          compare('Стойка '+id,(x,y,visit)=>{
            const r2=(p.x-x)**2+(p.y-y)**2;
            if(r2<core*core)visit(z+f,z+l-f);
          },true);
          compare('Грани стойки '+id,(x,y,visit)=>{
            const a=Math.abs(p.x-x),b=Math.abs(p.y-y);
            if(a<=s&&.5*a+.8660254*b<=s)visit(z,z+l);
          },true,true);
        }
        const top=z+l+(l>0?+(p.above||0):0),bottom=z-(p.below||0);
        compare('Крепёж '+id,(x,y,visit)=>{
          if((p.x-x)**2+(p.y-y)**2>(.86*s)**2)return;
          if(!p.topOff)visit(top,top+.8*s);
          visit(bottom-.8*s,bottom);
        },true,true);
      }
      for(const [i,o] of (others||[]).entries()){
        if(o?.part===part || (part.id && o?.part?.id===part.id))continue;
        const mesh=world(o.part,o.positions,budget);
        if(mesh.x1<m.x0||mesh.x0>m.x1||mesh.y1<m.y0||mesh.y0>m.y1||mesh.z1<m.z0-gap-contact||mesh.z0>m.z1+gap+contact)continue;
        const scan=raster(mesh,g,budget);
        if(scan.ambiguous&&!warn.includes(incomplete))warn.push(incomplete);
        compare('Деталь '+label(o.part.id,i+1),(x,y,visit,index)=>{
          const z=scan.columns[index];
          if(z)for(let j=0;j<z.length;j+=2)visit(z[j],z[j+1]);
        },false,scan.ambiguous);
      }
      for(const p of points){if(p.base)support++;if(p.contact)touches++}
      if(!block.length){
        if(!touches)warn.push('Не видна опора на раму. Проверьте высоту, боковое крепление или проставки.');
        else if(foot>=6&&support&&support/foot<.45)warn.push('Опора под нижней поверхностью около '+Math.round(support/foot*100)+' %. Проверьте устойчивость.');
      }
    } catch (e) {
      if(e.message==='invalid coordinates'||e.message==='invalid pose')block.push('Некорректная геометрия или положение детали.');
      else if(!warn.includes(incomplete))warn.unshift(incomplete);
    }
    return {block:[...new Set(block)].slice(0,5),warn:[...new Set(warn)].slice(0,5)};
  }
  return {check};
})();
