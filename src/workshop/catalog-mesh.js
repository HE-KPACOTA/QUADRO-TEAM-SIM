import * as T from 'three';
import {buildModel} from './parts/geometry.js';

// The three-dimensional catalogue uses physical envelopes where specified;
// temporary display proportions fill in missing dimensions. Local axes and
// units follow the native fleet (input mm, rendered groups in metres).
const TAU=Math.PI*2,side=[-1,1],px=0.001;
const base={
 // motor base, bell diameter, rotor diameter, lens pivot Y/Z/width/tilt, battery width/height/length/installation surface
 'type-r':[-4.5,26,127,5,-29,16.8,23,35,31,66,-16.5],
 void:[-4.5,27,127,5,-26,16.8,23,35,31,66,-16.5],
 pyro:[-.1,16.8,76.2,13,-24,13.7,27,24,16,40,-7],
 vader:[2,32,177.8,6,-58,20,40,32,12,46,-16],
 moth26:[-5.8,9.4,40,10.15,-7.65,13.9,25,12,7,36,-6.5],
 solovey:[-9.95,17,62,0,-56.2,16,12,23.6,17.4,58,13.2]
};
// Keep the factory finishes when only the mounting point changes.
const paint={
 'type-r':['#26232a','#ff8a08',.87],void:['#6736a5','#9b85bd',.43],
 pyro:['#0bb8b4','#7d838b',.53],vader:['#232933','#454954',.88],
 moth26:['#e72e1d','#eeeae0',.78],solovey:['#09636a','#c0e808',.97]
};
const lim=(n,f,min=.05,max=600)=>Number.isFinite(+n)&&+n>=min&&+n<=max?+n:f;
const color=(p,defaultColor)=>/^#[0-9a-f]{6}$/i.test(p?.color)?p.color:defaultColor;
const shape=(k,cb)=>buildModel(g=>{g.slot(k);cb(g)},{} )[k];
export function rigFor(id,stock,selected,cap){
 const [footY,bell,disc,cy,cz,cw,tilt,bw,bh,bl,surface]=base[id];
 const {frame:f,motor:m,prop,bat,cam}=selected;
 const hard=stock.prop.children.filter(o=>o.isGroup).map(o=>o.position.clone().multiplyScalar(1000).toArray());
 const nominal=2*Math.hypot(hard[0][0],hard[0][2]);
 const span=lim(f?.wheelbase,nominal,25,800);
 const trueX=f&&(/true.?x|fairy|meteor/i.test(f.name+' '+f.summary));
 const motorD=lim(m?.width,lim(m?.length,bell,3,100),3,100);
 const propD=lim(prop?.diameter,disc,6,400);
 const propY=m?.height?footY+lim(m.height*.679,hard[0][1]-footY,2,100):hard[0][1];
 const sx=Math.abs(hard[0][0])*span/nominal,sz=Math.abs(hard[0][2])*span/nominal;
 const diag=span/Math.sqrt(8);
 const ax=trueX?diag:f?.width&&f?.length?span*.5*Math.sin(Math.atan2(f.width,f.length)):sx;
 const az=trueX?diag:f?.width&&f?.length?span*.5*Math.cos(Math.atan2(f.width,f.length)):sz;
 const nodes=hard.map(([x,y,z])=>[Math.sign(x)*ax,propY,Math.sign(z)*az]);
 const wh=lim(cam?.width,cw,2,100),ht=lim(cam?.height,wh,2,100);
 const capRatio=bat?.cap>0?Math.pow(bat.cap/cap,.57):1;
 const pack={w:lim(bat?.width,bw,2,200),h:lim(bat?.height,bh,1,200),l:lim(bat?.length,bl*capRatio,3,400)};
 pack.y=surface+(id==='solovey'?1:-1)*pack.h/2;
 const [metal,blade,opacity]=paint[id];
 return {nodes,footY,span,motorD,propD,propY,id,pack,cam:{cy,cz,cw:wh,ch:ht,tilt},hard,
  stockMotor:{color:metal},stockProp:{color:blade,blades:3,opacity}};
}
function decal(target,caption,pos,w,h,rotation,ink='#fff',accent='#ec2038'){
 if(!caption||typeof document==='undefined')return;
 const canvas=document.createElement('canvas');
 canvas.width=512;canvas.height=164;
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 ctx.fillStyle=accent;ctx.fillRect(0,5,12,146);
 ctx.fillStyle=ink;ctx.font='italic 900 68px Arial,sans-serif';
 ctx.fillText(String(caption[0]).slice(0,22),30,72,468);
 ctx.fillStyle=accent;ctx.font='bold 54px Arial,sans-serif';ctx.fillText(String(caption[1]).slice(0,23),30,142,471);
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const label=new T.Mesh(new T.PlaneGeometry(w*px,h*px),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,alphaTest:.02}));
 label.rotation.set(...rotation);label.position.fromArray(pos).multiplyScalar(px);
 label.userData.slot=target.name;target.add(label)
}
function plate(g,mat,points,holes,y,h,k) {
 const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));
 for(const [x,z,r] of holes){
  const cut=new T.Path();cut.absarc(x,-z,r,0,TAU,true);shape.holes.push(cut)
 }
 const geo=new T.ExtrudeGeometry(shape,{depth:h,bevelSize:.28*k,bevelThickness:.19*k,bevelSegments:1,curveSegments:8});
 g.mesh(mat,geo.rotateX(-Math.PI*.5),[0,y,0])
}
function bolt(g,x,y,z,k){
 g.cyl(0x858f99,[x,y,z],2.08*k,1.12*k,2.1*k,12);
 g.cyl(0x0d1117,[x,y+.56*k,z],1.13*k,.12*k,1.1*k,6)
}
export function frameMesh(p,rig){
 const {nodes,span,footY,id,motorD,propD,cam}=rig;
 const plastic= /meteor|whoop|duct|пластик|защит/i.test(p.name+' '+p.summary)||span<93;
 const k=Math.max(.31,Math.min(span/200,1.7)),s= Math.min(k,1.16);
 const accent=color(p,plastic?'#41c3ab':/fairy/i.test(p.name)?'#bd355e':/mk5/i.test(p.name)?'#636587':'#008eb8');
 const clear=lim(p.mount,span>136?30.5:20,6,80);
 const width=Math.max(clear*.5+3*s,Math.min(23,span*.115));
 const y=footY-(plastic?1.6:4.7*k);
 const top=y+lim(p.height,33*s+4,4,80)-2*s;
 const rear=Math.max(Math.abs(cam.cz),28*k),front=Math.max(Math.abs(cam.cz),24*k);
 const model=shape('frame',g=>{
  const carbon=g.mat(0x232934,.48,.28),shell=g.mat(accent,.39,.2),black=0x141820;
  if(plastic){
   const r=Math.max(2,Math.min(Math.abs(nodes[0][2])-.6,Math.abs(nodes[0][0])-.6,propD/2+2.6*k+1.5));
   const h=Math.min(r*.31,4.7*k+3.45),t=Math.max(.7,r*.042);
   const profile=[[r-t,-h/2],[r,-h/2],[r+t*.3,h*.35],[r+t*.6,h/2],[r-t*.74,h/2],[r-t,-h/2]];
   for(const [x,py,z] of nodes){
    g.mesh(shell,new T.LatheGeometry(profile.map(a=>new T.Vector2(...a)),64),[x,py,z]);
    g.cyl(shell,[x,footY-.64,z],motorD*.545,1.29);
    for(let i=0;i<4;i++){
     const a=i*Math.PI*.5+.09,point=(r,y)=>[x+r*Math.cos(a),y,z+r*Math.sin(a)];
     g.tube(shell,[point(1,y+1),point(.81*r,y+1.8),point(.98*r,py-h*.34)],.037*r);
    }
    g.bar(shell,[0,y,0],[x,footY-1,z],7*k,5*k,1.35*k);
    for(const [a,b] of [[x,0],[0,z]])g.bar(shell,[a,rig.propY-.82,b],[(a||x)*.2+a*.8,rig.propY-.82,(b||z)*.2+b*.8],4*k,5.75*k,.63*k)
   }
   for(const a of side)for(const d of side){
    const x=a*clear/2,z=d*clear/2;
    g.cyl(shell,[x,y/2,z],4.6*k,Math.abs(y)+1.4);
    g.cyl(black,[x,1.2,z],2.33*k,.8,2.33*k,8)
   }
   for(const a of side){
    g.tube(shell,[[a*clear/2,.7,-clear/2],[a*cam.cw*.56,cam.cy+2,cam.cz],[a*7,cam.cy+cam.ch*.66,cam.cz+9],[a*clear/2,1.1,clear/2]],1.35);
    g.bar(shell,[a*clear/2,0,-clear/2],[a*clear/2,0,clear/2],1.7,2.7,.3);
   }
   g.tube(shell,[[-cam.cw*.57,cam.cy,cam.cz],[0,cam.cy+cam.ch*.74,cam.cz+2],[cam.cw*.57,cam.cy,cam.cz]],1.31);
   return
  }
  for(const [x,,z] of nodes){
   if(id==='solovey'&&p.variant){
    const r=Math.min(Math.abs(x)-.3,Math.abs(z)-.3,propD/2+3.45);
    for(const sy of [footY-1,rig.propY+6])g.mesh(shell,new T.TorusGeometry(r,1.71,8,56),[x,sy,z]).rotation.x=Math.PI*.5;
    const n=p.variant===1?20:32;
    for(let i=0;i<n;i++){
     const a=TAU*i/n,rx=x+r*Math.sin(a),rz=z+r*Math.cos(a);
     g.box(shell,[rx,(footY+rig.propY+5)/2,rz],[1.68,rig.propY-footY+7,2.1],.34).rotation.y=a
    }
   }
   const d=Math.hypot(x,z),along=(t,sy=footY,offset=0)=>[x*t+offset*z/d,sy,z*t-offset*x/d];
   const wide=(p.variant===1?10:13.6)*k;
   g.bar(carbon,along(.08,(y+footY)/2),along(1,(y+footY)/2),wide,footY-y,.86*k);
   g.bar(black,along(.14,footY+.21),along(.91,footY+.21),wide*.85,.6*k);
   for(const change of side)g.bar(shell,along(.42,footY+.64,change*wide*.305),along(.74,footY+.64,change*wide*.305),.84*k,.37*k);
   g.cyl(carbon,[x,(y+footY)/2,z],motorD*.49,footY-y,motorD*.47,28);
   for(let j=0;j<4;j++){
    const a=TAU*(j+.5)/4,dx=motorD*.292*Math.cos(a),dz=motorD*.292*Math.sin(a);
    g.cyl(0x11151c,[x+dx,footY+.01,z+dz],1.78*k,.26*k,1.78*k,12);
   }
   for(const mult of [.31,.77])g.box(black,along(mult,footY+.75),[wide+1.1*k,2.3*k,3.8*k],.5*k).rotation.y=Math.atan2(x,z)
  }
  const hw=width,waist=hw*.79,fy=y-3.4*s;
  const frontZ=-front*.83,backZ=rear*.83,postX=Math.min(hw-3*s,cam.cw*.5+4*s);
  const corners=[[-hw+2*s,-front],[hw-2*s,-front],[hw,-front*.7],[waist,-front*.4],[waist,rear*.4],[hw,rear*.7],[hw-2*s,rear],[-hw+2*s,rear],[-hw,rear*.7],[-waist,rear*.4],[-waist,-front*.4],[-hw,-front*.7]];
  const holes=[];
  for(const a of side)for(const b of side){
   const x=a*postX,z=b>0?backZ:frontZ;
   const h=top-y;
   g.cyl(shell,[x,y+h*.5,z],2.25*s,h);
   g.cyl(black,[x,y+h*.5,z],2.47*s,.54*h,2.47*s,10);
   g.cyl(shell,[x,top-3.4*s,z],3.7*s,5.71*s);
   bolt(g,x,top+2.76*s,z,s);
   bolt(g,x,fy-.21,z,s);
   const mx=a*clear*.5,mz=b*clear*.5;
   if(Math.abs(mz)<Math.min(rear,front)*.84&&Math.abs(mx)<hw-1.6*s)holes.push([mx,mz,1.44*s]);
   g.cyl(0xc0ad67,[mx,y+3.45*s,mz],1.74*s,7.8*s,1.74*s,8)
  }
  plate(g,carbon,corners,holes,fy,3*s,s);
  const ports=[[-waist*.57,0,Math.abs(waist)*.134],[waist*.57,0,Math.abs(waist)*.134]];
  if(p.variant===1)ports.push([0,-front*.43,front*.115],[0,rear*.43,rear*.115]);
  plate(g,carbon,corners,ports,top,2.1*s,s);
  for(const a of side){
   g.bar(shell,[a*waist*.90,top+2.53*s,-front*.37],[a*waist*.90,top+2.53*s,rear*.37],1.15*s,.42*s);
   g.box(shell,[a*(cam.cw*.5+1.6*s),cam.cy,cam.cz+2.7*s],[2.5*s,cam.ch*1.14,10*s],s);
   g.tube(black,[[a*postX,cam.cy,frontZ],[a*(cam.cw*.5+1.6*s),cam.cy,cam.cz+2.7*s]],1.75*s)
  }
 });
 if(!plastic)decal(model,[p.brand||'QUADRO',p.name], [0,top+2.38*s,-front*.29],width*1.12,width*.40,[-Math.PI*.5,0,Math.PI],'#e8eef4',accent);
 return model
}
export function cameraMesh(p,rig){
 const {cy,cz,cw:w,ch:h,tilt}=rig.cam;
 const l=lim(p.length,w,3,150);
 const trim=color(p,p.system==='HDZero'?'#345874':'#bc511e');
 const root=shape('cam',g=>{
  const ink=g.mat(0x12161a,.44,.28),colored=g.mat(trim,.37,.29),d=Math.min(h,w);
  const body=.51*l;
  g.box(ink,[0,0,0],[w,h,body],.08*d);
  g.box(colored,[0,0,-body*.46],[w*.965,h*.963,l*.123],.055*d);
  const ring=(m,rad,z,t)=>g.cyl(m,[0,0,-l*z],d*rad,l*t,d*rad,42).rotation.x=Math.PI*.5;
  ring(ink,.458,.344,.19);ring(0x5d5f64,.392,.45,.045);
  ring(ink,.388,.545,.18);ring(colored,.355,.633,.032);
  ring(ink,.347,.66,.044);ring(0x111623,.303,.694,.055);
  const glass=g.mat(0x263967,.095,.43);
  const lens=g.mesh(glass,new T.SphereGeometry(d*.251,36,16),[0,0,-l*.70]);
  lens.scale.z=l*.045/(d*.251);
  ring(0x080c19,.155,.746,.005);
  for(let i=0;i<32;i++){
   const a=TAU*i/32;
   g.box(0x262b35,[d*.387*Math.sin(a),d*.387*Math.cos(a),-l*.539],[d*.039,d*.034,l*.137],d*.008).rotation.z=-a
  }
  for(const a of side)for(const b of side){
   g.cyl(0x999fad,[a*w*.402,b*h*.402,-l*.552/2],.039*d,.042*l,.039*d,8).rotation.x=Math.PI*.5;
   g.cyl(0x14181e,[a*w*.402,b*h*.402,-l*.299],.017*d,.017*l,.017*d,6).rotation.x=Math.PI*.5;
  }
  g.mesh(0xbde2ff,new T.SphereGeometry(.041*d,12,6),[d*.139,d*.074,-l*.75]);
  g.mesh(0x91acc7,new T.SphereGeometry(.021*d,12,6),[-d*.124,-d*.109,-l*.749]);
  g.box(0x2e3337,[0,h*.18,l*.253],[.67*w,.24*h,.041*l],d*.015);
  for(let i=0;i<10;i++)g.box(0xf6c783,[(i-4.5)*w*.058,h*.18,l*.28],[w*.033,h*.16,l*.021]);
 });
 for(const o of root.children){o.geometry.rotateX(tilt*Math.PI/180);o.geometry.translate(0,cy*px,cz*px)}
 return root
}
export function batteryMesh(p,rig,cells){
 const {w,h,l,y}=rig.pack,k=Math.max(.38,Math.min(w,h*1.5)/35),n=Math.max(1,Math.min(12,Math.floor(lim(p.cellsMax,cells,1,12))));
 const accent=color(p,/lava/i.test(p.name)?'#ff521d':/tattu/i.test(p.brand)?'#e5ba21':'#269fd0');
 const root=shape('bat',g=>{
  const face=g.mat(0x212733,.38,.28),ink=g.mat(0x0e1118,.5,.15),paint=g.mat(accent,.33,.13);
  g.box(face,[0,y,0],[w,h,l],k*2.7);
  for(const s of side){
   const z=s*(l*.5-3.55*k);
   g.box(ink,[0,y,z],[w+.33*k,h+.42*k,k*7.9],1.5*k);
   g.box(paint,[0,y,s*(l*.5-8*k)],[w+.32*k,h+.4*k,k*1.89],k*.35);
   for(let j=0;j<n;j++)g.box(0x464d57,[s*w*.498,y+(j-(n-1)*.5)*h/n,0],[.67*k,h/n*.88,l*.71],.29*k);
   g.box(face,[s*(w*.5+.31*k),y,0],[.6*k,h*.88,l*.697],.2*k);
   g.box(paint,[s*(w*.5+.7*k),y-h*.328,0],[.3*k,h*.058,l*.68]);
   for(let j=0;j<3;j++)g.box(paint,[s*(w*.5+.77*k),y+h*.335,l*(.28-j*.055)],[.31*k,h*.146,l*.028]).rotation.x=.29
  }
  const lineD=n===1?.71:2.02*k;
  const end=l*.5+14*k;
  for(const a of side){
   g.tube(a===1?0xc5291c:ink,[[a*w*.175,y,l*.48],[a*w*.155,y,l*.5+9*k],[a*3.1*k,y+4.5*k,end+3*k],[a*3.1*k,y+14*k,end]],lineD,12)
  }
  const c=n===1?0xe4eff7:0xffb620;
  g.box(ink,[0,y+14*k,end],[15*k,k*7,k*8],k*1.55);
  g.box(c,[0,y+20*k,end],[15*k,k*9.3,k*8],k*1.4);
  for(const sx of side){
   g.cyl(ink,[sx*3*k,y+24.7*k,end],2.45*k,k*.31,2.45*k,18);
   g.cyl(0xd0a134,[sx*3*k,y+24.82*k,end],1.92*k,k*.39,1.92*k,18)
  }
  if(n>1){
   for(let j=0;j<n+1;j++){
    const x=-(w*.5)+(j+1)*1.48*k;
    g.tube(j===0?0xad0f19:0x242733,[[x,y-h*.20,l*.48],[x+2*k,y-h*.34,l*.5+6*k],[x+1.4*k,y-h*.27,l*.5+15*k]],.49*k)
   }
   g.box(0xdfded5,[-w*.5+(n+4)*.79*k,y-h*.27,l*.5+16*k],[(n+2)*1.56*k,k*4,k*6],k*.38)
  }
  const shift=-l*.225;
  g.box(ink,[0,y,shift],[w+k*2.8,h+2.9*k,8*k],k*1.34);
  g.box(0x454954,[0,y-h*.5-k,shift],[w*.86,1.5*k,8*k],.56*k)
 });
 for(const a of side)decal(root,[p.brand||'QUADRO',n+'S  '+(p.cap||'')+' mAh'],[a*(w*.5+.71*k),y+.025*h,.087*l],l*.434,Math.min(h*.45,l*.16),[0,a*Math.PI*.5,0],'#ecf3f6',accent);
 decal(root,[n+'S  '+(p.cap||'')+' mAh',p.name],[0,y-h*.5-.09*k,l*.061],w*.83,Math.min(w*.306,l*.23),[Math.PI*.5,0,Math.PI],'#fff',accent);
 return root
}
export function motorMesh(p,rig){
 const {nodes,footY:y,motorD:d,propY}=rig;
 const h=propY-y,r=d*.5;
 const tint=color(p,/xing/i.test(p.name)?'#353845':/speedx/i.test(p.name)?'#64377d':/0802/i.test(p.name)?'#c4243b':'#08788e');
 const shaftR=lim(p.shaft,.15*d,.2,16)*.5;
 const body=shape('motor',g=>{
  const enamel=g.mat(tint,.32,.5),ink=g.mat(0x171b23,.38,.35),copper=g.mat(0xce6520,.3,.44),wire=g.mat(0xf79641,.31,.40),alloy=g.mat(0xb2b9c9,.26,.66);
  for(const [x,py,z] of nodes){
   const y=py-h;const at=(a,dist,t)=>[x+Math.sin(a)*r*dist,y+h*t,z+Math.cos(a)*r*dist];
   const band=(m,rad,t,height,rr=rad,n=36)=>g.cyl(m,[x,y+h*t,z],r*rad,h*height,r*rr,n);
   band(ink,.958,.074,.148,.78);
   band(enamel,.945,.151,.035);
   band(copper,.788,.267,.23);
   for(let j=0;j<12;j++){
    const a=TAU*j/12;
    g.cyl(copper,at(a,.696,.249),.196*r,.196*h,.196*r,12);
    for(const t of [.18,.213,.246,.279,.312])g.cyl(wire,at(a,.696,t),.205*r,.018*h,.205*r,9)
   }
   band(ink,.999,.358,.065,.982);
   band(enamel,1,.528,.313,1,44);
   band(ink,.968,.692,.028,.999,44);
   band(enamel,.968,.726,.046,.967);
   band(ink,.595,.731,.081);
   band(enamel,.329,.838,.217,.485);
   band(ink,.293,.943,.037,.318);
   band(alloy,.274,.965,.026,.29);
   const maxHeight=lim(p.height,h*1.24,h,h*2.6);
   g.cyl(alloy,[x,y+(maxHeight+h*.96)*.5,z],shaftR,maxHeight-h*.96,shaftR,28);
   for(let j=0;j<9;j++){
    const a=j*TAU/9;
    g.bar(enamel,at(a-.21,.24,.82),at(a,.922,.754),r*.161,h*.113,.046*r);
    g.cyl(copper,at(a+.264,.699,.773),.145*r,.055*h,.16*r,12);
    g.cyl(wire,at(a+.264,.716,.808),.11*r,.033*h,.135*r,12);
    g.box(ink,at(a,.998,.52),[r*.166,h*.196,.008*r],0,[0,a,0]).rotation.y=a
   }
   for(let j=0;j<4;j++){
    const a=(j+.5)*TAU/4;
    g.cyl(ink,at(a,.703,.023),.185*r,.069*h,.185*r,12);
    g.cyl(alloy,at(a,.703,.006),.127*r,.055*h,.127*r,6)
   }
   const cable=Math.atan2(-x,-z),n=rig.nodes.length===1?2.15:2.88;
   for(const dx of [-.095,0,.095])g.tube(ink,[at(cable+dx*1.38,.69,.07),at(cable+dx,1.52,.04),at(cable+dx*.61,n,.052)],r*.059,8)
  }
 });
 for(const [x,py,z] of nodes){
   const a=Math.atan2(x,z),y=py-h;
   decal(body,[p.brand||'QUADRO',(p.kv||'')+' KV'],[x+Math.sin(a)*r*1.004,y+h*.54,z+Math.cos(a)*r*1.004],r*.95,h*.268,[0,a,0],'#eef2f8','#fbce6f')
 }
 return body
}

export function propMesh(p,rig){
 const d=rig.propD,r=.5*d,b=Math.max(1,Math.min(12,Math.round(Number(p.blades)||3)));
 const hue=color(p,/1610|Flash/i.test(p.name)?'#eb5162':/51433/i.test(p.name)?'#ffa72e':/1614/i.test(p.name)?'#f2e7d2':'#24c8cb');
 const result=shape('prop',g=>{
  for(const [x,y,z] of rig.nodes){
   g.rotor([x,y,z],r,hue,b,p.opacity??.885);
   const bore=lim(p.shaft,d*.04,.3,d*.114);
   g.cyl(0x151a21,[x,y+r*.092,z],bore*.5,.014*r,bore*.5,20);
   for(let i=0;i<b;i++){
    const a=i*TAU/b;
    g.cyl(hue,[x+r*.078*Math.cos(a),y+r*.035,z+r*.078*Math.sin(a)],r*.018,r*.015,r*.018,10)
   }
  }
 });
 // Give each catalogue pitch a distinct blade sweep and twist. This is a
 // visual envelope; no lift or efficiency is inferred from this drawing.
 const modified=new Set(),pitch=lim(p.pitch,Math.max(1,d/41),.1,14)*25.4/d;
 result.traverse(o=>{
  if(!o.isMesh||!o.parent.isGroup||o.parent===result||modified.has(o.geometry))return;
  const g=o.geometry;modified.add(g);
  const a=g.attributes.position;
  const chord=(p.variant===1?.71:p.variant===2?1.26:1)*Math.pow(3/b,.46);
  const bend=T.MathUtils.clamp((pitch-.61)*.47,-.25,.36),hand=Math.sign(o.parent.position.x*o.parent.position.z)||1;
  for(let i=0;i<a.count;i++){
   const z=a.getZ(i),t=z/(r*.001),x=a.getX(i),y=a.getY(i);
   const u=hand*(.13*t*t-.02*t)*r*.001;
   a.setXYZ(i,u+(x-u)*chord+hand*(.012*t*t*r*.001),y+hand*(x-u)*bend*(1.3-.56*t),z)
  }
  g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
 });
 return result
}
