import * as T from 'three';
import { seed } from './plan.js';

// One atlas for the courtyard. Facing east from the entrance mast or along the lane.
function signs(ctx) {
  const page=document.createElement('canvas');
  page.width=page.height=1024;
  const p=page.getContext('2d'),faces=[],uv=[];
  const data={};
  function rect(id,x,y,w,h,tint){
    data[id]=[x,y,w,h];
    p.fillStyle=tint;p.fillRect(x-2,y-2,w+4,h+4);
  }
  function line(color,width,...pts) {
    p.strokeStyle=color;p.lineWidth=width;p.lineCap='round';p.beginPath();
    for (const [x,y] of pts) p.lineTo(x,y);
    p.stroke();
  }
  function disk(x,y,r,col){
    p.fillStyle=col;p.beginPath();p.arc(x,y,r,0,Math.PI*2);p.fill();
  }
  function caption(t,x,y,size,c='#fff',max=900) {
    p.font='bold '+size+'px Arial, sans-serif';p.fillStyle=c;
    p.textAlign='center';p.textBaseline='middle';p.fillText(t,x,y,max);
  }
  rect('notice',6,6,1012,163,'#c24c42');
  caption('ВНИМАНИЕ  ШЛАГБАУМ!',512,88,84,'white',963);
  rect('plate',6,180,361,446,'#fcfbf2');
  caption('ВНИМАНИЕ!',186,220,43,'#973531');
  caption('АВТОМАТИЧЕСКИЙ',186,280,29,'#253143');
  caption('ШЛАГБАУМ',186,314,30,'#253143');
  p.fillStyle='#efe041';p.fillRect(22,367,326,96);
  caption('ПРОЕЗД ТОЛЬКО',186,392,31,'#862a33');
  caption('ДЛЯ ЖИТЕЛЕЙ',186,432,31,'#862a33');
  for(let i=0;i<8;i++)line('#657184',5,[39,486+i*16],[330-i%3*49,486+i*16]);
  rect('two',376,180,199,254,'#e95410');
  caption('2',475,303,207);
  rect('residential',588,180,420,430,'#f1f5f6');
  p.fillStyle='#144a9b';p.fillRect(601,193,394,404);
  const w='#f7f9ed';
  line(w,15,[640,384],[640,263],[830,263],[830,419]);
  for(let i=0;i<3;i++)for(let j=0;j<2;j++) {
    p.fillStyle=w;p.fillRect(662+53*i,285+j*42,28,21);
  }
  disk(741,383,21,w);
  line(w,18,[687,465],[704,429],[747,416],[761,460],[810,484]);
  line(w,25,[743,414],[730,479]);
  line(w,21,[681,548],[730,479],[770,527],[769,564]);
  disk(911,450,16,w);
  line(w,14,[860,476],[890,502],[944,493],[954,469]);
  line(w,20,[908,479],[906,525],[937,555]);
  line(w,16,[868,558],[906,525]);disk(836,546,15,w);
  rect('park',7,643,300,357,'#ffffff');
  p.fillStyle='#184eaa';p.fillRect(19,656,276,258);
  caption('P',155,788,242);caption('ПАРКОВКА',157,957,40,'#233342');
  rect('post',324,651,675,330,'#e7e8d8');
  p.fillStyle='#103a81';p.fillRect(338,665,647,300);
  caption('3-я улица',668,754,76);caption('БЕБЕЛЯ',665,868,128);
  function face(id,x,y,z,width,height,dx,dz) {
    const [u,v,w,h]=data[id];
    for (const [i,j] of [[0,0],[1,0],[0,1],[1,0],[1,1],[0,1]]) {
      faces.push(x+(i-.5)*dx*width,y+(.5-j)*height,z+(i-.5)*dz*width);
      uv.push((u+i*w)/1024,1-(v+j*h)/1024);
    }
  }
  function finish() {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(faces,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    const map=new T.CanvasTexture(page);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map,side:T.DoubleSide}));
    mesh.name='Двор / знаки и указатели';ctx.group.add(mesh);
  }
  return {face,finish};
}

function barrier(ctx,face) {
  const {box,solid,pole}=ctx;
  const orange=0xf15f0b, iron=0x5c6366, dark=0x242c32;
  // Closed orange lattice boom, number two. The air above and below it is open.
  const x=-23.0;
  box(x,.52,125.85,.54,1.04,.92,orange);
  solid(x,.52,125.85,.54,1.04,.92);
  for(const s of [-1,1]) {
    const a=125.86;
    face('two',x+.273*s,.64,a,.42,.56,0,-s);
  }
  box(x,.054,125.86,.63,.104,1,iron);
  box(x,1.124,125.76,.12,.17,.12,dark);
  box(x,1.185,125.76,.105,.08,.105,0xffb345);
  for (const y of [.60,.99]) box(x,y,123.02,.08,.077,5.04,orange);
  for(let i=0;i<=10;i++)box(x,.8,120.54+i*.49,.067,.39,.047,orange);
  box(x,.61,120.27,.13,1.22,.13,orange);
  solid(x,.61,120.27,.13,1.22,.13);
  solid(x,.79,123,.083,.46,5.14);
  for(let j=0;j<3;j++){
    const z=119.38-j*.91;
    pole(x,0,z,x,.91,z,.059,0xe9e9df);solid(x,.46,z,.118,.92,.118);
    for(const y of [.57,.76])pole(x,y,z,x,y+.086,z,.061,0xb21d26);
  }
  // Slim mast, two-way warning plate, lamps, a hooded sensor and a domed housing.
  const mx=x+.52,mz=126.52;
  box(mx,1.91,mz,.135,3.82,.145,0x899096);solid(mx,1.94,mz,.145,3.88,.16);
  box(mx,.145,mz,.24,.29,.26,0x565960);
  for(const [id,y,w,h] of [['notice',2.24,2.1,.333],['plate',2.87,.63,.79]]) {
    box(mx,y,mz,.163,h+.03,w+.02,iron);
    solid(mx,y,mz,.167,h+.03,w+.02);
    for(const s of [-1,1])face(id,mx+s*.087,y,mz,w,h,0,-s);
  }
  box(mx,3.72,mz,.32,.11,.72,dark);
  for(const s of [-1,1]){
    box(mx+s*.14,3.858,mz+.2*s,.42,.19,.19,0xcacbc2);
    box(mx+s*.14,3.961,mz+.2*s,.47,.021,.206,0xd3d5d4);
    pole(mx+s*.33,3.85,mz+.2*s,mx+s*.38,3.85,mz+.2*s,.066,dark);
  }
  pole(mx,3.54,mz-.22,mx,3.68,mz-.22,.125,0x434347);
  solid(mx,3.78,mz,.64,.36,.71);
}

function pathDetails(ctx) {
  const rand=seed(2406);
  // Scuffed white bands, patch repairs and shallow dark stains on the approach.
  const page=document.createElement('canvas');page.width=1024;page.height=512;
  const g=page.getContext('2d');
  for(let j=0;j<430;j++) {
    const x=rand()*1024,y=rand()*512;
    g.fillStyle='rgba(20,27,34,'+(.033+rand()*.16)+')';
    g.beginPath();
    for(let i=0;i<17;i++){
      const a=i/17*Math.PI*2,s=rand()*9+8;
      g.lineTo(x+s*Math.cos(a),y+s*.73*Math.sin(a));
    }
    g.closePath();g.fill();
  }
  for(let i=0;i<12;i++){
    const x=rand()*1024,y=rand()*512;
    g.fillStyle='#2d31382b';g.fillRect(x,y,22+rand()*65,15+rand()*35);
    g.strokeStyle='#191f2755';g.beginPath();g.moveTo(x,y);
    for(let j=0;j<17;j++)g.lineTo(x+j*1.85+rand()*5,y+j*1.6+rand()*4);
    g.stroke();
  }
  const map=new T.CanvasTexture(page);map.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshBasicMaterial({map,transparent:true,opacity:.81,depthWrite:false});
  for(const [x,z,w,d,y] of [[-30,123,24,16,.012],[-13,123,10,5,.014],[-43,153,4.35,36,.016],[-43,197,4.35,45,.016]]) {
    const patch=new T.Mesh(new T.PlaneGeometry(w,d),material);
    patch.name='Двор / ремонтные швы';
    patch.rotation.x=-Math.PI*.5;patch.position.set(x,y,z);ctx.group.add(patch);
  }
  for(let i=0;i<10;i++){
    ctx.box(-43,.016,128.05+(i+.5)*.371,4.32,.018,.37,i%2?0xe4dfcc:0xb94039);
  }
  for(let i=0;i<165;i++){
    ctx.box(-45.1+rand()*4.18,.026,128.13+rand()*3.5,.015+rand()*.067,.003,.022,0x868078);
  }
}

function railing(ctx,x,z,X,Z) {
  const {pole,solid,box}=ctx;
  const d=Math.hypot(X-x,Z-z),n=Math.ceil(d/2.1),green=0x326253;
  const w=Math.abs(X-x),depth=Math.abs(Z-z);
  solid((x+X)/2,.235,(z+Z)/2,w||.075,.47,depth||.075);
  box((x+X)/2,.05,(z+Z)/2,w||.15,.12,depth||.15,0x989891);
  pole(x,.455,z,X,.455,Z,.019,green);
  for(let k=0;k<=n;k++){
    const u=x+(X-x)*k/n,v=z+(Z-z)*k/n;
    pole(u,.03,v,u,.48,v,.019,green);
    if(k===n)continue;
    const e=u+(X-x)/n,f=v+(Z-z)/n;
    pole(u,.08,v,e,.45,f,.012,green);
    pole(u,.45,v,e,.08,f,.012,green);
  }
}

function bench(ctx,x,z,s) {
  for(let j=0;j<4;j++)ctx.box(x+(j-1.5)*.113,.49,z,.102,.069,1.71,0xd2a12b);
  for(let j=0;j<2;j++)ctx.box(x+s*.203,.69+.13*j,z,.073,.105,1.71,0xe2af2b);
  for (const dz of [-.68,.68]){
    ctx.box(x,.25,z+dz,.13,.5,.13,0x303636);
    ctx.box(x+s*.208,.67,z+dz,.05,.54,.07,0x303636);
  }
  ctx.solid(x,.452,z,.48,.904,1.71);
}
export function addCourt(ctx) {
  const {box,solid,pole}=ctx;
  const {face,finish}=signs(ctx);
  barrier(ctx,face);
  pathDetails(ctx);
  const traffic=(id,x,z,h=.79)=>{
    pole(x,0,z,x,2.73,z,.042,0x888c8a);
    box(x,2.28,z,.04,h+.045,.75,0x82858b);
    face(id,x+.053,2.28,z,.73,h,0,-1);
    solid(x,1.34,z,.091,2.68,.091);solid(x,2.28,z,.045,h,.75);
  };
  traffic('residential',-11.52,119.7);
  traffic('park',-45.5,162.8,.89);
  face('post',-55.97,3.54,126,1.13,.53,0,-1);
  // Chain of separate planting beds. Leave paths to the doors unblocked.
  for(const [a,b] of [[132.12,138.9],[141.12,154.84],[157.11,170.81],[173.1,178.65]]) {
    railing(ctx,-40.62,a,-40.62,b);
    for (const z of [a,b])railing(ctx,-40.62,z,-35.28,z);
  }
  for(const [a,b] of [[155.73,157.9],[162.69,179.1],[191.7,210],[218,236]])railing(ctx,-45.42,a,-45.42,b);
  for (const x of [-45.26,-40.74]) {
    for(const [a,b] of [[126,155.4],[165.2,175.8],[189,236]]) {
      box(x,.038,(a+b)/2,.12,.086,b-a,0xa9a59a);
      solid(x,.038,(a+b)/2,.12,.086,b-a);
    }
  }
  for(const [x,z,w] of [[-13.63,120.4,4.6],[-16.65,127.71,10.6]]) {
    box(x,.046,z,w,.117,.13,0xb3ada1);
    solid(x,.046,z,w,.117,.13);
  }
  bench(ctx,-39.62,136.31,1);
  bench(ctx,-46.25,172.6,-1);
  bench(ctx,-45.1,94.5,-1);
  for(const [x,z] of [[-39.55,134.84],[-45.92,174.07],[-46.1,156.4],[-14.28,118.84]]) {
    box(x,.395,z,.39,.72,.36,0x38584b);
    box(x,.753,z,.341,.021,.322,0x272b2e);solid(x,.395,z,.39,.73,.36);
  }
  for(const [x,z] of [[-12.18,116.8],[-46.06,161.78],[-39.7,194.65],[-51.4,107.5],[-45.64,229.9]]) {
    pole(x,.03,z,x,5.4,z,.067,0x777d78);
    pole(x,5.28,z,x+.69,5.64,z,.043,0x858d8d);
    box(x+.68,5.66,z,.66,.114,.221,0x858783);
    box(x+.68,5.592,z,.58,.033,.179,0xf5ebca);
    solid(x,2.71,z,.14,5.4,.14);solid(x+.52,5.53,z,1.01,.36,.22);
  }
  // Recessed drains by the lot.
  for(const [x,z] of [[-37.1,121.1],[-19.42,119.82],[-34.82,129.88],[-41.25,170.92]]) {
    box(x,.008,z,.37,.017,.49,0x444549);
    for(let k=-3;k<=3;k++)box(x,.022,z+k*.058,.32,.018,.025,0x222326);
  }
  finish();
}
