import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const steelFinish = color => new T.MeshStandardMaterial({color, roughness:.34, metalness:.6});
const pi=Math.PI;
const mat=(color,shine=28,spec=0x32353a)=>new T.MeshPhongMaterial({color,specular:spec,shininess:shine});
const unlit=color=>new T.MeshBasicMaterial({color});
function primitive(g,geo,m,x=0,y=0,z=0){
 const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=!m.transparent;o.receiveShadow=true;g.add(o);return o
}
function box(g,m,w,d,h,x,y,z,r=0){
 return primitive(g,r?new RoundedBoxGeometry(w,d,h,2,r):new T.BoxGeometry(w,d,h),m,x,y,z)
}
function lathe(g,m,r,rt,a,b,n=36){
 const o=primitive(g,new T.CylinderGeometry(rt,r,b-a,n,1),m,0,0,(a+b)*.5);
 o.rotation.x=pi*.5;return o
}
function fpv(g){
 const black=mat(0x151820,19),charcoal=mat(0x252731,29),rubber=mat(0x181b24),copper=steelFinish('#c77826'),metal=steelFinish('#868e97');
 // Origin is the axis of the paired M2 holes. The 14 mm body sits behind the cylindrical bore.
 const body=new T.Group();body.position.y=-4.25;g.add(body);
 box(body,black,14,9.3,14,0,-.25,0,.98);
 box(body,charcoal,13.4,1.3,13.4,0,3.8,0,.52);
 box(body,rubber,12,1,11,0,-4.75,0,.43);
 box(body,mat(0x32734e),11,.32,10,0,-5.22,0);
 box(body,mat(0xdfd7bd),7,1.8,2,0,-6,1.4,.15);
 for(let i=0;i<5;i++)box(body,copper,.48,.62,1.2,i*1.12-2.24,-6.84,1.4);
 for(let s of [-1,1]){
  const side=new T.Group();side.rotation.y=s*pi*.5;g.add(side);
  lathe(side,metal,.91,.91,6.31,8.4);
  lathe(side,metal,1.8,1.8,8.4,8.83);
  lathe(side,black,.98,.98,8.83,8.87,6);
  for(const z of [-5.64,5.64]){
   const bolt=new T.Group();bolt.position.set(5.64*s,4.46,z);bolt.rotation.x=-pi*.5;body.add(bolt);
   lathe(bolt,metal,.63,.54,0,.22);lathe(bolt,black,.35,.34,.22,.235,6)
  }
 }
 const barrel=new T.Group();g.add(barrel);barrel.rotation.x=-pi*.5;
 lathe(barrel,rubber,5.86,5.8,.11,4.36);
 lathe(barrel,rubber,5.8,5.4,4.36,5.2);
 lathe(barrel,copper,5.46,5.46,5.19,5.7);
 lathe(barrel,black,5.2,5.2,5.7,7.3);
 for(let i=0;i<4;i++)lathe(barrel,charcoal,5.27,5.27,5.7+i*.37,5.8+i*.37)
 lathe(barrel,rubber,5.76,5.76,7.28,11.73,48)
 for(let i=0;i<38;i++){
  const a=i/38*2*pi;box(barrel,charcoal,.45,.26,3.44,5.78*Math.cos(a),5.78*Math.sin(a),9.44).rotation.z=a
 }
 lathe(barrel,metal,5.9,5.7,11.73,11.98,48);
 lathe(barrel,black,5.7,4.9,11.98,12.54,48);
 lathe(barrel,mat(0x272d43),4.56,4.36,12.53,12.68,48);
 // A curved multilayer-coated lens with offset reflection glints.
 const bead=(x,y,z,rx,ry,rz,m)=>{const sphere=primitive(barrel,new T.SphereGeometry(1,36,19),m,x,y,z);sphere.scale.set(rx,ry,rz)};
 bead(0,0,12.62,4.03,4.03,1.16,mat(0x271659,59,0x83a4ff));
 bead(0,0,13.46,2.52,2.52,.47,mat(0x0c1830,48,0x8097cb));
 bead(0,0,13.84,1.25,1.25,.17,mat(0x06080d,47));
 bead(-1.41,-.98,13.86,.49,.30,.15,unlit(0xc9f0ff));
 bead(-1.96,-1.47,13.70,.22,.2,.11,unlit(0x7ab5f8));
 bead(1.87,1.2,13.73,.27,.11,.08,unlit(0xb193fa));
}
function antenna(g){
 const black=mat(0x181a20),dark=mat(0x242631),grey=steelFinish('#949da2'),brass=steelFinish('#d69b44'),white=mat(0xdbdfe3),stripe=mat(0xad1627);
 lathe(g,brass,2.8,2.8,0,1.7,6);
 lathe(g,grey,2.15,2.15,1.72,3.63);
 lathe(g,dark,2.22,1.58,3.63,9.65);
 lathe(g,black,1.44,1.34,9.64,27.8);
 for(const z of [4,5.2,6.4,7.6,8.8])lathe(g,black,2.24-(z-4)*.1,2.24-(z-4)*.1,z,z+.43);
 lathe(g,dark,1.73,2.32,26.35,29.3);
 lathe(g,black,2.32,5.88,29.3,31.17);
 lathe(g,dark,5.88,6.6,31.16,32.62);
 lathe(g,black,6.6,6.64,32.6,34.2);
 lathe(g,white,6.64,6.64,34.19,34.69);
 lathe(g,stripe,6.64,6.64,34.7,36);
 lathe(g,dark,6.64,6.4,36,41);
 lathe(g,dark,6.4,5.5,41,42.28);
 lathe(g,dark,5.5,4.2,42.27,42.97);
 lathe(g,black,4.16,4.03,42.97,43.02);
 for(const dx of [-.9,.9])box(g,white,.78,4,.09,dx,0,43.04).rotation.z=-.39;
}
export function equipment(type) {
 const g=new T.Group();
 if(type==='camera')fpv(g);
 else if(type==='antenna')antenna(g);
 return g
}
