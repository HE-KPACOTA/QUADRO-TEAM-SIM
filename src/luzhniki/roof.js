import * as THREE from 'three';

// u is a turn around the oval. t runs from the cornice up to the open oculus.
// Keep the structural steel, the cladding and the collision strips on one profile.
const bays = 72;
const tau = Math.PI * 2;
const height = t => 29.5 + 19.5 * t * (2 - t);

function point(u, t, dy = 0) {
  return [(151 - 71 * t) * Math.cos(tau * u), height(t) + dy,
    (127 - 72 * t) * Math.sin(tau * u)];
}

// The media surface is procedural. Filtering the pulse trains by their
// screen footprint preserves the integrated light when viewed from above.
function cladding(ctx) {
  const phase = { value: 0 };
  ctx.track((camera, time) => { if (Number.isFinite(time)) phase.value = time * 0.19; });
  const shader = new THREE.ShaderMaterial({
    uniforms: { phase, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) },
    side: THREE.DoubleSide,
    fog: true,
    vertexShader: `
      varying vec2 uvRoof;
      #include <fog_pars_vertex>
      void main() {
        uvRoof = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec2 uvRoof;
      uniform float phase;
      #include <fog_pars_fragment>

      float rib(float x, float width) {
        float s = max(.0001,fwidth(x));
        float a = abs(fract(x+.5)-.5);
        float lo = max(a-.5*s,-width*.5);
        float hi = min(a+.5*s, width*.5);
        return mix(max(hi-lo,0.)/s, width, smoothstep(.35,.8,s));
      }

      void main() {
        float t = uvRoof.y;
        float turn = uvRoof.x;
        float a = turn * 6.2831853;
        float bay = turn * 72.;
        float seam = rib(bay, .044);
        float crossbar = rib(t*14., .044);
        float seamlet = rib(bay*5., .048);
        float cells = rib(t*56., .071);
        float lattice = rib(bay*20., .043);
        float bracket = rib(bay, .26)*smoothstep(.01,.022,t)* (1.-smoothstep(.044,.051,t));
        float aperture = smoothstep(.815,.855,t);
        float outer = 1.-smoothstep(.115,.127,t);
        float glaze = .37 + .37*cos(a*2.-1.) + .16*sin(a*7.+t*.6);
        float spill = exp(-abs(t-.818)*14.);
        float flood = .65 + .35*cos(bay*6.2831853);
        vec3 col;
        if (gl_FrontFacing) {
          // Cobalt polycarbonate, aluminium cap bars and an amber translucent inner rim.
          col = mix(vec3(.01,.026,.076),vec3(.064,.12,.233),glaze);
          col *= (1.-.48*outer)*(1.-.68*bracket);
          col *= .54+.46*smoothstep(0.,.05,abs(t-.119));
          col += outer * pow(1.-t,26.) * vec3(.08,.055,.034);
          col += spill * vec3(.124,.052,.014);
          col = mix(col, vec3(.65,.242,.051)*(.68+.28*flood+1.6*spill),aperture);
          col *= (1.-.55*seamlet)*(1.-.29*cells)*(1.-.25*lattice);
          col *= (1.-.75*seam)*(1.-.55*crossbar);

          // Rolls of light travel tangentially in opposite directions.
          // Quantise per physical strip and LED along the curved surface.
          float x = (floor(turn*720.)+.5) * .008726646;
          float y = (floor(t*180.)+.5)/180.;
          float v = y + .14*sin(6.*x+phase) - .055*sin(11.*x-phase*1.3);
          float red = smoothstep(-.4,.36,sin(7.*x-4.*v+phase*.6));
          float cyan = smoothstep(.38,.96,cos(5.*x+5.*v-phase*.47));
          vec3 signColor = mix(vec3(.11,.33,1.3),vec3(2.4,.035,.16),red);
          signColor = mix(signColor, vec3(.035,1.,1.4),cyan*.76);
          signColor = mix(signColor,vec3(2.08,1.66,2.4),
            smoothstep(.66,.93,cos(v*11.+phase*.6))*.86);
          float wave = .18+.72*smoothstep(-.79,.11,cos(4.*x-phase-.85)+.32*sin(v*9.));
          float band = smoothstep(.124,.141,t)*(1.-smoothstep(.734,.774,t));
          float dotRow = .38+.62*rib(t*180.,.62);
          float strip = 1.05*rib(bay*10.+.5,.125)+.085*rib(bay*10.+.5,.52)+.021;
          col += signColor * wave * band * strip * dotRow * (1.-.68*crossbar);
        } else {
          // Individual glazed coffers between the longitudinal trusses.
          col = mix(vec3(.046,.044,.061), vec3(.24,.205,.168), t);
          col += vec3(.47,.245,.096)*spill*flood;
          col += vec3(.28,.158,.085)*aperture;
          col *= (1.-seam*.85)*(1.-seamlet*.79)*(1.-crossbar*.8)*(1.-cells*.67)*(1.-lattice*.6);
          col *= .8 - .22*cos(6.2831853*bay);
        }
        gl_FragColor = vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const vertices = [], uv = [], indices = [];
  const sectors = bays * 4, subdivisions = 28;
  for (let i = 0; i <= sectors; i++) {
    for (let j = 0; j <= subdivisions; j++) {
      const u = i / sectors, t = j / subdivisions;
      vertices.push(...point(u, t));
      uv.push(u, t);
      if (i < sectors && j < subdivisions) {
        const a = i * (subdivisions + 1) + j, b = a + subdivisions + 1;
        indices.push(a, a+1, b, b, a+1, b+1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const canopy = new THREE.Mesh(geo, shader);
  canopy.name = 'Лужники / поликарбонат и светодиодные линии';
  ctx.group.add(canopy);
}

// Separate, directionally shaded tubes. One draw call for every chord,
// purlin and Warren brace, including their highlights.
function steelwork(ctx) {
  const cylinder = new THREE.CylinderGeometry(1,1,1,6,1,true);
  const cols = [];
  for (let i = 0; i < cylinder.attributes.normal.count; i++) {
    const s = [1,.75,.32,.5,.92,1.35][i%7%6];
    cols.push(s,s,s);
  }
  cylinder.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const transforms = [], tints = [];
  const from = new THREE.Vector3(), delta = new THREE.Vector3(), axis = new THREE.Vector3(0,1,0);
  const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), scale = new THREE.Vector3();
  function pipe(a,b,r,color) {
    from.fromArray(a);
    delta.fromArray(b).sub(from);
    scale.set(r,delta.length()+.01,r);
    from.addScaledVector(delta,.5);
    q.setFromUnitVectors(axis,delta.normalize());
    mat.compose(from,q,scale).toArray(transforms,transforms.length);
    tints.push(color);
  }
  function finish() {
    const mesh = new THREE.InstancedMesh(cylinder,
      new THREE.MeshBasicMaterial({ vertexColors:true }), tints.length);
    mesh.instanceMatrix.array.set(transforms);
    const color = new THREE.Color();
    for (let i=0; i<tints.length; i++) mesh.setColorAt(i,color.set(tints[i]));
    mesh.name = 'Лужники / стальной каркас купола';
    ctx.group.add(mesh);
  }
  return { pipe, finish };
}

function frame(ctx,pipe) {
  for (let i=0;i<bays;i++) {
    const u = i/bays;
    // Raised outside ribs start at a triangular stiffener over the cornice.
    pipe(point(u,.013,.23),point(u,.134,.33),.24,0x354361);
    pipe(point(u,.019,.19),point(u,.115,.83),.162,0x3b4352);
    pipe(point(u,.017,.19),point(u,.134,-2.4),.15,0x514c4c);
    pipe(point(u,.134,.33),point(u,.134,-2.4),.15,0x71604c);
    for (let j=0;j<14;j++) {
      const t = j/14, next = (j+1)/14;
      const tint = j<8 ? 0x645d5e : j<11 ? 0xa48975 : 0xe9b885;
      pipe(point(u,t,.05),point(u,next,.05),.106,j<12 ? 0x536076 : 0xad8a68);
      pipe(point(u,t,-.35),point(u,next,-.35),.14,tint);
      const depth = f => .5 + 1.86 * Math.min(1,f*7,(1-f)*6);
      if (j>0) {
        pipe(point(u,t,-depth(t)),point(u,next,-depth(next)),.127,tint);
        pipe(point(u,t,-depth(t)),point(u,(t+next)/2,-.35),.082,tint);
        pipe(point(u,(t+next)/2,-.35),point(u,next,-depth(next)),.082,tint);
      }
    }
  }
  for (let i=0;i<2*bays;i++) {
    const u = i/(2*bays), v = (i+1)/(2*bays);
    pipe(point(u,.116,.43),point(v,.116,.43),.34,0x192139);
    pipe(point(u,.116,.75),point(v,.116,.75),.057,0x788497);
    for (let j=1;j<=14;j++) {
      pipe(point(u,j/14,-.27),point(v,j/14,-.27),.091,
        j<8 ? 0x756964 : j<11 ? 0x9d8c84 : 0xffc894);
    }
    // Deep triangular ring below the 12 m overhang. X braces on the
    // inward face, diagonals on the outer face, a lower service rail.
    const tip = a=>point(a,.825,-5.7);
    const inner = a=>point(a,.858,-.6);
    const back = a=>point(a,.792,-.55);
    pipe(inner(u),inner(v),.27,0xffd697);
    pipe(back(u),back(v),.25,0xffbe7d);
    pipe(tip(u),tip(v),.28,0xffeab7);
    pipe(tip(u),inner(v),.148,0xffe8b3);
    pipe(inner(u),tip(v),.165,0xffd398);
    pipe(back(u),tip(v),.126,0xbd8457);
    pipe(inner(u),back(u),.14,0xffcd86);
    pipe(tip(u),back(u),.145,0xe29b60);
    pipe(tip(u),inner(u),.116,0xffdba8);
    pipe(point(u,.828,-4.58),point(v,.828,-4.58),.07,0xffe1ae);
    pipe(point(u,.998,-.16),point(v,.998,-.16),.21,0xcca47d);
  }
  // Soffit and coffered protective fascia where the dome meets the facade.
  const positions = [], colors = [], c = new THREE.Color();
  function strip(u,v,s,e,d1,d2,tint) {
    const a=point(u,s,d1), b=point(v,s,d1), d=point(u,e,d2), f=point(v,e,d2);
    positions.push(...a,...b,...d,...d,...b,...f);
    c.set(tint);
    for (let k=0;k<6;k++) colors.push(c.r,c.g,c.b);
  }
  for (let i=0;i<4*bays;i++) {
    const u=i/(4*bays), v=(i+1)/(4*bays);
    strip(u,v,0,0,-.56,-.33,0x705543);
    strip(u,v,0,0,-.21,.03,0x705543);
    strip(u,v,0,0,-.33,-.21,0xffdfa0);
    strip(u,v,0,.118,-.56,28.94-height(.118),0x977150);
    strip(u,v,.118,.118,28.94-height(.118),0,0x6a5651);
    strip(u,v,1,1,-.38,0,0xdab481);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const fascia = new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  fascia.name='Лужники / карниз';
  ctx.group.add(fascia);
}

// For an elliptical plan the outward normal is not the radius.
function yawAt(u,t) {
  return Math.atan2((127-72*t)*Math.cos(tau*u),(151-71*t)*Math.sin(tau*u));
}

function fixtures(ctx,pipe) {
  const sources = [], corners = [];
  const white = new THREE.Color(6.6,5.4,3.8);
  for (let i=0;i<bays;i++) {
    const u=(i+.5)/bays, yaw=yawAt(u,.83);
    const sn=Math.sin(yaw), cs=Math.cos(yaw);
    const [x,y,z]=point(u,.833,-6.14);
    const at = (dx,dy,dz) => [x+cs*dx+sn*dz,y+dy,z-sn*dx+cs*dz];
    if (i%6===1 || i%6===4) {
      // Suspended curved line array and suspension yoke. Leave room
      // between the speakers for the two video boards at the ends.
      for (const sign of [-1,1]) {
        pipe(at(sign*.52,-.72,0),at(sign*.9,.52,0),.043,0x282530);
        pipe(at(sign*.52,-.72,0),at(sign*.62,.84,1.3),.038,0x282530);
      }
      for (let k=0;k<8;k++) {
        const d=.0075*k*k;
        ctx.box(...at(0,-.88-k*.373,d),1.27,.352,.98,0x14141b,yaw);
        ctx.box(...at(0,-.88-k*.373,d-.5),1.13,.26,.034,0x262631,yaw);
      }
      ctx.solid(...at(0,-1.82,.14),1.28,3.5,1.23,yaw);
    } else {
      ctx.box(x,y,z,3.86,1.14,.62,0x393039,yaw);
      ctx.solid(x,y,z,3.86,1.14,.62,yaw);
      for (let k=0;k<6;k++) {
        for (const side of [-1,1]) {
          ctx.box(...at((k-2.5)*.608,side*.26,-.365),.526,.422,.16,white,yaw);
        }
      }
      // Two-sided additive halos, depth-tested from just in front of the lamps.
      const centre = at(0,0,-.59);
      for (const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]) {
        sources.push(...centre);
        corners.push(a,b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(sources,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(corners,2));
  const mat = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec2 offset;
      varying float strength;
      void main() {
        vec4 mv = modelViewMatrix*vec4(position,1.);
        offset = uv;
        strength = smoothstep(2.,16.,-mv.z);
        mv.xy += uv*vec2(8.,6.7);
        gl_Position = projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec2 offset;
      varying float strength;
      void main() {
        float r2 = dot(offset,offset);
        float a = .24*exp(-5.4*r2) + .47*exp(-43.*r2);
        gl_FragColor = vec4(vec3(1.,.75,.39)*a*strength,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const halo = new THREE.Mesh(geo,mat);
  halo.name = 'Лужники / ореолы прожекторов';
  ctx.group.add(halo);
}

function collision(ctx) {
  // Thin overlapping annuli follow the change in slope. The last ring
  // ends at the edge, so a drone can go through the skylight both ways.
  function band(t0,t1,top,bottom,count) {
    const t = (t0+t1)*.5;
    for (let i=0;i<count;i++) {
      const u=(i+.5)/count, yaw=yawAt(u,t);
      const [x,,z]=point(u,t);
      const sn=Math.sin(yaw), cs=Math.cos(yaw);
      const [dx,,dz]=point(u+.25,t);
      const [a,,b]=point(u,t0);
      const sag=Math.hypot(x,z)*(1-Math.cos(Math.PI/count));
      const w=2*Math.sin(Math.PI/count)*Math.hypot(dx,dz)+.5;
      const d=2*(sn*(a-x)+cs*(b-z))+sag+.08;
      ctx.solid(x-.5*sag*sn,(top+bottom)/2,z-.5*sag*cs,w,top-bottom,d,yaw);
    }
  }
  for (let k=0;k<24;k++) {
    const u=k/24,v=(k+1)/24;
    const top=height(v)+.08;
    band(u,v,top,k<3 ? 28.94 : height(u)-.95,96);
  }
  band(.791,.86,48.05,44.22,144);
  band(.818,.834,44.22,42.4,144);
}

export function addRoof(ctx) {
  const {pipe,finish}=steelwork(ctx);
  cladding(ctx);
  frame(ctx,pipe);
  fixtures(ctx,pipe);
  finish();
  collision(ctx);
}
