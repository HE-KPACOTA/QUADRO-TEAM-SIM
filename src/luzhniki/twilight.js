import * as THREE from 'three';

// A direction-only sky stays level in all three cameras and never meets the
// drone. The two cloud layers use continuous coordinates across azimuth zero.
export function twilight(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(30,40,26),new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false,
    vertexShader:`
      varying vec3 vRay;
      void main(){
        vRay=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      varying vec3 vRay;
      float hash(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
        a+=dot(a,a.yzx+19.19);
        return fract((a.x+a.y)*a.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
          mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
      }
      float fbm(vec2 p){
        float s=0.,m=.51;
        for(int i=0;i<5;i++){
          s+=m*noise(p);
          p=mat2(1.69,1.22,-1.22,1.69)*p+13.91;
          m*=.49;
        }
        return s;
      }
      void main(){
        vec3 d=normalize(vRay);
        float h=max(d.y,0.);
        float west=max(dot(normalize(vec3(-.57,.026,-1.)),d),0.);
        float sun=pow(west,12.);
        float band=exp(-31.*h);
        vec3 midnight=vec3(.004,.012,.048), blue=vec3(.014,.071,.202);
        vec3 base=mix(blue,midnight,smoothstep(.00,.67,pow(h,.69)));
        base+=vec3(.075,.023,.02)*band;
        vec3 rose=vec3(.95,.147,.061)*sun;
        base+=rose*(.92*band+.125*exp(-245.*pow(abs(h-.063),2.)));
        vec2 uv=d.xz/(h+.125)*vec2(1.25,3.7);
        float a=fbm(uv+8.8),b=fbm(uv*2.7+a*1.35);
        float cloud=.74*a+.26*b;
        float cover=smoothstep(.408,.60,cloud)*smoothstep(.0,.038,h);
        vec3 shadow=mix(vec3(.021,.036,.091),vec3(.005,.012,.031),smoothstep(.39,.66,cloud));
        shadow+=vec3(.052,.058,.099)*max(0.,b-.3);
        shadow+=rose*1.42*(1.-smoothstep(.39,.65,cloud))*exp(-14.*h);
        vec3 col=mix(base,shadow,cover*.92);
        vec2 st=d.xz/(1.+h)*480.;
        float stars=step(.994,hash(floor(st)))*(1.-smoothstep(.015,.23,length(fract(st)-.5)));
        col+=vec3(.46,.53,.74)*stars*smoothstep(.12,.62,h)*(1.-cover);
        col=mix(vec3(.018,.026,.057),col,smoothstep(-.09,.028,d.y));
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.name = 'Лужники / синий час';
  sky.frustumCulled=false;
  sky.renderOrder=500;
  scene.background=new THREE.Color(0x26385b);
  scene.fog=new THREE.Fog(0x26385b,245,3420);
  const key=new THREE.DirectionalLight(0xffefd7,1.6);
  key.position.set(-25,40,15);
  scene.add(sky,key,new THREE.HemisphereLight(0xcfdfff,0x927c85,1.95));
}
