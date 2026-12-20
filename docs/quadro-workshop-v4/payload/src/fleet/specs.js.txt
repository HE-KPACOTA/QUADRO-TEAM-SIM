// Simulator presets. The trainer keeps the old generic flight envelope.
// TYPE-R and VOID share the 200 mm racing preset.
const sport = {
  mm: 200, dryG: 230, massG: 800, cells: 6, capacityMah: 1400,
  raceMin: 5, calmMin: 8, kmh: 190, propIn: 5,
  thrustToWeight: 7.7, motorTau: .029, response: .98, propwash: .48,
};
const presets = {
  'type-r': { ...sport },
  void: { ...sport },
  pyro: {
    mm: 130, dryG: 80, massG: 120, cells: 3, capacityMah: 550,
    raceMin: 6, calmMin: 9, kmh: 130, propIn: 3,
    thrustToWeight: 5.2, motorTau: .037, response: .83, propwash: .32,
  },
  moth26: {
    mm: 75, dryG: 35, massG: 60, cells: 1, capacityMah: 500,
    raceMin: 3, calmMin: 5, kmh: 40, propIn: null,
    thrustToWeight: 3.35, motorTau: .021, response: 1, propwash: .74,
  },
  vader: {
    mm: 330, dryG: 735, massG: 900, cells: 6, capacityMah: 2300,
    raceMin: 10, calmMin: 15, kmh: 90, propIn: 7,
    thrustToWeight: 3.5, motorTau: .078, response: .57, propwash: .4,
  },
  solovey: {
    mm: 0, dryG: null, massG: 620, cells: 4, capacityMah: null,
    raceMin: 6, calmMin: 8, kmh: null, propIn: null,
    thrustToWeight: 5.4, motorTau: .05, response: 1, propwash: .55,
  },
};

for (const [id, spec] of Object.entries(presets)) {
  // Motor diagonal plus one prop diameter. Use a 40 mm duct envelope for MOTH26.
  const diameter = spec.propIn ? 25.4 * spec.propIn : 40;
  const radius = spec.mm ? (spec.mm + diameter) / 2000 : .16;
  presets[id] = Object.freeze({ ...spec, id, radius });
}

export function droneSpec(id) {
  return Object.hasOwn(presets, id) ? presets[id] : presets['type-r'];
}

// Install before validating the spawn and constructing the gate timer. The
// active pilot's rates, PID, stick calibration and saved settings stay intact.
export function configureDrone(cfg, id, assembled) {
  if (assembled && (assembled.id!==id || !assembled.workshop)) throw new Error('Invalid assembly');
  const spec = assembled || droneSpec(id);
  const { thrustToWeight, motorTau, propwash } = spec;
  const mass = spec.massG / 1000;
  const maxSpeed = spec.kmh ? spec.kmh / 3.6 : Infinity;
  // Scale body drag from the class speed so light ducted quads bleed
  // momentum sharply and a racing quad carries speed through a turn.
  const drag = mass * cfg.physics.gravity * thrustToWeight / (maxSpeed * maxSpeed);
  Object.assign(cfg.physics, {
    spec, mass, thrustToWeight, motorTau, propwash, maxSpeed,
    colliderRadius: spec.radius,
    dragLinear: spec.mm ? mass * cfg.physics.gravity * thrustToWeight * .05 / maxSpeed : .06,
    dragQuad: spec.mm ? { x: .6 * drag, y: .9 * drag, z: .42 * drag }
      : { x: .016, y: .020, z: .012 },
  });
  return spec;
}
