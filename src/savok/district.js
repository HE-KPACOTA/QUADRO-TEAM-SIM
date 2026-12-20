// The site plan uses local metres. The three historical names in the guide
// are deliberately not new roads. See the attached panorama log for sources.
const B='Башиловская', V='Вятская', P='Полтавская', F='4-й Вятский переулок';
const K='1-я Квесисская', Q='2-я Квесисская', A='1-я Бебеля', S='Писцовая';

export function expand({a,block,roads,lanes,yards,paths,sites,shops,seed}) {
  const rand=seed(36985);
  // x,z, footprint, height, storeys, finish, number, street side, detail
  function group(street,rows) {
    for(const [x,z,w,d,h,n,kind,num,face,detail=1] of rows)
      block(x,z,w,d,h,n,kind,num,face,detail,street);
  }
  group(B,[
    [-25,494,16,84,20,6,'brick','1к1','E',2],[-73,506,17,68,20,6,'slab','1к2','W'],
    [-62,382,71,16,29,9,'peach','3к1','S'],[24,375,14,55,18,5,'classic','4','W'],
    [24,471,14,62,18,5,'brick','2','W'],
    [-23,-247,16,68,24,7,'brick','19с2','E'],[-22,-324,15,51,17,5,'brick','19с3','E'],
    [-27,-408,17,54,30,9,'slab','21','E',2],
    [-123,-472,16,63,29,9,'peach','23к1','E'],[-163,-476,14,72,29,9,'peach','23к2','W'],
    [-118,-548,16,61,29,9,'peach','23к3','E'],[-171,-552,16,56,29,9,'peach','23к4','W'],
    [-103,-651,15,65,21,6,'classic','25','E'],[-106,-761,16,70,30,9,'peach','27','E'],
    [-105,-852,15,81,30,9,'brick','29','E'],[-107,-946,18,77,39,12,'slab','31','E',2],
    [27,-276,15,70,18,5,'slab','20','W'],[25,-426,13,71,18,5,'brick','22','W'],
    [-55,-575,16,62,17,5,'classic','24','W'],[-60,-661,14,61,17,5,'brick','26','W'],
    [-53,-757,19,64,23,7,'slab','28','W'],[-59,-879,16,61,22,6,'office','28к2','W'],
    [-51,-968,30,33,18,5,'office','30','W'],[-55,-1035,21,15,10,3,'office','32','W'],
  ]);
  group(V,[
    [323,-243,26,63,14,3,'office','41А','E',0],
    [309,-326,51,36,9,2,'industrial','41Гс1','E'],[324,-118,20,41,20,5,'slab','35с4','E'],
    [325,-419,23,68,18,4,'office','43','E'],[318,-531,34,120,23,5,'red','47','E'],
    [326,-655,17,65,23,6,'office','49','E'],[323,-772,20,84,18,5,'brick','51','E'],
    [317,-882,28,63,22,6,'office','53','E'],[331,-960,14,50,29,9,'slab','55','E'],
    [380,-955,18,50,18,5,'classic','74','W'],[377,-870,15,68,28,9,'brick','70','W'],
    [379,-767,15,65,16,5,'brick','66','W'],[377,-643,16,83,18,5,'classic','60','W'],
    [382,-533,18,68,29,9,'peach','54','W'],[375,-435,15,67,23,7,'slab','50','W'],
    [378,-290,17,77,18,5,'brick','46','W'],[383,-183,17,78,19,5,'red','42','W'],
    [377,-86,14,68,17,5,'brick','38','W'],[380,-7,14,63,29,9,'peach','32','W'],
    [377,84,14,63,18,5,'classic','28','W'],[384,166,19,70,30,9,'slab','22','W'],
    [378,305,16,56,29,9,'peach','14','W'],[380,375,14,50,18,5,'brick','10','W'],
    [378,491,18,92,25,7,'classic','4','W'],[325,504,17,67,18,5,'brick','3','E'],
    [321,368,16,70,24,7,'classic','7','E'],
  ]);
  group(F,[
    [416,-396,54,16,26,8,'brick','2','S'],[422,-344,62,12,16,5,'slab','3','N'],
    [275,-391,66,14,15,4,'office','4','S'],[175,-391,77,14,19,5,'classic','6','S'],
    [68,-395,48,20,17,5,'brick','12','S'],[-82,-390,60,14,18,5,'classic','14','S'],
    [-161,-396,51,15,18,5,'brick','16к1','S'],[-233,-394,42,16,19,5,'classic','16к2','S'],
    [-304,-397,55,15,18,5,'brick','20','S'],[-355,-399,24,16,18,5,'classic','22','S'],
    [-408,-404,50,13,18,5,'brick','24к1','S',2],
    [-453,-408,14,49,18,5,'brick','24к2','E'],[-410,-473,60,14,18,5,'brick','24к3','S'],
    [214,-339,61,12,12,3,'industrial','7','N'],[127,-338,57,15,16,4,'industrial','9','N'],
    [57,-342,42,12,15,4,'office','11','N'],[-89,-340,64,14,16,5,'classic','21','N'],
    [-144,-338,22,15,20,6,'brick','23','N'],[-217,-338,56,13,23,7,'red','27','N'],
    [-299,-339,78,14,17,5,'brick','33/47','N'],[-371,-338,40,15,17,5,'brick','35','N'],
    [-435,-336,50,19,12,3,'classic','37','N'],
  ]);
  group(P,[
    [-197,-232,16,61,24,7,'brick','49','E'],[-199,-300,16,49,19,5,'slab','51','E'],
    [-150,-252,15,80,19,5,'classic','20','W'],[-147,377,15,53,15,4,'classic','2','W'],
    [-207,368,32,42,16,4,'classic','3','E',2],[-201,489,15,78,24,7,'brick','1','E'],
  ]);
  group(K,[
    [113,370,94,62,10,2,'industrial','18','S',0],
    [239,447,52,16,31,9,'office','9','N',2],[298,451,40,15,26,8,'peach','9/13','N'],
    [263,394,74,16,18,5,'brick','12','S'],[107,445,68,15,18,5,'classic','11','N'],
    [-107,446,68,15,18,5,'brick','17','N'],[-254,393,40,15,18,5,'slab','22','S'],
    [-262,446,57,14,18,5,'classic','23','N'],
  ]);
  group(A,[
    [-343,521,14,49,17,5,'brick','3','E'],[-391,514,55,14,17,5,'brick','3А','S'],
    [-346,460,14,49,17,5,'classic','5','E'],[-348,369,15,59,17,5,'brick','7','E'],
    [-348,300,15,56,17,5,'brick','7А','E',2],[-297,345,14,52,17,5,'classic','8','W'],
    [-298,486,14,44,17,5,'brick','4','W'],
  ]);
  group(Q,[
    [-432,281,84,15,17,5,'slab','25','N'],[-102,310,16,15,11,3,'slab','4с2','S'],
    [417,233,73,14,22,6,'classic','6','S'],[425,282,63,14,17,5,'brick','9','N'],
  ]);
  group(S,[[-454,34,16,38,19,5,'brick','17','E'],[-451,-17,29,12,17,5,'classic','18','S']]);
  // Selected signs. Branding and wording are drawn locally. No photos,
  // dynamic business feeds or links to the web enter the game.
  for(const [x,z,side,text,kind,width,offset=0,tone] of [
    [-106,24,'N','Школа № 1164 · Ломоносов','school'],
    [-112,107,'W','Школа № 1164 · Агния Барто','school'],
    [-135,-17,'S','Школа № 1164 · Пушкин','school'],
    [315,44,'E','Школа № 1601 · Мир детства и творчества','school'],
    [-408,-404,'S','№ 1601 · Дошкольная группа','school'],
    [181,36,'N','Школа 21 · Цифровой кампус','school'],
    [-207,368,'E','МГПУ · Институт иностранных языков','school'],
    [-25,494,'E','Бристоль','store',12,13,0xb52323],
    [-25,494,'E','Раздевалка','service',8,-5,0xc43235],
    [239,447,'N','Цветовик 24','store',10,3,0x68a932],
    [-27,-408,'E','ФОТОСТУДИЯ','service',9,-4,0x2a5599],
    [-107,-946,'E','МАГНОЛИЯ','food',21,-18,0x17603b],
    [309,-326,'E','ВЯТСКИЙ РЫНОК','market',20,0,0x8e3932],
    [318,-531,'E','СВОБОДА','office',15,22,0x35577b],
    [167,-82,'S','ГКБ № 24','office',10,-19,0x27747a],
    [99,16,'N','Ф А К Т О Р И Я','office',12],
    [260,152,'S','ПЕЧАТНАЯ МАСТЕРСКАЯ','service',9],
    [325,504,'E','ПЕКАРНЯ','cafe',9,-10],
    [380,375,'W','АПТЕКА','pharmacy',8],
    [383,-183,'W','КОФЕ','cafe',7,-11],
    [378,-290,'W','ПРОДУКТЫ','food',8,8],
    [378,491,'W','РЕМОНТ ОБУВИ','service',7,13],
    [417,233,'S','ЦВЕТЫ','store',8,-12,0x954464],
    [425,282,'N','ОПТИКА','service',7,-10],
    [28,298,'N','КАФЕ','cafe',10],
    [302,287,'N','ДОМ БЫТА','service',9,-16],
    [302,287,'N','АПТЕКА','pharmacy',9,12],
    [-301,22,'N','ХЛЕБ','food',10],
    [-399,21,'N','ХМЕЛЬ И СОЛОД','cafe',11,0,0x74452f],
    [-397,-23,'S','ЯНДЕКС МАРКЕТ','store',10,8,0xe3aa21],
    [-202,-43,'S','ФАБЕРЛИК','store',8],
    [-234,-43,'S','САЛОН','service',8],
    [-416,-161,'S','КНИГИ','store',10,6],
    [-432,281,'N','ПРОДУКТЫ','food',9,17],
    [-201,489,'E','ПЕКАРНЯ','cafe',10,5],
    [-147,377,'W','АПТЕКА','pharmacy',8],
    [-262,446,'N','КОФЕЙНЯ','cafe',8,7],
    [-217,-338,'N','ЗООТОВАРЫ','store',9,-10],
    [-299,-339,'N','ТАБЕРА','cafe',10,13],
    [-89,-340,'N','ЦВЕТЫ И ПОДАРКИ','store',10,-9,0x795b83],
    [-304,-397,'S','МОЛОКО','food',9,-14,0x295a87],
    [214,-339,'N','СТРОЙМАРКЕТ','market',13,17],
    [416,-396,'S','КАФЕ','cafe',8,-11],
    [175,-391,'S','ПРОДУКТЫ','food',11],
    [323,-772,'E','МАСТЕРСКАЯ','service',8],
    [377,-870,'W','ПЕКАРНЯ','cafe',10],
    [-103,-651,'E','АПТЕКА','pharmacy',9],
    [-60,-661,'W','ОВОЩИ','food',12],
    [-105,-852,'E','КНИГИ','store',9,-15],
  ]) shops.push({x,z,side,text,kind,width,offset,tone});
  plots({rand,block,a,roads,lanes,yards,paths,sites});
  // A shop has a public sidewalk in front of it. Add a connection to the
  // nearest street when no wing or other house cuts across it.
  for(const {x,z,side,kind,width,offset} of shops) {
    if(kind==='school')continue;
    const b=a.find(t=>t.x===x && t.z===z);
    const across=side==='E'||side==='W', sign=side==='E'||side==='S'?1:-1;
    const begin=(across?x:z)+sign*(across?b.w:b.d)/2, pos=(across?z:x)+offset;
    const walk=roads.filter(r=>r.axis===(across?'z':'x')&&r.from<pos&&r.to>pos)
      .map(r=>sign*(r.c-begin)-r.w/2).filter(n=>n>0 && n<39).sort((a,b)=>a-b)[0];
    const len=walk||3.2, mid=begin+len/2*sign, wide=width+1;
    const rect=across?[mid,pos,len,wide]:[pos,mid,wide,len];
    if(![...a,...sites].some(t=>t!==b && Math.abs(t.x-rect[0])*2<t.w+rect[2]-.01
      && Math.abs(t.z-rect[1])*2<t.d+rect[3]-.01))paths.push(rect);
  }
  paths.push([340,-243,9,65],[324,-309,30,4],[101,411,75,3.8],[189,436,45,2.4]);

}
function plots({rand,block,a,roads,lanes,yards,paths,sites}) {
  const hit=([x,z,w,d],u,v,a,b,extra=0)=>Math.abs(x-u)*2<w+a+extra && Math.abs(z-v)*2<d+b+extra;
  const houses=a.map(({x,z,w,d})=>[x,z,w,d]);
  const keep=[
    [-42,-479,118,121],[0,-1071,1000,46],
    [296,49,94,83],[182,35,48,59],[-408,-414,78,78],[325,-42,42,60],
    [319,-250,55,86],[110,370,125,81],[-85,126,168,250],
    [55,-92,103,158],[-126,-36,77,51],[-305,84,38,23],
    [229,-120,71,79],[276,-131,83,74],
  ];
  for (const {axis,c,from,to,w} of roads) {
    const mid=(from+to)/2;
    keep.push(axis==='x'?[mid,c,to-from+6,w+7]:[c,mid,w+7,to-from+6]);
  }
  // Individually sized inner courts. Fronts at ±x and ±z are independently
  // checked, so that a road on just one side cannot cut across the other.
  const spaces=[...houses,...keep];
  const free=(x,z,w,d,gap=0)=>!spaces.some(r=>hit(r,x,z,w,d,gap));
  function place(id,kind,cx,cz,w,d) {
    // Look for a small correction inside this block, never another block.
    for(const delta of [0,3,-3,6,-6,9,-9,12,-12,16,-16,20,-20,24,-24]) {
      for(const offset of [0,-4,4,-8,8,12,-12,16,-16,20,-20]) {
        const x=cx+delta,z=cz+offset;
        if(!free(x,z,w,d,4))continue;
        if(lanes.some(r=>hit(r,x,z,w,d,1)))continue;
        sites.push({x,z,w,d,kind,id});
        spaces.push([x,z,w,d]);
        return;
      }
    }
  }
  for(const row of [
    ['2-я Бебеля · дом 38','garden',-289,40,25,14],
    ['2-я Бебеля · квартал 26','play',-399,114,14,24],
    ['Полтавская · дом 35','play',-249,133,19,22],
    ['Писцовая · дом 15','garden',-440,78,15,29],
    ['Писцовая · дом 13А','utility',-224,45,13,16],
    ['Вятская · мастерские','utility',175,89,27,17],
    ['Вятская · двор Фактории','plaza',273,126,22,14],
    ['2-я Квесисская · корпуса 6','utility',251,208,20,19],
    ['Башиловская · стадион','plaza',72,-213,36,19],
    ['Башиловская · сквер за домом 19','garden',-66,-238,33,45],
    ['Полтавская · за домом 47','play',-248,-212,26,30],
    ['Писцовая · северный двор','garden',-395,-216,21,26],
    ['4-й Вятский · у дома 27','sport',-249,-282,34,19],
    ['4-й Вятский · у дома 35','garden',-367,-282,27,24],
    ['4-й Вятский · у дома 21','plaza',-96,-309,35,18],
    ['Вятская · двор клуба','garden',251,-239,35,32],
    ['4-й Вятский · у рынка','utility',246,-304,25,15],
    ['Вятская · бывшие мастерские','plaza',151,-267,26,29],
    ['1-я Бебеля · двор 7А','play',-379,310,25,26],
    ['1-я Бебеля · западный сквер','garden',-426,377,33,31],
    ['1-я Бебеля · у дома 3А','sport',-403,471,34,20],
    ['1-я Бебеля · у дома 4','play',-267,502,21,28],
    ['Полтавская · институт','plaza',-244,350,28,21],
    ['1-я Квесисская · дом 11','garden',104,487,40,25],
    ['1-я Квесисская · дом 9','play',237,495,22,25],
    ['Башиловская · дом 3','play',-63,349,21,18],
    ['Башиловская · между корпусами 1','garden',-49,484,16,30],
    ['Полтавская · южный двор','sport',-126,502,22,34],
    ['1-я Квесисская · рынок','plaza',184,374,17,28],
    ['2-я Квесисская · Раздельная','utility',257,337,29,25],
    ['Вятская · дом 4','plaza',415,494,23,27],
    ['Вятская · дом 10','play',430,365,25,37],
    ['Вятская · дом 22','sport',423,153,25,43],
    ['Вятская · дом 28','garden',422,57,28,34],
    ['Вятская · дом 38','play',410,-68,23,27],
    ['Вятская · дом 42','garden',422,-178,31,29],
    ['Вятская · дом 46','utility',409,-277,24,20],
    ['4-й Вятский · двор 2','plaza',414,-439,21,26],
    ['4-й Вятский · дом 6','garden',174,-438,34,30],
    ['4-й Вятский · дом 12','play',72,-455,28,35],
    ['4-й Вятский · дом 16','garden',-208,-457,27,41],
    ['4-й Вятский · дом 20','sport',-308,-459,39,23],
    ['4-й Вятский · дом 24к3','garden',-411,-507,30,22],
    ['Башиловская · группа 23','play',-142,-520,17,22],
    ['Башиловская · восточный сквер','garden',-8,-562,24,30],
    ['Вятская · у фабрики','utility',256,-542,31,33],
    ['Вятская · двор 49','plaza',268,-657,32,31],
    ['Вятская · дом 54','play',417,-555,25,32],
    ['Вятская · дом 60','garden',420,-663,30,26],
    ['Вятская · дом 66','play',412,-784,19,32],
    ['Вятская · дом 70','sport',421,-880,26,42],
    ['Вятская · дом 74','garden',417,-963,33,28],
    ['Вятская · дом 51','garden',265,-762,31,36],
    ['Вятская · дом 53','utility',266,-868,23,28],
    ['Вятская · дом 55','plaza',270,-963,32,30],
    ['Башиловская · дом 25','sport',-157,-658,32,23],
    ['Башиловская · дом 26','garden',-17,-649,29,26],
    ['Башиловская · дом 27','play',-151,-771,27,38],
    ['Башиловская · дом 28','play',-30,-810,22,29],
    ['Башиловская · дом 29','garden',-146,-858,29,38],
    ['Башиловская · дом 30','utility',-28,-920,21,17],
    ['Башиловская · дом 31','plaza',-157,-950,35,24],
  ]) place(...row);
  // Plan the access ways before adding infill. Follow the shorter sightline
  // to a street or existing lane and make a paved return round the site.
  const links=[];
  const obstacles=[...houses,...sites.map(s=>[s.x,s.z,s.w,s.d]),...keep.slice(0,10)];
  function access({x,z,w,d,kind}) {
    const choices=[];
    for(const h of [true,false]) {
      const along=h?x:z,across=h?z:x,
        rad=(h?w:d)/2,depth=(h?d:w)/2;
      for(const side of [-1,1]) {
        for(const lateral of [0,depth+4,-depth-4,depth*.53,-depth*.53]) {
          const u=across+lateral;
          for(const r of roads) {
            if(r.axis!==(h?'z':'x')||u<r.from+7||u>r.to-7)continue;
            const start=along+side*(rad+.12), end=r.c-side*(r.w/2-.4);
            const l=side*(end-start);
            if(l<1||l>218)continue;
            const mid=(start+end)/2, dia=kind==='garden'?1.85:4.15;
            const rect=h?[mid,u,l+.16,dia]:[u,mid,dia,l+.16];
            if(obstacles.some(m=>hit(m,...rect)))continue;
            choices.push([l+Math.abs(lateral),rect,h,side,lateral]);
          }
        }
      }
    }
    choices.sort((a,b)=>a[0]-b[0]);
    if(!choices.length)return false;
    const [,road,h,side,lateral]=choices[0];
    const dest=kind==='garden'?paths:lanes;
    dest.push(road);spaces.push(road);
    // Pedestrian link when a driveway passes beside the square.
    if(Math.abs(lateral)>(h?d:w)/2) {
      const u=Math.sign(lateral);
      const path=h?[x+side*(w/2+1),z+u*(d/2+1.5),2.1,5.4]:
        [x+u*(w/2+1.5),z+side*(d/2+1),5.4,2.1];
      paths.push(path);spaces.push(path);
    }
    links.push(road);
    return true;
  }
  spaces.push(...lanes,...yards,...paths);
  for(const site of sites) {
    if (site.x===175 && site.z===89) {
      // The factory lane runs immediately to the west.
      const drive=[159,89,6,3.8];
      lanes.push(drive);spaces.push(drive);site.linked=true;
    } else if (site.x===72 && site.z===-455) {
      const turns=[[93,-455,14,4],[100,-409,4,96]];
      lanes.push(...turns);spaces.push(...turns);site.linked=true;
    } else site.linked=access(site);
    // A car bay and footpath, only where both the façade and the street are clear.
    for(const sign of [-1,1]) {
      const r=[site.x,site.z+sign*(site.d/2+5.25),Math.min(site.w+1,24),7];
      if(!free(...r,1.1)||!links.some(l=>hit(l,...r,9)))continue;
      if(site.kind==='garden')continue;
      spaces.push(r);yards.push(r);
      break;
    }
  }
  // Additional residential and service blocks outside the main façades.
  // Kept unnumbered. No invented businesses are assigned to these buildings.
  const regions=[
    [-473,-182,-1044,-715,'housing'],[-475,-190,-706,-380,'housing'],
    [-472,-183,-318,-195,'housing'],[16,292,-313,-198,'works'],
    [-471,-188,268,542,'housing'],[-165,338,274,542,'housing'],
    [401,460,-1043,544,'ribbon'],[21,289,-700,-406,'works'],
    [13,305,-983,-725,'housing'],[-465,447,-1153,-1094,'works'],
    [-300,-115,-1050,-1008,'housing'],[20,323,-1047,-1010,'works'],
  ];
  for(const [x0,x1,z0,z1,type] of regions) {
    const works=type==='works', line=type==='ribbon';
    const attempts=(x1-x0)*(z1-z0)/350;
    for(let i=0;i<attempts;i++) {
      const tall=!works&&rand()<.22;
      const length=(tall?19:works?44:34)+Math.floor(rand()*(tall?7:works?53:40));
      const depth=works?15+Math.floor(rand()*16):tall?18:14;
      const east=!line&&rand()>.45;
      const w=east?length:depth,d=east?depth:length;
      const x=Math.round(x0+w/2+rand()*(x1-x0-w)),z=Math.round(z0+d/2+rand()*(z1-z0-d));
      if(!free(x,z,w,d,10))continue;
      const n=works?2+Math.floor(rand()*3):tall?9+Math.floor(rand()*7):rand()>.72?8:5;
      const kind=works?(rand()<.6?'industrial':'red'):tall?'slab':['classic','brick','peach'][Math.floor(rand()*3)];
      const side=rand()<.5?1:-1;
      block(x,z,w,d,n*(works?3.9:3.1)+1,n,kind,'',east?side>0?'S':'N':side>0?'E':'W',1);
      spaces.push([x,z,w,d]);
      const path=east?[x,z+side*(d/2+2.6),w+7,2.75]:[x+side*(w/2+2.6),z,2.75,d+7];
      if(!spaces.some(p=>hit(p,...path))) {
        (works?lanes:paths).push(path);spaces.push(path);
      }
    }
  }
  // A low-cost distant skyline leaves all pads and play space inside the map.
  for(const x of [-560,547])for(let z=-1140;z<540;z+=87) {
    if(Math.abs(z+1071)<50)continue;
    const n=5+Math.floor(rand()*8);
    block(x,z,24,61,n*3.1+1,n,rand()<.65?'peach':'slab','',x<0?'E':'W',0);
  }
  for(const z of [-1200,634])for(let x=-431;x<445;x+=93) {
    const n=5+Math.floor(rand()*6);
    block(x,z,65,21,n*3.1+1,n,rand()<.5?'brick':'classic','','S',0);
  }
}
