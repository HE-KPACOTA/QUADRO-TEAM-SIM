// Sensor coordinates run from -1 to 1 before the final aspect fit.
// The camera displays only the image. Firmware OSD is painted later.
export const lensShader = /* glsl */`
  uniform bool uProfiled;
  uniform vec4 uLens;   // angular scales, radial curve, profile correction
  uniform vec4 uLensFit; // fit x/y, falloff, full-frame corner shade
  uniform vec4 uView;   // sine and cosine of yaw, frustum half tangents
  uniform vec4 uFaults; // broken, blurred, dirty, fog
  uniform vec3 uMount;  // sine and cosine of actual tilt, duct visibility
  uniform float uDiag;  // inverse square of original sensor's diagonal radius

  vec3 sensorRay(vec2 xy) {
    vec2 p = xy*uLens.xy;
    float r = length(p);
    float k = uLens.z;
    float theta = k > .00001 ? atan(k*r)/k :
      k < -.00001 ? asin(min(.999999,-k*r)) / (-k) : r;
    float sx2 = uLens.x*uLens.x;
    float sy2 = max(.0001, 1./uDiag - sx2);
    float q = r*r;
    theta *= 1. + uLens.w*(1.-q/sx2)*(1.-q/sy2)*(1.-q*uDiag);
    return vec3(p*(sin(theta)/max(r,1e-8)),cos(theta));
  }

  vec3 lensImage(vec3 ray, vec2 xy) {
    vec3 cam = vec3(abs(ray.x)*uView.y-ray.z*uView.x, ray.y,
                    abs(ray.x)*uView.x+ray.z*uView.y);
    if(cam.z<=0.) return vec3(0.);
    vec2 src = cam.xy / (cam.z*uView.zw);
    if(max(abs(src.x),abs(src.y))>1.) return vec3(0.);
    float side = ray.x >= 0. ? 1. : -1.;
    vec2 res = vec2(textureSize(tDiffuse,0));
    vec2 uv = .5+.5*src*vec2(side,1.);
    vec2 lo=vec2(0.),hi=vec2(1.);
    if (uView.x > 0.) {
      float mid=floor(.5*res.x)/res.x;
      if(side>0.) lo.x=mid;
      else hi.x=mid;
      uv=mix(lo,hi,uv);
    }
    lo+=.5/res;
    hi-=.5/res;
    uv=clamp(uv,lo,hi);
    vec3 col = texture2D(tDiffuse,uv).rgb;
    // Damage stays fixed to the sensor rather than to the landscape.
    vec2 d=(xy*.5+.5)-vec2(.769,.677);
    float r=length(d);
    float pane=uFaults.x*step(.0,d.x-.46*d.y)*step(.0,d.x+1.6*d.y+.26);
    float blur=max(uFaults.y,pane*.82);
    if(blur>.01){
      vec2 b=vec2(.003,.004)*blur;
      col=(2.*col + texture2D(tDiffuse,clamp(uv+b,lo,hi)).rgb
           +texture2D(tDiffuse,clamp(uv-b,lo,hi)).rgb
           +texture2D(tDiffuse,clamp(uv+vec2(b.x,-b.y),lo,hi)).rgb
           +texture2D(tDiffuse,clamp(uv+vec2(-b.x,b.y),lo,hi)).rgb)/6.;
      col=mix(col,texture2D(tDiffuse,clamp(uv-vec2(.014,.017),lo,hi)).rgb,pane*.33);
    }
    if(uFaults.x>.5){
      float a=atan(d.y,d.x+.00001)*2.07;
      float line=abs(fract(a+.16*sin(r*46.+a)+.06*sin(131.*r-a))-.5)*r;
      float fissure=(1.-smoothstep(.00045,.0018,line))*
        (1.-smoothstep(.12,.31+sin(7.*a)*.075,r));
      col=mix(col,vec3(.012),fissure*.92);
      col+=vec3(.71,.81,1.)*(fissure*(1.-smoothstep(0.,.0009,line))+
        .8*exp(-r*32.));
    }
    if(uFaults.z>.5) {
      vec2 smudge=xy+vec2(.32,.23);
      float dirt=1.-smoothstep(.05,.4,length(smudge*vec2(.82,1.3)));
      col=mix(col,vec3(.12,.08,.05),.68*dirt);
    }
    if(uFaults.w>.5) col=mix(col,vec3(.35,.38,.42),.34+.3*dot(xy,xy));
    return col;
  }

  vec3 sensorView(vec2 xy) {
    if(max(abs(xy.x),abs(xy.y))>1.) return vec3(0.);
    vec3 ray=sensorRay(xy);
    vec3 col=lensImage(ray,xy);
    if(uMount.z>.5) {
      // Intersect the actual sensor rays with the front duct annuli.
      float y=ray.y*uMount.y+ray.z*uMount.x;
      float z=ray.z*uMount.y-ray.y*uMount.x;
      if(y<-.04 && z>0.) {
        vec2 s=vec2(abs(ray.x),z)/(-y);
        float a=length(s*9.2-vec2(26.25,12.6));
        float b=length(s*11.3-vec2(26.25,12.6));
        if(a>=21.4 && a<22.75) col=vec3(.047,.054,.062)*(a>22.38?1.8:1.);
        else if((a<21.4&&b>=21.4)||(a>=22.75&&b<22.75)) col=vec3(.018,.021,.027);
        else if(a<4.47) col=vec3(.136,.028,.034);
        else if(a<20.) col=mix(col,vec3(.77,.74,.72),.08+.11*a*a/400.);
      }
    }
    float edge=.5*dot(xy,xy);
    float fade=(1.-uLensFit.z*edge*edge)*(1.-uLensFit.w*clamp((edge-.70)*4.5,0.,1.));
    if(uLens.z<0.) fade*=clamp((1.+uLens.z*length(xy*uLens.xy))*200.,0.,1.);
    return max(vec3(0.),col*fade+(hash(vUv)-.5)*uNoise);
  }
`;

