import { workshopProtocol } from '../../src/betaflight/workshopProfile.js';
import { validateFlightBuild } from '../../src/workshop/contract.js';
import { modelId } from './contract.mjs';
import { profileInfo } from './profiles.mjs';
import { parseEnergy } from './energy.mjs';

// A reset may change spawn, never the active aircraft. Keep the approved
// assembly on this one socket and reject a reset that omits its loom.
export function workshopLoad(packet, previous) {
  const id = modelId(packet.drone);
  const custom = Object.hasOwn(packet, 'workshop');
  if (custom && packet.workshopProtocol !== undefined && packet.workshopProtocol !== workshopProtocol) {
    throw Error('SITL · incompatible Workshop client');
  }
  const build = custom ? validateFlightBuild(id, packet.workshop) : undefined;
  if (custom) {
    if (!build) throw Error('Сборка не прошла проверку SITL');
    profileInfo(id, build);
  }
  const key = custom ? JSON.stringify(packet.workshop) : null;
  if (previous && (previous.key !== key || previous.id !== id)) throw Error('Сборка изменилась во время полёта');
  const energy = parseEnergy(packet.energy,build);
  if (energy && (packet.workshop.p[8] === 3 || packet.workshop.real.bat)) {
    throw Error('Energy Lab · личная АКБ требует штатного посадочного места');
  }
  if (previous && JSON.stringify(energy) !== JSON.stringify(previous.energy)) {
    throw Error('Energy Lab · АКБ изменилась во время полёта');
  }
  return energy ? { id, key, build, energy } : { id, key, build };
}
