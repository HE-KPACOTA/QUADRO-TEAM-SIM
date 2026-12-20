/* Frame coordinates are in millimetres. Same ZYX degrees as v8's Na / ks.
   Points on an STL refer to its actual stored, centred mesh, before printing orientation. */
const fitGeo = (() => {
  const RAD = Math.PI / 180
  const ok = x => Number.isFinite(x) && Math.abs(x) < 1e6
  const point = p => [p?.x ?? p?.[0], p?.y ?? p?.[1], p?.z ?? p?.[2]]
  const xyz = ([x,y,z]) => ({x,y,z})
  const add = (a,b) => a.map((v,i)=>v+b[i])
  const sub = (a,b) => a.map((v,i)=>v-b[i])
  const mid = (a,b) => a.map((v,i)=>(v+b[i])*.5)
  const norm = a => Math.hypot(...a)
  const unit = a => { const d=norm(a); return d>1e-8?a.map(x=>x/d):null }
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a]
  const tr = a => a[0].map((_,i)=>a.map(row=>row[i]))
  const mv = (m,v) => m.map(row=>dot(row,v))
  const mul = (a,b) => tr(tr(b).map(v=>mv(a,v)))
  const round = x => +x.toFixed(7)
  const fmt = n => String(+n.toFixed(2)).replace('.',',')
  function matrix(p={}) {
    const [x,y,z]=['rx','ry','rz'].map(k=>ok(p?.[k])?p[k]*RAD:0)
    const a=Math.sin(x), b=Math.cos(x), c=Math.sin(y), d=Math.cos(y), e=Math.sin(z), f=Math.cos(z)
    return [[d*f,a*c*f-b*e,b*c*f+a*e],[d*e,a*c*e+b*f,b*c*e-a*f],[-c,a*d,b*d]]
  }
  function angles([a,b,c]) {
    const cosY=Math.hypot(a[0],b[0])
    return {
      rx:round(cosY<1e-8?0:Math.atan2(c[1],c[2])/RAD),
      ry:round(Math.atan2(-c[0],cosY)/RAD),
      rz:round((cosY<1e-8?Math.atan2(-a[1],b[1]):Math.atan2(b[0],a[0]))/RAD)
    }
  }
  const origin=p=>point(p).map(n=>ok(n)?n:0)
  function transform(pose,local) {
    const v=point(local)
    return v.every(ok)?xyz(add(origin(pose),mv(matrix(pose),v))):null
  }
  function inverse(pose,world) {
    const v=point(world)
    return v.every(ok)?xyz(mv(tr(matrix(pose)),sub(v,origin(pose)))):null
  }
  function moveAccessory(oldPose,newPose,accessory) {
    if(!accessory)return accessory
    // v8 stores the offset from the part's centre in frame axes, not absolute coordinates.
    const delta=mul(matrix(newPose),tr(matrix(oldPose)))
    return {...accessory,...xyz(mv(delta,origin(accessory)).map(round)),...angles(mul(delta,matrix(accessory)))}
  }
  function basis(u,v,normal) {
    const x=unit(sub(v,u))
    if(!x)return null
    const y=unit(cross(normal,x))
    return y?[x,y,cross(x,y)]:null
  }
  function solve(localA,localB,pair,options={}) {
    const {normal=[0,0,1],flip=false,offset=0,tolerance=.15}=options || {}
    const A=point(localA), B=point(localB), a=point(pair?.a), b=point(pair?.b), n=point(normal)
    let pitch=0,delta=0,targetPitch=0
    const reject=reason=>({ok:false,reason,pose:null,pitch,delta,targetPitch})
    if(![...A,...B,...a,...b,...n,offset,tolerance].every(ok)||tolerance<0||tolerance>1||Math.abs(offset)>600)
      return reject('Проверьте координаты и допуск.')
    pitch=norm(sub(B,A));targetPitch=norm(sub(b,a));delta=Math.abs(pitch-targetPitch)
    const local=basis(A,B,n),world=flip?basis(b,a,[0,0,1]):basis(a,b,[0,0,1])
    if(!world||!local||Math.min(pitch,targetPitch)<.01)return reject('Укажите две разные точки и нормаль опоры.')
    if(delta>tolerance+1e-7)return reject('Шаг детали '+fmt(pitch)+' мм, на раме '+fmt(targetPitch)+' мм. Разница '+fmt(delta)+' мм.')
    if(Math.abs(a[2]-b[2])>.01)return reject('Опоры на разных высотах. Выберите пару в одной плоскости.')
    if(Math.abs(dot(local[0],unit(n)))>.02)return reject('Обе точки должны лежать в плоскости опоры.')
    if(pair.a.occupied||pair.b.occupied)return reject('Одно из отверстий занято крепежом.')
    if(pair.type==='post'){
      if(offset<0||[pair.a,pair.b].some(p=>ok(p.top)&&p.z+offset>=p.top))return reject('Посадка выходит за высоту стоек.')
      for(const [hole,post] of [[localA,flip?pair.b:pair.a],[localB,flip?pair.a:pair.b]]){
        if(ok(hole.diameter)&&ok(post.outerDiameter)&&hole.diameter+1e-5<post.outerDiameter+delta)
          return reject('Отверстие Ø'+fmt(hole.diameter)+' мм не проходит по стойке Ø'+fmt(post.outerDiameter)+' мм.')
      }
    }
    const rot=mul(tr(world),local)
    const dest=mid(a,b);dest[2]+=offset
    const pos=sub(dest,mv(rot,mid(A,B)))
    if(!pos.every(x=>ok(x)&&Math.abs(x)<=600))return reject('Положение за пределами сборочного стола.')
    const pose={...xyz(pos.map(round)),...angles(rot)}
    return {ok:true,reason:'',pitch,delta,targetPitch,pose,...pose}
  }

  // Centred least-squares fit, then reject slots, open arcs and undersampled outlines.
  function circle(points) {
    const count=points.length
    if(count<8||count>16384)return null
    let x0=0,y0=0
    for(const p of points){if(!ok(p?.[0])||!ok(p?.[1]))return null;x0+=p[0];y0+=p[1]}
    x0/=count;y0/=count
    let xx=0,xy=0,yy=0,xq=0,yq=0
    for(const p of points){
      let x=p[0]-x0,y=p[1]-y0,q=x*x+y*y
      xx+=x*x;xy+=x*y;yy+=y*y;xq+=x*q;yq+=y*q
    }
    const det=xx*yy-xy*xy
    if(det<1e-8)return null
    const x=x0+(xq*yy-yq*xy)/(2*det),y=y0+(yq*xx-xq*xy)/(2*det)
    let lo=Infinity,hi=0,coverage=0
    for(const [a,b] of points){
      const r=Math.hypot(x-a,y-b)
      lo=Math.min(lo,r);hi=Math.max(hi,r)
      coverage|=1<<(Math.floor(Math.atan2(b-y,a-x)*4/Math.PI+4.00001)%8)
    }
    if(!ok(x)||!ok(y)||lo<.25||hi>30||hi-lo>Math.max(.018,lo*.014)||coverage!==255)return null
    return {x,y,diameter:lo+hi}
  }
  const list=a=>Array.isArray(a)?a:[]
  const ident=(s,fallback)=>/^[a-zA-Z0-9._-]{1,60}$/.test(s??'')?String(s):fallback
  const byPosition=(a,b)=>Math.abs(a.x-b.x)>.0001?a.x-b.x:a.y-b.y
  function targets(frame) {
    const rows=[],hardware=list(frame?.hardware)
    for(const [i,h] of hardware.entries()){
      if(!h||h.postOff||![h.x,h.y,h.z,h.len].every(ok)||h.len<=0)continue
      const id=ident(h.id,'S'+(i+1)),size=Number(String(h.size??2).replace(/^m/i,''))
      if(!ok(size)||size<=0)continue
      // C9 uses a 6-sided profile. A circular sleeve has to clear the corners.
      const od=ok(h.outerDiameter)&&h.outerDiameter>0?h.outerDiameter:2*1.1547*size
      rows.push({id,label:id,type:'post',x:h.x,y:h.y,z:h.z,top:h.z+h.len,
        diameter:size,outerDiameter:round(od),length:h.len,plate:null})
    }
    for(const [i,o] of list(frame?.items).entries()){
      if(!o?.part||![o.x??0,o.y??0,o.z??0,o.t,o.angle??0,o.tilt??0].every(ok)||o.t<=0||Math.abs(o.tilt||0)>.0001)continue
      const plate=ident(o.id,'P'+(i+1)),number=ident(o.part.id,plate.split('-')[0]),ang=(o.angle||0)*RAD
      const z=round((o.z||0)+o.t)
      for(const [index,path] of list(o.part.holes).entries()){
        const hole=circle(list(path))
        if(!hole)continue
        const localX=o.flip?-hole.x:hole.x
        const x=round((o.x||0)+Math.cos(ang)*localX-Math.sin(ang)*hole.y)
        const y=round((o.y||0)+Math.sin(ang)*localX+Math.cos(ang)*hole.y)
        const occupied=hardware.some(h=>h&&!h.postOff&&ok(h.z)&&
          Math.hypot(x-h.x,y-h.y)<.13&&z>=h.z-(h.below||0)-.12&&z<=h.z+(h.len||0)+(h.above||0)+.12)
        const label=(o.name==='Палуба'?'Палуба':'Пластина')+' №'+number
        rows.push({id:plate+'_H'+(index+1),type:'hole',plate,number,plateLabel:label,
          label:label+' · '+(index+1),x,y,z,top:z,diameter:round(hole.diameter),occupied})
      }
    }
    return rows
  }
  function pairs(frame) {
    const post=[],groups=new Map(),res=[]
    for(const it of targets(frame)){
      if(it.type==='post'){post.push(it);continue}
      if(it.occupied)continue
      if(!groups.has(it.plate))groups.set(it.plate,[])
      groups.get(it.plate).push(it)
    }
    for(const group of [post,...groups.values()]){
      group.sort(byPosition)
      for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){
        const a=group[i],b=group[j],type=a.type
        const dx=b.x-a.x,dy=b.y-a.y
        if(Math.hypot(dx,dy)<.01)continue
        const pitch=Math.hypot(dx,dy,b.z-a.z)
        const horizontal=Math.abs(dy)<.12
        if(type==='hole'&&(Math.abs(a.diameter-b.diameter)>.14||
          (!horizontal&&Math.abs(dx)>.12&&group.length>6)))continue
        const label=type==='post'?'Стойки '+a.id+' + '+b.id:a.plateLabel+' · '+a.id.split('_H').pop()+' + '+b.id.split('_H').pop()
        const rank=type==='post'?(horizontal?0:1):
          (horizontal&&Math.abs(a.x+b.x)<.12&&a.plateLabel.startsWith('Палуба')?
            (Math.abs(pitch-20)<.1?2:3):horizontal?4:5)
        res.push({id:a.id+'__'+b.id,label,type,a,b,pitch:round(pitch),rank})
      }
    }
    return res.sort((a,b)=>a.rank-b.rank||a.a.y-b.a.y||a.a.x-b.a.x||a.pitch-b.pitch)
  }

  // Infer cylindrical bores from pairs of connected inner walls. Only axis-aligned,
  // closed, circular rings in a common base plane qualify. Ambiguous meshes stay manual.
  function detect(v) {
    if(!v||!Number.isInteger(v.length)||v.length<9||v.length%9||v.length>2_700_000)return []
    const least=[Infinity,Infinity,Infinity]
    let volume=0
    for(let i=0;i<v.length;i+=9){
      for(let j=0;j<9;j++){
        const d=v[i+j]
        if(!ok(d))return []
        least[j%3]=Math.min(least[j%3],d)
      }
      volume+=v[i]*(v[i+4]*v[i+8]-v[i+5]*v[i+7])+v[i+1]*(v[i+5]*v[i+6]-v[i+3]*v[i+8])+v[i+2]*(v[i+3]*v[i+7]-v[i+4]*v[i+6])
    }
    const result=[]
    const quant=x=>Math.round(x*1000)
    for(const axis of [2,0,1]){
      const u=(axis+1)%3,w=(axis+2)%3
      const rings=new Map()
      for(let i=0;i<v.length;i+=9)for(let k=0;k<9;k+=3){
        const j=i+k,f=i+(k+3)%9,g=i+(k+6)%9
        const rise=v[f+axis]-v[j+axis]
        if(Math.abs(rise)<.15||Math.abs(v[j+u]-v[f+u])>.0003||Math.abs(v[j+w]-v[f+w])>.0003)continue
        const z=Math.min(v[j+axis],v[f+axis])
        if(z>least[axis]+.06||Math.min(Math.abs(v[g+axis]-v[j+axis]),Math.abs(v[g+axis]-v[f+axis]))>.003)continue
        const ax=v[j+u],ay=v[j+w],bx=v[g+u],by=v[g+w]
        if(Math.hypot(ax-bx,ay-by)<.002)continue
        const id=quant(z)+':'+quant(Math.abs(rise))
        if(!rings.has(id))rings.set(id,new Map())
        const nodes=rings.get(id)
        if(nodes.size>24000||rings.size>1024)return []
        const node=(x,y)=>{
          const key=quant(x)+':'+quant(y)
          if(!nodes.has(key))nodes.set(key,{x,y,z,near:new Set(),out:new Set()})
          return nodes.get(key)
        }
        const a=node(ax,ay),b=node(bx,by)
        a.near.add(b);b.near.add(a)
        if((rise>0)===(volume>=0))a.out.add(b);else b.out.add(a)
        break
      }
      const holes=[]
      for(const nodes of rings.values())for(const start of nodes.values()){
        if(start.mark)continue
        const pts=[],stack=[start];let closed=true
        while(stack.length){
          const p=stack.pop()
          if(p.mark)continue
          p.mark=true
          if(p.near.size!==2||p.out.size!==1)closed=false
          pts.push(p)
          for(const n of p.near)if(!n.mark)stack.push(n)
        }
        if(!closed)continue
        const h=circle(pts.map(p=>[p.x,p.y]))
        if(!h)continue
        const inside=pts.every(p=>{
          const next=p.out.values().next().value
          return (p.x-h.x)*(next.y-h.y)-(p.y-h.y)*(next.x-h.x)>0
        })
        if(!inside)continue
        // Ignore blind cylinders and filled recesses: the axis must pass through.
        let blocked=false
        for(let i=0;i<v.length&&!blocked;i+=9){
          const x=v[i+u],y=v[i+w],dx=v[i+3+u]-x,dy=v[i+3+w]-y
          const ex=v[i+6+u]-x,ey=v[i+6+w]-y,b=h.x-x,c=h.y-y
          const area=dx*ey-dy*ex
          if(Math.abs(area)<1e-10)continue
          const s=(b*ey-c*ex)/area,t=(dx*c-dy*b)/area
          if(s>=-1e-7&&t>=-1e-7&&s+t<=1+1e-7)blocked=true
        }
        if(blocked)continue
        const v3=[0,0,0];v3[u]=h.x;v3[w]=h.y;v3[axis]=start.z
        holes.push({...xyz(v3.map(round)),diameter:round(h.diameter)})
        if(holes.length>40)return []
      }
      holes.sort(byPosition)
      const normal=xyz([0,1,2].map(n=>n===axis?1:0))
      for(let i=0;i<holes.length;i++)for(let j=i+1;j<holes.length;j++){
        const a=holes[i],b=holes[j],pitch=norm(sub(point(b),point(a))),diameter=(a.diameter+b.diameter)/2
        if(Math.abs(a.diameter-b.diameter)>.08||pitch<=diameter)continue
        result.push({a,b,pitch:round(pitch),normal,diameter:round(diameter),label:'Шаг '+fmt(pitch)+' мм · Ø'+fmt(diameter)+' мм · '+('XYZ'[axis])})
      }
    }
    return result
  }
  return {targets,pairs,solve,detect,transform,inverse,moveAccessory}
})();
