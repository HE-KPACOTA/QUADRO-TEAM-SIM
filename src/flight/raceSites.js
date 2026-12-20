import { courses } from '../savok/courses.js';
import { arenaCourses } from '../luzhniki/arenaCourses.js';
import { parkCourses } from '../luzhniki/parkCourses.js';

// Both the picker and flight use the same editor routes. An external map
// can never provide a launch transform, gate identifier or controller preset.
const stadium = [...arenaCourses,...parkCourses].map(course => ({
  ...course, venue:'luzhniki', stadium:arenaCourses.includes(course),
}));
export function sitesFor(type) {
  if (type==='luzhniki') return stadium;
  if (type==='savok') return courses;
  throw new RangeError('Unknown race venue');
}

export function raceSite(type, id, mm) {
  if (id == null) return null;
  const site = sitesFor(type).find(s=>s.id===id);
  if (!site || site.mm!==mm) throw new RangeError('Incompatible race site');
  return site;
}

// Replace the launch marker as well as the physical spawn. R outside a
// time trial must return to the selected site with the correct heading.
export function positionAtStart(world, site) {
  const marker = world.doc.list.find(item=>item.type==='pad' && !item.hidden);
  const {x,z,yaw,ground} = site.spawn;
  Object.assign(marker,{x,z,yaw,y:ground});
  world.spawn = {x,z,yaw,ground};
}
