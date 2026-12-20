// Savok. A local material library painted once at world creation.
// One cell is a bay, not an entire block. It can be swapped independently
// to vary curtains, railings, windows and doorways on each storey.
import * as THREE from 'three';

export const styles = {
  brick: 0, classic: 1, peach: 2, red: 3, school: 4, hospital: 5,
  industrial: 6, slab: 7, tower: 7, office: 5, shop: 3,
};
// Rows 10–13 cover Башиловская, 14 and 15 are the orange-red and
// yellow brick of the outlying schools and apartment blocks.
export const atlasRows = 16;
const stucco = ['#d3ad72','#efd79e','#e8dccc','#e4dfd4','#ede6d9','#d0d5d2','#bcaba0','#d3cbbb',null,null,'#d7c3a9','#bdb4a0','#f0e2d4',null,'#b95837','#e6c27a'];
const base = ['#814634','#a04f38','#958c7c','#6a6b63','#a99d88','#818586','#866c5d','#777978',null,null,'#83402f','#75392f','#813c31',null,'#773c33','#762737'];
const glass = ['#394652','#667581','#364453','#384954','#819dad','#364757','#56626a','#4d5e65'];

export function paintSurface(w, h, draw) {
  const page = document.createElement('canvas');
  page.width = w;
  page.height = h;
  const g = page.getContext('2d');
  draw(g);
  const texture = new THREE.CanvasTexture(page);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function grain(g, rand, amount) {
  const image = g.getImageData(0, 0, g.canvas.width, g.canvas.height);
  const data = image.data;
  for (let i=0; i<data.length; i+=4) {
    const n = (rand() - .5) * amount;
    data[i] += n;
    data[i+1] += n;
    data[i+2] += n;
  }
  g.putImageData(image, 0, 0);
}

function paintBay(g, rand, row, col) {
  // Two previously unused inserts in the storefront row. Paint from a
  // separate seed so the adjoining residential windows do not change.
  const greenBase=row===9 && (col===7 || col===8);
  if(greenBase) {
    row=11;
    let seed=903;
    rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  }
  const foot=greenBase?'#386653':base[row];
  const fill = (x,y,w,h,tint) => { g.fillStyle=tint; g.fillRect(x,y,w,h); };
  function fade(x,y,w,h,top,bottom) {
    const gradient = g.createLinearGradient(0,y,0,y+h);
    gradient.addColorStop(0,top);
    gradient.addColorStop(1,bottom);
    fill(x,y,w,h,gradient);
  }
  function opening(x,y,w,h,n,v,arch=false) {
    // Recessed reveals, a reflective pane behind PVC frames and mullions.
    g.save();
    const rad = arch ? w*.5 : 0;
    g.beginPath();
    g.roundRect(x,y,w,h,[rad,rad,0,0]);
    g.fillStyle = '#d6d1bc';
    g.shadowColor = '#201709b8';
    g.shadowBlur = 7;
    g.shadowOffsetY = 3;
    g.fill();
    g.shadowColor = 'transparent';
    g.clip();
    fill(x,y,w,h,'#4e4b40');
    fill(x+2,y+2,w-5,h-3,'#dbd5c9');
    fade(x+5,y+5,w-10,h-10,glass[v%glass.length],'#242c32');
    // Soft light from a courtyard across the glass.
    const realH = arch ? h-rad-4 : h;
    const oy = y+h-realH;
    if (v%3===0) {
      for (let k=0;k<8;k++) {
        const d = 4+rand()*12;
        fill(x+5+rand()*(w-d-10),oy+5,d,realH-11,'#e2d9bf1f');
      }
    } else if (v===1 || v===5) {
      const o = 10 + Math.round(rand()*25);
      fill(x+5,oy+4,w-10,o,'#e1e3d3a8');
      for (let k=4;k<o;k+=3) fill(x+5,oy+k,w-10,1,'#64604e50');
    } else {
      fill(x+6,oy+6,w*.2,realH-12,'#bab9b687');
      fill(x+w*.8,oy+6,w*.2-6,realH-12,'#c7c0b27a');
      fill(x+9,oy+6,w*.08,realH-12,'#e2dfd76a');
    }
    for (let k=0;k<16;k++) {
      const xx = x+6+rand()*(w-13), yy=y+h*(.4+rand()*.65);
      fill(xx,yy,7+rand()*12,7+rand()*14,'#252e1d23');
    }
    for (let i=1;i<n;i++) {
      const tx = x + w*i/n;
      fill(tx-3,y,6,h,'#f2ede1');
      fill(tx+2,y,2,h,'#8e928d');
    }
    if (arch || v===4 || v===6 || row===4) {
      const ty = arch ? y+rad : y+h*.32;
      fill(x,ty,w,5,'#c1c6c1');
      fill(x,ty,w,2,'#edeadd');
    }
    if (arch) {
      g.lineWidth = 9;
      g.strokeStyle = '#efeddd';
      g.stroke();
    }
    fade(x,y,w,13,'#160d0096','#1c191600');
    fill(x,y,7,h,'#271d0d4c');
    fill(x+5,y+h-5,w-10,1,'#d7e3e1');
    g.restore();
    fill(x-3,y+h,w+6,3,'#efede6');
    fill(x-3,y+h+3,w+6,2,'#655f56');
    fade(x-2,y+h+5,w+5,7,'#171a1f6c','#1d1b1700');
  }
  function brickwork() {
    // Scale corresponds to about 260 by 100 mm in the hero bays.
    const brickH = 192/(row>=10 ? 38 : 32);
    for (let i=-1;i<40;i++) {
      for (let j=-1;j<13;j++) {
        const x = j*16+(i%2)*8+4, y=i*brickH+4;
        const t = rand();
        if (row>=10) {
          const tone=t<.51 ? '249,242,223' : row===11?'52,45,38':'114,81,59';
          fill(x,y,15.4,brickH-.5, 'rgba('+tone+','+(.06+rand()*.16)+')');
          fill(x,y,15.4,.65,'#fff8e964');
          fill(x+15.35,y,.65,brickH,'#66594776');
          fill(x,y+brickH-.65,16,.65,'#543f3095');
          continue;
        }
        fill(x,y,15.4,brickH-.5, t<.44 ? 'rgba(255,244,194,'+(rand()*.2)+')' :
          'rgba(118,62,20,'+(rand()*.25)+')');
        fill(x,y,15.4,.65,'#fbedd761');
        fill(x+15.4,y,.6,brickH,'#5e4d3966');
        fill(x,y+brickH-.55,16,.55,'#886134aa');
      }
    }
  }
  if (row===13) {
    // Inserts for the small shops, wall-mounted equipment and patch repairs.
    if (col===0) {
      fill(0,0,200,200,'#95877c');
      for (let i=0;i<320;i++) {
        const x=rand()*200,y=rand()*200;
        fill(x,y,12+rand()*55,1+rand()*7,i%2 ? '#f5e3d320' : '#453d3420');
      }
    } else if (col===1) {
      fill(0,0,200,200,'#c7c7c0');
      fill(6,5,189,190,'#e1e2d8');
      fill(13,13,121,174,'#928f81');
      g.beginPath();
      g.ellipse(74,99,53,78,0,0,Math.PI*2);g.fillStyle='#575855';g.fill();
      for (let r=5;r<56;r+=6) {
        g.beginPath();g.ellipse(74,99,r,r*1.45,0,0,Math.PI*2);
        g.strokeStyle='#c2c3bd';g.lineWidth=2;g.stroke();
      }
      for (let k=0;k<8;k++) {
        const a=k*Math.PI/4;
        g.beginPath();g.moveTo(74,99);g.lineTo(74+Math.cos(a)*57,99+Math.sin(a)*82);g.stroke();
      }
      fill(145,25,42,13,'#628b8b');
      for (let i=0;i<7;i++) fill(150,160+i*3,32,1,'#858988');
    } else if (col===2) {
      fill(0,0,200,200,'#e5e9e9');
      g.lineWidth=7;g.strokeStyle='#328a60';
      g.beginPath();g.ellipse(44,100,14,57,0,0,Math.PI*2);g.stroke();
      g.beginPath();g.moveTo(31,83);g.lineTo(44,114);g.lineTo(59,55);g.stroke();
      g.fillStyle='#27403e';g.font='900 134px Arial,sans-serif';g.textAlign='center';
      g.fillText('СБЕР',113,147,93);
    } else if (col===3) {
      fill(0,0,200,200,'#bdc5be');
      opening(16,14,168,181,2,2);
      fill(18,68,164,5,'#e6e5db');
      fill(82,104,4,43,'#c8d0cf');fill(114,104,4,43,'#c8d0cf');
      fill(22,76,45,7,'#288763');fill(22,85,33,1,'#f1ecde');
    } else if (col===4) {
      fill(0,0,200,200,'#e9e7da');
      opening(3,8,194,184,3,7);
      fill(3,54,194,4,'#e0e5e1');
      for(let i=110;i<175;i+=5)fill(4,i,191,2,'#ede7d549');
    } else {
      const color=['#fad057','#c69b42','#df9561','#e0e0d7','#3a5064'][col-5];
      fill(0,0,200,200,color);
      for (let i=8;i<198;i+=9) {
        fill(i,0,1.3,200,'#534e3f35');
        fill(i+1,0,2,200,'#ffffff2c');
      }
      fade(0,0,200,37,'#1c19163c','#1c191600');
      fill(0,190,200,5,'#47484069');
    }
    return;
  }
  if (row===8) {
    // Glazed loggias. Solid cladding below, windows above.
    const siding=['#e78e6a','#c14237','#d6c6a8','#92979b','#d4d7d4','#cdc19f','#bc9572','#ddd6c9','#939998','#c3c6b6'][col];
    fill(0,0,200,200,siding);
    fill(0,0,200,6,'#53534e');
    if (col===5 || col===6) {
      fade(0,5,200,117,'#242630','#696962');
      fill(22,99,156,25,'#4d4940');
      fill(0,109,200,5,'#2d2b2b');
      for (let i=7;i<196;i+=13) fill(i,113,2,24,'#333136');
    } else {
      opening(1,2,198,120, col===8?2:4, (col+3)%8);
    }
    if (col>1) {
      for (let i=133;i<196;i+=6) fill(0,i,200,1,'#31313038');
      fill(5,130,3,65,'#fdf9f356');
      fill(190,130,3,65,'#3b3b3956');
    } else {
      fill(5,131,3,62,'#3b291c42');
      fill(190,131,3,62,'#fffae655');
    }
    fade(0,128,200,23,'#2a170934','#26180600');
    fill(0,125,200,4,'#e4e6df');
    fill(0,189,200,7,'#969895');
    return;
  }
  if (row===9) {
    fill(0,0,200,200,'#93918b');
    if (col<=2) {
      // Street-level storefront with a sill, sloped reflections and transoms.
      opening(1,2,198,180,col===2?3:2,col===0?2:7);
      fill(5,137,190,40,'#8fb4a567');
      fill(4,176,192,8,'#d4e4d4');
      fill(2,184,196,16,'#3c3b39');
    } else if (col===3) {
      opening(1,0,198,200,3,4);
    } else if (col===5) {
      // Grey enamel door and glazed transom of the rear porch at No. 9.
      fill(0,0,200,200,'#efe9df');
      fill(9,8,182,193,'#afa89c');
      opening(13,9,174,42,3,7);
      fill(13,55,174,145,'#3c434b');
      fade(16,58,103,142,'#59616b','#767877');
      fade(122,58,61,142,'#555d64','#707471');
      fill(23,66,89,121,'#44494866');
      fill(25,68,85,117,'#686d72');
      fill(102,108,5,31,'#151616');
      fill(101,108,9,3,'#939398');
      fill(134,93,15,23,'#333634');
      fill(137,95,9,6,'#888f82');
      for (let j=0;j<4;j++)for(let m=0;m<3;m++)fill(137+m*3,103+j*2,2,1.3,'#b6b9b1');
      fill(13,181,173,10,'#454e52');
      fade(8,0,188,100,'#191a1c66','#17202a00');
    } else if(col===6) {
      fill(0,0,200,200,'#7891a1');
      fill(3,3,194,194,'#b4bebe');
      fill(10,9,180,24,'#1d5777');
      g.fillStyle='white';g.textAlign='center';g.font='bold 16px Arial,sans-serif';
      g.fillText('ОБЪЯВЛЕНИЯ',100,27);
      for (const [x,y,w,h,tint] of [[11,38,78,87,'#e1ddc2'],[94,38,54,60,'#f2eee7'],
        [109,104,75,82,'#e7e0d2'],[12,129,42,48,'#d9b866'],[64,131,39,50,'#cdc7c2']]) {
        fill(x,y,w,h,tint);fill(x+3,y+3,w*.57,6,'#5d7269');
        for(let i=14;i<h-3;i+=4)fill(x+3,y+i,(w-5)*(.5+rand()*.5),2,'#48364270');
      }
    } else {
      fill(5,4,190,192,'#b5b3aa');
      for (let i=9;i<195;i+=5) fill(6,i,187,1,'#565649');
      fill(3,192,194,5,'#4c4a43');
    }
    return;
  }

  fill(0,0,200,200,stucco[row]);
  if (row===0 || row===6 || row===10 || row===11 || row>=14) brickwork();
  else if (row===12) {
    // Repainted masonry, white over joints.
    for(let i=0;i<37;i++) {
      fill(0,4+i*5.2,200,.8,'#8776653a');
      for(let j=0;j<13;j++) fill(j*16+i%2*8,4+i*5.2,1,5.2,'#87766533');
    }
  }
  else if (row===1 || row===4) {
    if (col===6 || col===8) {
      for (let y=5;y<198;y+=24) {
        fill(0,y,200,2,'#4f3d274e');
        fill(0,y+2,200,2,'#fffad256');
      }
    }
  } else {
    fill(3,0,2,200,'#352f293a');
    fill(5,0,1.5,200,'#ffffff8a');
    fill(0,4,200,2,'#5856463a');
    fill(0,6,200,1.7,'#fbfaf47a');
    if (row===2 || row===3) {
      for (let x=2;x<200;x+=16) fill(x,0,1,200,'#41342613');
      for (let y=2;y<200;y+=16) fill(0,y,200,1,'#52483b12');
    }
  }
  for (let k=0;k<12;k++) {
    fade(Math.round(rand()*195),5,1+rand()*5,10+rand()*77,'#2a251907','#43341e00');
  }
  if (row===12 && (col===0 || col===1)) {
    // Pair of recessed metal service doors on the south end of No. 11.
    fill(0,0,200,200,'#d7c3a9');
    brickwork();
    fill(0,158,200,42,'#937f71');
    fill(39,26,122,34,'#c3b4a0');
    fill(44,30,112,26,'#55433b');
    for(let y=31;y<57;y+=3)fill(45,y,110,1.2,'#a89180');
    for(let x=45;x<157;x+=8)fill(x,31,.85,25,'#4e393179');
    fill(34,63,132,137,'#49362e');
    fill(38,67,124,133,col===0 ? '#885f50' : '#93685a');
    for(let i=0;i<280;i++) {
      const x=38+rand()*119,y=68+rand()*128;
      fill(x,y,1+rand()*4,rand()*17,i%3 ? '#473d301b' : '#d5a28a25');
    }
    fade(38,67,124,16,'#2b1d1696','#2d1f1800');
    fill(97,68,3,132,'#47342f');fill(100,68,2,132,'#cda08b');
    fill(89,131,5,12,'#42362e');fill(89,131,13,3,'#554538');
    for(const x of [37,159])for(const y of [83,169])fill(x,y,5,11,'#4f3d37');
    for(const y of [189,193,195])fill(38,y,124,1,'#422c2366');
    return;
  }
  if (col===7) {
    fill(0,0,200,200,foot);
    fill(0,0,200,15,'#2f211438');
    fill(0,175,200,25,'#3024166e');
    fill(72,79,56,52,'#251d15a3');
    for (let i=85;i<129;i+=10) fill(72,i,56,3,'#0e1114b1');
    return;
  }
  if (col===9) return;
  if (col===8) {
    fill(0,157,200,43,foot);
    fill(0,156,200,3,'#562f268d');
    fill(52,42,96,158,'#252e31');
    fill(56,45,88,154,'#455556');
    fill(60,50,80,22,'#1d292f');
    fill(60,78,80,120,row===15?'#0c493b':'#354343');
    fill(67,85,66,103,row===15?'#227157':'#4d5852');
    if(row===15) {
      fill(72,90,56,40,'#203d40');
      fill(75,93,50,34,'#789b9d');
      fill(74,146,52,36,'#1a614b');
    }
    fill(71,110,5,28,'#171e20');
    fill(145,106,11,21,'#545150');
    fill(147,109,7,5,'#bdbeb5');
    fade(19,25,162,63,'#0e1419b9','#27242400');
    return;
  }
  if (row===4) {
    const arch = col===5 || col===6;
    opening(53,arch?13:29,94,arch?150:133,2,col,arch);
  } else if (row===6) {
    opening(16,25,168,88,4,4);
    fill(20,65,161,4,'#aba495');
  } else if (row===5) {
    opening(8,28,184,110,4,col);
    fill(7,149,186,30,'#64788850');
  } else {
    const width = col===1 || col===3 ? 120 : 93;
    const x=(200-width)/2;
    opening(x,37,width,100,width>110?3:2,col);
    if (col===6 && (row===0 || row>=10)) {
      for (let i=x;i<=x+width;i+=9) fill(i,37,2,101,'#1d2426');
      for (let i=37;i<139;i+=13) fill(x,i,width,2,'#212122');
    }
    if (col===5) {
      fill(9,113,39,28,'#44353187');
      fill(8,110,38,26,'#d9d9cf');
      fill(11,113,21,20,'#777672');
      for (let k=115;k<135;k+=3) fill(12,k,19,1,'#aaa9a1');
    }
  }
}

export function paintWalls() {
  let seed = 62031;
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  return paintSurface(2000,200*atlasRows,g=>{
    let grainSeed;
    for (let row=0;row<atlasRows;row++) {
      if(row===14)grainSeed=seed;
      for (let col=0;col<10;col++) {
        g.save();
        g.translate(col*200,row*200);
        g.beginPath();
        g.rect(0,0,200,200);
        g.clip();
        paintBay(g,rand,row,col);
        g.restore();
      }
    }
    seed=grainSeed;
    grain(g,rand,16);
  });
}

export function paintRoof() {
  let seed = 171;
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const tex = paintSurface(512,512,g=>{
    for (let i=0;i<8;i++) {
      const grey = 110 + Math.floor(rand()*10);
      g.fillStyle = 'rgb('+grey+','+(grey+1)+','+(grey+2)+')';
      g.fillRect(i*64,0,64,512);
      g.fillStyle = '#3a393852';
      g.fillRect(i*64,0,2,512);
      g.fillStyle = '#c1c0b86f';
      g.fillRect(i*64+2,0,1,512);
      g.fillRect(i*64,Math.floor(rand()*510),64,2);
    }
    grain(g,rand,22);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}
