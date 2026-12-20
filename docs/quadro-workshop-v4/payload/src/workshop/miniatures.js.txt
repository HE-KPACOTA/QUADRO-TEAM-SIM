// Self-contained product illustrations for the interactive mock-up.
let index = 0
export function miniature(slot, color='#ff8121', variant=0) {
  const idx = 'qmPart'+(++index)+'-'
  const hex = /^#[0-9a-f]{6}$/i.test(color) ? color : '#ff8121'
  const v = [0,1,2].includes(variant) ? variant : 0
  const shade = p => '#' + hex.slice(1).match(/../g).map(s=>{
    const f=parseInt(s,16)
    return Math.round(p<0?f*(1+p):f+(255-f)*p).toString(16).padStart(2,'0')
  }).join('')
  const paint = c=> c[0]==='#'||c==='none' ? c : 'url(#'+idx+c+')'
  const repeat = (n, draw) => Array.from({length:n}, (_,i)=>draw(i)).join('')
  const grad = (name,colors,x=1,y=0)=>'<linearGradient id="'+idx+name+'" x2="'+x+'" y2="'+y+'">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>'
  const radial=(name,colors)=>'<radialGradient id="'+idx+name+'">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</radialGradient>'
  const defs = [
    grad('coat',[shade(-.32),shade(.42),hex,shade(-.06),shade(-.53),shade(-.26)]),
    grad('top',[shade(.58),hex,shade(-.33)],.57,1),
    grad('foil',[shade(-.48),hex,shade(.46),hex,shade(-.23)],.12,1),
    grad('silver',['#242c38','#f5fbff','#9ba8b5','#e2e8ee','#56616e','#272e36']),
    grad('alu',['#e8ebee','#687785','#19202a'],.6,1),
    grad('carbon',['#67707e','#252934','#0d0f18'],.5,1),
    grad('black',['#141824','#474f5e','#292c34','#10131c','#05070d','#1b2029']),
    grad('cell',['#282b35','#404854','#15181d'],0,1),
    grad('gold',['#7e4920','#fff2ab','#de9839','#814412'],1,1),
    grad('copper',['#77391a','#ffbd6d','#ca6024','#601909'],1,0),
    radial('shadow',['#31416760','#2c39532e','#36425d00']),
    radial('glass',['#070b1a','#2e4372','#0c192e','#090e1b','#465f82','#040713']),
  ].join('')
  const group=(s,content,opacity=1)=>'<g transform="'+s+'" opacity="'+opacity+'">'+content+'</g>'
  const path=(d,c,stroke='none',w=1)=>'<path d="'+d+'" fill="'+paint(c)+'" stroke="'+paint(stroke)+'" stroke-width="'+w+'" />'
  const line=(d,c,w=1)=>path(d,'none',c,w)
  const ell=(x,y,a,b,c)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+paint(c)+'"/>'
  const dot=(x,y,r,c)=>ell(x,y,r,r,c)
  const box=(x,y,w,h,c,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+paint(c)+'"/>'
  const bolt=(x,y,r=3)=>dot(x,y,r,'silver')+dot(x,y,r*.54,'#151921')
  const prop=()=>{
    const blade=[
      'M3 -4 Q20 -12 32 -10 Q46 -8 56 1 L57 5 Q49 9 28 6 Q17 4 4 5Z',
      'M3 -4 Q19 -8 27 -8 Q47 -8 56 2 L54 6 Q40 4 33 4 Q16 3 4 5Z',
      'M3 -4 Q16 -13 32 -12 Q44 -12 55 -2 L57 6 Q43 10 30 7 Q15 4 4 5Z'
    ][v]
    return group('translate(58 43) scale(1.04 .8)',repeat(3,i=>group('rotate('+(i*120-29)+')',
      group('translate(0 1.55)',path(blade,shade(-.45)))+
      path(blade,'foil',shade(-.21),.55)+
      group('',path('M6 -3 Q22 -9 36 -6 L54 3 Q28 -2 6 0Z','#ffffff'),.21)+
      line('M8 3 Q32 0 54 4','#ffffff87',.8)+
      line('M9 -3 Q25 -9 33 -7','#ffffffab',.95)
    )) + dot(0,3,9,shade(-.6))+dot(0,1,9,'coat')+dot(0,-1,8,'top')+
      dot(0,-1,5,shade(.5))+dot(0,0,4.2,shade(-.55))+dot(0,1,3,'#ecf1f8'))
  }
  const motor=()=>{
    const body=(y,h,r,fill)=>box(60-r,y,r*2,h,fill)+ell(60,y+h,r,r*.365,fill)
    return ell(60,79,31,12,'#151721')+body(69,6,36,'black')+body(66,4,36,'coat')+
      body(49,16,34,'black')+
      repeat(14,i=>{
        const a=i/13*Math.PI, x=60-33*Math.cos(a),y=51+12*Math.sin(a)
        return box(x-3.1,y,6,11,'copper',1.5)+line('M'+(x+1)+' '+y+'v9','#ffb76891',.7)
      })+
      body(35,21,38,'coat')+body(33,19,38,'black')+
      body(33,16,38,'coat')+
      repeat(3,i=>line('M22 '+(36+3*i)+'a38 14 0 0 0 76 0','#ffffff48',.65))+
      ell(60,33,38,14,shade(.6))+ell(60,32,37,14,'top')+ell(60,32,32,11,'#1b1b20')+
      group('translate(60 32) scale(1 .36)',repeat(8+v,i=>group('rotate('+i*360/(8+v)+')',
        path('M7 0 L31 -5 L32 1 L8 8Z','top')+dot(23,7.5,3.8,'copper')
      )))+body(27,5,13,'coat')+ell(60,27,13,5,'top')+
      body(11,15,6,'silver')+repeat(7,i=>line('M54 '+(12+i*1.7)+'l12 1.5','#222a3899',.85))+
      ell(60,10,6,2.2,'alu')+ell(60,10,3,1.3,'#10131c')
  }
  const bat=()=>{
    const wire='M82 42 C114 24 99 5 63 14'
    return group('translate(4 5)',line(wire,'#171922',5))+
      line(wire,'#b20f23',5)+line(wire,'#ff6164',1.2)+
      group('translate(47 8) rotate(-8)',box(0,2,18,14,'#dc7714',2)+box(0,1,17,10,'#ffc540',2)+box(1,4,5,12,'#99521b',1)+dot(3,7,1.7,'#291611')+dot(3,12,1.7,'#291611'))+
      group('translate(8 45) skewY(-17)',box(0,0,66,34,'cell',3)+
        repeat(5,i=>box(1,2+i*6,63,4,'#58616d',2))+
        box(.2,0,65,33,'#161b25b8',3)+box(8,0,12,33,'black')+box(48,0,12,33,'black'))+
      path('M8 45 L74 24 L109 39 L42 61Z','carbon')+
      group('matrix(1 -.328 0 1 42 60)',box(0,0,67,34,'#161820',3)+box(2,2,63,29,'cell',2)+
        box(3,3,5,27,'top')+box(11,6,26,2,hex)+box(11,11,16,1.5,'#c9d1da')+
        repeat(3,i=>box(11,15+i*2.7,21-i*4,1.2,'#8596a7'))+
        group('translate(42 4) skewX(-18)',repeat(3,i=>box(i*7,0,5,25, i===1?shade(.34):hex))))+
      group('matrix(1 .45 0 1 8 45)',box(0,0,34,34,'#252938',2)+
        repeat(4+v,i=>box(1,2+i*30/(4+v),32,26/(4+v),'silver',2)))+
      group('matrix(1 -.32 .95 .45 8 45)',box(2,1,62,32,'#202633',2)+
        box(10,4,46,26,'top',1.7)+box(10,4,12,26,'#10151c')+
        repeat(5,i=>box(26+i*5,10,3,15,'#15182288'))+box(5,0,6,33,'black')+box(55,0,6,33,'black'))
  }
  const frame=()=>{
    const arm='M-10 2 L-7 -41 C-16 -57 16 -57 7 -41 L10 2Z'
    return group('translate(60 55) scale(1.17 .87)',
      repeat(4,i=>group('rotate('+(45+i*90)+')',
        group('translate(0 3)',path(arm,'#0e1119'))+path(arm,'carbon','#181d26',1)+
        box(-4,-38,8,24,'top',2)+dot(0,-45,8,'black')+bolt(0,-45,4.1)))+
      box(-15,-27,30,53,'#0f1219',3)+repeat(4,i=>box((i%2?10:-14),i>=2?-37:7,5,17,'coat',1))+
      box(-14,-38,29,49,'carbon',3)+box(-9,-32,19,37,'#151a22',3)+
      repeat(3,i=>box(-5,-28+i*10,12,5,'top',2))+
      repeat(4,i=>bolt((i%2?11:-10),i>=2?-33:7,2)))
  }
  const cam=()=>path('M18 29 L50 12 L99 22 L68 39Z','top')+path('M68 39 L99 22 L99 68 L68 84Z','coat')+
    group('matrix(1 .2 0 1 18 29)',box(0,0,51,46,'black',3)+box(2,2,47,42,'cell',3)+
      repeat(4,i=>bolt(i%2?46:5,i>=2?41:5,2.6)))+bolt(87,52,5)+
    repeat(5,i=>ell(46-i*3.1,56+i*1.3,18+v,21+v,'black'))+
    ell(33,62,18+v,21+v,'alu')+ell(33,62,17+v,20+v,'black')+
    ell(33,62,14+v,17+v,'glass')+ell(37,56,4.6,6,'#bbe3ff6e')+dot(39,53,2,'#edfaff')
  const board=()=>{
    const esc=slot==='esc', rx=slot==='rx', video=slot==='vtx'
    const chip=(x,y,w,h)=>box(x,y+1,w,h,'#030507',1)+box(x,y,w,h,'cell',1)+dot(x+2,y+2,1,'#858893')
    const pcb=box(-35,-35,70,70,'#14171f',6)+box(-34,-37,68,69,'carbon',5)+
      box(-33,-36,66,66,'#151a24',5)+
      repeat(4,i=>group('rotate('+i*90+')',dot(-27,-27,5,hex)+bolt(-27,-27,3.4)+
        repeat(8,j=>box(-20+j*5,-32,3.3,5,'gold',.9))+
        repeat(7,j=>box(-18+j*6,-23,3,2,'alu',.3))))+
      (esc ? repeat(4,i=>group('rotate('+90*i+')',repeat(3,j=>chip(-18+j*10,-20,8,9))))+chip(-8,-8,16,16) :
        video ? box(-22,-20,44,40,'alu',3)+repeat(9,i=>box(-19+i*4.5,-18,2,35,'black',1)) :
        chip(-14,-14,28,28)+repeat(4,i=>group('rotate('+i*90+')',repeat(6,j=>box(-10+4*j,-19,1.8,5,'silver'))))+
        box(-8,-8,6,6,hex,1)+box(0,4,8,1,'#c0c4ca'))+
      (rx||video?dot(21,-17,4,'gold'):box(-9,27,18,9,'silver',2)+box(-7,32,14,3,'#151922',1.5))
    return (rx||video?line('M82 48 Q109 23 73 18','#181a21',3)+
      group('rotate(-10 68 18)',box(38,15,55,6,'black',3)+box(62,11,11,13,'coat',2)):'')+
      group('translate(60 '+(rx||video?60:52)+') scale('+(rx?.83:1.04)+' '+(rx?.64:.83)+') rotate('+(33+v*5)+')',pcb)
  }
  const shape=slot==='prop'?prop():slot==='motor'?motor():slot==='bat'?bat():slot==='frame'?frame():slot==='cam'?cam():board()
  return '<svg aria-hidden="true" viewBox="0 0 120 100" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" stroke-linecap="round" stroke-linejoin="round"><defs>'+defs+'</defs>'+ell(60,87,53,11,'shadow')+shape+'</svg>'
}
