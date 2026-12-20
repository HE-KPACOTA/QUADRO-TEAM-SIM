// Adapted from the six procedural meshes in QUADRO.TEAM SIM.
// These extra boards and underslung packs are schematic visual details.
// They do not specify physical dimensions for production or assembly.
import { buildModel } from './geometry.js';
import { typeR, voidRacer } from './open.js';
import { moth26, solovey } from './ducted.js';
import { pyro, vader } from './sport.js';

const fleet={
  'type-r':[typeR,200,5],
  void:[voidRacer,200,5],
  moth26:[moth26,75,null],
  solovey:[solovey,0,null],
  pyro:[pyro,130,3],
  vader:[vader,330,7],
};

function board(g,slot,x,y,z,w,d) {
  g.slot(slot);
  const c={rx:0x155955,vtx:0x313d59,fc:0x28583c,esc:0x353048}[slot];
  const k=w/20;
  const gold=g.mat(0xf6b02e,.24,.53);
  g.box(c,[x,y,z],[w,k,d],.28*k);
  g.box(0x171720,[x,y+k,z],[w*.45,1.3*k,d*.52],.25*k);
  g.box(0x777e81,[x+w*.33,y+k,z],[w*.13,1.1*k,d*.28],.25*k);
  g.box(0x111823,[x-w*.32,y+k,z],[w*.12,1.1*k,d*.45],.25*k);
  for (const s of [-1,1]) {
    for(let i=0;i<6;i++) g.box(gold,[x+(i-2.5)*w*.15,y+.52*k,z+s*d*.435],[1.3*k,.2*k,d*.1]);
    for(let i=0;i<3;i++) g.box(0xb7b9b6,[x+(i-1)*w*.12,y+.81*k,z+s*d*.31],[1.1*k,.71*k,d*.051]);
    g.cyl(gold,[x+s*w*.436,y+.59*k,z-d*.26],.72*k,.16*k);
  }
  g.led([x-w*.304,y+1.12*k,z+d*.30],[1.1*k,.65*k,1.12*k],0xc0ffb3);
}

function pack(g,isVoid) {
  g.slot('bat');
  const charcoal=g.mat(0x282f3e,.39,.2);
  const tint=isVoid?0x9261ec:0xff7817;
  const ink=0x141722;
  g.box(charcoal,[0,-32,0],[35,31,66],3);
  for (let i=0;i<6;i++) {
    for(const s of [-1,1]) g.box(0x404859,[s*17.14,-44.5+5*i,0],[1,4.7,62],.49);
  }
  for(const s of [-1,1]) {
    g.box(ink,[0,-32,s*29],[35.8,31.8,8.5],1.7);
    g.box(tint,[0,-32,s*24.5],[35.6,31.6,2.1],.91);
    g.box(0x151821,[s*17.8,-32,0],[.68,25,42],.24);
    g.box(tint,[s*18.15,-41,-16],[.27,2.1,10]);
    for(let i=0;i<5;i++){
      g.box(0xd0d5e0,[s*18.15,-33,-19+i*2],[.24,8,1.11]).rotation.x=.24;
    }
  }
  g.box(0x13161c,[0,-32,0],[37,34.5,15],2.1);
  g.box(0x323542,[0,-49.35,0],[31,1,13],.45);
  for (let i=0;i<7;i++) g.box(tint,[(i-3)*3,-49.94,0],[1.65,.3,7]).rotation.y=.32;
  const end=isVoid?47:61;
  for (const s of [-1,1]) {
    g.tube(s===1?0xc8271c:ink,[[s*6,-34,32],[s*7,-31,end+13],[s*5,-17,end+15],[s*3,-5,end+11]],1.78);
  }
}

function complete(g,id) {
  switch (id) {
    case 'type-r':
    case 'void': {
      pack(g,id==='void');
      board(g,'rx',0,1.3,18.3,15,8.5);
      if(id==='type-r'){
        g.tube(0x282d37,[[0,1,19],[-6,1,28],[-22,6,40]],.76);
        g.tube(0x181b24,[[-22,6,40],[-38,11,54]],1.15);
      }
      break;
    }
    case 'pyro':
      board(g,'vtx',0,5.1,19,14,10);
      board(g,'rx',0,-2.5,19,12,10);
      g.tube(0x363640,[[0,-2,21],[-9,-2,29],[-18,2,38]],.69);
      break;
    case 'moth26':
      board(g,'vtx',0,5,7,13,9);
      board(g,'rx',0,-3.5,7,11,9);
      break;
    case 'vader':
      board(g,'fc',0,5,0,35,34);
      board(g,'esc',0,-7,0,35,34);
      board(g,'vtx',0,8,34,32,28);
      board(g,'rx',0,-5,40,25,20);
      break;
    case 'solovey':
      board(g,'fc',0,2,0,25,24);
      board(g,'vtx',0,2,24,17,18);
      board(g,'rx',0,-3,-23,14,13);
      break;
  }
}

export function getParts(id){
  if (!Object.hasOwn(fleet,id)) throw new RangeError('Неизвестный дрон '+id);
  const [build,mm,propIn]=fleet[id];
  return buildModel(g=>{
    build(g);
    complete(g,id);
  },{mm,propIn});
}
