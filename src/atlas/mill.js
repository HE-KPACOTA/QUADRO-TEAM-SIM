import * as T from 'three';
// The static SITL mesh is emitted at the same time as the visible structure.
// Quality affects only secondary visual detail. Do not feed an art-only random
// stream back into the seeded layout.
export function buildMill(scene, solid, quality='high') {
  // Coordinates are in metres, with Y up; the plan is drawn at four units/metre.
  const pi=Math.PI, V=T.Vector3, Q=T.Quaternion, col=new T.Color(), mat=new T.Matrix4(), norm=new T.Matrix3(), v=new V(), f=new V();
  let seed=23571;
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296), rr=(lo,hi)=>lo+(hi-lo)*r(), pick=a=>a[Math.floor(r()*a.length)];
  const root=new T.Group();scene.add(root);
  const levels=['basement','ground','upper','all'].map(n=>{let g=new T.Group();g.name='mill-'+n;root.add(g);return g});
  let level=1;
  const textures={};
  let detailSeed = 771153;
  const noise = () => (detailSeed = (Math.imul(detailSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const unique = new Set();
  function hull(x,y,z,w,h,d,yaw=0) {
    if (Math.min(w,h,d)<.001) return;
    const id=[x,y,z,w,h,d,yaw].map(v=>Math.round(v*10000)).join('/');
    if (unique.has(id)) return;
    unique.add(id);
    // Quantise world metres at 0.1 mm to keep the launch payload compact.
    solid(...[x,y,z,w,h,d].map(v=>Math.round(v*1e4)/1e4),Math.round(yaw*1e7)/1e7);
  }
  // Tubular struts and sloping pieces are sliced into short upright OBBs.
  // OFS accepts yaw only in our world transport. AABB wrapping a complete
  // flight of stairs would seal the openings underneath and between the rails.
  function member(a,b,t) {
    const [x,y,z]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z;
    const span=Math.hypot(dx,dz),rise=Math.abs(dy);
    if(span<.001) return hull(x,y+dy/2,z,t,rise,t);
    const yaw=Math.atan2(-dz,dx);
    if(rise<.001) return hull(x+dx/2,y,z+dz/2,span,t,t,yaw);
    const n=Math.max(1,Math.ceil(Math.min(span,rise)/Math.max(.115,t*.85)));
    const half=Math.hypot(span,rise);
    for(let i=0;i<n;i++) {
      const u=(i+.5)/n;
      hull(x+dx*u,y+dy*u,z+dz*u,span/n+t*rise/half,rise/n+t*span/half,t,yaw);
    }
  }
  function paint(name,scale,fn){
    if (typeof document==='undefined') return;
    let el=document.createElement('canvas'),s=512;el.width=el.height=s;
    let c=el.getContext('2d');c.fillStyle='#eee';c.fillRect(0,0,s,s);fn(c,s);
    const tx=new T.CanvasTexture(el);tx.colorSpace=T.SRGBColorSpace;tx.wrapS=tx.wrapT=T.RepeatWrapping;tx.anisotropy=4;textures[name]={tx,scale};
  }
  for(const name of ['poured','paving','brick','tin','earth']){
    paint(name, name==='brick'?4.8:name==='tin'?3:7,(c,s)=>{
      const rect=(b,x,y,w,h,alpha=1)=>{c.fillStyle='rgba('+b+','+b+','+b+','+alpha+')';c.fillRect(x,y,w,h)};
      if(name==='brick'){
        rect(114,0,0,s,s);
        for(let i=0;i<32;i++)for(let j=-1;j<16;j++)rect(180+r()*75|0,j*32+i%2*16,i*16,31,15);
      }
      if(name==='tin'){
        for(let x=0;x<s;x+=16){rect(162,x,0,4,s);rect(250,x+6,0,2,s)}
      }
      for(let j=0;j<3200;j++){
        let x=r()*s,y=r()*s,w=rr(.3,4),h=rr(.3,7),a=rr(.03,.25);
        if(j<110){w*=10;h*=9;a/=3}
        if(name==='poured')h*=3;
        rect(r()<.85?28:255,x,y,w,h,a);
      }
      if(name==='paving'||name==='poured'){
        for(let i=0;i<s;i+=256){rect(105,i,0,1.3,s,.45);rect(125,0,i,s,1,.4)}
      }
      if(name==='paving'){
        for(let j=0;j<20;j++){
          c.beginPath();let x=r()*s,y=r()*s;c.moveTo(x,y);
          for(let k=0;k<8;k++)c.lineTo(x+=rr(-10,6),y+=rr(3,10));
          c.strokeStyle='rgba(20,25,30,.32)'; c.lineWidth=rr(.4,1.7);c.stroke();
        }
      }
      // Chipped mortar, oxidation, edges of moss and spalled cold joints.
      for(let k=0;k<680;k++){
        const x=noise()*s,y=noise()*s;
        const radius=k<45?20+noise()*40:1+noise()*5;
        const shade=c.createRadialGradient(x,y,0,x,y,radius);
        const hue=name==='tin'?'128,61,24':name==='earth'?'21,53,18':k%4?'34,29,25':'65,82,28';
        shade.addColorStop(0,'rgba('+hue+','+(k<45?.21:.35)+')');
        shade.addColorStop(1,'rgba('+hue+',0)');c.fillStyle=shade;c.fillRect(x-radius,y-radius,radius*2,radius*2);
      }
      let img=c.getImageData(0,0,s,s),data=img.data;
      for(let j=0;j<data.length;j+=4){
        const d=(r()+r()-1)*(name==='earth'?89:39);data[j]+=d;data[j+1]+=d;data[j+2]+=d;
      }
      c.putImageData(img,0,0);
    });
  }
  paint('paint',1,(c,s)=>{
    c.clearRect(0,0,s,s);
    for(let i=0;i<390;i++){
      const x=rr(26,486), y=rr(122,380); c.fillStyle=pick(['#3a343d','#f7ccb4','#059c97','#ec5d57']); c.beginPath(); c.arc(x,y,rr(1,5),0,2*pi); c.fill();
    }
    const colors=['#ffaf45','#ed665f','#109b96','#9ed8c4','#9d83eb','#67c6c2'];
    for(let j=0;j<6;j++){
      c.save();c.translate(76+j*68,256+rr(-50,50)); c.rotate(rr(-.48,.5));
      c.beginPath();c.moveTo(-64,-94);c.lineTo(16,-108);c.lineTo(68,-28);c.lineTo(20,16);c.lineTo(49,62);c.lineTo(-38,99);c.lineTo(-8,-5);c.closePath();
      c.lineJoin='round'; c.lineWidth=23;c.strokeStyle='#e2dce6';c.stroke(); c.lineWidth=15;c.strokeStyle='#222331';c.stroke(); c.fillStyle=colors[j];c.fill();
      c.beginPath();c.moveTo(-35,-77);c.lineTo(8,-81);c.lineTo(36,-44);c.strokeStyle='#faefd0'; c.lineWidth=7;c.stroke();
      c.restore();
    }
  });
  // Cut-outs have alpha masks rather than transparent sorting, so they also
  // work when seen through several boarded windows from the basement.
  paint('leaves',1,(c,s)=>{
    c.clearRect(0,0,s,s);
    for(let i=0;i<1950;i++){
      const a=noise()*pi*2,dist=Math.sqrt(noise())*(.33+.13*noise())*s;
      const x=s*.5+Math.cos(a)*dist,y=s*.5+Math.sin(a)*dist;
      const b=Math.floor((.44+noise()*.56)*(1.08-y/s*.28)*255);
      c.fillStyle='rgb('+b+','+b+','+Math.floor(b*.84)+')';
      c.beginPath();c.ellipse(x,y,5+noise()*13,3+noise()*6,a+noise()*2,0,2*pi);c.fill();
    }
  });
  paint('rushes',1,(c,s)=>{
    c.clearRect(0,0,s,s);
    for(let i=0;i<460;i++){
      const x=noise()*s,y=s*(1-(.24+.68*noise())*Math.sin(pi*x/s)**.58);
      c.fillStyle=pick(['#b2b299','#dedeaf','#7e8469','#fcf7d8','#a7aa82']);
      c.beginPath();c.moveTo(x,s);c.quadraticCurveTo(x-25*noise(),y*.6+s*.4,x+noise()*100-51,y);
      c.lineTo(x+3+noise()*9,s);c.fill();
    }
  });
  paint('vine',1,(c,s)=>{
    c.clearRect(0,0,s,s);
    for(let i=0;i<20;i++){
      let x=25+noise()*(s-50),limit=s*(.24+.69*noise());
      for(let y=0;y<limit;y+=6){
        x+=noise()*10-5;
        c.fillStyle='#594d2e';c.fillRect(x,y,4,8);
        for(let side of [-1,1]){
          c.fillStyle=pick(['#afb185','#d7ecb4','#7d8156','#a5b18a','#dade99']);
          c.beginPath();c.ellipse(x+side*7,y,7+noise()*10,4+noise()*7,side*.8,0,2*pi);c.fill();
        }
      }
    }
  });
  paint('runoff',1,(c,s)=>{
    c.clearRect(0,0,s,s);
    for(let j=0;j<1250;j++){
      const x=noise()*s;
      c.fillStyle='rgba(52,36,23,'+(.07+noise()*.17)+')';
      c.fillRect(x,0,1+noise()*7,noise()**2*s*.9*(.55+.45*Math.sin(x*.038)));
    }
  });
  paint('puddle',1,(c,s)=>{
    c.clearRect(0,0,s,s);
    for(let j=0;j<27;j++){
      const x=120+noise()*272,y=145+noise()*222;
      c.fillStyle='#a1aca2';c.beginPath();c.ellipse(x,y,25+noise()*100,22+noise()*77,noise()*.5,0,pi*2);c.fill();
    }
    c.globalCompositeOperation='source-atop';
    for(let j=0;j<110;j++){
      c.fillStyle=noise()<.65?'#4c565443':'#fbfdff75';
      c.fillRect(noise()*s,noise()*s,noise()*s*.47,1+noise()*2);
    }
  });
  paint('notice',1,(c,s)=>{
    c.fillStyle='#d2c49b';c.fillRect(0,0,s,s);
    c.strokeStyle='#642c14';c.lineWidth=13;c.strokeRect(21,21,s-42,s-42);
    c.font='900 83px sans-serif';c.textAlign='center';c.fillStyle='#7d270e';
    c.fillText('ЦЕХ  №4',s/2,135,420);
    c.fillStyle='#423832';c.fillRect(36,175,440,13);
    c.font='900 68px sans-serif';c.fillText('ПРОХОД',s/2,286,404);c.fillText('ЗАКРЫТ',s/2,374,404);
    for(let i=0;i<500;i++){
      c.fillStyle=pick(['#674226b3','#30241b6a','#ae9a83b3']);c.fillRect(noise()*s,noise()*s,noise()*6,noise()*26);
    }
  });
  paint('contact',1,(c,s)=>{
    c.clearRect(0,0,s,s);
    const shade=c.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);
    shade.addColorStop(0,'rgba(22,16,11,.83)');
    shade.addColorStop(.42,'rgba(31,20,13,.44)');
    shade.addColorStop(1,'rgba(45,34,21,0)');
    c.fillStyle=shade;c.fillRect(0,0,s,s);
  });
  paint('mural',1,(c,s)=>{
    c.clearRect(0,0,s,s);
    c.lineJoin='round';c.lineCap='round';
    for(let i=0;i<4;i++){
      const x=74+i*119,y=247+noise()*22;
      c.beginPath();c.moveTo(x-32,y+80);c.lineTo(x+27,y-100);c.lineTo(x+13,y+55);c.lineTo(x+78,y-50);
      for(const [w,color] of [[72,'#e6d3af'],[66,'#1c262e'],[45,i%2?'#4487b0':'#74b9bb'],[7,'#bcdcdf']]){
        c.lineWidth=w;c.strokeStyle=color;c.stroke();
      }
    }
    for(let i=0;i<45;i++){
      const x=noise()*s,y=s*(.25+.5*noise());
      c.fillStyle='#24282dd9';c.fillRect(x,y,noise()*3,noise()*63);
    }
  });
  seed=23571;

  const G=new Map(), cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,10),bush=new T.IcosahedronGeometry(1,0),sheet=new T.PlaneGeometry();
  function bucket(kind){
    let key=level+'_'+kind,b=G.get(key);
    if(!b){b={p:[],n:[],uv:[],rgb:[],idx:[],kind,level};G.set(key,b)}
    return b;
  }
  function obj(geo,x,y,z,w,h,d,color,kind='',q=null,factor=1){
    const b=bucket(kind),o=b.p.length/3,scale=textures[kind]?.scale||1;
    const a=geo.attributes,idx=geo.index,ps=a.position,ns=a.normal,uv=a.uv;
    mat.compose(v.set(x,y,z),q||identity,f.set(w,h,d));norm.getNormalMatrix(mat);
    col.set(color).multiplyScalar(factor);
    for(let j=0;j<ps.count;j++){
      v.fromBufferAttribute(ps,j).applyMatrix4(mat);f.fromBufferAttribute(ns,j).applyNormalMatrix(norm);
      b.p.push(v.x,v.y,v.z);b.n.push(f.x,f.y,f.z);
      const edge=geo===cube&&h>.4?(j%4<2?1:.78):1;
      const shade=(.89+.10*f.y-.07*Math.abs(f.x))*edge;
      b.rgb.push(col.r*shade,col.g*shade,col.b*shade);
      if(kind){
        if(['paint','leaves','rushes','vine','runoff','puddle','notice','mural','contact'].includes(kind))b.uv.push(uv.getX(j),uv.getY(j));
        else b.uv.push((Math.abs(f.x)>.7?v.z:v.x)/scale,(Math.abs(f.y)>.7?v.z:v.y)/scale);
      }
    }
    if(idx)for(let k=0;k<idx.count;k++)b.idx.push(o+idx.getX(k));
    else for(let j=0;j<ps.count;j++)b.idx.push(o+j);
  }
  const up=new V(0,1,0),identity=new Q(),rot=a=>new Q().setFromAxisAngle(up,a),con=0xb3a99a,wall=0xc99a7c,iron=0x59483b,rust=0xa74c25,blue=0x5796aa,ash=0x474742,rail=0x6b4935,white=0xe6dbbc;
  function box(x,y,z,w,h,d,color=con,kind='',q,factor=1){
    obj(cube,x,y,z,w,h,d,color,kind,q,factor);
    // Flat painted lane markings and thin weathering decals remain decorative.
    if (Math.min(w,h,d)>.033 && !q?.z) hull(x,y,z,w,h,d,q?2*Math.atan2(q.y,q.w):0);
  }
  const rock=(x,y,z,w,h,d,c)=>obj(bush,x,y,z,w,h,d,c,'',rot(6*r()));
  function cylinder(x,y,z,rad,h,c=rust){
    obj(tube,x,y,z,rad,h,rad,c);
    const parts=rad>.3?5:1;
    for(let i=0;i<parts;i++){
      const dz=(2*(i+.5)/parts-1)*rad;
      const w=2*Math.sqrt(rad*rad-dz*dz);
      hull(x,y,z+dz,w,h,2*rad/parts);
    }
  }
  function bar(a,b,t,c=iron,round=false){
    if(round && t>=3) {
      // Horizontal boilers leave open space under their curved shoulders.
      for(let j=0;j<7;j++){
        const dy=t*((j+.5)/7-.5);
        hull((a[0]+b[0])/2,a[1]+dy,a[2],Math.abs(b[0]-a[0]),t/7,Math.sqrt(t*t-4*dy*dy));
      }
    } else member(a,b,t);
    const v1=new V(...a),v2=new V(...b),len=v1.distanceTo(v2),q=new Q().setFromUnitVectors(up,v2.clone().sub(v1).normalize());
    v1.lerp(v2,.5);obj(round?tube:cube,v1.x,v1.y,v1.z,round?t/2:t,len,round?t/2:t,c,'',q);
  }
  const tag=(x,y,z,w,h,angle=0)=>obj(sheet,x,y,z,w,h,1,pick([0x89bda6,0xfbc9be,0xb7daa9,0xc0aac7]),
    Math.sin(x*.65+y*.36+z)>.12?'mural':'paint',rot(angle));
  const contact=(x,y,z,w,d)=>obj(sheet,x,y+.012,z,w,d,1,0xffffff,'contact',new Q().setFromAxisAngle(new V(1,0,0),-pi/2));
  // Rectangular slabs with true through-openings.
  function plate(x1,x2,z1,z2,y,h,holes,c,kind='paving'){
    let cells=[[x1,x2,z1,z2]];
    for(let [a,b,k,l] of holes) {
      let next=[];
      for(let [i,j,m,n] of cells){
        if(j<=a||i>=b||n<=k||m>=l){next.push([i,j,m,n]);continue}
        if(i<a)next.push([i,a,m,n]);if(b<j)next.push([b,j,m,n]);
        if(m<k)next.push([Math.max(i,a),Math.min(j,b),m,k]);
        if(l<n)next.push([Math.max(i,a),Math.min(j,b),l,n]);
      }
      cells=next;
    }
    for(const [a,b,k,l] of cells)box((a+b)/2,y-h/2,(k+l)/2,b-a,h,l-k,c,kind);
  }
  function railX(a,b,z,y,clr=rail){
    const n=Math.ceil((b-a)/2.3);for(let i=0;i<=n;i++)box(a+i*(b-a)/n,y+.51,z,.067,1.02,.067,clr);
    for(let k of [.48,1])box((a+b)/2,y+k,z,b-a,.055,.055,clr);
  }
  function railZ(a,b,x,y,clr=rail){
    const n=Math.ceil((b-a)/2.3);for(let i=0;i<=n;i++)box(x,y+.51,a+i*(b-a)/n,.067,1.02,.067,clr);
    for(let k of [.48,1])box(x,y+k,(a+b)/2,.055,.055,b-a,clr);
  }
  function stair(x,z,y,run,rise,width,n){
    const u=run/n,t=rise/n;
    for(let j=0;j<n;j++){
      box(x+(j+.5)*u,y+t*(j+1)-.13,z,Math.abs(u)+.015,.26,width,0xc0ad95,'poured');
      if(j%4===0)for(let k of [-1,1])box(x+(j+.5)*u,y+t*(j+1)+.46,z+k*width*.47,.055,.95,.055,rail);
    }
    for(let k of [-1,1]){
      const zz=z+k*width*.47;
      for(let h of [-.27,.97,.56])bar([x,y+h,zz],[x+run,y+rise+h,zz],h<0?.21:.07,h<0?iron:rust);
    }
  }
  function turnStair(x,z,y,run,rise,w=2,gap=2.2){
    let span=2*w+gap;
    stair(x,z+w/2,y,run,rise/2,w,Math.ceil(rise/.4));
    box(x+run+.87,y+rise/2-.11,z+span/2,1.74,.22,span,0xa69b82,'poured');railZ(z,z+span,x+run+1.62,y+rise/2);
    stair(x+run,z+span-w/2,y+rise/2,-run,rise/2,w,Math.ceil(rise/.4));
    box(x-.8,y+rise-.11,z+span/2,1.6,.22,span,0xc8b699,'poured');railZ(z,z+span,x-1.54,y+rise);
  }

  // Service floor. The ramp rises on the east edge of the pump room.
  level=0;
  const under=0x6a7570;
  plate(75.5,91.5,34.4,80,-3.6,.47,[],under);
  plate(91.5,117.5,66.5,80,-3.6,.47,[],under);
  function wallX(a,b,z){box((a+b)/2,-1.89,z,b-a,3.55,.37,0x899384,'poured');box((a+b)/2,-2.97,z,b-a,1.15,.42,0x396669)}
  function wallZ(a,b,x){box(x,-1.89,(a+b)/2,.37,3.55,b-a,0x899384,'poured');box(x,-2.97,(a+b)/2,.42,1.15,b-a,0x396669)}
  wallZ(34.4,80,75.5);wallZ(34.4,66.5,91.5);wallZ(66.5,73.75,117.5);wallX(75.5,91.5,34.4);wallX(91.5,117.5,66.5);wallX(75.5,113,80);
  const xRoom=83.5;
  for(let z=43;z<80;z+=7){
    for(let x of [78,89]){
      box(x,-1.92,z,.54,3.52,.54,con,'poured');
      box(x,-3.2,z,.79,.78,.79,ash);
      box(x,-.62,z,.75,.66,.72,iron);
      for(let d of [0,.16,.32])box(x,-1-d,z,.58,.075,.58,d===.16?0xf9bc45:0x282e2e);
    }
    box(xRoom,-.47,z,15.9,.26,.4,iron);
    box(89,-.75,z+.2,1.4,.15,.13,0xffd590,'lit');
  }
  for(const [x,y,diam,c] of [[76.25,-2.56,.75,rust],[76.2,-1.48,.3,iron],[90,-.97,.46,white],[89.4,-.92,.28,rust],[90.65,-1.18,.2,0xbc8b33]]){
    bar([x,y,35],[x,y,79.7],diam,c,true);
    for(let z=37;z<80;z+=4.5)bar([x,y,z],[x,y,z+.12],diam*1.35,iron,true);
  }
  function pump(x,y,z,rad=1.1){
    contact(x,y,z,rad*5,rad*5);
    box(x,y+.13,z,rad*2.35,.26,rad*2.55,iron);
    cylinder(x,y+.92,z,rad,1.4,0x316666);
    for(let h of [.3,1.44,1.53])cylinder(x,y+h,z,rad*1.09,.1,0x253c46);
    cylinder(x,y+1.8,z,rad*.58,.62,0x427e7d);
    for(let a=0;a<8;a++){
      let xx=x+.91*rad*Math.cos(a*pi/4),zz=z+.91*rad*Math.sin(a*pi/4);cylinder(xx,y+1.62,zz,.07,.07,0xd1ae60)
    }
    cylinder(x,y+2.25,z,.17,.4,rust);
    bar([x,y+2.45,z],[x+2.1,y+2.45,z],.33,rust,true);cylinder(x+2.1,y+1.24,z,.17,2.52,rust);
    cylinder(x+2.1,y+1.6,z,.43,.09,0xcc4425);
  }
  for(let x of [95.3,101.4,107.5]){
    pump(x,-3.6,69.3);pump(x,-3.6,77.4,.87);
    box(x,-.48,73, .36,.38,13,iron);box(x,-.69,73.1,1.2,.18,.3,0xffd49a,'lit');
  }
  box(87,-3.58,58,1.1,.035,26,0x32555c);
  for(let i=0;i<60;i++)box(87,-3.55,46+i*.42,1.25,.04,.055,iron);
  for(let [x,z] of [[81,51],[84,64],[81,75],[99,72],[110,74]])rock(x,-3.598,z,rr(1,3),.015,rr(.7,1.6),0x46656c);
  tag(104,-2,66.76,9,3.3);
  // Side access to the yard.
  stair(83,62.2,-3.6,7.2,3.6,2.7,20);
  box(90.8,-.12,62.2,1.25,.24,2.8);
  plate(113,123,80,90.1,-3.6,.38,[],under);plate(117.5,123,73.7,80,-3.6,.38,[],under);
  wallZ(80,90.1,113);wallX(113,123,90.1);wallX(117.5,123,73.7);wallZ(73.7,82,123);
  const slope=new Q().setFromAxisAngle(new V(0,0,1),Math.atan(3.6/19));
  box(132.5,-1.96,86.05,Math.hypot(19,3.6),.32,8.1,0x9d9c8b,'paving',slope);
  // The maximum vertical step along the drive-in ramp is 25 mm.
  for(let i=0;i<144;i++){
    const u=(i+.5)/144;
    hull(123+19*u,-3.76+3.6*u,86.05,19/144,.32,8.1);
  }
  for(let j=0;j<20;j++){
    const x=123+j*.96,y=-3.6+(x-123)*3.6/19;
    box(x,y+.005,86.05,.07,.025,7.8,0x6a6353,'',slope);
    for(const z of [82.13,90]){
      box(x,y/2-.06,z,1,Math.max(.15,-y+.11),.28,con,'poured');
      if(j%2===0)box(x,y+.47,z,.07,.95,.07,rust);
    }
  }
  for(const z of [82.13,90])bar([123,-2.67,z],[142,.93,z],.075,rust);
  level=1;
  const below=[[75.4,91.6,34.25,80.1],[91.6,117.6,66.4,80.1],[113,123.4,73.62,90.22],[123,142.1,81.97,90.22]];
  plate(-1450,1450,-1450,1450,0,.68,[[0,180,0,120]],0x818952,'earth');
  plate(0,180,0,120,-.3,4.08,below,0x605349,'poured');
  plate(0,180,0,120,0,.3,[[14.25,113.75,16.75,49.75],[82.7,90.2,60.7,63.7],[123,142.1,81.97,90.22],[99.7,103,67,70.5],[113.8,117.5,76,80]],0xaaa799);
  railX(82.65,90.12,60.62,0);railX(82.65,90.12,63.78,0);
  for(const [x,z,w,d] of [[101.35,68.75,3.3,3.5],[115.65,78,3.7,4]]){
    railX(x-w/2,x+w/2,z-d/2,0);railX(x-w/2,x+w/2,z+d/2,0);railZ(z-d/2,z+d/2,x-w/2,0);
  }
  for(const z of [81.94,90.27])railX(123.14,141.98,z,0);
  railZ(82,90,122.97,0);
  // Lime, ash and scrub around the boundaries, retaining the line along the west gable.
  function tree(x,z,h){
    const c=pick([0x4a703f,0x557c45,0x758542,0x81994e,0x5e803f,0x3e613b]);
    bar([x,0,z],[x+.25,h*.72,z-.2],h*.052,x%3>1?0xb7ae94:0x594738,true);
    for(let j=0;j<7;j++){
      let a=j*2.7,x1=x+Math.sin(a)*h*.19,z1=z+Math.cos(a)*h*.19,y=h*rr(.46,.79);
      if(j%2===0){
        const twig=new V(x1-x,y-h*.26,z1-z);
        obj(tube,(x+x1)/2,(h*.26+y)/2,(z+z1)/2,h*.0125,twig.length(),h*.0125,0x60412b,'',new Q().setFromUnitVectors(up,twig.normalize()));
      }
      // Thin, flexible twigs and foliage do not form invisible walls.
      obj(sheet,x1,y,z1,h*.54,h*.62,1,c,'leaves',rot(a));
      obj(sheet,x1,y,z1,h*.57,h*.65,1,c,'leaves',rot(a+pi/2));
      rock(x1,y,z1,h*.14,h*.17,h*.13,c);
      obj(sheet,x1-.43,y+h*.1,z1+.69,h*.43,h*.52,1,pick([0x6c9044,0x77944b,0x8e9f4f]),'leaves',rot(a*.7));
    }
    contact(x,.014,z,h,h);
    rock(x,.025,z,h*.25,.042,h*.2,0x49593c);
  }
  for(const [x,z,w,d] of [[90,6.3,179.75,12.4],[171.82,59.7,16.1,98],[85,114.6,169.7,10.6],[3.1,60,6,104],[17,90,20,45],[142,18,8,24],[155,61,3,75],[60,53,10,5],[92,57,1,7],[66,67,22,4]]){
    box(x,-.005,z,w,.032,d,0x727842,'earth');
    for(let j=0;j<w*d/52;j++){
      const tx=rr(x-w/2+1.7,x+w/2-1.7),tz=rr(z-d/2+1.2,z+d/2-1.2);
      if(tz>55&&tz<61&&tx<154&&tx>29) continue;
      if(r()<.7)tree(tx,tz,rr(4,12));
      else {
        const w=rr(1,3.8),h=rr(.5,1.9),d=rr(1,3.8);
        for(let i=0;i<5;i++)obj(sheet,tx,h*.42,tz,w+d*.36,h*1.52,1,0x79883f,'leaves',rot(i*pi/5));
        contact(tx,.014,tz,w*1.6,d*1.6);
      }
    }
  }
  for(const [x1,x2,z,y] of [[3,177,3.4,0],[3,177,116,0],[109,150,108,0]]){
    for(let x=x1;x<x2;x+=4)box(x,y+1,z,.15,2,.15,iron);
    for(let h of [.4,1.7])box((x1+x2)/2,y+h,z,x2-x1,.08,.08,iron);
  }
  for(let x=14.75;x<158;x+=4.1)if(x<79||x>93)box(x,.003,65.6,1.65,.008,.105,white);
  for(let z=26;z<105;z+=5)box(150,.004,z,.13,.01,2.4,white);
  for(let i=0;i<7;i++){
    box(131+i*2.1,.007,46,.13,.01,5.1,white);
    for(let j=0;j<2;j++)box(131+i*2.1,.2,43.4+j*.42,1.6,.4,.32,con,'poured');
  }
  for(let [x,z] of [[62,54],[149,27],[145,73],[35,103],[118,45],[21,52]]){
    cylinder(x,3.9,z,.1,7.8,iron);cylinder(x,.52,z,.29,1,ash);
    box(x,7.8,z,2.4,.1,.1,iron);box(x-1.2,7.76,z,.62,.22,.28,iron);
  }

  // Main rolling mill. Alternating infills, individual reveals and partly missing light steel mullions.
  const X0=14.25,X1=113.75,Z0=16.75,Z1=49.75,dx=(X1-X0)/12,dz=(Z1-Z0)/4;
  function bay(x,z,w,h,base,angle,kind){
    seed=(23571+x*751+z*1041+base*81)>>>0;
    const sn=Math.sin(angle),cs=Math.cos(angle),q=rot(angle);
    const part=(u,y,v,a,b,d,c,k='',m=1)=>{
      const xx=x+cs*u+sn*v;
      if(kind==='bridge'&&Math.abs(xx-47.4)<1.9&&a<1)return;
      box(xx,base+y,z-sn*u+cs*v,a,b,d,c,k,q,m);
    };
    part(-w/2,h/2,0,.62,h,.6,con,'poured');part(w/2,h/2,0,.62,h,.6,con,'poured');
    part(0,h-.3,0,w,.6,.55,0xb6ab99,'poured');
    for(let i=0;i<2;i++)part((i?1:-1)*(w/2-.65),h/2,0,.74,h-.46,.36,pick([0xc1886b,0xc58a6a,0xd18c66]),'brick');
    if(kind==='door'||kind==='bridge'){
      if(kind==='door'){
        part(-w/2+1.6,(h-.66)/2,.26,1.3,h-.66,.09,0x537765,'tin');part(-w/2+2.2,(h-.62)/2,.36,.076,h-.62,.055,iron);
        part(-w/2+1.6,h*.5,.34,1.3,.085,.08,iron);part(0,h-.58,.27,w-1,.16,.22,rust);
      }
      return;
    }
    const sill=kind==='solid'?h-.56:rr(.73,1.33),span=w-1.82;
    part(0,sill/2,0,span,sill,.39,wall,'brick');part(0,sill,.03,span,.18,.58,0xb6a994,'poured');
    if(kind==='solid'){
      if((x+base*.7+z)%8>3)tag(x+sn*.21,base+2.3,z+cs*.21,w-1.9,5,angle);
      if((x+base*.7+z)%5<3)tag(x-sn*.21,base+2.3,z-cs*.21,w-1.9,5,angle+pi);
      return;
    }
    const micro=kind==='grid' && (x<35 && z<35 || x>135);
    const cols=micro?16:7, rows=micro?9:4,wh=h-.62-sill;
    const c=pick([iron,0x474542,0x473527,0x71412b]);
    for(let j=0;j<=cols;j++){
      const u=-span/2+span*j/cols,edge=Math.abs(u)>span*.29;
      if(j===0||j===cols||kind==='grid'||(kind!=='open'&&edge&&r()>.15))part(u,sill+wh/2,0,.075,wh,.112,c);
      else if(kind!=='open'&&r()>.45){
        const d=rr(.3,.88); part(u,sill+wh-d/2,0,.065,d,.088,c);
      }
    }
    for(let i=1;i<rows;i++){
      const y=sill+i*wh/rows;
      if(kind==='grid'||kind==='gap'&&i===rows-1)part(0,y,0,span,.066,.094,c);
      else if(kind!=='open'){
        const count=1;
        for(let side of [-1,1])part(side*(span/2-count*span/(2*cols)),y,0,span*count/cols,.064,.095,c);
      }
    }
    for(let j=0;j<3;j++){
      const u=rr(-span/2,span/2),ht=rr(.15,.55);
      part(u,sill-ht/2-.1,.203,rr(.04,.18),ht,.015,0x87644b);
    }
    for(let i=0;i<2;i++){
      const u=(i?1:-1)*(w/2-.3);
      if(r()<.6){
        part(u,.6,.312,.54,1.2,.03,0x668180);part(u,1.32,.314,.54,.11,.031,0x9ca79b)
      }
    }
  }
  function debris(x,z,y,w,d,n){
    for(let j=0;j<n;j++){
      const h=rr(.04,.23);
      const xx=x+rr(-w,w)/2,zz=z+rr(-d,d)/2,rx=rr(.1,.45),rz=rr(.09,.39);
      if(h>.093)hull(xx,y+h*.54,zz,rx*1.28,h*1.08,rz*1.28);
      rock(xx,y+h*.34,zz,rx,h,rz,pick([0x8c644f,0xa1785d,0xc4b49b,0x706d5e,0x7d745f]));
    }
  }
  function ring(a,b,k,l,y,rate){
    for(let i=0;i<rate;i++){
      const span=rr(.08,.51),side=i%4;
      const x=side<2?rr(a,b):side===2?a:b,z=side<2?side===0?k:l:rr(k,l);
      rock(x,y-.13,z,span,rr(.06,.2),span*.69,rr(0,1)<.5?0x837564:0x95816d);
      if(i%3===0)bar([x,y-.12,z],[x+(side===2?.55:side===3?-.46:.03),y-.12-rr(0,.27),z+(side===0?.67:side===1?-.61:.02)],.038,rust)
    }
  }
  for(let n=0;n<2;n++){
    level=1+n;
    let y=n*6;
    const holes=n?[[78,88,35,43],[89,100.5,32.25,43],[47.6,51,24,27.2]]:[[80,87,36,42]];
    plate(X0,X1,Z0,Z1,y,.31,holes,n?0xc1b6a3:0xa29989);
    ring(...holes[0],y,58);
    if(n)ring(...holes[2],y,24);
    for(let j=0;j<12;j++){
      const xx=X0+dx*(j+.5);
      bay(xx,Z0,dx,6,y,pi,[3,7].includes(j)?'solid':j%3===1?'grid':'gap');
      const kind=n&&j===3||n&&j===4?'bridge':!n&&[1,5,9].includes(j)?'door':[0,2,7,11].includes(j)?'solid':j===6?'grid':'gap';
      bay(xx,Z1,dx,6,y,0,kind);
      if(j===3||j===8||j===10)debris(xx,47,y,dx,3.8,20);
    }
    for(let j=0;j<4;j++){
      const zz=Z0+dz*(j+.5);
      bay(X0,zz,dz,6,y,-pi/2,j===1?'open':j===3?'solid':'grid');
      bay(X1,zz,dz,6,y,pi/2,j===1||j===2?'open':j===0?'grid':'solid');
    }
    for(let i=1;i<12;i++){
      const x=X0+i*dx;
      for(let j=1;j<4;j++){
        const z=Z0+j*dz;
        if((x>77&&x<100.6&&z>32&&z<44)||(x>47&&x<51&&z<28))continue;
        contact(x,y,z,4.7,4.7);
        box(x,y+2.81,z,.61,5.63,.65,0xbab4a4,'poured');box(x,y+.22,z,1.04,.44,1.04,0x8b877b,'poured');
        box(x,y+5.25,z,1.1,.4,1.05,0x8e867c,'poured');
        const cc=pick([0x7b5b4b,0x5f8371,0x955734,0x5c827c]);
        box(x,y+1,z,.637,1.1,.68,cc);box(x,y+1.68,z,.633,.1,.677,cc);
        if(j>1 && i%4===0){
          const az=z+(j===2?1:-1)*.41;
          for(let k=0;k<4;k++)box(x,y+1.1+k*.217,az,.62,.207,.19,k%2?0x393433:0xba8134);
          box(x,y+2.42,az,.43,.52,.2,0x444e51,'tin');
          for(let u of [-.11,.11])box(x+u,y+2.43,az+.11,.065,.09,.04,u<0?0xc33819:0xba9450);
        }
        if((i+2*j+n)%5===0){
          tag(x+.327,y+1.82,z,.62,1.35,-pi*1.5);
          tag(x,y+2,z+.34,.62,1.45);
        }
      }
      if(n)level=3;
      if(x<47||x>51&&x<77||x>101)box(x,y+5.32,33.25,.48,.65,33,0x9b917e,'poured');
      else{
        box(x,y+5.3,20,.48,.65,6,0x9b917e,'poured');
        box(x,y+5.3,46.6,.48,.65,6.1,0x9b917e,'poured');
      }
      level=n+1;
    }
    if(n)level=3;
    for(const z of [25,33.25,41.5]){
      {box(29.7,y+5.36,z,30.5,.63,.38,0xa69b88,'poured');box(64,y+5.36,z,24,.63,.38,0xa69b88,'poured');box(107.3,y+5.36,z,12.4,.63,.38,0xa69b88,'poured')}
    }
    for(let i=0;i<6;i++){
      const z=18.1+i*.36;
      bar([14.9,y+4.72,z],[111,y+4.72,z],i%3===0?.21:.12,pick([iron,rust,0x8d3e2d]),true);
    }
    level=n+1;
    for(let i=0;i<50;i++){
      const x=rr(17,111),z=rr(18,47);
      if(x>76&&x<100&&z>30||x>46&&x<52&&z<28)continue;
      rock(x,y+.006,z,rr(.28,2.1),.027,rr(.45,1.2),pick([0x867c6e,0x908777,0x5d6656,0x707574]));
    }
  }
  level=1;
  turnStair(90.8,33,0,7.85,6,2.16,4.53);
  // Worn handling lane, corroded service ducts and remains of a trolley drive.
  for(let z of [34.5,40.2]){
    for(let i=0;i<34;i++){
      let x=16+i*1.77;
      if(r()>.14)box(x,.009,z,rr(.9,1.76),.018,.085,0xc1a462);
      if(r()>.5)box(x,.009,z-.28,rr(.6,1.66),.016,.035,0x594e41);
    }
    for(let h of [4.6,4.9])box(41.8,h,z,51,.058,.22,iron);
    box(41.8,4.75,z,51,.26,.075,rust);
    for(let x=22.54;x<67;x+=dx)box(x,4.93,z,.35,.29,.45,0x645346);
  }
  for(let x of [38.2,39.6])box(x,4.34,37.35,.27,.39,6.12,0xb96d25);
  box(38.9,4.04,39.55,1.72,.35,1.47,iron);
  for(let d of [-.22,.22]){
    bar([38.9+d,4.05,39.6],[38.9+d,3.54,39.6],.036,ash);
    box(38.9+d,3.42,39.6,.41,.27,.26,0x996c33);
  }
  for(let x of [18.8,24.5,27.2,38.8,46.6,55.6,67.1]){
    let z=rr(26,31);
    box(x,.09,z,1.48,.18,2.4,0x674f3d,'poured');
    for(let i=0;i<6;i++)box(x,.21,z-1+i*.4,1.42,.09,.31,0x766048);
    for(let i=0;i<2;i++)box(x-.42+i*.84,.44,z+.6,.63,.4,.61,0x988369,'tin');
    debris(x,z,0,3.3,4,13);
  }
  // One damaged riser-side and a deep saw-tooth jamb by the landing.
  for(let j=0;j<4;j++){
    box(87.96,1.9,32.2+j*.24,.44,3.8,.12,iron);
    box(88.03,.82,32.2+j*.24,.57,.6,.17,rust)
  }
  for(let x of [20.1,24.8,30.3]){
    box(x,.65,45,2.6,1.3,1.9,0x566357,'tin');box(x,1.44,45,2.7,.32,2,0x414844);
    cylinder(x,1.88,45,.58,.82,0x857451);cylinder(x,2.27,45,.69,.14,iron);
  }
  level=2;railX(89,100,32.24,6);railX(89,100,43,6);railZ(32.4,43,100.4,6);
  // Two unsealed roof shafts continue through the upper slab.
  level=3;plate(X0-.3,X1+.3,Z0-.35,Z1+.35,12,.31,[[46,53,22,28.5],[78,88,35,43]],0x878477);
  ring(78,88,35,43,12,30);
  for(let x of [21.5,35,63,73,104]){
    box(x,12.45,24.34,2.6,.9,2,0x804d39,'tin');box(x,12.98,24.34,3,.18,2.36,0x75463a);
    for(let j=0;j<3;j++)box(x,12.28+j*.21,25.35,2.3,.09,.04,0x352927);
  }
  for(let z of [Z0,Z1])box(64,12.14,z,99.5,.28,.22,con);
  for(let x of [X0,X1])box(x,12.14,33.25,.22,.28,33,con);
  // Enclosed corrugated steel gallery at +6m, clear passage beneath.
  level=1;
  for(let z of [53.5,67.7]){
    for(let x of [44.3,50.45]){
      contact(x,0,z,4.2,4.2);
      box(x,2.94,z,.29,5.88,.29,iron);box(x,.36,z,.85,.72,.84,0x7e7460,'poured');
      box(x,5.65,z,1.12,.18,.69,iron);
    }
    bar([44.3,3.95,z],[46,5.83,z],.18,iron);bar([50.45,3.95,z],[48.7,5.83,z],.18,iron);
  }
  level=2;
  for(let x of [44.2,50.55]){
    box(x,5.53,61.125,.32,.6,22.75,iron);
    box(x,6.58,61.125,.15,1.16,22.75,blue,'tin');
    box(x,9.3,61.125,.15,1.14,22.75,0x658fab,'tin');
    for(let j=0;j<7;j++){
      let z=49.75+j*3.25;
      box(x,7.95,z,.2,3.86,.13,rust);
      box(x,7.94,z+.6,.17,1.61,1.2,blue,'tin');
      box(x,7.94,z+3.03,.17,1.61,.44,blue,'tin');
      box(x,7.95,z+2,.09,1.61,.074,iron);
      box(x,8.77,z+2,.27,.12,1.65,iron);box(x,7.16,z+2,.27,.12,1.65,iron);
      box(x,6.85,z+.73,.19,1.34,.08,0x875843);
    }
  }
  box(47.375,5.87,61.125,6.75,.26,22.75,0x978573,'paving');
  for(let i=0;i<=7;i++){const z=49.75+i*3.25;box(47.375,9.74,z,6.82,.15,.13,rust);box(47.375,5.65,z,6.82,.2,.13,iron)}
  level=3;
  box(47.375,9.95,61.125,7,.21,22.83,0x75939d,'tin');

  // Boiler house. The cut in the curved shell is circular in plan at every aperture setting.
  const D=3.2;
  const span=28/3,zTop=72.5,archHeight=(z,mid)=>6+2*Math.cos(pi*(z-mid)/span);
  for(let n=0;n<3;n++){
    const z0=zTop+n*span,mid=z0+span/2,z1=z0+span;
    level=1;
    for(let x of [28,86.75])bay(x,mid,span,6,0,x===28?-pi/2:pi/2,n===1?'open':'gap');
    for(let k=0;k<=8;k++){
      const x=28+58.75/8*k;
      box(x,2.88,z0,.51,5.75,.54,con,'poured');box(x,.45,z0,.69,.9,.76,0x537564);
      if(n===0&&k>0)bay(x-58.75/16,z0,58.75/8,6,0,pi,k===3?'door':k%4===0?'solid':'gap');
      if(n===2&&k>0)bay(x-58.75/16,z1,58.75/8,6,0,0,k%3===0?'door':'gap');
      level=2;
      for(let a=0;a<8;a++){
        let z=z0+a*span/8,zz=z+span/8;
        bar([x,archHeight(z,mid)-.38,z],[x,archHeight(zz,mid)-.38,zz],.12,iron);
      }
      level=1;
    }
    level=2;
    box(57.375,5.79,z0,58.8,.34,.34,iron);
    level=3;
    const b=bucket('poured');
    function surf(x0,x1,x2,x3,z,zz){
      if(x0>x1+.00001||x2>x3+.00001)return;
      const left=(x0+x2)/2,right=(x1+x3)/2;
      const slices=Math.ceil((zz-z)/.095);
      for(let j=0;j<slices;j++) {
        const mz=z+(j+.5)*(zz-z)/slices;
        hull((left+right)/2,archHeight(mz,mid)-.065,mz,right-left,.13,(zz-z)/slices);
      }
      const o=b.p.length/3;
      for(let [x,zv] of [[x0,z],[x1,z],[x2,zz],[x3,zz]]){
        let sin=2*pi/span*Math.sin(pi*(zv-mid)/span),f=1/Math.sqrt(1+sin*sin),t=.5-.11*Math.abs(sin);
        b.p.push(x,archHeight(zv,mid),zv);b.n.push(0,f,sin*f);b.uv.push(x/5,zv/5);b.rgb.push(t,t*.976,t*.86);
      }
      b.idx.push(o,o+2,o+1,o+2,o+3,o+1);
    }
    const a=Array.from({length:29},(_,i)=>z0+i*span/28);
    if(n===1)for(let i=0;i<=42;i++)a.push(mid+Math.cos(i*pi/42)*D/2);
    if(!n)a.push(77.8);
    a.sort((x,y)=>x-y);
    for(let i=1;i<a.length;i++){
      const z=a[i-1],zz=a[i];if(zz-z<.00001)continue;
      if(n===1&&Math.abs((z+zz)/2-mid)<D/2){
        const off=k=>Math.sqrt(Math.max(0,D*D/4-(k-mid)**2)),p=off(z),q=off(zz);
        surf(28,67.75-p,28,67.75-q,z,zz);surf(67.75+p,86.75,67.75+q,86.75,z,zz);
      }else if(n===0&&zz<=77.8){
        surf(28,44,28,44,z,zz);surf(50.75,86.75,50.75,86.75,z,zz);
      }else surf(28,86.75,28,86.75,z,zz);
    }
    for(const x of [28,86.75]){
      for(let j=0;j<22;j++){
        let z=z0+(j+.5)*span/22,h=archHeight(z,mid)-6;
        box(x,5.98+h/2,z,.24,h,span/22+.004,wall,'brick');
      }
    }
    for(let side of [-.5,.5]){
      const z=mid+span*side;
      box(57.375,6.06,z,58.77,.16,.15,0x5d513e);
      for(let i=0;i<35;i++)rock(rr(28.6,86),6.2,z,rr(.22,1.3),rr(.04,.27),rr(.08,.38),pick([0x6a7647,0x718445,0x5c7624]));
    }
  }
  box(61,8.07,86.5,2.4,.16,2.1,0x766251,'tin');
  for(const z of [85.6,87.4])box(61,7.88,z,2.3,.28,.09,rust);
  for(let j=0;j<52;j++){
    const pt=a=>{let z=86.5+Math.sin(a)*D/2;return [67.75+Math.cos(a)*D/2,archHeight(z,86.5)-.08,z]};
    bar(pt(j*2*pi/52),pt((j+1)*2*pi/52),.2,0x776a57);
  }
  box(47.375,9.95,75.15,7,.21,5.34,0x7d9191,'tin');
  for(const x of [44.17,50.58])box(x,8.05,75.15,.22,3.7,5.33,blue,'tin');
  box(47.375,8.98,77.8,6.75,2,.19,blue,'tin');
  level=2;
  box(47.375,5.87,73.4,6.75,.26,1.8,0x897d6b,'paving');
  stair(43.95,75.7,3,6.8,3,1.5,16);box(50.98,5.89,74.28,.53,.22,4.38,con);
  level=1;
  stair(37.15,75.7,0,6.8,3,1.5,16);
  for(let x of [36,56,74]){
    const z=96;
    box(x,.34,z,8,.66,3.7,0x5e5945,'poured');
    bar([x-3.85,2.22,z],[x+3.85,2.22,z],3.02,0x87523b,true);
    for(let i of [-3.6,-2,2,3.6])bar([x+i-.09,2.22,z],[x+i+.09,2.22,z],3.16,iron,true);
    for(let i of [-2,1.6]){cylinder(x+i,4.13,z,.44,1.29,iron);cylinder(x+i,4.72,z,.58,.13,0x896c3d)}
    bar([x-3,4.74,z],[x+3,4.74,z],.41,rust,true);tag(x,2.08,z+1.6,5.2,2.7);
  }
  for(let k=0;k<11;k++)debris(rr(30,81),rr(93,100),0,4,2,10);
  // Lookout, 34 m. Open centre, exposed tie beams and a two-storey brick machine room.
  const xa=92.5,xb=108,za=81.75,zb=99;
  for(let n=0;n<6;n++){
    level=n===0?1:n===1?2:3;
    const h=n===5?4:6,y=6*n;
    for(const x of [xa,xb]){
      for(const z of [za,90.375,zb]){
        box(x,y+h/2,z,.85,h,.85,0xb5ab94,'poured');box(x,y+.22,z,1.06,.44,1.06,0x978773,'poured')
      }
      box(x,y+h-.42,90.375,.84,.83,17.26,0x968673,'poured');
      if(n<4)railZ(za+.5,zb-.5,x,y+h,0x705038);
    }
    for(const z of [za,zb]){
      box(100.25,y+h-.42,z,15.5,.83,.88,con,'poured');
      if(n<4){railX(xa+.54,98.1,z,y+h);railX(103,xb-.44,z,y+h)}
    }
    if(n<4){
      plate(xa,xb,za,zb,y+h,.29,[[95,105.5,84.25,96.5]],0x948975);
      if(n===0||n===2)for(let z of [za+.32,zb-.32])bar([93,y+.55,z],[95.12,y+h-.45,z],.18,iron);
    }
    if(n>=4) {
      for(let j=0;j<2;j++){
        const spanX=7.75,sZ=8.625;
        for(let x of [xa,xb])bay(x,za+(j+.5)*sZ,sZ,h,y,x===xa?-pi/2:pi/2,n===4&&j===0?'open':'gap');
        for(let z of [za,zb])bay(xa+(j+.5)*spanX,z,spanX,h,y,z===za?pi:0,n===4&&j?'open':'gap');
      }
      plate(xa-.25,xb+.25,za-.2,zb+.2,y+h,.32,n===4?[[96.5,104,86,95]]:[[97.7,102.8,88,92.9]],0x8c8778);
    }
    // Caged access up the north-east vertical.
    for(let z of [83.49,84.12])box(107.45,y+h/2,z,.066,h,.066,iron);
    for(let j=0;j<h/.35;j++)box(107.45,y+j*.35,83.8,.05,.05,.74,0xa7673a);
  }
  // 18 m fire escape.
  for(let n=0;n<3;n++){
    level=n+1;
    const y=n*6;
    for(let x of [124.5,137.75]){
      for(let z of [15,23.625,32.25])box(x,y+3,z,.72,6,.72,con,'poured');
      box(x,y+5.68,23.625,.62,.65,17.25,0xaa9581,'poured');
      if(x===137.75){
        for(let j=0;j<2;j++)bay(x,19.3125+8.625*j,8.625,6,y,pi/2,j?'grid':'solid');
      }
    }
    for(let z of [15,32.25])box(131.125,y+5.68,z,13.2,.65,.6,con,'poured');
    turnStair(126.9,17.7,y,8,6,2.38,7.15);
    plate(124.5,137.75,15,32.25,y+6,.27,[[125.24,136.59,17.7,29.61]],0x998e7c);
    railX(125,137.25,32,y+6);
    for(let z of [17.12,30])box(131.125,y+5.68,z,13.2,.38,.32,iron);
  }

  // Details
  // North loading yard and small outbuildings beyond the fence. Flat terrain
  // passes under their slabs, but never spans the underground service room.
  level=1;
  for(const [x,z,w,d,h] of [[-36,92,24,46,8],[54,-44,50,21,6],[162,-38,30,18,8],[226,43,35,63,12],[73,172,46,23,9]]){
    box(x,h/2,z,w,h,d,0xb58a6d,'brick');
    box(x,h+.18,z,w+.9,.36,d+.9,0x676758,'poured');
    for(let edge of [-1,1]){
      for(let j=2;j<w-1;j+=4){
        const xx=x-w*.5+j;
        box(xx,h*.64,z+edge*(d/2+.033),2.93,2.4,.066,0x364243,'tin');
        box(xx,h*.64,z+edge*(d/2+.09),.12,2.4,.06,0x8e8879);
        box(xx,h*.64,z+edge*(d/2+.09),2.93,.12,.06,0x8e8879);
      }
      box(x,h*.2,z+edge*(d/2+.058),4.2,h*.4,.116,0x4c5f58,'tin');
    }
    for(let j=1.3;j<w;j+=3.8)box(x-w*.5+j,h+.44,z,.18,.21,d,iron);
  }
  for(const [x,z,height] of [[-32,51,39],[-43,49,26],[233,8,24]]){
    cylinder(x,height/2,z,2.22,height,0x944f36);
    for(let i=0;i<5;i++){
      cylinder(x,height-.24-i*2.7,z,2.32,.42,iron);
      if(i%2)cylinder(x,height-1.6-i*2.7,z,2.23,2.4,0xcac0a6);
    }
    for(let j=0;j<height;j+=.55)box(x+2.32,j,z,.32,.052,.56,iron);
  }
  // Fragmented patches, deciduous shelterbelts and wet seams on the paving.
  const lay=(x,z,base,w,d)=>obj(sheet,x,base,z,w,d,1,0x888d87,'puddle',new Q().setFromAxisAngle(new V(1,0,0),-pi/2));
  for (const [x,z,w,d] of [[28,57,8,2.7],[64,59,3.8,1.2],[98,53,7,3.3],[121,60,4,1.8],[150,98,9,3.2],[32,102,12,2.6],[124,28,5,4.3],[57,22,8,3],[87,27,6,3]]){
    lay(x,z,.018,w,d);
  }
  for (const [x,z,w,d] of [[82,48,5,2],[97,73,4,3],[114,75,3,7],[119,87,3,6]]) lay(x,z,-3.564,w,d);
  for (const [x,z,w,d] of [[57,10,110,5],[120,109,42,6],[59,103.3,64,3.7],[60,51.3,86,1.7],[60,70.6,64,2.1],[12,32,1.4,35],[114.7,34,1.1,34],[28,88,2,32],[86.6,90,2,16],[126,32.4,6,1.7],[90.8,90,1.2,21],[150,31,9,53],[166,63,8,87]]) {
    for(let i=0;i<Math.sqrt(w*d)*11;i++){
      const tx=x+rr(-w,w)/2,tz=z+rr(-d,d)/2;
      if(tz>49&&tz<71&&tx>42&&tx<52 || tx>19&&tx<32&&tz<52&&tz>48)continue;
      const ht=rr(.16,.88),a=r()*pi,c=pick([0x8d9d4c,0x77873e,0x768547,0x8f9445,0xd7b775]);
      for(let b of [a,a+1.57])obj(sheet,tx,ht*.46,tz,ht*2.4,ht,1,c,'rushes',rot(b));
    }
  }
  // The perimeter trees are intentionally not walls. Each trunk, however,
  // remains a real obstacle beyond the main compound.
  for(let i=0;i<520;i++){
    const a=rr(0,2*pi),x=82+Math.cos(a)*rr(118,228),z=61+Math.sin(a)*rr(94,187);
    const h=rr(5,20);
    const c=pick([0x587235,0x739449,0x6a8a43,0x587446,0x406433,0x36592d]);
    if(x<-15&&x>-60&&z>32&&z<121 || z<-19&&z>-70&&x>18&&x<195 ||
       x>194&&x<259&&z>-10&&z<81 || z>145&&z<197&&x>32&&x<117) continue;
    box(x,h*.35,z,h*.036,h*.7,h*.036,0x5d503b);
    rock(x,h*.58,z,h*.19,h*.244,h*.21,c);
    for(let j=0;j<3;j++)obj(sheet,x,h*.67,z,h*.68,h*.84,1,c,'leaves',rot(j*pi/3));
  }

  for (let x of [18.4,34.9,68.1,76.45,109.6]) {
    const sign=x===34.9||x===76.45;
    if(sign)obj(sheet,x,3.2,49.973,2.45,1.5,1,0xffffff,'notice');
    for(let j=0;j<6;j++){
      const xx=x+rr(-2.2,2.2),h=rr(.88,sign?2.1:5);
      obj(sheet,xx,5.48-h/2,50.106,rr(.84,3.21),h,1,pick([0x628440,0x6a853a,0x436527]),'vine');
    }
  }
  for(let x=15;x<112;x+=8.29){
    for(let y of [5.36,11.36]){
      obj(sheet,x-.55,y-1.49,50.113,1.13,3,1,0xffd5ab,'runoff');
      obj(sheet,x-.55,y-1.49,16.393,1.13,3,1,0xffd5ab,'runoff',rot(pi));
    }
    for(let j=0;j<3;j++){
      const h=rr(.39,1.65);
      obj(sheet,x+rr(.25,7.88),12.07-h/2,50.22,rr(.8,2.2),h,1,0x63814d,'vine');
    }
  }
  for(let x of [44.2,50.55]){
    const facing=x<47?-1:1;
    for(let j=0;j<7;j++){
      obj(sheet,x+facing*.103,9.25,50.72+j*3.25,2.3,1.1,1,0xe29d74,'runoff',rot(facing*pi/2));
      if(j%3!==0){
        const h=rr(1.24,2.8);
        obj(sheet,x+facing*.19,5.84-h/2,50.55+j*3.25,1.46,h,1,0x72954a,'vine',rot(facing*pi/2));
      }
    }
  }

  // Sleeved expansion joint, service ladder, external steam pipes.
  for(const z of [53.5,67.7]){
    for(const x of [44.3,50.45]){
      for(let k=0;k<4;k++){
        box(x,.9+k*1.35,z,.4,.13,.43,0x744432);
        box(x+.21,.9+k*1.35,z,.08,.08,.1,iron);
      }
    }
  }
  for(const z of [54,54.64])box(50.84,2.93,z,.065,5.86,.065,rust);
  for(let j=1;j<17;j++)box(50.84,j*.34,54.32,.08,.055,.73,iron);
  for(let z of [18,18.55]){
    bar([16,3.51,z],[112,3.51,z],.3,z===18?0x773b24:0xa4875f,true);
    for(let k=0;k<17;k++)bar([18+k*5.7,3.51,z],[18.2+k*5.7,3.51,z],.39,iron,true);
  }
  for(let z of [25,33.25,41.5]){
    for(let x of [22.56,39.12,64,72.3,105.45]){
      box(x,4.84,z,1.47,.16,.49,0x65594b);
      box(x,4.738,z,1.24,.058,.26,0xd2c7a6,'lit');
    }
  }
  // Small-cell glazing on the west wall is a separate line for 75 mm builds.
  for(let [x,z,angle] of [[14.25,17.22,-pi/2],[113.17,16.75,pi]]){
    const sn=Math.sin(angle),cs=Math.cos(angle);
    obj(sheet,x+sn*.33,3.2,z+cs*.33,.56,.52,1,0xf5cfa5,'notice',rot(angle));
  }

  const finishing=[];
  for(const [name,b] of G){
    const geo=new T.BufferGeometry();
    for(const [key,attrs,stride] of [['position',b.p,3],['normal',b.n,3],['color',b.rgb,3],['uv',b.uv,2]]){
      if(attrs.length)geo.setAttribute(key,new T.Float32BufferAttribute(attrs,stride));
    }
    geo.setIndex(b.idx);geo.computeBoundingSphere();
    const settings={vertexColors:true,side:T.DoubleSide,map:textures[b.kind]?.tx||null};
    const cut=['leaves','rushes','vine','paint','puddle','mural'].includes(b.kind);
    const wet=b.kind==='puddle', drip=b.kind==='runoff'||b.kind==='contact';
    const m=b.kind==='lit'?new T.MeshBasicMaterial(settings):new T.MeshStandardMaterial({
      ...settings,roughness:wet?.12:.89,metalness:wet?.45:b.kind==='tin'?.18:.016,
      alphaTest:cut?.43:0,transparent:drip,depthWrite:!drip
    });
    if (['poured','paving','brick','tin','earth'].includes(b.kind) && m.map) {
      m.bumpMap=m.map;
      m.bumpScale=b.kind==='brick'?.036:.019;
    }
    const mesh=new T.Mesh(geo,m);mesh.name='mill-'+name;mesh.receiveShadow=mesh.castShadow=b.kind!=='paint'&&b.kind!=='lit';
    if (b.kind==='contact') {
      mesh.renderOrder=1;mesh.material.forceSinglePass=true;
    }
    if (drip || wet || b.kind==='rushes' || b.kind==='mural') mesh.castShadow=false;
    if (drip || b.kind==='rushes' || b.kind==='vine') finishing.push(mesh);
    levels[b.level].add(mesh);
  }
  G.clear();
  for(let g of [cube,bush,sheet,tube])g.dispose();
  function setQuality(q) {
    for(const mesh of finishing) mesh.visible=q!=='low';
  }
  setQuality(quality);
  unique.clear();
  return { setQuality };
}

// Camera clearance only. Solids remain the authority for SITL collisions.
export function millGrade(x,z,y=0) {
  if (x>=123 && x<=142 && z>=82 && z<=90.1) return (x-142)*3.6/19;
  if (x>=80 && x<=87 && z>=36 && z<=42 ||
      x>=82.7 && x<=90.2 && z>=60.7 && z<=63.7 ||
      x>=99.7 && x<=103 && z>=67 && z<=70.5 ||
      x>=113.8 && x<=117.5 && z>=76 && z<=80) return -3.6;
  if (y<0 && (x>=75.5 && x<=91.5 && z>=34.4 && z<=80 ||
      x>=91.5 && x<=117.5 && z>=66.5 && z<=80 ||
      x>=113 && x<=123 && z>=73.7 && z<=90.1)) return -3.6;
  return 0;
}
