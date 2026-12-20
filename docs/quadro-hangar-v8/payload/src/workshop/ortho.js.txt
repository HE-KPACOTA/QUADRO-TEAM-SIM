// Orthographic CPU renderer for STL cards and browsers without WebGL.
// Input is flat xyz triangles. Layer clipping uses the physical Z of each sample.
let cache = new WeakMap()
function project(points) {
  let s=cache.get(points)
  if (s) return s
  const p=new Float32Array(points.length),n=points.length
  const yaw=0, pitch=Math.PI*.5, cy=Math.cos(yaw),sy=Math.sin(yaw), cp=Math.cos(pitch),sp=Math.sin(pitch)
  let a=Infinity,b=Infinity,c=Infinity,A=-Infinity,B=-Infinity,C=-Infinity,volume=0
  for(let i=0;i<n;i+=3) {
    const x=points[i],y=points[i+1],z=points[i+2],u=x*cy+y*sy,v=x*sy-y*cy,w=v*sp-z*cp,d=v*cp+z*sp
    p[i]=u;p[i+1]=w;p[i+2]=d
    if(u<a)a=u;if(u>A)A=u;if(w<b)b=w;if(w>B)B=w;if(z<c)c=z;if(z>C)C=z
  }
  for(let i=0;i+8<n;i+=9) {
    const x=points[i],y=points[i+1],z=points[i+2],x1=points[i+3],y1=points[i+4],z1=points[i+5],x2=points[i+6],y2=points[i+7],z2=points[i+8]
    volume+=x*(y1*z2-z1*y2)+y*(z1*x2-x1*z2)+z*(x1*y2-y1*x2)
  }
  const span=Math.max(A-a,B-b,1e-8),mx=.5*(A+a),my=.5*(B+b)
  s={p,mx,my,span,c,C,cp,sp,sign:volume<0?-1:1};cache.set(points,s)
  return s
}
function rgb(color) {
  const match=/^#?([a-f\d]{3}|[a-f\d]{6})$/i.exec(String(color))
  let hex=match?match[1]:'c5d3eb'
  if(hex.length===3)hex=hex.replace(/./g,x=>x+x)
  const n=Number.parseInt(hex,16)
  return [n>>16,(n>>8)&255,n&255]
}
export function thumb(positions,color='#c5d3eb',size=128,progress=1) {
  const out=document.createElement('canvas'),m=Math.max(1,Math.min(1536,Math.round(Number(size)||128)))
  out.width=out.height=m
  if (!positions||positions.length<9||progress<=0)return out.toDataURL('image/png')
  const {p,mx,my,span,c,C,cp,sp,sign}=project(positions),clip=c+(C-c)*Math.min(1,progress),section=progress<1,
    W=m*(m<=80?4:m<=180?3:m<480?2:1),S=W*.911/span,sx=W*.5-mx*S-.5,sy=W*.5-my*S-.5
  const pixels=W*W,zbuf=new Float32Array(pixels).fill(-Infinity),nx=new Float32Array(pixels),ny=new Float32Array(pixels),nz=new Float32Array(pixels)
  for(let i=0;i+8<p.length;i+=9) {
    const zh=positions[i+2],zj=positions[i+5],zk=positions[i+8]
    if(section&&zh>clip&&zj>clip&&zk>clip)continue
    const x=p[i]*S+sx,y=p[i+1]*S+sy,z=p[i+2]*S,x1=p[i+3]*S+sx,y1=p[i+4]*S+sy,z1=p[i+5]*S,
      x2=p[i+6]*S+sx,y2=p[i+7]*S+sy,z2=p[i+8]*S,
      lx=Math.ceil(Math.min(x,x1,x2)),rx=Math.floor(Math.max(x,x1,x2)),ly=Math.ceil(Math.min(y,y1,y2)),ry=Math.floor(Math.max(y,y1,y2))
    if (rx<lx||ry<ly)continue
    const ux=x1-x,uy=y1-y,uz=z1-z,vx=x2-x,vy=y2-y,vz=z2-z,det=ux*vy-uy*vx
    if(Math.abs(det)<1e-10)continue
    const i00=vy/det,i01=-vx/det,i10=-uy/det,i11=ux/det,ax=-(uz*i00+vz*i10),ay=-(uz*i01+vz*i11),inv=1/Math.sqrt(1+ax*ax+ay*ay)
    const top=section && det*sign>0
    const inner=section&&(zh>clip||zj>clip||zk>clip)
    for(let py=ly;py<=ry;py++){
      const oi=py*W,v=py-y
      let a=i00*(lx-x)+i01*v,b=i10*(lx-x)+i11*v
      for(let px=lx;px<=rx;px++,a+=i00,b+=i10) {
        if(a< -1e-7||b< -1e-7||a+b>1.0000001)continue
        const d=z+uz*a+vz*b,idx=oi+px
        if(d<=zbuf[idx]||(inner&&zh+(zj-zh)*a+(zk-zh)*b>clip))continue
        zbuf[idx]=d;nx[idx]=ax*inv;ny[idx]=ay*inv;nz[idx]=top?-inv:inv
      }
    }
  }
  // A clipped ray that first meets a back face crossed solid material at the
  // cut plane. Preserve holes and show the actual top of the printed layer.
  if(section)for(let k=0;k<pixels;k++)if(nz[k]<0){
    zbuf[k]=(clip*S+cp*(Math.floor(k/W)-sy))/sp
    nx[k]=0;ny[k]=-cp;nz[k]=sp
  }
  const [red,green,blue]=rgb(color),luma=(red*.213+green*.715+blue*.072)/255
  const canvas=document.createElement('canvas');canvas.width=canvas.height=W
  const ctx=canvas.getContext('2d'),im=ctx.createImageData(W,W),bytes=im.data
  const offsets=[-1,1,-W,W],dirs=[]
  for(let i=0;i<16;i++){
    const d=Math.max(1,W*(i<8?.014:.047)),h=i*Math.PI*.25+(i>=8?.4:0)
    const u=Math.round(Math.cos(h)*d),v=Math.round(Math.sin(h)*d)
    dirs.push([u,v,u+W*v,1/Math.sqrt(u*u+v*v)])
  }
  for(let k=0;k<pixels;k++){
    const z=zbuf[k]; if(z===-Infinity)continue
    let x=nx[k],y=ny[k],d=nz[k],occ=0,edge=0
    // Light smoothing only within surfaces; sharp machined edges remain distinct.
    for(let j=0;j<4;j++){
      const t=k+offsets[j],dz=zbuf[t]-z
      if(dz< -2){edge+=1;continue}
      if(dz>2)continue
      const same=nx[t]*nx[k]+ny[t]*ny[k]+nz[t]*nz[k]
      if(same>.94){x+=nx[t];y+=ny[t];d+=nz[t]}
      else if(same<.67&&dz<0)edge+=.6
    }
    const inv=1/Math.sqrt(x*x+y*y+d*d)
    x*=inv;y*=inv;d*=inv
    for(let j=0;j<dirs.length;j++){
      const o=dirs[j],diff=zbuf[k+o[2]]-z
      if(!Number.isFinite(diff)||diff< -W*.11)continue
      const ang=(o[0]*x+o[1]*y+diff*d)*o[3]-.08
      if(ang<=0)continue
      const slope=diff*o[3]
      occ+=Math.min(.85,ang/Math.sqrt(1+slope*slope))
    }
    const key=Math.max(0,-.43*x-.78*y+.45*d),fill=Math.max(0,.81*x-.36*y+.46*d),rim=Math.max(0,.7*x-.69*y-.24*d)
    const h=Math.max(0,-.3*x-.54*y+.786*d),shine=h**38,
      ao=Math.max(.31,1-occ*.079),light=(.34+.5*key+.18*fill+.15*d+.05*rim)*ao,
      spec=(shine*28+6+rim**4*44+(1-d)**4*27+(1-luma)**3*(15+18*key)+Math.min(edge,1)*32)*ao
    const q=k*4
    bytes[q]=red*light+spec*.94;bytes[q+1]=green*light+spec;bytes[q+2]=blue*light+spec*1.08;bytes[q+3]=255
  }
  ctx.putImageData(im,0,0)
  const g=out.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(canvas,0,0,m,m)
  return out.toDataURL('image/png')
}
 
import {Matrix4,Euler} from 'three';
const memo=new Map();
export function ortho(p,side=false){
 if(typeof document==='undefined')return null;
 const key=JSON.stringify([p.model,p.rx,p.ry,p.rz,p.color,side]);
 let hit=memo.get(key);
 if(!hit){
  const pts=globalThis.printGeometry?.(p.model);
  if(!pts?.length)return null;
  const rad=Math.PI/180,rot=new Matrix4().makeRotationFromEuler(new Euler(p.rx*rad,p.ry*rad,p.rz*rad,'ZYX')).elements;
  const pos=new Float32Array(pts.length);
  for(let i=0;i<pts.length;i+=3){
    const x=pts[i],y=pts[i+1],z=pts[i+2];
    const u=x*rot[0]+y*rot[4]+z*rot[8],v=x*rot[1]+y*rot[5]+z*rot[9],w=x*rot[2]+y*rot[6]+z*rot[10];
    pos[i]=side?-v:u;pos[i+1]=side?w:v;pos[i+2]=side?u:w
  }
  const {mx,my,span}=project(pos),w=span/.911;
  hit={d:thumb(pos,p.color,side?100:156),w,x:mx-w/2,y:my-w/2};
  if(memo.size>=48)memo.delete(memo.keys().next().value);
  memo.set(key,hit)
 }
 const x=hit.x+(side?-p.y:p.x),y=hit.y-(side?p.z:p.y);
 return {x,y,w:hit.w,html:'<image href="'+hit.d+'" x="'+x+'" y="'+y+'" width="'+hit.w+'" height="'+hit.w+'" opacity="'+p.opacity+'"/>'};
}
