import * as T from 'three';
import {buildModel} from './parts/geometry.js';

// The envelope and drilling grid follow the supplied dimensions. Components on
// the two faces are illustrative and carry no pin numbers or wiring meaning.
export function placement(original) {
  const box=new T.Box3();
  if (original?.isObject3D) {
    // Ignore any camera fit, rotation, or explosion applied to the root.
    const add=(node,matrix)=>{
      if(node.geometry) {
        if(!node.geometry.boundingBox)node.geometry.computeBoundingBox();
        box.union(node.geometry.boundingBox.clone().applyMatrix4(matrix));
      }
      for(const child of node.children){
        if(child.matrixAutoUpdate)child.updateMatrix();
        add(child,new T.Matrix4().multiplyMatrices(matrix,child.matrix));
      }
    };
    add(original,new T.Matrix4());
  }
  return {
    center:box.getCenter(new T.Vector3()).multiplyScalar(1000),
    size:box.getSize(new T.Vector3()).multiplyScalar(1000)
  };
}

export function substrate(g,w,l,material,pad,valid,pitch,bore,r,edge){
    const pcb=new T.Shape();
    const a=w/2, z=l/2;
    pcb.moveTo(-a+r,-z);
    pcb.lineTo(a-r,-z);pcb.absarc(a-r,-z+r,r,-Math.PI/2,0,false);
    pcb.lineTo(a,z-r);pcb.absarc(a-r,z-r,r,0,Math.PI/2,false);
    pcb.lineTo(-a+r,z);pcb.absarc(-a+r,z-r,r,Math.PI/2,Math.PI,false);
    pcb.lineTo(-a,-z+r);pcb.absarc(-a+r,-z+r,r,Math.PI,1.5*Math.PI,false);
    pcb.closePath();
    const corners=[];
    if(valid) for(const sx of [-1,1]) for(const sz of [-1,1]){
      const x=sx*pitch*.5, y=sz*pitch*.5;
      const cut=new T.Path();
      cut.absarc(x,-y,bore*.5,0,-2*Math.PI,true);
      pcb.holes.push(cut);
      corners.push([x,y]);
    }
    const shape=new T.ExtrudeGeometry(pcb,{depth:1.2,bevelEnabled:false,curveSegments:8});
    shape.rotateX(-Math.PI/2);
    g.mesh(material,shape,[0,-.6,0]);
    for(const [x,y] of corners){
      for(const dir of [-1,1]) {
        const ring=new T.RingGeometry(bore*.5,bore*.5+Math.min(.64,edge*.86),32);
        ring.rotateX(-dir*Math.PI/2);
        g.mesh(pad,ring,[x,dir*.62,y]);
      }
    }
}

export function fcMesh(p={},original) {
  p=p||{};
  const {center,size}=placement(original);
  const number=(x,fallback,max=200)=>Number.isFinite(+x)&&+x>0&&+x<=max?+x:fallback;
  const nominal=number(p.mount,0), drill=number(p.hole,nominal>26?4:3,15);
  const w=number(p.width,nominal?nominal+drill+3:size.x||37.5);
  const l=number(p.length,nominal?nominal+drill+3:size.z||40);
  const d=Math.min(w,l), h=number(p.height,Math.min(6.4,d*.17),50);
  // A contradictory drawing must not generate a self-intersecting polygon.
  const pitch=nominal||d*.80, bore=number(p.hole,Math.min(drill,d*.105),15);
  const valid=pitch>bore+.2 && pitch+bore<d;
  const edge=valid?(d-pitch-bore)*.5:d*.08;
  const r=Math.min(d*.086,valid?bore*.5+edge*.83:d*.08);
  const color=/^#[0-9a-f]{6}$/i.test(p.color)?p.color:0x184241;
  const silk=0xdce9dd, gold=0xfab74e, silver=0x9eaab6;
  const base=0x12161f, chip=0x252731, ceramic=0xb89778;
  const trace=new T.Color(color).lerp(new T.Color(0xffffff),.071).getHex();

  const group=buildModel(g=>{
    g.slot('fc');
    const material=g.mat(color,.43,.13);
    const metal=g.mat(silver,.34,.42);
    const pad=g.mat(gold,.30,.34);
    substrate(g,w,l,material,pad,valid,pitch,bore,r,edge);
    // Standard-layout details are scaled into the free space in the middle.
    const sx=w/38,sz=l/40;
    const free=valid?Math.max(.05,Math.min(1,(pitch-bore-1.6)/(.68*Math.max(w,l)))):1;
    const xk=sx*free,zk=sz*free;
    const box=(c,x,y,z,u,v,t,angle=0)=>{
      const box=g.box(c,[x*xk,y,z*zk],[u*xk,v,t*zk]);
      if(angle)box.rotation.y=angle;
      return box;
    };
    const ic=(x,z,u,v,n)=>{
      const t=1.48;
      box(chip,x,.65+t/2,z,u,t,v);
      box(base,x,1.44,z,u+.17,1.03,v+.17);
      const side=(count,dir)=>{
        for(let i=0;i<count;i++){
          const f=((i+.5)/count-.5)*.88;
          box(metal,x+f*u,.86,z+dir*(v*.5+.35),.235,.32,.78);
          box(metal,x+dir*(u*.5+.35),.86,z+f*v,.78,.32,.235);
        }
      };
      side(n,1); side(n,-1);
      g.cyl(silk,[(x-u*.35)*xk,2.139,(z-v*.35)*zk],.24*Math.min(xk,zk),.045);
      for(let j=0;j<3;j++)box(0x90929e,x-.12*u,2.14,z+v*(.07+j*.097),u*(.42-j*.08),.035,.13);
    };
    // CPU, gyro, memory, switch regulator.
    ic(-2,-2.5,9.3,9.3,14);
    ic(8,-5.7,4.75,4.75,6);
    ic(7.5,4.5,4.7,6,6);
    box(0x515663,-6,2.10,7.2,4.4,3.0,4.4);
    box(0x383c46,-6,3.61,7.2,3.58,.08,3.58);
    for(const side of [-1,1]){
      for(let j=0;j<9;j++){
        const x=(j-4)*2;
        box(trace,x,.632,side*12.7,.26,.045,2.62);
        box(trace,x+.51,.632,side*10.95,.22,.045,1.55,-side*.75);
        box(pad,x,.73,side*14.19,1.42,.23,1.88);
        box(silk,x,.66,side*12.93,.77,.07,.24);
        box(pad,x,-.69,side*14.19,1.47,.16,2.14);
      }
      // Contact fingers at each long edge and nearby discretes.
      for(let j=0;j<8;j++){
        const z=(j-3.5)*2.09;
        if(side<0 && Math.abs(z)<5)continue;
        box(pad,side*16.61,.71,z,2.44,.2,1.52);
        box(trace,side*14.3,.635,z,2.42,.045,.24);
      }
      for(let j=0;j<5;j++){
        const x=(j-2)*1.42;
        box(ceramic,x,.99,side*10.65,.78,.62,1.40);
        for(const t of [-1,1])box(metal,x,1.01,side*10.65+.74*t,.78,.64,.34);
      }
      for(let j=0;j<8;j++){
        const z=(j-3.5)*2.08;
        if(side<0 && Math.abs(z)<5)continue;
        box(j%3===0?ceramic:base,side*12.12,1,z,1.25,.78,.72);
        for(const t of [-1,1])box(metal,side*12.12+t*.65,1,z,.35,.76,.76);
      }
    }
    // Thin silkscreen marks and a fore-aft arrow.
    for(const dir of [-1,1]){
      box(silk,0,.643,dir*15.54,17.4,.046,.13);
      box(silk,dir*9.02,.643,dir*14.77,.13,.046,1.68);
      box(silk,dir*1.08,.643,-17.29,.21,.046,2.88,-dir*.87);
    }
    box(silk,0,.643,-17,.27,.046,2.38);
    for(let i=0;i<5;i++){
      const x=1.35*i-1.1;
      box(trace,x,.631,4,.28,.044,2.8);
      box(0x545869,x,1,6.6,.81,.76,1.75);
      for(const t of [-1,1])box(metal,x,1,6.6+t*.83,.81,.78,.34);
    }
    // A status LED, boot tact switch and the USB receptacle.
    box(silk,-11.27,1.12,-10.67,1.7,.91,1.24);
    const lamp=new T.MeshStandardMaterial({color:0x86ffd7,emissive:0x37edab,emissiveIntensity:.46});
    lamp.userData.lamp=true;
    box(lamp,-11.27,1.66,-10.67,1.12,.27,.87);
    box(metal,11.44,1.2,10.43,2.33,1.14,1.94);
    g.cyl(base,[11.44*xk,1.99,10.43*zk],.72*Math.min(xk,zk),.54);
    const face=-w*.5, usbDepth=6.9*sx, usbWidth=8.42*zk;
    const usb=(m,off,y,u,v,t,r=0)=>g.box(m,[face+off,y,0],[u,v,t],r);
    usb(metal,usbDepth*.51,2.31,usbDepth*.98,3.38,usbWidth,Math.min(.48,usbWidth*.23));
    for(const s of [-1,1])g.box(0x515967,[face+usbDepth*.52,4.007,s*usbWidth*.23],[usbDepth*.28,.018,usbWidth*.12]);
    usb(base,usbDepth*.009,2.31,.016*usbDepth,2.52,usbWidth*.89);
    usb(0x636c7a,usbDepth*.003,2.31,.006*usbDepth,.51,usbWidth*.7);
    for(let j=0;j<7;j++)g.box(pad,[face+.001*usbDepth,2.59,(j-3)*.65*zk],[usbDepth*.002,.14,.23*zk]);
    // Underside header with keyed shell and eight abstract contacts.
    box(0xecdfc8,0,-1.5,5.3,13.3,1.8,4.74);
    box(0x3c3939,0,-2.396,5.3,11.88,.008,3.43);
    for(let j=0;j<8;j++)box(pad,(j-3.5)*1.39,-2.397,5.3,.46,.006,2.35);
    box(base,1,-1.28,-4.23,9.35,1.36,8.16);
    for(let j=0;j<6;j++){
      box(metal,(j-2.5)*1.32+1,-.93,-8.71,.48,.35,1.47);
      box(metal,(j-2.5)*1.32+1,-.93,.42,.48,.35,1.47);
    }
  },{}).fc;

  // bake() has converted millimetres to metres. Keep the parent at zero so
  // an exploded-view offset will not discard the original stack position.
  const bounds=new T.Box3().setFromObject(group,true);
  const yMid=(bounds.max.y+bounds.min.y)*.5;
  const yScale=h*.001/(bounds.max.y-bounds.min.y);
  group.children.forEach(child=>{
    const geo=child.geometry;
    geo.translate(0,-yMid,0);
    geo.scale(1,yScale,1);
    geo.translate(center.x*.001,center.y*.001,center.z*.001);
    geo.computeBoundingBox();geo.computeBoundingSphere();
    child.userData.slot='fc';
  });
  group.userData.mountValid=valid;
  group.name='fc';
  return group;
}
