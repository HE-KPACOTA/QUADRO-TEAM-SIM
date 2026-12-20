// QUADRO.TEAM — schematic bench. All component art is drawn locally.
// Physical outlines and pad positions are illustrative; the net list owns the connections.
let serial=0;
const esc=t=>String(t??'').replace(/[<>"'&]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const col=(c,fallback='#667284')=>/^#[a-f0-9]{6}$/i.test(c||'')?c:fallback;
const a=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const n=v=>+v.toFixed(2);
const tr=(x,y,s,angle=0,k=1)=>'<g transform="translate('+n(x)+' '+n(y)+')'+(angle?' rotate('+n(angle)+')':'')+(k!==1?' scale('+k+')':'')+'">'+s+'</g>';
const R=(x,y,w,h,f,r=0,stroke='none',sw=1)=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" rx="'+r+'" fill="'+f+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const C=(x,y,r,f,s='none',sw=1)=>'<circle cx="'+n(x)+'" cy="'+n(y)+'" r="'+n(r)+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+sw+'"/>';
const P=(d,f='none',s='none',sw=1,attr='')=>'<path d="'+d+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round" '+attr+'/>';
const label=(x,y,t,size=7,fill='#e8f1f3',weight=750,max=80)=>'<text x="'+n(x)+'" y="'+n(y)+'" text-anchor="middle" font-family="Inter,system-ui,-apple-system,Arial,sans-serif" font-weight="'+weight+'" font-size="'+size+'" fill="'+fill+'"'+(String(t).length*size*.635>max?' textLength="'+max+'" lengthAdjust="spacingAndGlyphs"':'')+'>'+esc(t)+'</text>';
const ink=c=>{const f=parseInt(c.slice(1),16);return ((f>>16)*.28+((f>>8)&255)*.59+(f&255)*.13)>146?'#101724':'#fff'};
const X=184,U=456,Y=150;
const ws=(count)=>Math.min(count<3?58:count<5?42:36,192/Math.max(count-1,1));
const at=(index,count)=>n(Y+(index-(count-1)/2)*ws(count));
const dark='#070c13',rubber='#111722',slate='#252c34',silk='#dfe6ee',white='#fff',grey='#8795a7',red='#dc1330',blue='#1167db',amber='#fb890c',green='#038460';
export function padmap(group,state={}){
 const wires=group.wires||[],pads=group.pads||[],sel=wires.find(w=>w.id===state.id);
 const id='qsMap'+(++serial)+'-',ref=s=>'url(#'+id+s+')';
 let defs='';
 function gradient(k,colors,radial=false,x2=0,y2=1){
  const tag=radial?'radialGradient':'linearGradient';
  defs+='<'+tag+' id="'+id+k+'" '+(radial?'cx=".32" cy=".2" r=".82"':'x2="'+x2+'" y2="'+y2+'"')+'>'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</'+tag+'>';
  return ref(k);
 }
 const symbol=(k,content)=>{defs+='<g id="'+id+k+'">'+content+'</g>';return (x=0,y=0,angle=0,sz=1)=>tr(x,y,'<use href="#'+id+k+'"/>',angle,sz)};
 const mask=gradient('board',['#343943','#1b2029','#242a34','#111721'],false,.86,1);
 const gold=gradient('pad',['#fff5b3','#ffc54a','#d88716','#ffd66a','#b47613'],false,.81,1);
 const sil=gradient('tin',['#e8eff6','#fff','#dde5ed','#aabaca','#5a6b80','#d0dae2'],true);
 const matte=gradient('soic',['#50555d','#25292e','#161a21'],false,.53,.9);
 const silver=gradient('steel',['#6e7680','#f8f8f8','#adb3bd','#f2f6f7','#707888'],false,.88,.25);
 const copper=gradient('coil',['#f49946','#ffe791','#c5570a','#693110','#f59838'],false,1,.3);
 const lens=gradient('lens',['#465168','#081326','#274064','#16263e','#040b1e','#10131a'],true);
 const anodized=gradient('case',['#121922','#353e4a','#121722','#303a45','#0f1721'],false,.86,.54);
 const copperStrip=gradient('strip',['#733109','#f6ad54','#f4bd6f','#a54c19']);
 const redPaint=gradient('red',['#d9021d','#b0001e','#780e20']);
 const glow=gradient('heat',['#fff0aa','#ff8400','#fa480000'],true);
 defs+='<filter id="'+id+'ds" x="-35%" y="-35%" width="170%" height="180%"><feDropShadow dx=".8" dy="3" stdDeviation="3" flood-color="#273447" flood-opacity=".28"/></filter><pattern id="'+id+'net" width="17" height="17" patternUnits="userSpaceOnUse"><circle cx="8.5" cy="8.5" r=".85" fill="#d8dfe8"/></pattern>';
 const mount=symbol('hole',C(0,.5,13,dark,'#b3c4d2',.7)+C(0,0,11.3,gold)+C(0,0,9.3,'#212935')+C(0,1.4,8,silver)+C(0,1.7,7.3,'#f9fafc'));
 const goldPin=symbol('p',R(-4.2,-4.5,8.4,9,dark,1.7)+R(-3.7,-4.3,7.4,8.4,gold,1.6)+C(0,.1,2.1,dark,'#fff0a8',.5));
 const passive=(type)=>R(-4,-1.7,8.7,4.7,dark,1)+R(-4.3,-2.5,8.6,4.6,silver,.6)+R(-2.4,-2.6,4.8,4.8,type?'#b47a3e':'#252a36',.65)+R(-2,-2.4,4,.85,type?'#e4bc81':'#76797f',.2);
 const cap=symbol('cap',passive(true)),smd=symbol('smd',passive(false));
 const USB=symbol('usb',R(-18,-16,36,33,dark,3)+R(-17,-14,34,26,silver,2)+R(-18,10,36,5,silver,1.8)+R(-17,11,34,1.5,'#4e5864',.5)+a(2,j=>R(-11+j*15,-8,7,10,'#4a4b51',1)+R(-10+j*15,-7,5,8,'#202630',1))+a(9,j=>R(-12.5+j*3,-18,1.4,4,gold,.3)));
 const jst=symbol('jst',R(-24,-8,49,20,dark,2)+R(-24,-10,48,19,'#f6f4e9',1)+R(-19,-8,38,12,'#8e928e')+R(-19,-6,38,11,'#222937')+a(8,j=>R(-16.5+j*4.5,-4,1.8,7,gold,.4))+R(-9,6.1,18,3,'#d4d7d2'));
 const smChip=(size,count,stamp='')=>{const r=size/2,p=(size-4)/count;
  return R(-r,-r+1,size+1,size+1,dark,1.2)+a(4,q=>tr(0,0,a(count,j=>R(-r+2+p*(j+.22),r-.5,p*.56,3.8,silver,.2)),q*90))+
    R(-r,-r,size,size,matte,1.8,dark,.8)+R(-r+1,-r+1,size-2,.65,'#727883',.3)+C(-r*.7,-r*.7,1.1,'#858d98')+(stamp?label(0,2,stamp,Math.min(7,size/4),'#d0d5df',630,size-3):'');
 };
 const chip=symbol('chip',smChip(14,4)),imu=symbol('imu',smChip(24,7,'IMU'));
 const rail=symbol('r',a(8,j=>(j%3?smd:cap)(j*6,0,90)));
 const striped=symbol('t',a(7,t=>P('M'+(-37+5*t)+' 0 v'+(-15-3*t)+' l-14 -14 v-17','none','#9cb1bf',.85)+C(-51+5*t,-29-3*t,1.9,'#94a9bb')+C(-51+5*t,-29-3*t,1,'#151921')));
 const coil=symbol('induct',R(-9,-7.5,19,17,dark,2)+R(-9,-9,18,17,'#454e5c',2,'#121725',1)+label(0,1.5,'2R2',6,'#b8c2c9',680));
 const lamp=(x,y,c)=>tr(x,y,R(-5,-3,10,6,'#ddd7c2',.8)+R(-3.55,-2.7,7.1,5.4,c,1)+C(-1,-1,.85,white));
 const FET=symbol('fet',R(-10,-8,21,17,dark,1)+a(4,j=>R(-7+j*3.9,-9,2.4,19,silver,.4))+R(-9,-6.8,18,13.7,matte,.9,dark,.7)+C(-5.6,-4,.8,'#b0b6bf')+P('M-3 -1h6 M-3 1 h4','none','#686f78',.6));
 // A compact series of illustrations with common coordinates for the edge connectors.
 function pcb(w,h,large=true,shade=mask,edge=1){
  const l=-w/2,t=-h/2;
  const r=large?15:10;
  return R(l,t+3,w,h,'#10151f',r,'#10141e',1)+R(l,t+1.6,w,h,'#5b5452',r)+R(l,t,w,h,shade,r,dark,1.35)
   +R(l+2.3,t+2.3,w-4.6,h-4.6,'none',r-2,'#687282',.75)
   +'<g opacity=".23">'+a(4,j=>striped(0,0,j*90,Math.min(1,Math.min(w,h)/152)))+'</g>'
   +(large?a(4,j=>mount((j&1?-1:1)*(w/2-((j&1?-1:1)===edge?41:18)),(j&2?-1:1)*(h/2-18),0,.86)):'')
   +a(2,j=>{const count=Math.max(2,Math.floor((w-(large?90:40))/11.5));return a(count,q=>goldPin((q-(count-1)/2)*11.5-(large?edge*11:4),(j?-1:1)*(h/2-10),0,.94))});
 }
 const fins=symbol('fins',R(-45,-35,92,72,dark,5)+R(-44,-36,88,71,anodized,4,'#596573',1)+a(12,q=>R(-40+7*q,-32,4,63,dark,1)+R(-40+7*q,-32,1,62,'#74808f',.4))+R(-34,-9,68,18,'#181e27',3,'#596573',.6)+label(0,3,'V T X',11,silk,820));
 function largeBoard(which,side,h){
  const x=side<0?107:533, r=side===-1?-1:1;
  let out=pcb(181,h,true,mask,-r);
  const local=(k,y,f,angle=0,z=1)=>tr(r*k,y,f,angle,z);
  if(which==='esc'){
   const dr=a(6,j=>FET(-22+22*(j%3),j>=3?10:-10));
   out+=a(4,j=>tr((j&1?1:-1)*36,(j&2?1:-1)*54,dr));
   out+=chip(0,2,45,1.8)+rail(-33,-25)+rail(33,25,180)+jst(r*48,0,90,.93)+coil(-42*r,0);
   out+=label(8*r,-h/2+29,'4 IN 1     ESC',9,silk,800)+label(8*r,h/2-23,'QUADRO',8,'#b7c1d0',800);
   for(let j=0;j<4;j++)out+=cap((j%2?54:-54),j<2?-27:27,90);
   out+=a(6,j=>R(r*80-5,(j-2.5)*24-6,10,12,gold,2));
  } else if(which==='vtx'){
   out+=fins(0,-8,0,1.34)+jst(-6,69)+rail(-30,-78)+coil(r*49,65)+lamp(r*44,-70,'#e52746')+lamp(r*44,-82,'#a4ca20')+C(r*76,0,9,gold)+C(r*76,0,6,dark)+C(r*76,0,3,gold);
  }else{
   out+=smChip(47,15)+label(0,-2,'F C',12,silk,850)+label(0,10,'MCU',7,'#c7cbd4',650);
   out+=local(76,0,USB(),-r*90)+local(47,-22,imu())+local(46,27,chip())+local(-48,27,coil())+local(-48,-24,chip())+local(-40,-69,jst(),0,.9);
   out+=rail(-21,39)+rail(-21,-37)+a(2,j=>a(6,k=>(k%2?cap:smd)(j?33:-33,k*6-14)));
   out+=tr(0,-69,P('M0 -12L9 6L0 2L-9 6Z',silk))+label(0,-55,'FRONT',6,silk,740);
   out+=local(39,-65,coil())+local(58,-67,cap(),90)+lamp(-55,52,'#ea2b31')+lamp(-55,61,'#c8fa38')+lamp(-55,70,'#227ad5')+
    tr(0,70,jst())+chip(48,64)+rail(-20,-88,0,.91)+label(0,h/2-24,'QUADRO  FC',8,'#b3bac7',750);
   out+=a(2,q=>a(4,z=>goldPin(r*79,(q?-1:1)*(35+z*13),0,.85)));
   out+=a(4,j=>cap(33+(j%2)*9,49+(j<2?0:30),0,.85));
  }
  return tr(x,Y,out);
 }
 const localPCB=(cx,w,h,body,shade)=>tr(cx,Y,pcb(w,h,false,shade)+body);

 function source(){
  const s=group.src,g=group.id;
  if(s==='esc'||g==='stack')return largeBoard('esc',-1,264);
  if(s==='cap'||g==='cap'){
   return tr(98,Y,R(-66,-46,128,92,anodized,12,dark,2)+R(-56,-46,11,92,'#939ca7',4)+R(-51,28,110,15,'#c7c9c4',2)+
    a(5,j=>label(-37+j*20,39,'−',11,slate,850))+label(-3,10,'LOW ESR',11,white,750)+
    R(46,-43,14,86,matte,5)+R(59,-40,9,80,rubber,4)+a(2,j=>R(64,(j?25:-33),21,8,silver,1.8))+
    label(32,-25,'+',15,white));
  }
  if(s==='bat'){
   return tr(97,Y,R(-74,-59,148,121,anodized,9,dark,1.6)+a(5,j=>R(-69,-54+j*22,138,20,matte,5))+
    R(-74,-52,147,104,anodized,7,'#262932',1)+R(-62,-45,113,90,redPaint,5)+P('M-41 -45H50L50 44H-62Z','#f41d34')+
    a(3,j=>P('M'+(-44+j*10)+' -43l-12 30h6l12 -30Z',white))+
    label(-5,5,'LiPo',23,white,880)+label(-5,24,'QUADRO',9,white,800)+
    R(51,-57,16,115,'#0e1118',3)+a(21,j=>R(52,-55+j*5.3,14,2,'#262d36'))+
    a(2,j=>R(69,(j?19:-39),19,20,dark,3)+R(73,(j?22:-36),15,14,j?slate:'#d3182b',3)));
  }
  if(s==='motor'||/^m\d$/.test(g)){
   return tr(99,Y,a(3,j=>P('M40 '+((j-1)*25)+'L79 '+((j-1)*42)+' H87','none',slate,10))+
    C(0,0,75,anodized,dark,2)+C(0,0,69,dark,'#707a88',2)+a(12,j=>tr(0,0,R(-8,-64,16,34,'#a04711',5)+a(9,q=>R(-9,-62+q*3.1,18,2.6,copper,1.3)),j*30))+
    C(0,0,63,'none','#161d29',4)+a(6,j=>tr(0,0,P('M-5 -12 C-6 -36 2 -51 17 -69 L37 -61 Q11 -46 8 -12Z',anodized,'#667180',.65),j*60))+
    C(0,0,23,anodized,'#9babb7',1)+C(0,0,13,dark)+C(0,0,10,silver)+C(0,0,6,'#424e59')+
    a(6,j=>tr(0,0,C(0,17,2.7,dark),j*60))+label(0,94,'M'+g.slice(-1),12,'#414a59'));
  }
  if(s==='buzzer'){
   return localPCB(116,161,131,C(-14,0,46,anodized,'#04070d',2)+C(-14,0,39,matte,'#707882',1)+C(-14,0,12,dark,'#181d23',3)+C(-14,0,7,'#06080e')+label(-14,-18,'+',16,white)+cap(43,3)+smd(43,-5)+chip(47,33));
  }
  if(s==='led'){
   return localPCB(121,151,154,a(6,j=>{
    const hue=['#f75971','#ffc155','#55e9bf','#4bdcf8','#a38bfc','#fa7bd6'][j];
    return tr(-47+(j%3)*37,j<3?-27:27,R(-14,-14,28,28,'#cfd7dc',3)+R(-12,-12,24,24,white,3)+C(0,0,10,hue,'#9cabb4',.5)+C(0,0,5,'#ffffff8c')+cap(0,-19,0,.7)+smd(0,19,0,.7));
   })+label(-8,3,'RGB',7));
  }
  if(s==='cam'){
   return localPCB(112,168,158,C(-9,0,61,dark,'#667280',1)+C(-9,0,58,anodized)+a(44,j=>tr(-9,0,R(-1.3,-57,2.6,7,'#69727f',1),360*j/44))+
    C(-9,0,47,dark,'#465160',1)+C(-9,0,41,lens,'#151826',2)+C(-9,0,33,'#161437','#5283ab',1)+C(-9,0,27,lens)+C(-21,-14,8,'#94d9ff55')+C(-24,-17,4,'#e1f3ffb0')+C(3,14,4,'#a87dff88')+C(4,8,2,'#ffffffc0')+a(4,q=>mount(q&1?-67:43,q&2?-57:57,0,.58)));
  }
  if(s==='gps'){
   const porcelain=gradient('ceramic',['#eee3c5','#f8f2de','#ceb588'],false,.85,.85);
   return localPCB(114,164,170,R(-68,-62,122,127,dark,7)+R(-70,-64,122,126,porcelain,6)+R(-59,-51,101,103,'#b49573',7)+
    R(-57,-49,97,99,porcelain,5)+C(-8,0,5,sil,'#8e7753',1)+label(-8,30,'GPS',10,'#7d613a')+lamp(62,0,'#09be8e'));
  }
  if(s==='vtx')return tr(103,Y,pcb(182,185,true)+fins(-2,-4,0,1.27)+rail(-29,-61)+lamp(33,-60,'#4ef9ad')+jst(-1,58)+C(-76,-1,9,gold)+C(-76,-1,6,dark)+C(-76,-1,3,gold)+a(4,j=>smd(-68,21+j*8,0,.72)));
  // Receiver and a short T antenna.
  return P('M31 150 Q54 168 73 146','none',dark,5)+R(20,59,15,184,anodized,7,dark,1)+R(19,136,18,28,slate,4)+
   localPCB(129,137,171,C(-55,0,9,gold)+C(-55,0,6,dark)+C(-55,0,3,sil)+
    tr(-8,-14,smChip(33,10,'RX'),45)+chip(-29,27)+coil(15,35)+rail(-31,-55)+rail(-24,56)+
    a(6,j=>cap(29,-10+j*7))+a(4,j=>smd(-48,-34+j*7))+
    lamp(-9,22,'#43fb97')+R(-14,32,12,17,silver,1)+label(-5,-38,'RF',5));
 }
 const W=wires.map((w,j)=>{
  const active=w===sel,draft=!!(active&&state.draft),target=draft?state.target:w.target,p=pads.findIndex(t=>t.id===target);
  const xcolor=col(draft?state.color:w.color,col(w.defColor)),y=at(j,wires.length),z=p<0?y:at(p,pads.length);
  const fault=p<0?'open':draft?'':w.code||((w.quality&&w.quality!=='good')?w.quality:w.target!==w.to?'wrong':'');
  return {...w,active,draft,target,p,y,z,xcolor,fault,route:draft?state.route:w.route};
 });
 const join=(x,y,z,route,offset=0)=>{
  const mid=(X+U)/2+offset;
  if(route==='direct'||!route){
   if(y===z)return 'M'+x+' '+y+'H'+U;
   const r=Math.min(11,Math.abs(y-z)/2),s=Math.sign(z-y);
   return 'M'+x+' '+y+' H'+(mid-r)+' Q'+mid+' '+y+' '+mid+' '+n(y+s*r)+' V'+n(z-s*r)+' Q'+mid+' '+z+' '+(mid+r)+' '+z+' H'+U;
  }
  const bend=route==='left'?285:356,over=y+(route==='left'?-1:1)*15;
  return 'M'+x+' '+y+' H260 C'+(bend-17)+' '+y+' '+(bend-14)+' '+over+' '+bend+' '+over+' S'+(bend+10)+' '+z+' 381 '+z+' H'+U;
 };
 const tip=(x,y)=>' data-tip-x="'+Math.round(x)+'" data-tip-y="'+Math.round(y)+'"';
 const pad=(j,z,signal,wire)=>{
  const on=signal==='source',xx=on?X:U,h=on?wire.active:state.target===pads[j].id&&!!state.id;
  const connected=!!wire&&!wire.draft&&wire.p>=0,status=wire?.fault||'',quality=wire?.quality,demonstrate=!on&&state.hint&&pads[j].id===sel?.to;
  const heat=!on&&h&&state.heating;
  const c=col(on?wire.xcolor:wire?.xcolor,'#f8faff'),text=on?wire.from:pads[j].label;
  const tone=heat?amber:demonstrate?green:h?blue:status?red:grey;
  const sign=on?1:-1,outline=h||demonstrate||heat;
  const dx=on?45:-45;
  let body=R(-11,-11,22,22,dark,5)+R(-9.8,-10,19.6,19.7,gold,4.2)+C(0,0,7.3,'#b57415','#ffe79c',.75);
  if(!connected&&(!on||wire.draft))body+=C(0,0,5.1,dark,'#825119',.85);
  else if(quality==='cold'&&connected)body+=C(0,0,7.6,'#8c96a0')+P('M-6 -4L-1 0 -3 2 4 5','none','#344158',1.8)+C(3,-3,1.7,'#e3eaed');
  else if(quality==='burnt'&&connected)body+=C(0,0,9,'#301913')+C(-1,0,6,'#60351d')+C(2,-3,2,'#281309')+C(-3,3,1.1,'#0b0706');
  else body+=C(0,.1,7.3,sil,'#6b7382',.6)+C(-2,-2.8,2.5,'#ffffffcc')+P('M-5 2Q-4 7 3 5','none','#4e6378',.8);
  if(heat)body+=C(0,0,18,glow)+C(0,0,6,'#ffb93d')+C(-1,-1.5,3,'#ffffcd');
  if(outline||status)body+=C(0,0,13.4,'none',white,3.8)+C(0,0,13.4,'none',tone,2.5,1);
  if(demonstrate)body+=C(0,0,16.9,'none',green,1.3);
  const tagPath='M'+(sign*14)+' 0 L'+(sign*23)+' -11 H'+(sign*64)+' q4 0 '+(sign*4)+' 4 v14 q0 4 '+(-sign*4)+' 4 H'+(sign*23)+' Z';
  body+=P(tagPath,c,white,4.5)+P(tagPath,c,outline?tone:status?red:'#121a2966',outline?2.1:status?1.8:1)
    +label(dx,4.4,text,13.2,ink(c),820,41);
  if(status&&status!=='open'&&!wire.draft)body+=C(-sign*17,0,8,red,white,1.4)+label(-sign*17,4,'!',12,white,900);
  body+='<rect class="psh" x="'+(on?-14:-71)+'" y="-13" width="85" height="26" fill="transparent" rx="6"/>';
  return tr(xx,z,body);
 };
 const drawWire=(w)=>{
  const {active,draft,p,y,z,xcolor:c,fault}=w;
  const wide=group.id==='bat'?9:/^m[1-4]$/.test(group.id)?7.5:6.4;
  const d=p<0?'M'+X+' '+y+' H285':join(X,y,z,w.route,((W.indexOf(w)-(wires.length-1)/2)*10));
  const attr=draft?'stroke-dasharray="10 5"':'';
  let wire=P(d,'none',white,wide+4.7);
  if(active)wire+=P(d,'none',blue,wide+5)+P(d,'none',white,wide+3);
  wire+=P(d,'none','#152233',wide+1.5,attr)+P(d,'none',c,wide,attr)
    +tr(0,-wide*.22,P(d,'none','#ffffff57',wide*.23,attr));
  if(p<0){
   wire+=R(281,y-wide/2,4,wide,'#293744',.9)+R(285,y-2.7,14,5.4,copperStrip,1)+P('M299 '+y+'h8m-8 0l6 -3m-6 3l6 3','none','#cb6817',1.45)+C(320,y,8,white,red,1.7)+P('M317 '+(y-3)+' l6 6m-6 0l6 -6','none',red,1.7);
  }
  wire+=P(d,'none','transparent',18,'class="linehit"')+pad(0,y,'source',w);
  return '<g data-src="'+esc(w.id)+'" role="button" tabindex="0" aria-pressed="'+active+'" aria-label="'+esc(w.from+(w.target?' → '+w.target:' · свободный вывод'))+'"'+tip(X,y)+'>'+wire+'</g>';
 };
 const order=W.slice().sort((x,y)=>Number(x.active)-Number(y.active));
 const right=largeBoard(group.dst||'fc',1,pads.length>=7?264:232);
 const devices='<g pointer-events="none" filter="url(#'+id+'ds)">'+source()+right+'</g>';
 const wiring=order.map(drawWire).join('');
 let joints='',markers='';
 for(const [j,p] of pads.entries()){
  const y=at(j,pads.length),matches=order.filter(x=>x.target===p.id),w=matches[matches.length-1];
  if(w?.quality==='bridge'&&!w.draft){
   const yy=at(j===pads.length-1?j-1:j+1,pads.length);
   joints+=P('M'+U+' '+y+' V'+yy,'none',red,10)+P('M'+U+' '+y+' V'+yy,'none',silver,7)+C(U,(y+yy)/2,4.2,sil);
  }
  markers+='<g data-pad="'+esc(p.id)+'" role="button" tabindex="0" aria-pressed="'+(p.id===state.target)+'" aria-label="'+esc('Площадка '+p.label)+'"'+tip(U,y)+'>'+pad(j,y,'dest',w)+'</g>';
 }
 let hint='';
 if(sel&&state.hint){
  const w=W.find(t=>t.active),j=pads.findIndex(t=>t.id===sel.to);
  if(w&&j>=0&&j!==w.p){
   const path=join(X,w.y,at(j,pads.length),'direct',34);
   defs+='<clipPath id="'+id+'guide"><rect x="'+(w.p<0?331:256)+'" y="0" width="'+(w.p<0?53:128)+'" height="300"/></clipPath>';
   hint='<g pointer-events="none" clip-path="'+ref('guide')+'">'+P(path,'none',white,5,'stroke-dasharray="5 6"')+P(path,'none',green,2.1,'stroke-dasharray="5 6"')+'</g>';
  }
 }
 return '<svg class="qs-map" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 640 300" style="display:block;width:100%;height:100%;user-select:none;touch-action:manipulation" role="group" aria-label="'+esc(group.name||'Соединения')+'"><defs>'+defs+'</defs>'+
  '<style>.qs-map [role=button]{cursor:pointer;outline:none}.qs-map [role=button]:is(:focus-visible,:hover) .psh{stroke:#1275ee;stroke-width:1.75}.qs-map [role=button]:hover .linehit{stroke:#1d6de11b}.qs-map [role=button]:focus-visible .psh{stroke-dasharray:3 2}</style>'+
  R(0,0,640,300,ref('net'))+devices+joints+wiring+hint+markers+'</svg>';
}

