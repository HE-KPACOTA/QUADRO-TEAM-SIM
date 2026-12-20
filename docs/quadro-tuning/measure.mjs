// Run from the project root after applying the patch. No DOM, storage or radio.
import { config } from '../../src/config.js';
import { Quad } from '../../src/physics/Quad.js';
import { makeProfile } from '../../src/tune/profiles.js';
import { rateDps } from '../../src/tune/curves.js';

function measure(p) {
  const profile = makeProfile(0);
  profile.pid.roll.p = p;
  const quad = new Quad(structuredClone(config), { getHeight: () => 0 }, []);
  quad.reset(0, 0, 750, 0);
  quad.mode = 'acro';
  quad.setTune(profile);
  quad.arm();
  const dt = 1 / 240;
  const sticks = { throttle: .35, pitch: 0, yaw: 0, roll: 0 };
  for (let i = 0; i < 24; i++) quad.step(dt, sticks);
  sticks.roll = .45;
  for (let i = 0; i < 6; i++) quad.step(dt, sticks);
  return {
    P: p,
    'Цель, °/с': rateDps(sticks.roll, profile, 'roll').toFixed(2),
    'Крен через 25 мс, °/с': (-quad.omega.z * 180 / Math.PI).toFixed(2),
  };
}
console.table([25, 60, 90].map(measure));
