// Parametric component illustration. Only the outline and square mounting centres
// represent dimensions from the part; component placement is intentionally generic.
let serial=0;
const esc=s=>String(s??'').replace(/[<>"'&]/g,a=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;','&':'&amp;'})[a]);
const num=x=>{const t=Number(String(x??'').replace(',','.'));return Number.isFinite(t)&&t>0&&t<10000?t:null};
const fmt=v=>v==null?'—':Number(v.toFixed(2)).toLocaleString('ru-RU',{useGrouping:false});
const repeat=(n,cb)=>Array.from({length:n},(_,i)=>cb(i)).join('');
export function board(p={},compact=false){
 const prefix='qpcb'+(++serial)+'-',ref=s=>'url(#'+prefix+s+')';
 const W=num(p.width),L=num(p.length),M=num(p.mount);
 const w=W||L||(M?M*1.25:38),l=L||W||w;
 const side=compact?282:220,k=side/Math.max(w,l),a=+((w*k)/2).toFixed(3),b=+((l*k)/2).toFixed(3),t=Math.min(a,b);
 const pitch=M!=null?M*k/2:t*.765,holes=pitch<t;
 const ink='#41526b',red='#dc1030',cream='#f8fbff',dark='#16191f',darker='#090e15';
 const color=/^#[0-9a-f]{6}$/i.test(p.color||'')?p.color:'#172b35';
 const chip=String(p.chip||'').toUpperCase().replace(/^STM32\s*/,'').slice(0,7);
 const sensor=String(p.gyro||'').toUpperCase().replace(/[- ]/g,'').slice(0,8);
 const brand=String(p.brand||'FC').trim().slice(0,14).toUpperCase();
 let symbols='';
 const reuse=(id,fn)=>{const name=prefix+id;symbols+='<g id="'+name+'">'+fn()+'</g>';return '<use href="#'+name+'"/>'};
 const gradient=(id,colors,x2=0,y2=1)=>'<linearGradient id="'+prefix+id+'" x2="'+x2+'" y2="'+y2+'">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
 const defs=gradient('metal',['#818a9b','#d7dce2','#fcfcff','#acb4c0','#f0f3f6','#727b8d'])
  +gradient('gold',['#ffe9ae','#de9f36','#f6cc78','#f6be4f','#b3721e'],.7,1)
  +gradient('mask',[color,'#0e1620'],.7,1)+gradient('ic',['#50545a','#282c33','#171b20'],.7,1)
  +gradient('pin',['#73777e','#e7e5d6','#a2a19d','#e9e9e9'])
  +'<filter id="'+prefix+'shadow" x="-35%" y="-35%" width="180%" height="180%"><feDropShadow dx="1" dy="4" stdDeviation="3" flood-color="#213653" flood-opacity=".28"/></filter>';
 const gold=ref('gold'),metal=ref('metal'),ic=ref('ic'),pin=ref('pin');
 const rect=(x,y,w,h,fill,r=0,more='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" '+more+'/>';
 const circle=(x,y,r,f,s='none',sw=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+sw+'"/>';
 const path=(d,f,s='none',sw=1)=>'<path d="'+d+'" stroke="'+s+'" stroke-width="'+sw+'" fill="'+f+'"/>';
 const text=(x,y,s,size=6,c=cream,weight=600,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="'+size+'" fill="'+c+'" font-weight="'+weight+'">'+esc(s)+'</text>';
 const group=(x,y,angle,str)=>'<g transform="translate('+x+' '+y+') rotate('+angle+')">'+str+'</g>';
 const half=Math.min(18,Math.max(3,t-pitch+3));
 const rad=Math.min(t*.18,half);
 const boardShape=(f,sw=0,s='none')=>rect(-a,-b,2*a,2*b,f,rad,'stroke="'+s+'" stroke-width="'+sw+'"');
 const mountHole=(x,y)=>{
  const R=Math.min(t*.114,Math.max(1,(t-pitch)*.84));
  return group(x,y,0,circle(0,0,R*1.25,darker,'#e1ebfe',.85)+circle(0,0,R*1.08,gold)+circle(0,.5,R*.87,'#090d16')+circle(0,1.3,R*.72,'#e8ebf3','#535666',1.25)+circle(0,2,R*.61,'#f9fbfe'));
 };
 const passPart=[0,1].map(kind=>reuse('res'+kind,()=>rect(-4.3,-1.7,9,4.6,darker,1)+rect(-4,-2,8,4,metal,.65)+rect(-2.2,-2.05,4.4,4.1,kind?'#353b40':'#ba8950',.32)+rect(-1.9,-1.85,3.8,.85,kind?'#656b73':'#e7bf8e')));
 const pass=(x,y,rot,kind=0)=>group(x,y,rot,passPart[kind?1:0]);
 const pad=reuse('pad',()=>rect(-5.4,-5.15,10.8,11.3,darker,2)+rect(-4.8,-5.2,9.6,10.65,gold,2.1)+circle(0,.25,2.6,'#7c5523','#fff1bb',.8)+circle(0,.1,1.9,darker));
 const pads=reuse('pads',()=>repeat(8,j=>group(-47.25+j*13.5,0,0,pad)));
 const unit=(s,N)=>{
 const pins=reuse('pins'+s,()=>repeat(N,j=>rect(-s+2*s*(j+.5)/N-(s*.5/N),s-1,s/N,4.5,pin,.25)));
 return rect(-s,-s+1,s*2,s*2,darker,1.5)
  +repeat(4,r=>group(0,0,90*r,pins))
  +rect(-s,-s,s*2,s*2,ic,1.8,'stroke="#080f18" stroke-width="1"')+rect(-s+2,-s+2,2*s-4,.75,'#707a83')+circle(-s*.73,-s*.73,s*.066,'#94989e');};
 const quadrant=compact?'':reuse('quad',()=>repeat(8,i=>{
    const d=-16+i*4.4,v=-39-i*2.7;
    return path('M'+d+' -8 V'+v+' l-11 -11 V-82','none','#c9edee',.82)+circle(d-11,v-11,1.3,darker,'#ecd694',.8)
     +path('M'+(26+i*2.5)+' -32 l11 -11 V-67','none','#c9edee',.75)
     +path('M'+(20+i*3)+' -9 h19 l12 -12 H87','none','#c9edee',.82);
 }));
 const traces=repeat(4,j=>group(0,0,90*j,quadrant));
 const usb=group(-a+11,-3,0,rect(-17,-18,31,40,darker,3)+rect(-12,-19,23,38,metal,2)
  +rect(-16,-20,5,40,metal,1.6)+rect(-15,-18,1.5,36,'#515967',.6)
  +repeat(2,j=>rect(-6,-11+j*16,11,6,'#48545f',1)+rect(-5,-10+j*16,9,4,'#1c222d',.5))
  +repeat(8,j=>rect(11,-12.5+j*3.2,4,2,gold,.4)));
 const h=compact?'' : text(0,-b-17,fmt(W)+' мм',12,ink,710)+group(-a-20,0,-90,text(0,0,fmt(L)+' мм',12,ink,710))
  +path('M'+(-a)+' '+(-b+4)+' v-21 M'+a+' '+(-b+4)+' v-21 M'+(-a)+' '+(-b-11)+' H'+a+' M'+(-a+3)+' '+(-b)+' h-22 M'+(-a+3)+' '+b+' h-22 M'+(-a-12)+' '+(-b)+' V'+b,'none','#94a2b3',1)
  +repeat(2,j=>{const s=j?1:-1;return group(s*a,-b-11,0,path('M-3 3l6 -6','none',ink,1.3))+group(-a-12,s*b,0,path('M-3 3l6 -6','none',ink,1.3))});
 const base=boardShape('#121a24',1,'#151921');
 let circuits=group(0,0,0,'<g opacity=".23">'+traces+'</g>'
  +group(-9,-7,45,unit(21,13))
  +text(-9,-8,'MCU',6,'#d7e1ef',750)+text(-9,1,chip||'—',7.4,'#f4f6fb',650)
  +group(43,1,0,unit(12,6)+text(0,-1,'IMU',5,'#c7d7e5')+text(0,6,sensor||'—',4.4))
  +group(11,47,0,unit(10,6))
  +group(-44,-54,0,unit(9,4))
  +group(45,-51,0,unit(11,4))
  +group(-50,39,0,unit(8,4))
  +rect(-32,35,19,18,darker,3)+rect(-31,34,17,17,'#485058',2)+text(-22,45,'4R7',6,'#bbc1c5')
  +rect(-53,2,12,16,metal,3)+rect(-51,4,8,12,'#bac3cc',2)
  +repeat(6,i=>pass(-58+i*10,-33,90,i%3)+pass(-29+i*10,-49,90,i%2)+pass(-59+i*10,26,90,i%4)+pass(35+i*6,27,90,i%2))
  +repeat(4,i=>pass(43+i*7,45,90,i%2)+pass(23,-42+i*6,0,i%2)+pass(59,-27+i*6,0,i%2))
  +group(3,-68,0,path('M-8 7 L0 -8 8 7 0 3Z',cream)+text(-25,1,'FRONT',6))
  +rect(19,-73,13,6,darker,1)+rect(20,-72,5,4,'#13ffc6',1)+rect(26,-72,5,4,'#ff432c',1)
  +text(0,73,brand,10,cream,820));
 const S=Math.min(1,t/104);
 circuits='<g transform="scale('+S+')">'+circuits+'</g>';
 const Mtag=compact?'':M&&holes?
   '<g stroke-dasharray="3 3">'+path('M'+(-pitch)+' '+pitch+' V'+(b+21)+' M'+pitch+' '+pitch+' V'+(b+21),'none',red,1)+'</g>'
   +path('M'+(-pitch)+' '+(b+18)+' H'+pitch,'none',red,1)
   +circle(-pitch,b+18,2.3,red)+circle(pitch,b+18,2.3,red)
   +rect(-48,b+9,96,18,'#fff0f2',5)+text(0,b+22,fmt(M)+' × '+fmt(M),11.5,red,770)
   :text(0,b+20,M?'Проверьте крепления':'Шаг не указан',11.5,red,690);
 const geom='<g filter="url(#'+prefix+'shadow)">'+group(0,2,0,base)+boardShape(ref('mask'),1.8,'#0c1826')+'</g>'
  +rect(-a+2,-b+2,2*a-4,2*b-4,'none',Math.max(0,rad-2),'stroke="#d9e3fa" stroke-opacity=".38" stroke-width=".8"')
  +circuits
  +'<g transform="translate(0 '+(-b+8*S)+') scale('+S+')">'+pads+'</g><g transform="translate(0 '+(b-8*S)+') scale('+S+')">'+pads+'</g>'
  +'<g transform="translate('+(a-8*S)+' 0) rotate(90) scale('+S+')">'+pads+'</g>'
  +group(-a,0,0,'<g transform="scale('+S+') translate('+a+' 0)">'+usb+'</g>')
  +(holes?repeat(4,i=>mountHole(i%2?-pitch:pitch,i<2?-pitch:pitch)):'');
 return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc('Эскиз FC '+(p.name||''))+'" width="100%" height="100%" style="display:block;max-width:100%;overflow:visible" viewBox="0 0 320 '+(compact?320:290)+'" font-family="Inter,system-ui,sans-serif"><defs>'+defs+symbols+'</defs><g transform="translate('+(compact?'160 160':'166 144')+')">'+geom+h+Mtag+'</g></svg>';
}
