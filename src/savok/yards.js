import { seed } from './plan.js';

// Yard furniture is in metres. In each local frame the longer edge runs
// along Z. The seed belongs to this plot, so inserting another courtyard
// never changes the furniture here or the city's random sequence.
const sides = [-1, 1];
const iron = 0x38434a, steel = 0x89979b, wood = 0xb47c49, ivory = 0xefe9d4;
const palettes = [
  [0x166d80, 0xf5ae25, 0xbe473d, 0x507c78],
  [0x334f90, 0xf0763b, 0x50ada8, 0x516e87],
  [0x328265, 0xf2c343, 0xbb4644, 0x9a5945],
  [0x44637b, 0xe94e39, 0xacc653, 0x50756b],
];

function local(ctx, site) {
  const { x, z, w, d } = site;
  const rand = seed(Math.imul(Math.round(x*100), 73856093) ^ Math.imul(Math.round(z*100), 19349663));
  const sign = rand() < .5 ? 1 : -1;
  const c = w > d ? 0 : sign, s = w > d ? sign : 0;
  const yaw = Math.atan2(s, c), a = Math.min(w, d)/2, b = Math.max(w, d)/2;
  const X = (u, v) => x + c*u + s*v;
  const Z = (u, v) => z - s*u + c*v;
  const pick = arr => arr[Math.floor(rand()*arr.length)];

  function box(u, y, v, width, h, depth, color, angle = 0) {
    ctx.box(X(u,v), y, Z(u,v), width, h, depth, color, yaw+angle);
  }
  function hit(u, y, v, width, h, depth, angle = 0) {
    ctx.solid(X(u,v), y, Z(u,v), width, h, depth, yaw+angle);
  }
  function block(u, y, v, width, h, depth, color, angle = 0) {
    box(u,y,v,width,h,depth,color,angle);
    hit(u,y,v,width,h,depth,angle);
  }
  function tube(u, y, v, endX, endY, endZ, r, color) {
    ctx.pole(X(u,v),y,Z(u,v),X(endX,endZ),endY,Z(endX,endZ),r,color);
  }
  function post(u, v, height, r, color, from = 0) {
    tube(u,from,v,u,height,v,r,color);
    hit(u,(height+from)/2,v,r*2,height-from,r*2);
  }
  function floor(color) {
    block(0,.005,0,2*a,.05,2*b,color);
  }
  function bench(u, v, facing) {
    for(const i of sides) {
      box(u+.75*i,.24,v,.12,.43,.48,iron);
      box(u+.75*i,.61,v-.23*facing,.07,.63,.07,iron);
    }
    for(let i = -1; i <= 1; i++) {
      box(u,.46,v+i*.177,2.1,.07,.157,wood);
      box(u,.78+i*.117,v-.26*facing,2.1,.103,.052,0xce9051);
    }
    hit(u,.255,v,2.1,.5,.53);
    hit(u,.716,v-.25*facing,2.1,.44,.082);
  }
  function light(u, v) {
    post(u,v,3.8,.063,iron);
    tube(u,.025,v,u,.44,v,.105,iron);
    tube(u,3.72,v,u,4.14,v,.166,0xf5edd2);
    tube(u,4.14,v,u,4.23,v,.245,iron);
    hit(u,3.98,v,.39,.51,.39);
  }
  // Slate planters, timber coping and clusters of perennials.
  function bed(u, v, length, blossoms) {
    box(u,.23,v,1.42,.4,length,0x646764);
    box(u,.43,v,1.49,.08,length+.06,wood);
    box(u,.485,v,1.33,.06,length-.1,0x574539);
    const n = Math.ceil(length/.91);
    for(let i = 0; i < n; i++) {
      const t = v+length*((i+.5)/n-.5), h = .32+.17*rand();
      box(u,.5+h/2,t,1.23,h,length/n-.025,pick([0x4c7036,0x647d36,0x597733]));
      const f = u+(i%2 ? 1 : -1)*(.14+.27*rand());
      tube(f,.47+h,t,f,.59+h,t,.14,blossoms);
      tube(f,.59+h,t,f,.625+h,t,.066,0xe7be54);
      box(2*u-f,.54+h,t+.073,.236,.134,.222,0x829c4b,.39);
    }
    hit(u,.52,v,1.5,1.04,length+.06);
  }
  return { a,b,rand,pick,box,hit,block,tube,post,floor,bench,light,bed,colors:pick(palettes) };
}

function play(yard) {
  const { a,b,rand,box,hit,block,tube,post,floor,bench,light,colors } = yard;
  const [main,trim,accent,rubber] = colors;
  const bridge = -.38*b, swings = .4*b;
  const side = rand() < .5 ? 1 : -1;
  floor(rubber);
  for(const [x,z,r,col] of [[0,bridge,3.34,main],[-side*.44*a,swings,2.18,main],[side*.44*a,swings,1.82,accent]]) {
    tube(x,.031,z,x,.041,z,r,col);
  }
  // Two timber towers, a slatted bridge and a real 1.4 m underpass.
  for(const s of sides) {
    const x = 1.96*s;
    for(const i of sides) for(const j of sides) {
      const u = x+i*.67, v = bridge+j*.67;
      block(u,1.62,v,.12,3.24,.12,wood);
      box(u,.18,v,.14,.36,.14,main);
      box(u,3.12,v,.145,.18,.145,trim);
    }
    block(x,3.31,bridge,1.93,.18,1.87,s === side ? accent : main);
    box(x,3.426,bridge,1.62,.056,1.61,trim);
    block(x,1.5,bridge,1.54,.15,1.56,main);
    for(const i of sides) {
      const z = bridge+i*.67;
      const limit = i === side ? 1.35 : .79;
      for(let k = -3; k <= 3; k++) box(x+k*.18,1.58+limit/2,z,.138,limit,.08,k%2 ? trim : accent);
      hit(x,1.58+limit/2,z,1.29,limit,.08);
    }
    // A rung ladder at one end and a low steel slide on the other.
    if(s === side) {
      const u = x+s*.72;
      for(let k = 1; k < 6; k++) tube(u,.24*k,bridge-.59,u,.24*k,bridge+.59,.04,steel);
      hit(u,.72,bridge,.08,1.32,1.18);
    } else {
      for(let j = -4; j <= 4; j++) {
        const z = bridge+j*.101;
        tube(x+s*.73,1.535,z,x+s*3.13,.215,z,.067,0xb6c4c6);
      }
      for(let j = 0; j < 6; j++) {
        const u = x+s*(.93+j*.4), y = 1.399-.22*j;
        hit(u,y+.094,bridge,.405,.444,.95);
      }
      for(const t of sides) {
        const z = bridge+t*.44;
        tube(x+s*.73,1.636,z,x+s*3.13,.316,z,.081,accent);
        tube(x+s*.73,1.74,z,x+s*3.13,.42,z,.067,trim);
      }
    }
    const z = bridge+.66*s;
    tube(-1.27,2.3,z,1.27,2.3,z,.048,trim);
    for(let k = -5; k <= 5; k++) tube(k*.22,1.55,z,k*.22,2.31,z,.022,ivory);
    hit(0,1.92,z,2.54,.85,.094);
  }
  for(let k = -7; k <= 7; k++) box(k*.166,1.5,bridge,.154,.118,1.29,wood);
  hit(0,1.5,bridge,2.49,.119,1.29);

  // The chains are separate obstacles. Leave the space under the beam open.
  const x = -side*.44*a;
  for(const t of sides) {
    post(x+t*1.72,swings,2.61,.083,main);
    const seat = x+t*.79;
    for(const s of sides) post(seat+s*.315,swings,2.56,.017,steel,.53);
    block(seat,.53,swings,.704,.091,.41,trim);
    box(seat,.587,swings,.58,.025,.32,iron);
  }
  block(x,2.6,swings,3.81,.16,.17,accent);

  // Low four-seat roundabout. Its base uses two overlapping chords.
  const hub = -x;
  tube(hub,.09,swings,hub,.264,swings,1.18,trim);
  hit(hub,.17,swings,2.24,.2,1.18);
  hit(hub,.17,swings,1.18,.2,2.24);
  post(hub,swings,1.13,.1,main);
  for(let j = 0; j < 4; j++) {
    const angle = j*Math.PI/2, i = Math.sin(angle), k = Math.cos(angle);
    const u = hub+i*.88, v = swings+k*.88;
    box(u,.39,v,.113,.28,.11,iron);
    block(u,.56,v,.53,.082,.36,main,angle);
    tube(hub,.98,swings,hub+.58*i,.98,swings+.58*k,.035,ivory);
    hit(hub+.29*i,.98,swings+.29*k,.07,.07,.59,angle);
  }
  for(const s of sides) bench(s*.55*a,s*(b-.73),-s);
  light(-a+.52,-b+.59);
  if(b > 10) {
    // Additional balance beams for long yards.
    for(let k = -2; k <= 2; k++) {
      const h = k%2 ? .33 : .5;
      block(k*1.28,h/2,.27*(k%2),1.25,h,.25,k%2 ? trim : accent,k%2 ? .32 : -.32);
    }
  }
}

function sport(yard) {
  const { a,b,rand,box,hit,block,tube,floor,pick } = yard;
  const [surface,key,net] = pick([
    [0x3e766a,0xb85844,0x315e4b],[0x447296,0xa44f44,0x3f535f],[0xa45548,0x407566,0x355763],
  ]);
  const end = b-1.82, side = a-1.24, radius = Math.min(1.82, end*.31);
  const six = rand() > .5;
  floor(surface);
  function stripe(x,z,w,d,angle = 0) {
    box(x,.049,z,w,.011,d,ivory,angle);
  }
  // Painted field, goal boxes, centre circle and free throw arcs.
  function arc(z,dir,r,n) {
    for(let j = 0; j < n; j++) {
      const t = Math.PI*(j+.5)/n;
      stripe(r*Math.cos(t),z+dir*r*Math.sin(t),.082,Math.PI*r/n+.025,dir === 1 ? -t : t);
    }
  }
  stripe(0,0,2*side,.083);
  for(const s of sides) {
    arc(0,s,radius,13);
    const pen = Math.min(4.3,end*.44);
    const limit = Math.min(2.98,side*.54);
    const line = s*(end-pen);
    box(0,.037,s*(end-pen/2),2*limit,.012,pen,key);
    stripe(0,s*end,2*side,.09);
    stripe(s*side,0,.09,end*2);
    stripe(0,line,2*limit,.082);
    arc(line,-s,Math.min(pen*.32,1.26),9);
    for(const t of sides) stripe(t*limit,s*(end-pen/2),.083,pen);

    // Low boards and a tall ball screen at each end. Side sections
    // deliberately stop short of the centre for two opposing entrances.
    const z = s*(b-.265), height = six ? 4.45 : 3.64;
    const edge = a-.29;
    box(0,.42,z,edge*2,.81,.11,net);
    for(let i = -3; i <= 3; i++) box(i*edge/3,height/2,z,.095,height,.099,net);
    const rows = Math.ceil((height-.76)/.29);
    for(let i = 1; i <= rows; i++) box(0,.76+i*(height-.76)/rows,z,edge*2,.021,.024,steel);
    for(let i = -16; i <= 16; i++) box(i*edge/16,(height+.77)/2,z,.018,height-.77,.022,steel);
    hit(0,height/2,z,edge*2,height,.115);
    for(const t of sides) {
      const lip = Math.abs(z)-1.4;
      block(t*edge,.474,s*(lip/2+1.4),.117,.92,lip,net);
      box(t*edge,.889,s*(lip/2+1.4),.133,.075,lip,ivory);
    }

    // Striped mini football frame. Only the nets, uprights and crossbar
    // collide, never the clear opening or the overhead approach.
    const front = s*end, rear = front+s*1.09;
    for(const t of sides) {
      block(t*1.55,1.052,front,.098,2.1,.1,ivory);
      for(let j = 0; j < 5; j++) box(t*1.55,j*.404+.22,front,.105,.174,.107,0xb33831);
      hit(t*1.55,1.04,front+.54*s,.055,2.07,1.1);
      for(let j = 0; j < 10; j++) box(t*1.55,.085+.22*j,front+.54*s,.022,.021,1.1,ivory);
      for(let j = 1; j <= 5; j++) box(t*1.55,1.039,front+.218*s*j,.019,2.04,.021,ivory);
    }
    block(0,2.1,front,3.2,.102,.107,ivory);
    for(let i = -3; i <= 3; i++) box(i*.42,2.1,front,.207,.109,.114,0xb33831);
    for(let j = -7; j <= 7; j++) box(j*.205,1.04,rear,.016,2.06,.02,ivory);
    for(let j = 0; j <= 9; j++) box(0,.085+.22*j,rear,3.1,.02,.02,ivory);
    hit(0,1.04,rear,3.1,2.08,.04);
    // Basketball board with a braced arm, rolled rim and braided net.
    block(0,3.35,(front+z)/2,.115,.15,Math.abs(z-front),iron);
    block(0,3.38,front,1.78,1.04,.093,ivory);
    const ring = front-.38*s;
    for(const t of sides) {
      box(t*.34,3.317,front-.049*s,.054,.525,.026,0xaa3420);
      box(0,3.317+t*.234,front-.049*s,.69,.055,.026,0xaa3420);
    }
    for(let j = 0; j < 10; j++) {
      const p = j*Math.PI/5, q = (j+1)*Math.PI/5;
      const u = Math.cos(p)*.249, v = Math.sin(p)*.249;
      tube(u,3.08,ring+v,.249*Math.cos(q),3.08,ring+.249*Math.sin(q),.025,0xe75720);
      tube(u,3.07,ring+v,u*.62,2.76,ring+v*.62,.01,ivory);
    }
    box(0,3.08,front-.105*s,.146,.05,.154,0xe75720);
    hit(0,2.93,ring,.51,.36,.526);
  }
}

function garden(yard) {
  const { a,b,rand,box,hit,block,tube,post,floor,bench,light,bed,colors } = yard;
  const [trim,flower,accent] = colors;
  const lattice = rand() > .5;
  floor(0x688146);
  // Gravel loop and four paved approaches. The cross-path continues
  // through the gazebo instead of terminating at its posts.
  for(const s of sides) {
    box(.63*s*a,.035,0,1.37,.01,b*1.52,0xb7ab8e);
    box(0,.036,.71*s*b,a*1.29,.013,1.26,0xb7ab8e);
    bed(s*(a-1.11),0,b*1.39,s > 0 ? accent : flower);
    light(s*(a-.61),s*(b-.66));
    bench(s*.37*a,s*(b-.55),-s);
    bench(-s*.37*a,s*(b-.55),-s);
    const inner = s*Math.max(3.43,.46*b);
    bed(-s*.31*a,inner,2,flower);
    bed(s*.31*a,inner,2,accent);
  }
  box(0,.046,0,2*a,.018,1.83,0xb3ada0);
  box(0,.047,0,1.72,.021,2*b,0xb3ada0);
  block(0,.081,0,4.52,.146,4.29,0x948777);
  for(let i = -10; i <= 10; i++) box(i*.204,.16,0,.196,.025,4.11,wood);
  for(const s of sides) {
    for(const t of sides) {
      block(s*1.92,1.41,t*1.81,.173,2.77,.17,iron);
      box(s*1.92,.337,t*1.81,.239,.497,.232,trim);
      box(s*1.92,2.48,t*1.81,.263,.171,.261,wood);
    }
    block(s*1.94,2.72,0,.19,.191,4.38,wood);
    block(0,2.88,s*1.83,4.59,.18,.18,wood);
    if(lattice) {
      for(let j = -4; j <= 4; j++) box(s*1.91,1.387,j*.151,.1,2.49,.07,wood);
      hit(s*1.91,1.387,0,.11,2.5,1.28);
    }
  }
  // Alternate a translucent-looking series of skylight strips with
  // a green corrugated roof. Both have the same continuous soffit.
  block(0,3.019,0,4.81,.11,4.7,lattice ? trim : 0xb9cdd0);
  for(let i = -7; i <= 7; i++) box(.321*i,3.105,0,lattice ? .042 : .168,.069,4.68,lattice ? steel : wood);
  post(0,0,2.96,.024,iron,2.55);
  tube(0,2.454,0,0,2.61,0,.217,ivory);
  hit(0,2.53,0,.41,.157,.41);
}

function plaza(yard) {
  const { a,b,rand,box,hit,block,floor,bench,light,bed,colors } = yard;
  const [main,trim,accent] = colors;
  const sculpture = rand() < .5;
  floor(0x9b9891);
  // Dark bands cut across the stone paving. A contrasting brass strip
  // leads to the passage running through the centre of the composition.
  for(let i = -Math.floor(b/1.82); i <= Math.floor(b/1.82); i++) {
    if(Math.abs(i*1.82) < b-.12) box(0,.034,i*1.82,a*2,.011,.217,0x73767a);
  }
  for(const s of sides) {
    box(s*1.84,.041,0,.12,.014,b*2,0xbe9d5a);
    box(s*(a-2.65),.042,0,.47,.015,b*2,0xcac1b2);
    light(s*(a-.61),s*(b-.8));
    light(-s*(a-.61),s*(b-.8));
    for(const t of sides) {
      bench(t*(a-1.62),s*(b-1.4),-s);
      bed(t*(a-1.48),s*b*.38,b*.44,trim);
    }
  }
  const n = Math.min(7, 2*Math.floor(b/5)+3);
  const gap = Math.min(2.61,b*1.12/(n-1));
  // Offset colour portals or a timber arcade. Only the two feet and the
  // lintel are solid. Keep the centreline clear with either arrangement.
  for(let i = 0; i < n; i++) {
    const k = i-(n-1)/2;
    const z = gap*k, h = sculpture ? 3.75-.4*Math.abs(k) : 3.22;
    const offset = sculpture ? Math.sin(k)*.71 : 0;
    const color = sculpture ? [accent,main,trim][i%3] : iron;
    for(const t of sides) {
      const x = t*1.81+offset;
      block(x,h/2,z,.217,h,.23,color);
      box(x,.19,z,.269,.38,.265,iron);
      box(x,1.28,z,.227,.098,.241,ivory);
    }
    block(offset,h+.108,z,3.84,.217,.23,sculpture ? color : wood);
    if(!sculpture && i < n-1) {
      // Narrow overhead slats spaced well below the drone's diameter.
      const m = Math.ceil(gap/.176);
      for(let j = 0; j < m; j++) box((j%2)*.195-.095,h+.28,z+(j+.5)*gap/m,4.358,.127,.1,wood);
    }
  }
  if(!sculpture) hit(0,3.5,0,4.55,.13,(n-1)*gap);
}

function utility(yard) {
  const { a,b,rand,pick,box,hit,block,floor,bench,light } = yard;
  floor(0x797976);
  const garages = Math.floor((2*a-1)/3.35);
  const pitch = (2*a-1)/garages, depth = Math.min(5.96,b*.75), front = -b+.57+depth;
  const paints = [0x6a787d,0x6c7362,0x9b6853,0x697478,0x67807a];
  // Each lock-up has two leaves, a transom, louvres and a shallow drip.
  for(let j = 0; j < garages; j++) {
    const x = (j-(garages-1)/2)*pitch, z = front-depth/2;
    const color = pick(paints);
    block(x,1.32,z,pitch-.04,2.64,depth,0x9d9586);
    block(x,2.704,z,pitch-.021,.129,depth+.344,iron);
    box(x,1.17,front+.029,3.03,2.29,.063,iron);
    for(const t of sides) {
      const u = x+t*.745;
      box(u,1.156,front+.073,1.457,2.189,.068,color);
      for(let i = -2; i <= 2; i++) box(u+i*.247,1.175,front+.112,.034,2.13,.027,steel);
      for(const h of [.31,1.98]) box(x+t*1.465,h,front+.13,.119,.155,.05,iron);
      box(x+t*.091,1.12,front+.165,.053,.194,.074,iron);
    }
    hit(x,1.17,front+.09,3.03,2.3,.175);
    box(x+.97,2.464,front+.033,.522,.194,.071,iron);
    for(let i = -1; i <= 1; i++) box(x+.97,2.462+i*.061,front+.084,.48,.019,.045,steel);
    box(x-1.148,1.763,front+.151,.396,.27,.045,ivory);
    box(x-1.148,1.78,front+.18,.26,.055,.024,0xb24334);
    for(let k = -3; k <= 3; k++) box(x+k*.41,2.781,z,.049,.043,depth+.256,steel);
  }
  const rack = a*.39, width = Math.min(7.7,a*.99), z = b-2.57;
  const paint = rand() < .5 ? 0x306769 : 0x6b4439;
  // Refuse enclosure. Keep the gap above the bins and the front open.
  for(const s of sides) {
    for(const t of sides) block(rack+s*width/2,1.34,z+1.53*t,.122,2.649,.122,iron);
    hit(rack+s*width/2,1.1,z,.1,2.1,3.04);
  }
  for(let i = 0; i < 13; i++) {
    const y = .17+i*.157;
    box(rack,y,z+1.53,width,.131,.086,paint);
    for(const t of sides) box(rack+t*width/2,y,z,.086,.131,3.03,paint);
  }
  hit(rack,1.1,z+1.53,width,2.12,.1);
  block(rack,2.719,z,width+.57,.16,3.83,steel);
  for(let i = -9; i <= 9; i++) box(rack+i*width/18,2.822,z,.077,.055,3.75,iron);
  const n = Math.floor((width-.25)/1.53);
  for(let j = 0; j < n; j++) {
    const u = rack+(j-(n-1)/2)*1.53;
    const color = j === 0 ? 0x336d9e : pick([0x326456,0x515955,0x4c5f60]);
    box(u,.63,z,1.306,.979,1.1,color);
    block(u,1.165,z,1.382,.143,1.2,iron);
    hit(u,.584,z,1.314,1.098,1.105);
    box(u,.769,z-.57,.46,.253,.054,ivory);
    box(u,.754,z-.601,.34,.127,.025,color);
    for(const t of sides) {
      box(u+t*.51,.141,z-.378,.112,.213,.136,iron);
      box(u+t*.51,.141,z+.378,.112,.213,.136,iron);
    }
  }
  // Orange-and-white service barrier and a small rest bay.
  const gate = -.58*a;
  for(const s of sides) block(gate+1.74*s,.58,z,.143,1.15,.188,0xc45123);
  block(gate,.937,z,3.54,.15,.13,ivory);
  for(let j = -3; j <= 3; j++) box(gate+.47*j,.937,z,.244,.157,.137,0xc45123);
  bench(gate,b-.62,-1);
  light(-a+.52,b-.63);
}

const layouts = { play, sport, garden, utility, plaza };

export function addYards(ctx, sites) {
  for(const site of sites) {
    const { x,z,w,d,kind } = site;
    if(!Object.hasOwn(layouts,kind) || ![x,z,w,d].every(Number.isFinite) || Math.min(w,d) < 13) {
      throw new RangeError('Некорректный участок двора «'+site.id+'»');
    }
    ctx.reserve(x,z,w,d);
    layouts[kind](local(ctx,site));
  }
}
