import * as THREE from 'three';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';

// The two source views share the same eye and depth limits. Never advance
// simulation time between them or draw a second shadow atlas.
export class LensScenePass extends RenderPass {
  constructor(scene,camera) {
    super(scene,camera);
    this.face = new THREE.PerspectiveCamera();
    this.viewport = new THREE.Vector4();
    this.scissor = new THREE.Vector4();
    this.orientation = new THREE.Quaternion();
  }

  render(renderer,write,read) {
    const eye=this.camera, m=eye.lens;
    if (!m?.yaw) return super.render(renderer,write,read);
    eye.updateWorldMatrix(true,false);
    // Camera.updateWorldMatrix keeps the inverse current for guide projection.
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    const face=this.face;
    eye.matrixWorld.decompose(face.position,this.orientation,face.scale);
    face.scale.setScalar(1);
    face.near=eye.near;
    face.far=eye.far;
    face.fov=2*Math.atan(m.ty)*180/Math.PI;
    face.aspect=m.tx/m.ty;
    face.layers.mask=eye.layers.mask;
    face.updateProjectionMatrix();
    const middle=Math.floor(read.width/2);
    const shadows=renderer.shadowMap.autoUpdate,scissorTest=read.scissorTest;
    this.viewport.copy(read.viewport);
    this.scissor.copy(read.scissor);
    this.camera=face;
    try {
      read.scissorTest=true;
      for (let side=0;side<2;side++) {
        const left=side ? middle : 0;
        const width=side ? read.width-middle : middle;
        if (!width) continue;
        read.viewport.set(left,0,width,read.height);
        read.scissor.copy(read.viewport);
        face.quaternion.copy(this.orientation);
        face.rotateY(side ? -m.yaw : m.yaw);
        super.render(renderer,write,read);
        renderer.shadowMap.autoUpdate=false;
      }
    } finally {
      this.camera=eye;
      read.viewport.copy(this.viewport);
      read.scissor.copy(this.scissor);
      read.scissorTest=scissorTest;
      renderer.shadowMap.autoUpdate=shadows;
    }
  }
}

