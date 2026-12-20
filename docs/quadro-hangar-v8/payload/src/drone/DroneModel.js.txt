// Visible model in chase, LOS and the preflight turntable. The FPV camera
// stays on the unscaled root so visual dimensions cannot change its view.
import { Box3, Group, Vector3 } from 'three';
import { animateRotor, motorIndex } from './hangarBlades.js';
import { plume } from './hangarPlume.js';
import { buildModel } from '../fleet/geometry.js';
import { typeR, voidRacer } from '../fleet/open.js';
import { moth26, solovey } from '../fleet/ducted.js';
import { pyro, vader } from '../fleet/sport.js';
import { findDrone } from '../fleet/catalog.js';
import { droneSpec } from '../fleet/specs.js';
import { assembleDrone } from '../workshop/assembled.js';

const builders = { 'type-r':typeR, void:voidRacer, moth26, solovey, pyro, vader };

export class DroneModel {
  constructor(textures, id, pad, build = null) {
    const drone = findDrone(id);
    if (build && build.id !== drone.id) throw new RangeError('Несовпадение профиля сборки');
    this.id = drone.id;
    this.pad = pad;
    this.group = new Group();
    this.group.name = build?.name || drone.name;
    Object.assign(this, build ? assembleDrone(build, textures)
      : buildModel(builders[this.id], textures, droneSpec(this.id)));
    this.group.add(this.body);
    const box = new Box3().setFromObject(this.body, true);
    this.bottom = box.min.y;
    this.customFrame = !!build?.cutFrame?.id && build.p[0] === 0 &&
      build.real?.frame?.cutId === build.cutFrame.id;
    this.width = box.max.x - box.min.x;
    this.pack = new Vector3();
    this.vent = new Vector3();
    const pack = this.body.getObjectByName('bat');
    if (pack) new Box3().setFromObject(pack).getCenter(this.pack);
    this.group.addEventListener('removed', () => this.clearPlume());
    // Keep tiny frames readable at rest without making every model equally
    // wide on screen. At speed the chase camera follows at its usual distance.
    this.chaseScale = Math.min(1, Math.max(.25, .06 + (box.max.x - box.min.x) / .44));
  }

  clearPlume() {
    this.plume?.dispose();
    this.plume = null;
  }

  updatePlume(phase, dt) {
    if (phase === 'off' || !phase || !this.group.parent) {
      if (this.plume) this.clearPlume();
      return;
    }
    if (!this.plume) {
      if (phase !== 'smoke' && phase !== 'fire') return;
      this.plume = plume(this.width);
      this.group.parent.add(this.plume.group);
    }
    // Use the pack's local centre for ignition. Once emitted, particles
    // remain in the scene when the craft rolls over or falls.
    this.group.updateMatrix();
    this.vent.copy(this.pack).add(this.body.position).applyMatrix4(this.group.matrix);
    if (!this.plume.tick(this.vent, dt, phase) && phase === 'spent') this.clearPlume();
  }

  update(quad, dt) {
    this.group.position.copy(quad.pos);
    this.group.quaternion.copy(quad.quat);
    this.updateLights?.((quad.time ?? 0) * 1000);
    // Move only the resting body down from the model's collision centre.
    const resting=quad.onGround && !quad.crashed && quad.motor < .06;
    // The editor's white H stands 20 mm above its collider at unit scale.
    // Clear that raised paint at spawn without moving the pilot or physics.
    const pad=this.pad;
    const onMark=resting && pad && Math.hypot(quad.pos.x-pad.x, quad.pos.z-pad.z)<.55*pad.k;
    const floor=(onMark ? .0205*pad.k : 0)-(quad.restHeight ?? quad.cfg?.physics?.colliderRadius ?? .16)-this.bottom;
    this.body.position.y = resting ? floor : this.body.position.y*Math.exp(-dt*20);
    const active = quad.armed && !quad.hangar?.powerOff;
    for (let i=0; i<this.props.length; i++) {
      const motor = motorIndex(this.blades[i], i, this.customFrame);
      const cmd = quad.fc?.motorCmd?.[motor] ?? quad.motor;
      animateRotor(this.blades[i], this.props[i], quad.hangar?.rotors?.[motor],
        motor, active ? cmd : 0, dt);
    }
    for (const lamp of this.lamps) {
      lamp.emissiveIntensity = quad.hangar?.powerOff ? 0 : quad.crashed ? 1.5 : quad.armed ? 2.1 : .25;
      lamp.emissive.setHex(quad.crashed ? 0xff2020 : lamp.userData.color);
    }
    this.updatePlume(quad.hangar?.fire, dt);
  }
}
