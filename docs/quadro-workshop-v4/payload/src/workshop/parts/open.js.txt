import * as T from 'three';

// Two open-frame silhouettes. Profiles and proportions are drawn from the
// catalogue views. They describe visual shapes for the game only.
function plate(g,paint,points,y,h,holes=[]) {
  const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));
  for(const [x,z,r] of holes) {
    const cut=new T.Path();
    cut.absarc(x,-z,r,0,Math.PI*2,false);
    shape.holes.push(cut);
  }
  const geo=new T.ExtrudeGeometry(shape,{depth:h,bevelSize:.32,bevelThickness:.3,bevelSegments:1,curveSegments:6});
  return g.mesh(paint,geo.rotateX(-Math.PI/2),[0,y,0]);
}

function fairing(g,paint,slim) {
  // A loft through elliptical sections is smoother than a triangular wedge.
  const xyz=[],faces=[],sections=slim
    ? [[17,-22,8,11],[24,-21,6,9],[39,-12,4,6],[59,2,2.7,4.2],[62,3,2,2.7],[62.6,3,.1,.1]]
    : [[16,-24,8,9],[25,-22,5.7,8],[42,-14,4.5,6],[58,-6,3.8,4],[62,-4,2,2.6],[63,-4,.2,.2]];
  const n=14;
  for(const [i,[y,z,rx,rz]] of sections.entries())for(let j=0;j<n;j++){
    const a=2*Math.PI*j/n;
    xyz.push(rx*Math.sin(a),y,z+rz*Math.cos(a));
    const k=i*n+j, next=i*n+(j+1)%n;
    if(i)faces.push(k-n,next-n,k,next-n,next,k);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setIndex(faces);geo.computeVertexNormals();
  g.mesh(paint,geo);
}

function racingFrame(g,isVoid) {
  const ink=g.mat(0x161922,.49,.3), carbon=g.mat(0x30333e,.41,.42);
  const gold=g.mat(0xf6b02e,.24,.53), screw=g.mat(isVoid?0xeab142:0x9ca5af,.25,.64);
  const color=g.mat(isVoid?0x8c29ac:0xff7605,.38,.16);
  const paint=g.mat(isVoid?0x6736a5:0x26232a,.26,.54);
  const [maxX,maxZ]=isVoid ? g.spacing(68.24,68.24) : g.spacing(75,71);
  const hinge=isVoid?23:26;
  for(const sx of [-1,1]) {
    if(!isVoid) g.bar(ink,[sx*maxX,-9,-maxZ],[sx*maxX,-9,maxZ],6,2.2);
    for(const sz of [-1,1]){
      const x=sx*maxX,z=sz*maxZ;
      const arm=(t,y,offset=0)=>[sx*(10+(maxX-10)*t+offset*.66),y,sz*(14+(maxZ-14)*t-offset*.75)];
      const axis=arm(1,-8);
      g.bar(ink,arm(0,-8),axis,13,5,.9);
      g.bar(carbon,arm(.02,-5.7),arm(.9,-5.7),12,1);
      g.cyl(ink,[x,-8,z],12,5,11.8);
      g.cyl(carbon,[x,-5,z],10.7,1);
      for(const d of [-1.6,0,1.6]) g.tube(0x141418,[arm(0,0,d),arm(.18,-2.8,d),arm(.65,-3.6,d),arm(.9,-3.1,d)],.83);
      g.bar(0x272831,arm(.24,-3.2),arm(.43,-3.2),11,3.6,.7);
      g.bar(ink,arm(.16,-4.1,-6),arm(.59,-4.1,-6),4,2);
      const n=isVoid?10:7;
      for(let j=0;j<n;j++){
        const point=arm(.18+.384*j/(n-1),-2.9,-6);
        const tile=g.led(point,[2.8,1.55,2.88],isVoid?0xd4b0fe:0xffe6bf);
        tile.rotation.y=sx*sz*.79;
      }
      g.slot('motor');
      g.motor([x,4.3,z],isVoid?27:26,18,paint);
      g.slot('prop');
      g.rotor([x,16.3,z],isVoid?63:64.7,isVoid?0x9b85bd:0xff8a08,3,isVoid?.43:.87);
      if(isVoid) g.cyl(paint,[x,20.1,z],3.9,3.4,4,6);
      g.slot('frame');
      for(let i=0;i<4;i++){
        const theta=Math.PI*.5*i+.785;
        g.cyl(screw,[x+8*Math.sin(theta),-11,z+8*Math.cos(theta)],1.9,1,1.95,6);
      }
    }
  }
  const base=[[-18,-28],[18,-28],[19,-22],[14,-10],[14,11],[18,23],[16,28],[-16,28],[-18,23],[-14,11],[-14,-10],[-19,-22]];
  plate(g,ink,base,-12,3);
  g.box(0x24242c,[0,-13,1],[25,3,48],1.3);
  // Edge contacts and ribbons visible in the open centre.
  for(const [i,y] of [-4,3.5,10].entries()){
    g.slot(['esc','fc','vtx'][i]);
    g.box(i===2?0x1c2531:0x343632,[0,y,2],[32,1.8,32],.6);
    for(const s of [-1,1]){
      for(let j=-4;j<=4;j++)g.box(gold,[s*15.65,y+.3,2+j*3],[1,.95,1.45]);
      g.box(0x101419,[s*6,y+1.6,0],[7,2,9]);
      g.cyl(gold,[s*12,y+1.5,14],1.7,1.5);
    }
  }
  for(const s of [-1,1]){
    g.slot('bat');
    g.tube(s===1?0xbf151c:ink,[[s*6,-4,14],[s*6,-6,28],[s*3,-7,42],[s*3,-4,isVoid?44:57]],2.25);
    g.slot('frame');
    for(const front of [-1,1]){
      const x=s*13.4,z=front*hinge;
      g.cyl(g.mat(isVoid?0x32313c:0x922670,.32,.5),[x,4,z],2.42,25);
      g.cyl(color,[x,-4.5,z],4,5);
      g.cyl(color,[x,15,z],4,6);
      g.cyl(screw,[x,20,z],2.62,1.8,2.6,10);
      g.cyl(ink,[x,21,z],1.13,.3,1.13,6);
    }
  }
  const silhouette=isVoid
    ? [[-17,-26],[17,-26],[15,26],[-15,26]]
    : [[-17,-28],[17,-28],[17,-23],[7,-12],[7,13],[17,24],[17,28],[-17,28],[-17,24],[-7,13],[-7,-12],[-17,-23]];
  plate(g,carbon,silhouette,16,2.6,isVoid?[[0,8,6],[0,-7,6]]:[[0,15,4]]);
  const front=-hinge;
  g.box(color,[0,3.6,front],[19,24,14],3);
  for(const y of [-5,15])g.box(color,[0,y,front],[33,4.3,9],1.5);
  g.slot('cam');
  g.camera([0,5,front-3],16.8,color,23);
  g.slot('frame');
  fairing(g,color,isVoid);
  g.slot('bat');
  const end=isVoid?47:61;
  g.box(0x2b2b30,[0,-4,end-2],[14,8,7],1.2);
  g.box(0xffbf22,[0,-4,end+4],[14,8,9],1.2);
  for(const d of [-3,3])g.cyl(gold,[d,-4,end+8.7],1.6,.7).rotation.x=Math.PI/2;
  g.slot('frame');
  for(const s of [-1,1])g.led([s*7,9,hinge+1],[6,2.3,2.3],isVoid?0xc078ff:0xff4711);
  if(isVoid) {
    g.slot('vtx');
    g.bar(color,[0,18,22],[0,26,34],10,5,1.5);
    g.box(color,[0,25.5,35],[16,13,10],2).rotation.x=-.48;
    g.box(0xd0c7bf,[0,27,37.5],[12,10,7],1.8).rotation.x=-.48;
    g.slot('rx');
    g.box(ink,[0,20,1],[12,4,8],1);
    g.tube(ink,[[-32,21,0],[32,21,0]],.95);
    g.slot('bat');
    g.box(ink,[0,-17,0],[41,4,15],1.4);
    g.tube(screw,[[-18,-16,-7],[-24,-16,-7],[-24,-16,7],[-18,-16,7]],.93);
  } else {
    g.slot('vtx');
    g.box(color,[0,15,30],[14,12,17],2.8);
    g.cyl(ink,[0,15,38],4.6,5).rotation.x=Math.PI/2;
    g.tube(ink,[[0,14,39],[0,15,47]],2.1);
    g.cyl(color,[0,15,48],6,8,5.9).rotation.x=Math.PI/2;
    g.slot('frame');
    for(const s of [-1,1]) g.box(0xe9e5d7,[s*13,12,2],[4,4,10],.8);
  }
}
export const typeR = g => racingFrame(g,false);
export const voidRacer = g => racingFrame(g,true);
