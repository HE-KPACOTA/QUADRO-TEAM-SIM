import { isStadium, stadiumPoint } from '../luzhniki/entry.js';
import { isSavok, cityPoint } from '../savok/entry.js';
import { configureDrone } from '../fleet/specs.js';
import { prepareMap } from './map.js';
import { worldSteps, issue } from '../../map-editor/src/race/course.js';
import { RaceTimer } from '../../map-editor/src/race/timer.js';
import { guides } from '../../map-editor/src/race/guides.js';
import { positionAtStart, raceSite, sitesFor } from './raceSites.js';

async function openVenue(type, point, siteId, spec, cfg) {
  const site = raceSite(type, siteId, spec.mm);
  if (site && site.pad!==point) throw new RangeError('Unexpected launch site');
  let session;
  if (type==='luzhniki') {
    const { makeStadium } = await import('../luzhniki/world.js');
    session = { world:makeStadium(point, cfg) };
  } else {
    const { loadCity } = await import('../savok/load.js');
    session = loadCity(point, cfg);
  }
  if (!spec.mm) return session;
  const [{ addRaceGates }, { Trials }, { cityView }] = await Promise.all([
    import('../savok/raceGates.js'), import('../savok/trials.js'), import('../savok/trialHud.js'),
  ]);
  const tracks = await addRaceGates(session.world, spec.mm, spec.radius, sitesFor(type));
  for (const track of tracks) track.sitl = true;
  if (site) positionAtStart(session.world, site);
  session.trials = new Trials(tracks, spec);
  session.draw = cityView(session.trials);
  return session;
}

export async function prepareSession({doc, race, drone, raceSiteId, assembly}, cfg) {
  const spec = configureDrone(cfg, drone, assembly?.spec);
  if (isStadium(doc)) return openVenue('luzhniki', stadiumPoint(doc,race), raceSiteId, spec, cfg);
  if (isSavok(doc)) return openVenue('savok', cityPoint(doc,race), raceSiteId, spec, cfg);
  if (raceSiteId != null) throw new RangeError('Race sites require a built-in venue');
  const world = await prepareMap(doc, cfg);
  if (!race) return { world };
  const steps = worldSteps(doc, world.terrain);
  const problem = issue(doc, steps, cfg.physics.colliderRadius);
  if (problem) throw new Error(problem);
  const timer = new RaceTimer(steps, cfg.physics.colliderRadius, {countdown:3});
  const layer = document.getElementById('guides');
  return {
    world, timer,
    draw(canvas, pilot, dronePosition) {
      layer.hidden = false;
      guides({ canvas, pilot, dronePosition }, doc, null, null, true, timer);
    },
  };
}
