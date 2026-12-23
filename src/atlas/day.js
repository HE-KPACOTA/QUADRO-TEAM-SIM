import * as T from 'three';
import { mulberry32 } from '../world/noise.js';

// One panorama drives both the horizon and the paint/glass reflections.
// Bake the two scales of clouds once, in map space, outside of the FPV pass.
function skyTexture(industrial, sun) {
  const rand = mulberry32(industrial ? 7271 : 1683);
  const a = Float32Array.from({ length:65536 }, rand);
  const mix = (x,y,t) => x + (y-x)*t;
  function noise(x,y) {
    const i=Math.floor(x), j=Math.floor(y);
    let u=x-i,v=y-j;
    u=u*u*(3-2*u); v=v*v*(3-2*v);
    const k=(i+j*256)&65535;
    return mix(mix(a[k],a[(k+1)&65535],u),mix(a[(k+256)&65535],a[(k+257)&65535],u),v);
  }
  const w=1024,h=512, pixels=new Uint8Array(w*h*4);
  const top=industrial?[66,112,151]:[33,100,170];
  const mist=industrial?[232,232,218]:[222,234,244];
  const low=industrial?[79,76,61]:[87,84,66];
  const vel=industrial?.41:.52;
  for (let j=0;j<h;j++) {
    const v=(j/(h-1)-.5)*Math.PI, y=Math.sin(v), dist=Math.cos(v);
    for (let i=0;i<w;i++) {
      const t=(i/w-.5)*Math.PI*2;
      const x=Math.cos(t)*dist,z=Math.sin(t)*dist;
      const p=128+3.1*x/Math.max(.09,y+.09),q=128+4.4*z/Math.max(.09,y+.09);
      const clouds=noise(p,q)*.53+noise(2*p,q*2)*.24+noise(4*p,q*4)*.13+noise(8*p,q*8)*.07+noise(16*p,q*16)*.03;
      const opacity=T.MathUtils.smoothstep(clouds,vel,vel+.24);
      const dot=Math.max(0,x*sun.x+y*sun.y+z*sun.z);
      const glow=.34*Math.pow(dot,10)+.9*Math.pow(dot,400)+3*Math.pow(dot,4500);
      const k=(j*w+i)*4;
      for(let n=0;n<3;n++) {
        const blue=mix(mist[n],top[n],Math.sqrt(Math.max(0,y)));
        const cloud=mix(blue,Math.min(255,154+119*clouds),opacity);
        const base=y>=0 ? cloud : mix(mist[n],low[n],Math.min(1,-y*8));
        pixels[k+n]=Math.min(255,base+glow*(225-n*31));
      }
      pixels[k+3]=255;
    }
  }
  const tex=new T.DataTexture(pixels,w,h);
  tex.mapping=T.EquirectangularReflectionMapping;
  tex.colorSpace=T.SRGBColorSpace;
  tex.minFilter=tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

export function daylight(scene,renderer,industrial) {
  const direction = new T.Vector3(...(industrial ? [69,91,108] : [-69,125,94])).normalize();
  const sky=skyTexture(industrial,direction);
  scene.background=scene.environment=sky;
  scene.backgroundIntensity=1.38;
  scene.environmentIntensity=industrial?.57:.62;
  scene.fog=new T.FogExp2(industrial?0xc7d2d3:0xcedfe9,industrial?.0036:.0026);
  const fill=new T.HemisphereLight(0xdce9ff,industrial?0xac9f87:0x9c8b79,industrial?1.54:1.31);
  const sun=new T.DirectionalLight(industrial?0xffedd0:0xfff1de,industrial?2.58:3.47);
  sun.target.position.set(86,6,56);
  sun.position.copy(sun.target.position).addScaledVector(direction,240);
  scene.add(fill,sun,sun.target);
  const shadow=sun.shadow;
  Object.assign(shadow.camera,{left:-116,right:116,top:116,bottom:-116,near:3,far:475});
  shadow.camera.updateProjectionMatrix();
  shadow.normalBias=.045;
  shadow.bias=-.00014;
  // The factory never moves. Re-use its depth pass even with TrueLens.
  shadow.autoUpdate=!industrial;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  return preset=>{
    const size=Math.min(preset.shadowSize, industrial?4096:2048);
    // The tyre stacks and two moving cars make a second depth pass expensive.
    // Low keeps baked ambient occlusion and the cars' moving contact patches.
    sun.castShadow=renderer.shadowMap.enabled=!!preset.shadows && (industrial || preset.shadowSize>1024);
    if (shadow.mapSize.x!==size) {
      shadow.map?.dispose();
      shadow.map=null;
      shadow.mapSize.set(size,size);
    }
    shadow.needsUpdate=true;
  };
}
