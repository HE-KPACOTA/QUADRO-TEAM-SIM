import * as T from 'three';

const sides = [-1, 1];

// Profile coordinates follow the fuselage from nose to tail. Slots are
// actual cut-outs, so the trim behind a vent stays visible from either side.
function panel(outline, thickness, slots = [], flat = false, bevel = .2) {
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
  for (const [x, y, length, width] of slots) {
    const hole = new T.Path(), r = width / 2, dx = length / 2 - r;
    hole.absarc(x + dx, y, r, -Math.PI / 2, Math.PI / 2, false);
    hole.absarc(x - dx, y, r, Math.PI / 2, 1.5 * Math.PI, false);
    hole.closePath();
    shape.holes.push(hole);
  }
  const geo = new T.ExtrudeGeometry(shape, {
    depth: thickness, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 2,
  }).translate(0, 0, -thickness / 2);
  // Side plates use (Z,Y). Roof and foot plates use (Z,X).
  return flat ? geo.rotateX(-Math.PI / 2).rotateY(-Math.PI / 2) : geo.rotateY(-Math.PI / 2);
}

function arms(x, z, draw) {
  const d = Math.hypot(x, z);
  for (const sx of sides) for (const sz of sides) {
    const a = sx * x / d, b = sz * z / d;
    const pos = (r, y, side = 0) => [a * r + b * side, y, b * r - a * side];
    draw(pos, Math.atan2(a, b), d, sx * sz);
  }
}

function screw(g, pos, radius, across = false) {
  const bolt = g.cyl(0x484952, pos, radius, .7, radius, 10);
  const recess = g.cyl(0x101117, pos, radius * .55, .81, radius * .55, 6);
  if (across) bolt.rotation.z = recess.rotation.z = Math.PI / 2;
}

export function pyro(g) {
  const lemon = g.mat(0xe4f800, .65, .02), teal = g.mat(0x0bb8b4, .32, .36);
  const carbon = g.mat(0x313035, .6), black = 0x15151c;
  arms(...g.spacing(47,45), (p, angle, d) => {
    g.bar(carbon, p(2,-3), p(d,-3), 9, 3);
    g.bar(lemon, p(21,.3), p(54,.3), 8.6, 4.3, 1.9);
    for (const x of [-2,0,2]) g.bar(lemon,p(25,2.4,x),p(50,2.4,x),1.25,.4);
    g.bar(black, p(21,-5), p(54,-5), 7, 1);
    for (const r of [24,51]) {
      g.box(black, p(r,-1.7), [10.5,9.3,1.9]).rotation.y = angle;
      g.box(black, p(r,-6.5,3.8), [2.8,2,2.4]).rotation.y = angle;
    }
    for (let i=0; i<5; i++) {
      g.led(p(27+i*5,-5.7), [4,1,3.4], 0xffffb0).rotation.y = angle;
    }
    const shoe = [[-8,-5],[-5,-10],[7,-10],[12,-5],[12,5],[7,10],[-5,10],[-8,5]];
    g.mesh(lemon, panel(shoe,4,[],true,.55), p(d,-4)).rotation.y = angle;
    for (const dx of [-5,-2,1,4]) {
      g.box(lemon, p(d+12.6,-4,dx), [1.8,4.6,2.1]).rotation.y = angle;
    }
    g.cyl(carbon, p(d,-1.5), 9.5, 2.8);
    g.slot('motor');
    g.motor(p(d,5.1), 16.8, 10.4, teal);
    g.cyl(0xb90a67, p(d,8.5), 8.45, .68);
    g.cyl(black, p(d,12), 3.6, 2.8);
    g.slot('prop');
    g.rotor(p(d,13), 34, 0x7d838b, 3, .53);
  g.slot('frame');
  });

  // Exposed diamond-shaped electronics, light pack and dark fabric band.
  g.slot('bat');
  g.box(0xdce1ea, [0,-15,0], [24,16,40], 2);
  for (const y of [-20,-15,-10]) g.box(0xb6bbc7, [0,y,0], [24.2,.65,39]);
  g.box(black, [0,-15,0], [26,19,11], 1.8);
  for (const s of sides) g.box(carbon,[s*13,-15,0],[1.8,5.3,12],.8);
  for (const y of [2,8]) {
    g.slot(y===2?'esc':'fc');
    g.box(0xc9a14d, [0,y,0], [25,1.2,25]).rotation.y = Math.PI / 4;
    g.box(black, [0,y+.6,0], [24.6,1,24.6]).rotation.y = Math.PI / 4;
    for (const s of sides) {
      g.cyl(0xbb2822, [s*15.3,y-1.6,0], 1.6, 4);
      screw(g, [s*15.3,y+1.4,0], 1.5);
      for (let i=0; i<5; i++) g.box(0xd4c9a7, [s*(10+i*.83),y+1.25,4-i*1.5], [1,.5,.75]);
    }
  }
  g.slot('frame');
  const side = panel([[-31,22],[-29,26],[-16,26],[-12,21],[29,21],[35,17],[35,-3],[31,-7],
    [20,-7],[16,-3],[13,11],[-12,11],[-15,-3],[-25,-3],[-30,1]],
    1.5, [[-23,5,8,2],[-23,10,9,2],[-23,15,7,2],[24,3,11,2],[24,8,12,2],[25,13,9,2]]);
  for (const s of sides) {
    g.mesh(carbon, side.clone(), [s*8.6,0,0]);
    for (const [z,y] of [[-28,22],[-17,22],[-26,1],[32,15],[31,-3]]) screw(g,[s*9.9,y,z],1.3,true);
    g.tube(0xedbc43, [[s*4,11,-19],[s*7,8,-11],[s*9,8,-8],[s*10,8,-4]], .55);
  }
  g.slot('cam');
  g.camera([0,13,-24], 13.7, black, 27);
  g.box(black,[0,9,-14],[14,13,6],1.2);
  g.slot('frame');
  g.box(lemon, [0,16.3,10], [15.4,7.7,46.6], .9);
  g.box(lemon, [0,6,30], [15.4,21,7], .8);
  for (const x of [-5.7,-1.9,1.9,5.7]) {
    g.box(lemon,[x,20.5,10.4],[2.5,2.9,47.6]);
    g.box(lemon,[x,7.2,34.3],[2.5,27.7,2.4]);
    g.bar(lemon,[x,23,-17],[x,29,-32],2.7,3.9);
    g.bar(lemon,[x,23,-17],[x,20.5,-11],2.5,2.9);
  }
  g.box(lemon,[0,23,-24],[15,4,12],.8);
  g.slot('vtx');
  g.tube(lemon,[[0,2,32],[0,2,42]],4,12);
  g.tube(black,[[0,2,41],[0,2,44]],3.8,12);
  g.tube(0x999ba1,[[0,2,44],[0,2,44.3]],2.6,12);
  g.tube(carbon,[[0,2,44.3],[0,2,44.6]],2.1,12);
  g.slot('bat');
  g.tube(0xeb4320,[[10,-3,8],[14,-3,14],[13,-5,18]],.85);
  g.tube(black,[[9,-3,8],[12,-3,14],[11,-5,18]],.85);
  g.box(0xd58b23,[13,-6,19],[7,5,6]);
}

// A chamfered section loft keeps the nose, roof and rear deck continuous.
function shell() {
  const vertices = [], faces = [];
  for (const [z, w, low, high] of [[-71,16,-12,1],[-46,21,-18,24],[38,21,-18,24],[64,17,-14,10]]) {
    const index = vertices.length / 3;
    for (const [x,y] of [[-w+4,low],[w-4,low],[w,low+4],[w,high-4],
      [w-4,high],[-w+4,high],[-w,high-4],[-w,low+4]]) vertices.push(x,y,z);
    if (index) for (let j=0; j<8; j++) {
      const a = index+j, b = index+(j+1)%8;
      faces.push(a-8,b-8,b, a-8,b,a);
    }
  }
  for (let j=1; j<7; j++) faces.push(0,j+1,j,24,j+24,j+25);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setIndex(faces);
  const result = geo.toNonIndexed();
  result.computeVertexNormals();
  return result;
}

export function vader(g) {
  const black = g.mat(0x181b23,.66), carbon = g.mat(0x2d303a,.53,.2);
  const trim = g.mat(0x383c46,.45,.16), smoke = g.mat(0x232933,.3,.34);
  arms(...g.spacing(116,117),(p, angle, d, edge) => {
    g.bar(black, p(5,-3),p(d,-3), 21,19,1);
    g.bar(carbon,p(12,-11),p(d,-11), 24,4);
    g.bar(carbon,p(18,6),p(149,6), 13,3);
    for (const r of [38,87,139]) {
      g.box(0x0d1016,p(r,6),[21.5,5,3.2]).rotation.y = angle;
      g.box(black,p(r,7,9),[5,5,4]).rotation.y = angle;
    }
    // Individual luminous squares on the side and underside of each beam.
    g.tube(0xea4834,[p(20,-3,edge*8),p(28,-2,edge*12),p(35,-2,edge*10.4)],.6);
    g.tube(0xfac851,[p(20,-6,edge*8),p(28,-5,edge*12),p(35,-4,edge*10.4)],.6);
    for (let i=0; i<15; i++) {
      g.led(p(35+7.25*i,-2,edge*10.6),[1.2,5.8,5.8],0xffedcd).rotation.y = angle;
    }
    for (let i=0; i<12; i++) {
      g.led(p(38+8.8*i,-13.1,-edge*9),[6,1.6,6],0xffedcd).rotation.y = angle;
    }
    const shoe = [[-24,-10],[-13,-20],[7,-20],[29,-5],[29,5],[7,20],[-13,20],[-24,10]];
    g.mesh(black,panel(shoe,14,[],true,1.4),p(d,-5)).rotation.y = angle;
    g.cyl(carbon,p(d,2),18,2);
    g.slot('motor');
    g.motor(p(d,11),32,18,smoke);
    g.slot('prop');
    g.rotor(p(d,25),89,0x454954,3,.88);
  g.slot('frame');
  });
  g.mesh(black,shell());
  // Black-on-black vented armour with a central dorsal fin.
  const vents = [];
  for (const x of [-12,12]) for (const z of [-35,-14]) vents.push([z,x,15,5]);
  for (const x of [-10,0,10]) for (const z of [11,28]) vents.push([z,x,12,5]);
  g.mesh(carbon, panel([[-45,-16],[36,-16],[36,16],[-45,16]],2.6,vents,true,.35),[0,26,-1]);
  g.mesh(trim, panel([[-12,-14],[12,-12],[12,12],[-12,14]],2,
    [-8,0,8].map(x=>[0,x,17,4.6]),true),[0,18.9,51]).rotation.x=.494;
  g.box(0x111217,[0,27,-20],[14,3,35],.8);
  g.mesh(carbon,panel([[-38,27],[-7,70],[-5,70],[-3,27]],3.2,[],false,.65));
  g.box(carbon,[0,11,-61],[22,31,3],1.4).rotation.x=.74;
  g.slot('cam');
  g.camera([0,6,-58],20,black,40);
  g.slot('frame');
  for (const s of sides) {
    g.tube(0x0e1014,[[s*12,4,-66],[s*12,5.6,-68]],1.8,10);
    g.tube(trim,[[s*12,5.6,-68],[s*12,5.85,-68.3]],1,6);
    for (const z of [-29,0,29]) {
      g.box(trim,[s*21,2,z],[2.6,24,3.5]);
      screw(g,[s*22.6,11,z],1.7,true);
    }
    g.cyl(0x4b515d,[s*5,28,-7],1.6,2);
    g.slot('rx');
    g.tube(0x101116,[[s*6,0,56],[s*22,0,62],[s*32,0,62]],1.8);
  g.slot('frame');
  }
  g.slot('bat');
  g.box(black,[0,-22,0],[32,12,46],2);
  g.box(0x101219,[0,-23,0],[33,13,21],1);
  g.slot('vtx');
  g.tube(black,[[0,2,60],[0,2,75]],6,16);
  g.tube(0x090b0e,[[0,2,73],[0,2,78]],8,16);
  g.slot('bat');
  g.tube(0xe63c19,[[3,-9,59],[3,-12,67],[3,-16,72]],2);
  g.tube(black,[[-3,-9,59],[-3,-12,67],[-3,-16,72]],2);
  g.box(0x424653,[0,-16,71],[16,8,11],1).rotation.x=.48;
  g.box(0xf5ae13,[0,-20,79],[16,8,11],1).rotation.x=.48;
}
