import * as T from 'three';

const sides = [-1, 1];
const v2 = ([x, y]) => new T.Vector2(x, y);

// Thin, rolled upper lip and an open underside, visible in the MOTH photos.
function rim() {
  const section = [[22.3,-1.45],[22.75,-1.12],[22.75,1.05],[22.42,1.4],
    [21.64,1.4],[21.4,1.1],[21.4,-1.15],[21.65,-1.45],[22.3,-1.45]];
  return new T.LatheGeometry(section.map(v2), 48);
}

// Taper the top of the cowl and leave the front open around the lens.
function cowl() {
  const rings = [
    [3.3,11.8,-12.5,17], [9.5,10.3,-10.8,14.4],
    [17,7.8,-11.2,8.5], [18,6.6,-10,7.8],
  ];
  const vertices = [], faces = [];
  for (const [y,w,nose,tail] of rings) {
    const row = [[w,nose],[w,tail-5],[w*.67,tail-1],[w*.33,tail],
      [-w*.33,tail],[-w*.67,tail-1],[-w,tail-5],[-w,nose]];
    for (const [x,z] of row) vertices.push(x,y,z);
  }
  for (let k=0;k<rings.length-1;k++) {
    for (let j=0;j<7;j++) {
      const i=k*8+j;
      faces.push(i,i+8,i+1,i+1,i+8,i+9);
    }
  }
  for (let i=25;i<31;i++) faces.push(24,i+1,i);
  const geom = new T.BufferGeometry();
  geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geom.setIndex(faces);
  geom.computeVertexNormals();
  return geom;
}

export function moth26(g) {
  const frame = g.mat(0x303436,.55);
  const charcoal = g.mat(0x22262b,.59);
  charcoal.side = T.DoubleSide;
  const edge = 0x44484e;
  const crimson = g.mat(0xe72e1d,.36,.33);
  const [maxX,maxZ] = g.spacing(26.25,26.75);
  for (const s of sides) {
    g.bar(frame,[s*22,3,-5.7],[s*22,3,5.7],1.6,2.1);
    g.bar(frame,[-5,3,s*26.7],[5,3,s*26.7],1.7,2.1);
    for (const t of sides) {
      const x=s*maxX,z=t*maxZ;
      g.mesh(frame,rim(),[x,3,z]);
      g.bar(frame,[s*5,-3.5,t*5],[x,-6.1,z],3.2,1.7);
      g.tube(0x161820,[[s*6,-1.4,t*8],[s*13,-4,t*15],[x,-5,z]],.74);
      for (const [dx,dz] of [[s,0],[0,t],[-s,0],[0,-t]]) {
        g.tube(frame,[[x,-6,z],[x+dx*12,-5.1,z+dz*12],
          [x+dx*19,-2.5,z+dz*19],[x+dx*22,2.4,z+dz*22]],.74);
      }
      g.cyl(frame,[x,-6.45,z],4.7,1.6);
      g.slot('motor');
      g.motor([x,-2.6,z],9.4,6.5,crimson);
      g.cyl(0x344cbb,[x,-.52,z],4.76,.44);
      g.cyl(0x61646a,[x,2.1,z],1,3.8);
      g.slot('prop');
      g.rotor([x,3.8,z],20,0xeeeae0,3,.78);
      g.slot('frame');
      g.cyl(charcoal,[s*10.4,.15,t*8],1.45,7);
      g.cyl(0x111315,[s*10.4,4.1,t*8],1.55,1,1.55,8);
    }
  }
  g.slot('esc');
  g.box(0xd0a44c,[0,-.8,0],[25,.9,21]);
  g.box(0x151b1e,[0,-.15,0],[25,.55,21]);
  g.slot('fc');
  g.box(charcoal,[0,2.8,2],[26,1.5,26],.7);
  for (const s of sides) {
    g.slot('fc');
    for(let i=0;i<8;i++) g.box(0xdcbf72,[s*12.6,.24,i*1.55-6],[.6,.63,1]);
    g.slot('frame');
    // The white side pixels sit on the sloping facets, above the gold edge.
    for(const z of [-3.1,1.5]) {
      g.led([s*9.37,12.85,z],[.56,4.15,4.1],0xffedc4).rotation.z=s*.32;
    }
  }
  g.slot('frame');
  g.mesh(charcoal,cowl());
  g.box(edge,[0,18.1,-1.3],[11.3,.44,13],.2);
  g.slot('cam');
  g.camera([0,10.15,-7.65],13.9,charcoal,25);
  g.slot('vtx');
  g.tube(frame,[[0,5.9,14],[0,6.7,19],[0,9.3,31]],1.35);
  g.cyl(0x151619,[0,6,16],2.42,4.5).rotation.x=1.42;

  // Open nose bridge, with a comb of highlights across its inclined snout.
  g.slot('frame');
  for (const s of sides) {
    g.bar(charcoal,[s*10.8,4,-10],[s*3.25,2.2,-26.5],1.9,3.5);
    g.bar(frame,[s*3.25,2.2,-26.5],[s*5,-4.5,-40],1.5,2.4);
  }
  g.bar(charcoal,[0,2.3,-26.2],[0,-4.6,-40.2],8.3,2.7);
  for (let i=0;i<12;i++) {
    g.box(edge,[0,3.35-i*.54,-27.5-i*1.09],[8.65,.53,.52]);
  }
  g.slot('bat');
  g.box(0xeee5c7,[0,-10,0],[12,7,36],1.3);
  for(const z of [-10.2,10.2]) {
    g.box(frame,[0,-13.6,z],[14,1.3,3]);
    for(const s of sides) g.box(frame,[s*6.5,-8.4,z],[1.3,10,3]);
  }
  g.tube(0x3650ac,[[0,-10,18],[4,-9,22],[6,-8,26]],.78);
  g.box(0xfaf8ed,[6,-8,27],[4,3.3,5],.4);
}

// A single, continuous four-lobed sheet with apertures and lightening slots.
// The green shell follows the photographed model.
function clover() {
  const quarter = [[0,61.5],[11,61.5],[17,64.5],[25,69.5],[34,73.3],
    [43.75,74.5],[55.2,72.7],[65,67.9],[73.1,62],[78.4,52.4],
    [81,44.2],[81.72,36.5],[80,25.4],[76,15.2],[74,8],[73.3,0]];
  const half = quarter.concat(quarter.slice(0,-1).reverse().map(([x,z])=>[x,-z]));
  const loop = half.concat(half.slice(1,-1).reverse().map(([x,z])=>[-x,z]));
  const smooth = new T.CatmullRomCurve3(loop.map(([x,z])=>new T.Vector3(x,z,0)),true);
  const shape = new T.Shape(smooth.getPoints(loop.length*3).slice(0,-1).map(p=>new T.Vector2(p.x,p.y)));
  for (const s of sides) {
    for (const t of sides) {
      const hole = new T.Path();
      hole.absarc(s*43.75,t*36.5,32.45,0,Math.PI*2,false);
      shape.holes.push(hole);
    }
    const slot = new T.Path();
    slot.absellipse(0,s*37,5.55,14,0,Math.PI*2);
    shape.holes.push(slot);
    const vent = new T.Path();
    vent.absellipse(s*65,0,2.35,4.95,0,Math.PI*2);
    shape.holes.push(vent);
  }
  return new T.ExtrudeGeometry(shape, {depth:2.4,bevelEnabled:false,curveSegments:26})
    .rotateX(Math.PI/2).translate(0,1.2,0);
}

export function solovey(g) {
  const top = g.mat(0x40c892,.47);
  const side = g.mat(0x16b84b,.39);
  const dark = 0x1b222a, metal = g.mat(0xd8dcec,.29,.62);
  for (const s of sides) {
    g.mesh(top,clover(),[0,s*11.55,0]);
    for (const t of sides) {
      const x=43.75*s,z=36.5*t;
      // Slot the curved outer walls. The inner span stays open above the hub.
      for (let i=0;i<=24;i++) {
        const a=(-75+i*8.75)*Math.PI/180;
        const u=x+s*35.5*Math.cos(a), v=z+t*35.5*Math.sin(a);
        const post = i%12===0;
        g.box(side,[u,0,v],[3.6,21.3,post?5.4:2.7]).rotation.y=-s*t*a;
        if(post) {
          g.cyl(0x164537,[u,-.1,v],2.2,21.4);
          g.cyl(metal,[u,13.23,v],2.05,1.15,2.35,12);
          g.cyl(dark,[u,13.85,v],.92,.17,.92,6);
        }
      }
      g.bar(top,[s*6,-11.5,t*5],[s*70,-11.5,t*59],6.1,2.35);
      g.tube(dark,[[s*5,-9,t*8],[s*25,-9,t*20],[x,-8,z]],.9);
      g.cyl(side,[x,-11.45,z],9.1,2.5);
      g.slot('motor');
      g.motor([x,-4.95,z],17,10,g.mat(0x09636a,.32,.4));
      g.cyl(0x48515b,[x,2,z],1.3,4);
      g.slot('prop');
      g.rotor([x,3.8,z],31,0xc0e808,3,.97);
    g.slot('frame');
    }
  }
  g.slot('esc');
  g.box(dark,[0,-4,0],[27,8,27],2);
  g.slot('cam');
  g.camera([0,0,-56.2],16,dark,12);
  g.slot('frame');
  for (const s of sides) g.box(side,[s*8.6,0,-55],[2.5,21.6,9]);
  g.box(dark,[0,13,-1],[19,1,46]);
  g.slot('bat');
  g.box(0x35425c,[0,21.9,-1],[23.6,17.4,58],1.1);
  for (const x of [-7.65,0,7.65]) g.box(0xd2daeb,[x,22.4,-1],[7.54,18.75,60.9],1.25);
  g.box(0xf3f4fa,[0,22.6,24],[23.65,19,13],1.7);
  g.box(dark,[0,32.35,1],[25,2,11],.8);
  for (const s of sides) g.box(dark,[s*12.2,22,1],[1.65,21.6,11]);
  g.box(0xe0ef20,[0,33.45,1],[22,.55,10.7]);
  for (let i=0;i<4;i++) g.box(0x667835,[i*3.25-5,33.79,1],[1.55,.18,4.5]).rotation.y=-.31;
  for (const s of sides) {
    g.tube(s===1?0xf2451c:dark,[[s*2.7,24,29],[s*2,29,39],[s*1.8,41,44],[s*2.1,46,38]],1.49);
  }
  g.box(0xf1ad1d,[0,46,38],[10,7,7],1.1);
  g.box(dark,[0,50.2,38],[9,3.2,6],.55);
  g.slot('vtx');
  g.tube(dark,[[0,9.4,55.5],[0,25.4,61],[0,39.6,67]],1.15);
  g.slot('frame');
  for (const s of sides) g.led([s*7,11.55,61.5],[5,1.9,1],0xff4722);
  g.slot('vtx');
  g.cyl(0xd71918,[0,42.7,68.4],5.4,13).rotation.x=.38;
  g.cyl(0xff4630,[0,48.8,70.8],5.3,1.15).rotation.x=.38;
}
