import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Only observe presentation state. No changes to the bridge, RC, OSD or timers.
export function flightChanges(rootAbs) {
  const name='src/main.js';
  let src=readFileSync(join(rootAbs,name),'utf8');
  const anchors=[
    ['export function startFlight(', "import { pilotLogger } from './pilot/telemetry.js';\n\nexport function startFlight("],
    ['  let prevArmed = false;', '  const pilotBook = pilotLogger({quad,world,droneId,assembly,trials,timer:()=>timer});\n  let prevArmed = false;'],
    ['    quad.reset(x, z, ground, yaw);',"    pilotBook.reset();\n    quad.reset(x, z, ground, yaw);"],
    ['        trials.leave();', "        pilotBook.reset();\n        trials.leave();"],
    ['    if (link.error) {', '    pilotBook.sample(link);\n    if (link.error) {'],
  ];
  const newline=src.includes('\r\n')?'\r\n':'\n';
  for(const [key,value] of anchors) {
    const patch=value.replaceAll('\n',newline);
    if(src.includes(patch)) continue;
    if(src.split(key).length!==2) throw Error('Несовместимый src/main.js · не найден единственный фрагмент '+key);
    src=src.replace(key,()=>patch);
  }
  return {[name]:src};
}
