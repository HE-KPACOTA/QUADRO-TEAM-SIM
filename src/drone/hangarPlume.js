import {
  DataTexture, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry,
  LinearFilter, MathUtils, Mesh, PlaneGeometry, RedFormat, RepeatWrapping, ShaderMaterial, Vector3,
} from 'three';

// Camera-facing billows in world space. Only two draws during a thermal
// event. No running emitter, shaders, lights or textures on a healthy craft.
const vertex = `
attribute vec4 puff;
attribute vec4 motion;
varying vec2 p;
varying vec4 life;
void main() {
  vec4 centre = modelViewMatrix * vec4(puff.xyz, 1.);
  p = uv * 2. - 1.;
  life = motion;
  vec2 extent = vec2(puff.w);
#ifdef FLAME
  extent *= vec2(.55, 1.55);
#endif
  centre.xy += position.xy * extent;
  gl_Position = projectionMatrix * centre;
}`;

const fragment = `
uniform sampler2D turbulence;
varying vec2 p;
varying vec4 life;
float sampleF(vec2 p) {
  return texture2D(turbulence, p * .015625).r;
}
void main() {
  float t = life.x;
  vec2 q = p;
  float edge = dot(q,q);
  if (edge > 1.) discard;
  float c = cos(life.w), s = sin(life.w);
  vec2 v = mat2(c, -s, s, c) * q;
  v.y -= t * 1.55;
  v += life.y;
  float n = .54 * sampleF(v * 2.4) + .30 * sampleF(v * 4.8)
          + .16 * sampleF(v * 10.);
#ifdef FLAME
  float field = .95 - edge + .88 * (n - .51) - .16 * q.y;
  float a = smoothstep(.08, .42, field) * min(1., (1. - edge) * 5.);
  float heat = clamp(field - t * .6, 0., 1.);
  vec3 colour = mix(vec3(1.7,.06,.008), vec3(6.,1.4,.03), heat);
  colour = mix(colour, vec3(7.,4.7,1.3), smoothstep(.48,.98,heat));
#else
  float a = smoothstep(.04, .74, 1. - edge + .72 * (n - .5));
  a *= smoothstep(0., .3, 1. - edge);
  vec3 colour = vec3(.91,.95,1.) * (.48 + .66 * n + .16 * q.y + .09 * t);
#endif
  gl_FragColor = vec4(colour, a * life.z);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function field(random) {
  const texels = new Uint8Array(64 * 64);
  for (let i=0; i<texels.length; i++) texels[i] = Math.floor(random() * 256);
  const texture = new DataTexture(texels, 64, 64, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function layer(count, flame, texture, radius, random) {
  const plane = new PlaneGeometry(1,1);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('uv', plane.attributes.uv);
  const data = key => {
    const attribute = new InstancedBufferAttribute(new Float32Array(count * 4),4);
    geometry.setAttribute(key, attribute.setUsage(DynamicDrawUsage));
    return attribute;
  };
  const puff = data('puff'), motion = data('motion');
  geometry.instanceCount = 0;
  const material = new ShaderMaterial({
    uniforms:{turbulence:{value:texture}}, defines:flame ? {FLAME:1} : {},
    vertexShader:vertex, fragmentShader:fragment,
    transparent:true, depthWrite:false,
  });
  const node = new Mesh(geometry,material);
  node.name = flame ? 'Battery flame' : 'Battery smoke';
  node.frustumCulled = false;
  node.renderOrder = flame ? 4 : 3;
  const particles = Array.from({length:count},()=>({age:Infinity, pos:new Vector3()}));
  const life = flame ? .39 : 2.9;
  const rise = (flame ? .26 : 1.52) * radius;
  let index = 0, budget = 1;
  function tick(origin, dt, on) {
    budget = on ? budget + dt * count / life : 0;
    while (budget >= 1) {
      budget--;
      const part = particles[index++ % count];
      part.life = life * (.74 + random() * .25);
      part.age = 0;
      part.pos.copy(origin);
      part.phase = random() * Math.PI * 2;
      part.seed = random() * 59;
      part.size = (.74 + random() * .46) * radius;
      part.speed = (.78 + random() * .38) * rise / life;
      part.dx = Math.cos(part.phase) * part.speed * .29;
      part.dz = Math.sin(part.phase) * part.speed * .29;
    }
    let used = 0;
    for (let i=0; i<count; i++) {
      const part = particles[(index + i)%count];
      if (!Number.isFinite(part.age) || (part.age += dt) >= part.life) continue;
      const t = part.age / part.life;
      const roll = part.phase + t * (flame ? 3 : 7);
      const width = part.size * (flame ? .22 - .16 * t : .12 + .94 * t);
      const opacity = flame ? .92 * (1 - t*t) : .54 * (1 - t) * (1 - t);
      part.pos.y += dt * part.speed * (flame ? .67 + t : 1.16 - .44*t);
      part.pos.x += dt * (part.dx + part.speed * (.18 * Math.sin(roll) + t * .32));
      part.pos.z += dt * (part.dz + part.speed * .18 * Math.cos(roll));
      puff.setXYZW(used, part.pos.x, part.pos.y, part.pos.z, width);
      motion.setXYZW(used, t, part.seed, opacity, roll * .36);
      used++;
    }
    if (used) puff.needsUpdate = motion.needsUpdate = true;
    geometry.instanceCount = used;
    node.visible = !!used;
    return used;
  }
  return {node,tick};
}

export function plume(width, seed = 947) {
  const group = new Group();
  group.name = 'Hangar thermal event';
  // The random sequence is presentation-only; never consume the flight seed.
  let n = seed >>> 0;
  const random = () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
  const size = MathUtils.clamp(Math.sqrt(width / .32), .5, 1.55);
  const texture = field(random);
  const smoke = layer(48,false,texture,size,random);
  const fire = layer(17,true,texture,size,random);
  group.add(smoke.node, fire.node);
  return {
    group,
    tick(origin, dt, phase) {
      const step = MathUtils.clamp(dt || 0,0,.1);
      const smokeCount = smoke.tick(origin,step,phase === 'smoke' || phase === 'fire');
      const flares = fire.tick(origin,step,phase === 'fire');
      return smokeCount + flares;
    },
    dispose() {
      group.removeFromParent();
      for (const mesh of group.children) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      texture.dispose();
    },
  };
}

