// Display meshes, in local millimetres. Y up, forward along -Z.
// Bake the static details into batches. Rotors remain individually animated.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const v = a => new T.Vector3(...a);
const tau = Math.PI * 2;

function bladeGeometry(r, hand) {
  // Swept blade with a rounded tip, changing pitch and a convex face.
  const xyz = [], faces = [];
  for (let i=0; i<=16; i++) {
    const t = i/16, chord = .039 + .054*Math.sin(t*2.7) + .019*t;
    const half = chord * Math.sqrt(1 - Math.pow(t,9)*.997);
    for (let j=0; j<=4; j++) {
      const u = j/2 - 1;
      xyz.push(r*hand*(half*u + .13*t*t - .02*t),
        r*(half*(.56-.39*t)*u + .017*(1-u*u) + .016*t*t),
        r*(.055+.945*t));
      if (i && j) {
        const k=i*5+j;
        faces.push(k-6,k-1,k,k-6,k,k-5);
      }
    }
  }
  if (hand < 0) faces.reverse();
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setIndex(faces);
  // The tip curves sideways. Keep even its outer edge inside the blur disc.
  let outer=0;
  for (let i=0;i<xyz.length;i+=3) outer=Math.max(outer,Math.hypot(xyz[i],xyz[i+2]));
  geo.scale(r/outer,1,r/outer);
  geo.computeVertexNormals();
  return geo;
}

function bake(meshes, group) {
  const batches=new Map();
  for (const mesh of meshes) {
    mesh.updateMatrix();
    const m=mesh.material;
    const geom=mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    if (!geom.attributes.normal) geom.computeVertexNormals();
    geom.applyMatrix4(mesh.matrix);
    for (const key of Object.keys(geom.attributes)) {
      if (!['position','normal'].includes(key)) geom.deleteAttribute(key);
    }
    const key=(!m.transparent && !m.userData.lamp && !m.map && !m.emissive?.getHex())
      ? [m.type,m.metalness,m.roughness,m.side,m.flatShading].join('/') : m;
    if (!batches.has(key)) {
      const material=m.clone();
      material.color.setHex(0xffffff);
      material.vertexColors=true;
      batches.set(key,{material,pieces:[]});
    }
    const attr=new T.BufferAttribute(new Float32Array(geom.attributes.position.count*3),3);
    for(let i=0;i<attr.count;i++) attr.setXYZ(i,m.color.r,m.color.g,m.color.b);
    geom.setAttribute('color',attr);
    batches.get(key).pieces.push(geom);
  }
  const lamps=[];
  for(const {material,pieces} of batches.values()) {
    const geometry=mergeGeometries(pieces,false);
    geometry.computeBoundingSphere();
    const mesh=new T.Mesh(geometry,material);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.name=material.userData.lamp?'Lights':'Airframe-'+group.children.length;
    if (material.userData.lamp) lamps.push(material);
    group.add(mesh);
  }
  return lamps;
}

export function buildModel(build, spec) {
  const keys=['frame','motor','prop','fc','esc','cam','vtx','rx','bat'];
  const groups=Object.fromEntries(keys.map(id=>[id,new T.Group()]));
  let current='frame';
  function slot(id) { current=id; }
  const parts=[], palette=new Map(), lights=new Map();
  const blades=[];
  // Class size is the motor-to-motor diagonal, excluding propellers.
  // Preserve the frame's aspect ratio so the arms and motors stay aligned.
  function spacing(x,z) {
    const k=spec?.mm ? spec.mm/(2*Math.hypot(x,z)) : 1;
    return [x*k,z*k];
  }
  function mat(hex, roughness=.55, metalness=.1) {
    if (hex?.isMaterial) return hex;
    const key=[hex,roughness,metalness].join('/');
    if (!palette.has(key)) palette.set(key,new T.MeshStandardMaterial({color:hex,roughness,metalness}));
    return palette.get(key);
  }
  function mesh(material,geometry,at=[0,0,0]) {
    const piece=new T.Mesh(geometry,mat(material));
    piece.position.set(...at);
    piece.userData.slot=current;
    parts.push(piece);
    return piece;
  }
  function box(material,at,dims,radius=0) {
    return mesh(material,radius>0 ? new RoundedBoxGeometry(...dims,1,radius) : new T.BoxGeometry(...dims),at);
  }
  function cyl(material,at,rTop,height,rBottom=rTop,sides=16) {
    return mesh(material,new T.CylinderGeometry(rTop,rBottom,height,sides),at);
  }
  function bar(material,a,b,width,height,radius=0) {
    const dir=v(b).sub(v(a));
    const obj=box(material,v(a).lerp(v(b),.5).toArray(),[width,height,dir.length()],radius);
    obj.lookAt(v(b));
    return obj;
  }
  function tube(material,points,radius,sides=6) {
    if(points.length===2) {
      const [a,b]=points.map(v);
      const m=cyl(material,a.clone().lerp(b,.5).toArray(),radius,a.distanceTo(b),radius,sides);
      m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize());
      return m;
    }
    const path=new T.CatmullRomCurve3(points.map(v));
    return mesh(material,new T.TubeGeometry(path,5*(points.length-1),radius,sides,false));
  }
  function led(at,dims,color=0xffffff) {
    if(!lights.has(color)) {
      const lamp=new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.3});
      lamp.userData={lamp:true,color};
      lights.set(color,lamp);
    }
    return box(lights.get(color),at,dims);
  }
  const black=mat(0x12151c,.47,.3), alloy=mat(0x959daa,.29,.69);
  function camera(at,size,caseMat,tiltDegrees=20) {
    const start=v(at), dir=new T.Vector3(0,0,-1).applyAxisAngle(new T.Vector3(1,0,0),tiltDegrees*Math.PI/180);
    const block=box(caseMat,at,[size,size*.93,size*.68],size*.12);
    block.rotation.x=tiltDegrees*Math.PI/180;
    for (const [d,r,h,tint] of [[.33,.435,.18,black],[.438,.39,.066,alloy],[.52,.378,.15,black],
      [.60,.302,.044,mat(0x4a5062,.21,.6)],[.628,.259,.042,0x080c14],[.653,.212,.028,mat(0x28345c,.12,.33)]]) {
      const p=start.clone().addScaledVector(dir,size*d);
      const ring=cyl(tint,p.toArray(),size*r,size*h,size*r,24);
      ring.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir);
    }
    const glint=start.clone().addScaledVector(dir,.67*size).add(new T.Vector3(-size*.08,size*.08,0));
    mesh(0xb7eaff,new T.SphereGeometry(.041*size,8,5),glint.toArray());
  }
  function motor([x,y,z],diameter,h,paint) {
    const r=diameter*.5, copper=mat(0xbd5020,.38,.48);
    cyl(black,[x,y-h*.39,z],r*.95,h*.22,r*.76);
    cyl(copper,[x,y-h*.18,z],r*.89,h*.20);
    cyl(paint,[x,y+h*.109,z],r,h*.43,r*.99,24);
    cyl(black,[x,y+h*.332,z],r*.97,h*.06,r*.99,24);
    cyl(paint,[x,y+h*.42,z],r*.30,h*.23,r*.36);
    for(let j=0;j<8;j++){
      const a=j*tau/8, radial=f=>[x+Math.sin(a)*r*f,y+h*.402,z+Math.cos(a)*r*f];
      bar(paint,radial(.23),radial(.96),r*.12,h*.116);
      const p=radial(.66);
      cyl(copper,[p[0],y+h*.342,p[2]],r*.19,h*.057,r*.17,8);
    }
    cyl(alloy,[x,y+h*.59,z],r*.145,h*.19);
    cyl(black,[x,y-h*.54,z],r*.23,h*.09,r*.195,8);
  }
  function rotor(at,r,color,count=3,opacity=.90) {
    if (spec?.propIn) r=spec.propIn*25.4/2;
    const i=blades.length, hand=[1,-1,-1,1][i];
    const rotor=new T.Group();
    rotor.name='Rotor-'+(i+1);
    rotor.position.set(...at);
    rotor.rotation.y=[.23,.84,.42,1.53][i];
    const tint=new T.MeshStandardMaterial({color,roughness:.31,metalness:.09,transparent:opacity<1,
      opacity,side:T.DoubleSide});
    const geo=bladeGeometry(r,hand);
    for(let j=0;j<count;j++){
      const foil=new T.Mesh(geo,tint);
      foil.rotation.y=j*tau/count;
      foil.castShadow=true;
      rotor.add(foil);
    }
    groups.prop.add(rotor);
    blades.push(rotor);
    const [x,y,z]=at;
    cyl(color,[x,y,z],r*.096,r*.068,r*.11);
    cyl(alloy,[x,y+r*.057,z],r*.057,r*.052,r*.062,6);
    cyl(black,[x,y+r*.087,z],r*.028,r*.013,r*.03,8);
  }
  build({mat,mesh,box,cyl,bar,tube,led,camera,motor,rotor,spacing,slot});
  for (const [id,group] of Object.entries(groups)) {
    bake(parts.filter(p=>p.userData.slot===id),group);
    group.name=id;
    group.traverse(o=>{o.userData.slot=id;});
    // Bake millimetres into geometry. Root position, scale and orientation
    // are neutral so the exploded view can move parts in world metres.
    const all=new Set();
    group.traverse(o=>{
      o.position.multiplyScalar(.001);
      if (o.geometry && !all.has(o.geometry)) {
        all.add(o.geometry);
        o.geometry.scale(.001,.001,.001);
        o.geometry.computeBoundingSphere();
      }
    });
    group.updateMatrixWorld(true);
  }
  return groups;
}
