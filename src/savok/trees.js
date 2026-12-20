import * as THREE from 'three';

// Width here is the radius of a canopy, as a fraction of tree height.
// Fork is the height at which the first large lateral limbs emerge.
const species = {
  linden: { width: .333, fork: .20, bark: .016, tint: [1.01, 1, 1.03] },
  maple:  { width: .36, fork: .192, bark: .017, tint: [1.19, 1.02, .87] },
  birch:  { width: .245, fork: .22, bark: .011, tint: [1.12, 1.16, 1.08] },
  poplar: { width: .205, fork: .19, bark: .015, tint: [.87, .96, 1.14] },
  bush:   { width: .73, fork: .05, bark: .021, tint: [.83, .91, .87] },
  willow: { width: .315, fork: .173, bark: .018, tint: [1.01, 1.02, 1.12] },
};

const TAU = Math.PI * 2;
const vec = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = x => Math.min(1, Math.max(0, x));

// One local broadleaf sprig, cut out at the individual leaf edges. Fine
// stems bridge gaps between rosettes even when seen from under a tree.
function paintLeaves(c, rand) {
  function stroke(a, b, w) {
    c.strokeStyle = '#58432d';
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(...a); c.lineTo(...b); c.stroke();
  }
  const tufts = [];
  for (let i = 0; i < 21; i++) {
    const a = i * 2.4, r = 95 + rand() * 99;
    const tip = [256 + Math.sin(a) * r, 248 + Math.cos(a) * r];
    const stem = [256 + Math.sin(a + .29) * r * .59, 272 + Math.cos(a + .29) * r * .52];
    stroke([256,305], stem, 3.2);
    stroke(stem, tip, 2);
    for (let j = 0; j < 5; j++) {
      const t = j / 4;
      const x = (1 - t) * stem[0] + t * tip[0], y = (1 - t) * stem[1] + t * tip[1];
      const p = [x + 46 * (rand() - .5), y - 25 * rand()];
      stroke([x,y], p, 1.4);
      tufts.push({ x:p[0], y:p[1], light: .5 + rand() * .5 });
    }
  }
  tufts.sort((a,b) => a.light - b.light);
  for (const t of tufts) {
    for (let j = 0; j < 25; j++) {
      const a = rand() * TAU, r = 44 * Math.sqrt(rand());
      const x = t.x + r * Math.cos(a), y = t.y + r * Math.sin(a);
      if (x < 15 || x > 497 || y < 15 || y > 497) continue;
      const sun = clamp(.67 * t.light + .44 * rand() - .006 * (y - t.y) - .18);
      const len = 3.5 + rand() * 6;
      const hue = 79 + 19 * rand() + 16 * (1 - sun);
      c.fillStyle = 'hsl(' + hue + ', ' + (19 + 18 * sun) + '%, ' + (14 + 35 * sun) + '%)';
      c.beginPath();
      c.ellipse(x,y,len,len * (.33 + rand() * .36),a + rand() - .5,0,TAU);
      c.fill();
    }
  }
}

// Long, narrow leaves hanging from a fan of pliant shoots. Their bases
// converge at the middle of the upper edge, where the strip meets a limb.
function paintWillow(c, rand) {
  for (let k=0;k<12;k++) {
    const spread = (rand()-.5)*422, length = 256+rand()*224;
    const phase = rand()*TAU, shade = 18 + rand()*22;
    const x = t => 256 + spread*(1-Math.exp(-7*t))
      + 15*Math.sin(phase+t*8)*t;
    c.beginPath();
    c.moveTo(256,0);
    for (let j=1;j<=28;j++) c.lineTo(x(j/28),length*j/28);
    c.strokeStyle = '#584832';
    c.lineWidth = 2.4;
    c.stroke();
    for (let i=0;i<44;i++) {
      const t = (rand()+i)/44, y = t*length;
      const reach = (8+rand()*18)*(i%2 ? -1 : 1);
      const drop = 12+rand()*20;
      c.fillStyle='hsl('+(86+rand()*24)+' 25% '+(shade+rand()*10)+'%)';
      c.beginPath();
      c.moveTo(x(t),y);
      c.quadraticCurveTo(x(t)+reach*.9,y+drop*.06,x(t)+reach,y+drop);
      c.quadraticCurveTo(x(t)+reach*.62,y+drop*.76,x(t),y);
      c.fill();
    }
  }
}

function paintBark(c, rand, birch) {
  c.fillStyle = birch ? '#c1bdaf' : '#65584a';
  c.fillRect(0,0,512,512);
  for (let i = 0; i < 7800; i++) {
    const x = rand() * 512, y = rand() * 512;
    const w = 1 + rand() * (birch ? 25 : 5), h = 2 + rand() * (birch ? 3 : 55);
    c.globalAlpha = rand() * (birch ? .19 : .25);
    c.fillStyle = rand() < .5 ? '#1e1914' : '#f2eee7';
    c.fillRect(x,y,w,h);
    if (birch && i % 38 === 0) {
      c.globalAlpha = .77; c.fillStyle = '#302e28';
      c.fillRect(x,y,w * 1.45,h * 1.2);
    }
  }
}

function texture(rand, paint, repeat) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  paint(canvas.getContext('2d'), rand);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  if (repeat) map.wrapT = map.wrapS = THREE.RepeatWrapping;
  return map;
}

function surface() {
  const vertices = [], uv = [], colors = [], indices = [];
  return {
    add(point, u, v, value) {
      vertices.push(point.x,point.y,point.z);
      uv.push(u,v);
      colors.push(value,value,value);
      return vertices.length / 3 - 1;
    },
    quad(a,b,c,d) { indices.push(a,b,c,a,c,d); },
    finish() {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    },
  };
}

function woodPart(mesh, a, b, lower, upper, sides) {
  const axis = b.clone().sub(a);
  const len = axis.length();
  a = a.clone().addScaledVector(axis, -.22 * lower / len);
  b = b.clone().addScaledVector(axis, .21 * upper / len);
  const u = axis.clone().cross(vec(0,0,1)).normalize();
  const v = axis.clone().cross(u).normalize();
  for (let i = 0; i <= sides; i++) {
    const turn = TAU * i / sides;
    const n = u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(v, Math.sin(turn));
    const shade = .86 + .15 * Math.cos(turn * 3);
    const start = mesh.add(a.clone().addScaledVector(n, lower),i / sides,0,shade * .87);
    mesh.add(b.clone().addScaledVector(n, upper),i / sides,len / (TAU * lower),shade);
    if (i) mesh.quad(start-2,start,start+1,start-1);
  }
}

// Slightly folded pairs of planes give local parallax to the cutout foliage.
// Vertex brightness simulates canopy occlusion and light filtering from above.
function crownPart(mesh, p, left, up, size, lum, near, shrub) {
  const normal = left.clone().cross(up);
  const steps = near ? 2 : 1;
  for (let i = 0; i <= steps; i++) {
    const x = i / steps;
    const centre = p.clone().addScaledVector(left,(x - .5) * size)
      .addScaledVector(normal,x === .5 ? size * .17 : 0);
    for (let j = 0; j <= 1; j++) {
      const pt = centre.clone().addScaledVector(up,(j - .5) * size);
      pt.y = Math.min(1.015, Math.max(.035, pt.y));
      const height = clamp((pt.y - (shrub ? 0 : .29)) / (shrub ? 1 : .68));
      const l = (.35 + .76 * height ** 1.48) * (.86 + j * .28) * lum;
      const id = mesh.add(pt,x,j,l);
      if (j === 1 && i > 0) mesh.quad(id-3,id-1,id,id-2);
    }
  }
}

function drape(mesh, {root,angle,reach,drop,width,luma},near) {
  const steps = near ? 6 : 2;
  for (let i=0;i<=steps;i++) {
    const t=i/steps, turn=angle+.41*t;
    const along=reach*(1-Math.exp(-5*t));
    const y=root.y-drop*t*(.69+.31*t);
    for (const sign of [-1,1]) {
      const side=sign*width*(.32+.18*t);
      const point=vec(root.x+Math.cos(angle)*along+Math.sin(turn)*side,y,
        root.z+Math.sin(angle)*along-Math.cos(turn)*side);
      const id=mesh.add(point,sign>0 ? 1 : 0,1-t,luma*(.88+.12*t));
      if (i && sign>0) mesh.quad(id-3,id-1,id,id-2);
    }
  }
}

function model(kind, rand) {
  const { width, fork, bark } = species[kind];
  const shrub = kind === 'bush', willow = kind === 'willow';
  // A shared skeleton keeps the silhouette intact when changing detail.
  const twigs = [], clusters = [], hanging = [];
  const leanX = (rand() - .5) * .084, leanZ = (rand() - .5) * .102;
  const centre = y => vec(y * leanX, y, y * leanZ);
  const stem = [vec(0,-.013,0), centre(.052), centre(fork), centre(.58), centre(.878)];
  stem[2].x += .007;
  stem[3].x += .023;
  stem[3].z -= .012;
  if (willow) {
    stem[2].x -= .012;
    stem[3].x += .046;
    stem[3].z += .039;
    stem[4].z += .032;
  }
  const radii = [bark * 1.46, bark, bark * .91, bark * .6, .001];
  const count = shrub ? 10 : willow ? 26 : 18;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + rand() * .49;
    const t = i / count;
    const y = fork + t * (.69 - fork);
    const from = y < .58 ? stem[2].clone().lerp(stem[3], (y - fork) / (.58 - fork))
      : stem[3].clone().lerp(stem[4], (y - .58) / .298);
    const out = vec(Math.sin(a),0,Math.cos(a));
    const radial = width * (.53 + rand() * .30) * (1 - .34 * t ** 3);
    const h = Math.min(.88, y + (willow ? .23 : .14) + rand() * .104);
    const elbow = from.clone().addScaledVector(out,radial * .53);
    elbow.y += (h - y) * (.35 + rand() * .29);
    const tip = centre(h).addScaledVector(out,radial);
    const other = centre(h - rand() * .077)
      .addScaledVector(vec(Math.sin(a + .39), 0, Math.cos(a + .39)), radial * (.48 + rand() * .37));
    const r = bark * (.48 - t * .24);
    twigs.push({ from,elbow,tip,other,r });
    const size = shrub ? .72 : willow ? .237 : Math.min(.333, .116 + width * .73);
    if (willow) {
      for (let k=0;k<4;k++) {
        const root = k<3 ? tip : other;
        const angle = Math.atan2(root.z,root.x)+(rand()-.5)*2.5;
        hanging.push({root,angle,reach:.032+rand()*.082,
          drop:Math.min(root.y-.155-rand()*.092,.145+rand()*.275),
          width:.066+rand()*.067,luma:.55+.56*rand()});
      }
    }
    for (const point of [tip,other]) {
      const angle = rand() * TAU;
      const rot = new THREE.Euler((rand() - .5) * .98,angle,(rand() - .5) * 1.1,'YXZ');
      clusters.push({
        point, size:size * (.72 + rand() * .41), light:.66 + rand() * .62,
        axes: [vec(1,0,0),vec(0,1,0),vec(0,0,1)].map(v=>v.applyEuler(rot)),
      });
    }
  }

  return [false,true].map(near => {
    const wood = surface(), leaves = surface();
    for (let i = 0; i < stem.length - 1; i++) {
      woodPart(wood, stem[i],stem[i+1],radii[i],radii[i+1],near ? 9 : 4);
    }
    twigs.forEach(({from,elbow,tip,other,r}, i) => {
      if (near) {
        woodPart(wood,from,elbow,r,r * .63,5);
        woodPart(wood,elbow,tip,r * .66,.001,4);
        woodPart(wood,elbow,other,r * .48,.0007,3);
      } else if (i % 3 === 0) woodPart(wood,from,tip,r,.001,3);
    });
    clusters.forEach(({point,size,light,axes}, i) => {
      const [x,y,z] = axes;
      const card = (u,v) => crownPart(leaves,point,u,v,size,light,near,shrub);
      card(x,y);
      if (near || i % 2 === 0) card(z,y);
      if (near || i % 2 !== 0) card(x,z);
    });
    const crown = leaves.finish().toNonIndexed();
    crown.computeVertexNormals();
    if (!willow) return [wood.finish(),crown];
    const stems = surface();
    hanging.forEach((strand,i)=>{
      if (near || i%3===0) drape(stems,strand,near);
    });
    return [wood.finish(),crown,stems.finish()];
  });
}

function foliage(rand,paint,threshold) {
  const map = texture(rand,paint,false);
  const alphaMap = texture(rand,c => {
    c.drawImage(map.image,0,0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#fff';
    c.fillRect(0,0,512,512);
    c.globalCompositeOperation = 'destination-over';
    c.fillStyle = '#000';
    c.fillRect(0,0,512,512);
  },false);
  alphaMap.colorSpace = THREE.NoColorSpace;
  alphaMap.anisotropy = 2;
  map.anisotropy = 2;
  const leaf = map.image.getContext('2d');
  leaf.globalCompositeOperation = 'destination-over';
  leaf.fillStyle = '#487035';
  leaf.fillRect(0,0,512,512);
  const leaves = new THREE.MeshBasicMaterial({
    map, alphaMap, alphaTest:threshold, side:THREE.DoubleSide, vertexColors:true,
  });

  // Fade grazing planes before their tips look like sharp needles. Use a
  // broad outward normal for sunlight so folded panels read as one crown.
  leaves.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float foliageFacing;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      vec3 n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal);
      foliageFacing = abs(dot(n,normalize(mvPosition.xyz)));
      vec3 side = mat3(instanceMatrix) * (position - vec3(0., .62, 0.));
      float sunlight = dot(normalize(side), normalize(vec3(-160.,250.,100.)));
      vColor *= mix(vec3(.66,.73,.85), vec3(1.22,1.18,1.14),smoothstep(-.40,.97,sunlight));
    `);
    shader.fragmentShader = 'varying float foliageFacing;\n' + shader.fragmentShader.replace(
      '#include <alphatest_fragment>', `diffuseColor.a *= smoothstep(.015,.23,foliageFacing);
      #include <alphatest_fragment>`);
  };
  return leaves;
}

export function addTrees(ctx, trees) {
  const { rand,group } = ctx;
  const wood = [false,true].map(birch => new THREE.MeshLambertMaterial({
    map:texture(rand,(c,r)=>paintBark(c,r,birch),true), vertexColors:true,
  }));
  // Keep the masking channel separate, so filtered edge texels preserve
  // foliage colour rather than darkening the outlines at distance.
  const leaves = foliage(rand,paintLeaves,.292);
  const shoots = trees.some(t=>t.kind==='willow') ? foliage(rand,paintWillow,.19) : null;

  // One paired instance stream per species and level of detail. The same
  // matrices feed both wood and leaf batches. Only visible trees are sent.
  const batches = [], instances = [];
  for (const [kind,s] of Object.entries(species)) {
    const sampled = trees.filter(t => (species[t.kind] ? t.kind : 'linden') === kind);
    if (!sampled.length) continue;
    const levels = model(kind,rand).map(([trunk,crown,drapes]) => {
      const a = new THREE.InstancedMesh(trunk,wood[kind === 'birch' ? 1 : 0],sampled.length);
      const b = new THREE.InstancedMesh(crown,leaves,sampled.length);
      a.name = 'Savok / ' + kind + ' / bark';
      b.name = 'Savok / ' + kind + ' / foliage';
      a.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      b.instanceMatrix = a.instanceMatrix;
      a.frustumCulled = b.frustumCulled = false;
      a.receiveShadow = true;
      b.setColorAt(0,new THREE.Color());
      b.instanceColor.setUsage(THREE.DynamicDrawUsage);
      group.add(a,b);
      const parts = [a,b];
      if (drapes) {
        const c = new THREE.InstancedMesh(drapes,shoots,sampled.length);
        c.name = 'Savok / willow / hanging shoots';
        c.instanceMatrix = a.instanceMatrix;
        c.instanceColor = b.instanceColor;
        c.frustumCulled = false;
        group.add(c);
        parts.push(c);
      }
      const batch = {a,b,parts,count:0};
      batches.push(batch);
      return batch;
    });
    for (const t of sampled) {
      const scale = (rand() * .35 + .84) * t.h;
      const matrix = new THREE.Matrix4().makeRotationY(rand() * TAU)
        .scale(vec(scale,t.h,scale * (.78 + .38 * rand()))).setPosition(t.x,0,t.z);
      const brightness = .74 + .51 * rand();
      const tint = new THREE.Color(...s.tint.map(x=> x * brightness * (.82 + .36 * rand())));
      const sphere = new THREE.Sphere(vec(t.x,t.h * .5,t.z), t.h * (kind === 'bush' ? 1.2 : .73));
      instances.push({ matrix,tint,sphere,levels,cut:kind === 'bush' ? 36 : 78 });
    }
  }
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  function upload(attribute,count) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0,count*attribute.itemSize);
    attribute.needsUpdate = true;
  }
  function update(camera) {
    if (camera) {
      camera.updateWorldMatrix(true,false);
      eye.setFromMatrixPosition(camera.matrixWorld);
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    for (const b of batches) b.count = 0;
    for (const it of instances) {
      if (camera && (!frustum.intersectsSphere(it.sphere) ||
        it.sphere.center.distanceToSquared(eye) > 720*720)) continue;
      const near = camera && it.sphere.center.distanceToSquared(eye) < it.cut * it.cut;
      const batch = it.levels[near ? 1 : 0];
      batch.a.setMatrixAt(batch.count, it.matrix);
      batch.b.setColorAt(batch.count++, it.tint);
    }
    for (const { a,b,parts,count } of batches) {
      for (const part of parts) {
        part.visible = count>0;
        part.count = count;
      }
      if (!count) continue;
      upload(a.instanceMatrix,count);
      upload(b.instanceColor,count);
    }
  }
  update();
  ctx.track(update);
}
