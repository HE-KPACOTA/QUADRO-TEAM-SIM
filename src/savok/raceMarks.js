import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group,
  Matrix4, Mesh, MeshBasicMaterial, Vector3,
} from 'three';
import { issue, worldSteps } from '../../map-editor/src/race/course.js';
import { courses } from './courses.js';

const ink = new Color(0x0d1521);
const white = new Color(0xfafcff);
const mint = new Color(0x05f1bd).multiplyScalar(1.7);
const gold = new Color(0xffad0d).multiplyScalar(1.7);

// A single unlit mesh per marking. These are decals and guidance cues,
// never physical panels. Depth testing hides them behind the city geometry.
function marking(name, draw) {
  const pos = [], colors = [];
  function stripe(x0, y0, x1, y1, width, tint, z = 0) {
    for (const [x, y] of [[x0,y0], [x1,y1], [x1,y1+width], [x0,y0], [x1,y1+width], [x0,y0+width]]) {
      pos.push(x,y,z);
      colors.push(tint.r,tint.g,tint.b);
    }
  }
  draw(stripe);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors:true, side:DoubleSide }));
  mesh.name = name;
  return mesh;
}

function startMarks(group, step, { x, z, ground }, venue) {
  const [gx, gy, gz] = step.center;
  const yaw = Math.atan2(x - gx, z - gz);
  const w = step.w;
  const length = Math.hypot(gx - x, gz - z);
  const stripe = marking(venue+' / линия старта', line => {
    const cell = w / 12;
    for (let i=0; i<12; i++) for (let j=0; j<2; j++) {
      const px = (i - 6)*cell, py = (j - 1)*cell;
      line(px,py,px+cell,py,cell,(i+j)%2 ? white : ink);
    }
    const a = Math.min(.38*w, .15*length);
    for (let i=1; i<=3; i++) {
      const y = -length*i/4;
      for (const sign of [-1,1]) {
        line(0,y,sign*a,y-.4*a,.22*a,i===1 ? mint : white);
      }
    }
  });
  // The pitches already have a slope-dependent depth offset. Match it so
  // the timing line stays visible from a low FPV camera on the takeoff pad.
  stripe.material.polygonOffset = true;
  stripe.material.polygonOffsetFactor = -1;
  stripe.material.polygonOffsetUnits = -5;
  stripe.position.set(gx,ground+.012,gz);
  stripe.rotation.set(-Math.PI/2, yaw, 0, 'YXZ');
  group.add(stripe);

  // The launch square is paint only. Break the corners towards gate 1, so
  // a pilot approaching from above can see where to line up for a retry.
  const pad = marking(venue+' / стартовая зона', line => {
    const r = Math.min(1.45, Math.max(.56, w*.5));
    const t = r*.095;
    for (const side of [-1,1]) {
      const px = side*r;
      for (const end of [-1,1]) {
        const py = end*r;
        const tint = end>0 ? mint : white;
        line(px,py,px*.4,py,-end*t,tint);
        line(px,py,px-side*t,py,-end*r*.48,tint);
      }
      line(0,.60*r,side*.4*r,.32*r,t,mint);
    }
  });
  pad.position.set(x,ground+.012,z);
  pad.rotation.copy(stripe.rotation);
  pad.material.polygonOffset = true;
  pad.material.polygonOffsetFactor = -1;
  pad.material.polygonOffsetUnits = -5;
  group.add(pad);

  const beacon = marking(venue+' / стартовый флаг', line => {
    const c = 1/8;
    for (let i=0; i<8; i++) for (let j=0; j<3; j++) {
      const px = (i - 4)*c, py = .225+j*c;
      line(px,py,px+c,py,c,(i+j)%2 ? white : ink);
    }
    for (const sign of [-1,1]) line(0,0,.5*sign,.14,.085,mint);
  });
  beacon.position.set(gx,gy+step.h/2+Math.max(.7,w*.48),gz);
  beacon.rotation.y = yaw;
  beacon.scale.setScalar(Math.max(1.6,w*.86));
  group.add(beacon);
  return beacon;
}

// Brackets are on the fabric, leaving the gate aperture unobstructed.
// Orient in the timing plane, including dive gates and individual ladder slots.
function brackets(venue) {
  return marking(venue+' / цель', line => {
    for (const face of [-1,1]) for (const side of [-1,1]) {
      const z = face*.032;
      line(.51*side,-.5,.58*side,-.5,1.07,ink,z);
      line(.51*side,.5,.24*side,.5,.07,ink,z);
      for (const [bottom,h] of [[-.49,.21],[-.08,.16],[.27,.28]]) {
        line(.52*side,bottom,.57*side,bottom,h,white,z*1.05);
      }
      line(.52*side,.51,.25*side,.51,.04,white,z*1.03);
    }
  });
}

function trackMarks(course, terrain, radius) {
  const steps = worldSteps(course.doc, terrain);
  const problem = issue(course.doc, steps, radius);
  if (problem) throw new Error(course.name+' — '+problem);
  const group = new Group();
  const venue = course.venue==='luzhniki' ? 'Лужники' : 'Савок';
  group.name = venue+' / '+course.name;
  const flag = startMarks(group,steps[0],course.spawn,venue);
  const focus = brackets(venue);
  focus.visible = false;
  group.add(focus);
  let current = null;
  function highlight(index) {
    if (index === current) return;
    current = index;
    flag.visible = index == null;
    const step = steps[index];
    focus.visible = !!step;
    if (!step) return;
    const right = new Vector3(...step.right);
    if (step.reverse) right.negate();
    const back = new Vector3(...step.normal).negate();
    const up = new Vector3().crossVectors(back,right);
    const h = Number.isFinite(step.h) ? step.h : 2*(step.center[1]-step.bottom);
    focus.position.fromArray(step.center);
    focus.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right,up,back));
    focus.scale.set(step.w,h,step.w);
    focus.material.color.copy(step.role === 'finish' ? gold : mint);
  }
  return { ...course, steps, group, highlight };
}

export function prepareTracks(terrain, mm, radius, sites = courses) {
  return sites.filter(course => course.mm === mm).map(course => trackMarks(course, terrain, radius));
}
