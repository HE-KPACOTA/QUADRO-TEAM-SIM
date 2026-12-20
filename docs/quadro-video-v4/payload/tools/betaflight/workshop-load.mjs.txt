import { workshopProtocol } from '../../src/betaflight/workshopProfile.js';
import { validateFlightBuild } from '../../src/workshop/contract.js';
import { modelId } from './contract.mjs';
import { profileInfo } from './profiles.mjs';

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
  return { id, key, build };
}
