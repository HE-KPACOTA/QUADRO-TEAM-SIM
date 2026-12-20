import { roads, buildings, pads, lanes, yards, paths, sites, seed } from './plan.js';

function box(x,z,w,d) { return {x,z,w,d}; }
export function roadBox(r,extend=0) {
  const pos=(r.to+r.from)*.5, len=r.to-r.from, w=r.w+2*extend;
  return r.axis==='x'?box(pos,r.c,len,w):box(r.c,pos,w,len);
}
export function overlaps(rect,x,z,w,d) {
  return Math.abs(x-rect.x)*2 < rect.w+w && Math.abs(z-rect.z)*2 < rect.d+d;
}

// Parking pockets, tree rows and the orchard are authored separately.
// Static positions are independent of graphics quality or the selected model.
export function landscape(reserved) {
  const rand=seed(7020109);
  const cars=[], trees=[];
  const spaces=[...reserved,...sites,...buildings.map(b=>box(b.x,b.z,b.w+2,b.d+2)),
    ...pads.map(p=>p.id==='court'?box(p.x,p.z,4,4):box(p.x,p.z,9,10)),box(-114,227,22,10)];
  const way=roads.map(r=>roadBox(r,3));
  const clear=(x,z,w,d)=>!spaces.some(a=>overlaps(a,x,z,w,d));
  function park(x,z,orientation,kind='',paint) {
    const yaw=orientation*Math.PI/2, across=orientation%2!==0;
    const w=across?4.7:1.98,d=across?1.98:4.7;
    if (!clear(x,z,w+.45,d+.45)) return;
    const type=kind || ['hatch','suv','sedan','van','sedan','suv','taxi','hatch','sedan','sedan'][Math.floor(rand()*10)];
    spaces.push(box(x,z,w+.3,d+.3));
    cars.push({x,z,yaw,type,paint});
  }
  // The taxi is on the outside of the boom. The cars further in line the
  // edges of two linked parking pockets, with a clear passage down the middle.
  park(-14.55,126.29,1,'taxi',0xf3f1e7);
  park(-19.74,126.29,3,'suv',0x1d2534);
  park(-18.1,117.45,0,'van',0xe8e8e4);
  park(-20.95,117.45,0,'hatch',0x6a727f);
  park(-28.4,116.55,1,'sedan',0x151b29);
  park(-25.5,128.22,0,'hatch',0x397ec6);
  park(-28.15,128.22,0,'suv',0x776a87);
  park(-30.8,128.22,2,'sedan',0xf2eee3);
  park(-33.5,128.22,0,'suv',0x282e33);
  park(-36.2,128.22,0,'van',0xf4f3e8);
  for(const [z,type,paint] of [[116.7,'suv',0xb7a691],[119.4,'sedan',0x1d2434],[122.1,'hatch',0xc8cacb],
      [165,'sedan',0x202838],[167.68,'sedan',0x9d443e],[170.4,'suv',0x303f54]]) park(-48.9,z,3,type,paint);
  park(-36,186.32,3,'sedan',0x24426a);
  park(16.6,64.78,1,'taxi'); park(22,64.78,1,'hatch',0x1e5191);
  // Planted strips and individually placed trees in the confined courtyard.
  for(const [x,z,h,kind] of [
    [-12.8,24,17,'linden'],[-12.5,35,18,'birch'],[-12.45,47,19,'poplar'],
    [-12.6,58,16,'maple'],[-12.8,64,16,'linden'],[-13,71.9,14,'birch'],
    [12.73,15.2,17,'linden'],[12.86,23,19,'maple'],[13.39,26.3,1.3,'bush'],
    [18.2,82.6,18,'birch'],[14.18,89,21,'linden'],[16.15,101,19,'linden'],
    [-17.2,85,19,'linden'],[-16.2,101,21,'maple'],[-17.77,110.53,16,'birch'],
    [-38.25,129.5,14,'willow'],[-51.5,130.9,16,'maple'],[-51.79,138.6,17,'linden'],
    [-46.35,141.1,14,'birch'],[-51.65,150.5,19,'poplar'],[-46.6,154.6,13,'maple'],
    [-37.8,144,16,'linden'],[-38.3,152,17,'poplar'],[-38,161.4,14,'birch'],[-38,168,15,'maple'],
    [-38.8,138,1.4,'bush'],[-37,146,1.7,'bush'],[-39.7,162,1.3,'bush'],[-38,175,1.7,'bush'],
    [-13.19,117.8,19,'linden'],[-12.9,129.5,18,'maple'],[-17.1,132.7,18,'birch'],
    [-15.5,145.8,20,'poplar'],[-13,152,16,'linden'],[-14.5,159,18,'birch'],[-17,165,22,'poplar'],
    [-12.43,171,15,'maple'],[-16.1,173.7,1.3,'bush'],[-16,137,1.7,'bush'],[-13,143,1.2,'bush'],
  ]) trees.push({x,z,h,kind});
  spaces.push(box(-33.7,147,44.5,67));
  park(-6.57,221,2,'sedan'); park(6.6,191,0,'hatch'); park(6.6,185,0,'sedan');
  park(-6.55,144,2,'suv'); park(-6.53,150,2,'taxi'); park(6.54,136,0,'van');
  park(-79,-9.6,2,'sedan'); park(-73,-9.5,2,'suv'); park(-62,-14,1,'taxi');
  for (const r of roads) {
    if(r.w<12)continue;
    for(const s of [-1,1]) {
      for(let i=r.from+19;i<r.to-8;i+=5.5+rand()*3) {
        if (rand()<.7 || (r.c===0 && r.axis==='z' && i>10 && i<215)) continue;
        if(roads.some(other=>other.axis!==r.axis && Math.abs(i-other.c)<other.w*.5+14)) continue;
        const t=r.c+s*(r.w/2-1.42);
        if (r.axis==='z') park(t,i,s===1?0:2);
        else park(i,t,s===1?3:1);
      }
    }
  }
  for(const [x,z,n,shift,rot] of [
    [-87,-10.4,6,2.7,2],[18,173,6,2.8,0],
    [64,49,7,2.6,3],[75,192,9,2.65,0],[94,194,6,2.75,2],
    [-146,207,5,2.6,2],[-285,168,8,2.6,0],[-260,172,6,2.65,1],
    [212,55,10,2.75,0],[253,218,14,2.7,0],[-317,-114,7,2.7,2],
    [133,-161,8,2.65,3],[-259,57,4,2.7,3],[134,280,8,2.7,2],
  ]) for (let i=0;i<n;i++) if(rand()>.26)park(x+(rot%2?0:i*shift),z+(rot%2?i*shift:0),rot);

  // Park only in side pockets, never across a through driveway.
  for (const [x,z,w,d] of yards) {
    if(z>-206 && z<332 && x>-465 && x<349)continue;
    for(let i=0;i<Math.floor(w/2.75)-1;i++) {
      const px=x-w/2+1.6+i*2.75,pz=z-d/2+2.7;
      if(rand()<.24||lanes.some(([u,v,s,t])=>overlaps(box(u,v,s,t),px,pz,2.4,5)))continue;
      park(px,pz,rand()<.5?0:2);
    }
  }
  spaces.push(...way, ...[...yards,...lanes,...paths].map(l=>box(...l)));
  function tree(x,z,h,kind) {
    const bush=kind==='bush', size=bush?.77:1.25;
    if (!clear(x,z,size,size)) return;
    // Keep major walls and upper windows clear. Allow a little leaf overhang.
    const radius=h*(kind==='poplar'?.14:kind==='birch'?.151:.186);
    if(!bush && buildings.some(b=>overlaps(b,x,z,radius*2,radius*2)))return;
    if(trees.some(t=>(t.x-x)**2+(t.z-z)**2 < (bush?1.05:Math.min(5.25,.134*(t.h+h)))**2))return;
    trees.push({x,z,h,kind});
  }
  // Bashilovskaya 7/9, with some crowns above the 18 m roof.
  for(const [x,z,h,k] of [[-12.8,216,21,'poplar'],[-12.4,199,22,'birch'],[-12.6,188,19,'poplar'],
    [-16.1,171,24,'poplar'],[-15.5,152,21,'birch'],[-12.2,139,17,'linden'],[15.6,158,22,'linden'],
    [18.1,144,24,'poplar'],[16.1,122,17,'birch'],[-113,11.8,11,'poplar'],[-92,11.9,17,'maple']])tree(x,z,h,k);
  // Trees in the narrow planting strips between sidewalk and facade.
  for(const [x,z,h,k] of [[12.2,225,17,'birch'],[12.4,218,15,'maple'],[12.1,208,19,'birch'],
    [12.4,199,17,'linden'],[13,188,12,'maple'],[13.1,167,19,'maple'],[13.3,124,23,'linden'],
    [-12.5,231,20,'poplar'],[-12.6,223,17,'birch'],[-12,206,18,'birch'],[-12,195,15,'linden'],
    [-99,-9,16,'maple'],[-94,-9,13,'birch'],[-53,-9,17,'linden'],[-40,-10,20,'maple'],
    [-119,8.5,22,'linden'],[-96,8.5,17,'linden'],[-76,8.4,15,'maple']])tree(x,z,h,k);
  function pick() {return ['maple','linden','poplar','birch','linden'][Math.floor(rand()*5)];}
  for (const r of roads) {
    for(const s of [-1,1]) {
      const centre=r.c===0, east=r.axis==='x';
      for(let a=r.from+7;a<r.to;a+=centre?5+rand()*6:9+rand()*10) {
        const b=r.c+s*(r.w/2+3.8+rand()*2.9);
        let x=east?a:b,z=east?b:a;
        if (Math.abs(x)>515 || z>582 || z< -1155) continue;
        const kind=pick();
        tree(x,z,8+rand()*(centre?15:12),kind);
      }
    }
  }
  for(const [x,z,w,d,n] of [
    [241,-115,151,117,166],[-106,51,101,12,22],[-86,82,132,165,65],[-275,105,143,128,45],
    [-12,110,68,226,65],[-55,-35,148,65,36],[-412,117,74,158,36],
    [-90,52,648,471,410],[-34,28,990,712,460],
    [-80,-420,810,425,420],[-87,-865,810,501,610],[-34,464,917,194,225],
    [406,-195,91,1610,135],
  ]) {
    for(let i=0;i<n;i++) tree(x+(rand()-.5)*w,z+(rand()-.5)*d,7+rand()*16,pick());
  }
  const stands=trees.length;
  for(let i=0;i<stands && trees.length<stands+225;i+=4) {
    const t=trees[i];
    for(let n=0;n<3;n++)tree(t.x+rand()*4-2,t.z+rand()*5-2,.78+rand()*1.28,'bush');
  }
  return {trees,cars};
}
