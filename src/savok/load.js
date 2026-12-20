import { makePropDisc } from '../world/textures.js';
import { makeCity } from './world.js';

export function loadCity(point,cfg) {
  const world = makeCity(point);
  const attach = world.attach;
  world.textures = { propDisc:makePropDisc() };
  world.attach = (scene,renderer) => attach(scene,renderer,cfg.graphics.presets[cfg.graphics.quality]);
  return { world };
}
