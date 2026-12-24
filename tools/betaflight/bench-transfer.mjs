// Port only the active tunings. Never transplant a whole EEPROM, craft/serial
// config, OSD coordinates, power settings or other slots between video seeds.
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { lstat, readFile } from 'node:fs/promises';
import { BF_TAG } from './paths.mjs';

export const portable = {PID:[202,15], Rates:[204,24], Filters:[93,56]};
const digest = value => createHash('sha256').update(value).digest('hex');
const identity = build => digest(JSON.stringify([build.id,build.buildKey]));
export const fileFor = (data,build) => join(data,'bench-'+identity(build)+'.json');

export function exportTuning(build, snapshot) {
  const {cells,capacityMah,hd} = build;
  const groups = Object.fromEntries(Object.keys(portable).map(k=>[k,snapshot.groups[k].toString('hex')]));
  const payload = JSON.stringify({slot:identity(build),version:BF_TAG,cells,capacityMah,hd,groups});
  return JSON.stringify({payload,checksum:digest(payload)});
}
export async function previousTuning(data, build) {
  try {
    const path = fileFor(data,build);
    const st = await lstat(path);
    if (!st.isFile() || st.size>4096) return;
    const {payload,checksum}=JSON.parse(await readFile(path,'utf8'));
    if (digest(payload)!==checksum) return;
    const p=JSON.parse(payload);
    if (p.slot!==identity(build) || p.version!==BF_TAG || typeof p.hd!=='boolean' ||
        !Number.isInteger(p.cells) || !Number.isInteger(p.capacityMah) ||
        (p.hd===build.hd && p.cells===build.cells && p.capacityMah===build.capacityMah)) return;
    const groups={};
    for (const [k,[,len]] of Object.entries(portable)) {
      if (typeof p.groups[k]!=='string' || p.groups[k].length!==len*2 || !/^[a-f0-9]+$/.test(p.groups[k])) return;
      groups[k]=Buffer.from(p.groups[k],'hex');
    }
    return {groups, from:p.cells+'S · '+p.capacityMah+' mAh · '+(p.hd?'HD':'PAL')};
  } catch { return; } // A missing or unreadable transfer file never blocks normal setup.
}
