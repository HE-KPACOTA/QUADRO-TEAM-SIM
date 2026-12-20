import * as THREE from 'three';

// Broken summer overcast over the district. Computed on a sphere, so the
// skyline remains level and there are no seams when the camera rolls.
function sky() {
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(2900,40,22),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    fog:true,uniforms:THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader:`
      varying vec3 vDir;
      void main(){
        vDir=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      varying vec3 vDir;
      uniform vec3 fogColor;
      float hash(vec2 p){
        vec3 a = fract(p.xyx * vec3(0.1031,0.11369,0.13787));
        a += dot(a, a.yzx + 19.19);
        return fract((a.x + a.y) * a.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
          mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
      }
      float clouds(vec2 p){
        float s=0.,m=.505;
        for(int i=0;i<6;i++) {
          s+=m*noise(p);
          p=mat2(1.75,1.27,-1.27,1.75)*p+13.91;
          m*=.49;
        }
        return s;
      }
      void main(){
        vec3 d=normalize(vDir),sun=normalize(vec3(-.64,1.,.4));
        float alt=max(.0,d.y),v=max(0.,dot(d,sun));
        vec3 base=mix(vec3(.88,1.,1.16),vec3(.115,.285,.51),pow(alt,.51));
        vec2 pt=d.xz/(alt+.155)*vec2(1.85,2.15)+vec2(31.,4.);
        float n=clouds(pt);
        float fill=smoothstep(.21,.455,n);
        // Bright diffuse layer shining through a low, darker cloud bank.
        float bank=.78*n+.22*noise(pt*.75+21.4);
        vec3 cloud=mix(vec3(1.75,1.81,1.88),vec3(.256,.341,.44),smoothstep(.36,.79,bank));
        vec3 col=mix(base,cloud,fill);
        col+=vec3(.63,.59,.56)*pow(v,6.)+pow(v,61.)*.45;
        col=mix(vec3(.653,.761,.863),col,smoothstep(.0,.125,alt));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb=mix(fogColor,gl_FragColor.rgb,smoothstep(.0,.115,alt));
      }`,
  }));
  mesh.name='Савок / облака';
  mesh.frustumCulled=false;
  mesh.renderOrder=-200;
  return mesh;
}

export function lights(scene,callbacks) {
  const sun=new THREE.DirectionalLight(0xfff5e4,1.34);
  const hemisphere=new THREE.HemisphereLight(0xe4efff,0xaba79e,2.98);
  scene.fog=new THREE.FogExp2(0xdce3e9,.00212);
  scene.add(sky(),sun,sun.target,hemisphere);
  const sh=sun.shadow;
  sh.autoUpdate=false;
  sh.bias=-.00016;
  sh.normalBias=.036;
  const previous=scene.onBeforeRender,eye=new THREE.Vector3();
  let ix=NaN,iz=NaN;
  // The FPV camera is parented. Read its world position after Three updates
  // matrices and before any shadow/render lists are built.
  scene.onBeforeRender=function(renderer,scene,camera,...args) {
    previous?.call(this,renderer,scene,camera,...args);
    eye.setFromMatrixPosition(camera.matrixWorld);
    for(const run of callbacks)run(camera);
    const x=Math.round(eye.x/18)*18,z=Math.round(eye.z/18)*18;
    if (ix===x && iz===z) return;
    ix=x;iz=z;
    sun.target.position.set(x,8,z);
    sun.position.set(x-160,258,z+100);
    sun.updateMatrixWorld();sun.target.updateMatrixWorld();
    sh.needsUpdate=true;
  };
  return preset=>{
    const size=Math.min(3072,preset.shadowSize||1024);
    const range=size<1500?59:size<2500?84:110;
    sun.castShadow=!!preset.shadows;
    if(sh.map && sh.mapSize.x!==size){sh.map.dispose();sh.map=null;}
    sh.mapSize.set(size,size);
    Object.assign(sh.camera,{left:-range,right:range,top:range,bottom:-range,near:1,far:670});
    sh.camera.updateProjectionMatrix();sh.needsUpdate=true;
  };
}
