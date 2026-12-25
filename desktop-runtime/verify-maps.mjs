// Run against the actual dist copy in a staged client, not the worktree preview.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

export function verifyMaps(dist) {
  const source = fileURLToPath(new URL('../src/atlas/posters/',import.meta.url));
  const folder = join(dist,'assets');
  const files = readdirSync(folder);
  const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex');
  for (const name of readdirSync(source).filter(n=>n.endsWith('.webp'))) {
    const data=digest(join(source,name));
    assert(files.some(f=>f.startsWith(name.slice(0,-5)+'-') && f.endsWith('.webp') && digest(join(folder,f))===data),name);
  }
  const modules=files.filter(f=>f.endsWith('.js')).map(f=>readFileSync(join(folder,f),'utf8'));
  for (const key of ['QUADRO_VIRTUAL_BOARD_1','quadro.energy.v1','energyD35ByPack','QUADRO_DRIVE_LAB_4','Заброшка','Дрифт','Лужники','mill-','Графит · купе','Медь · седан','zabroshka','drift']) {
    assert(modules.some(m=>m.includes(key)), 'Missing '+key);
  }
  for(const name of ['index.html','quadro-hangar-v8.html','map-editor/index.html']) {
    assert.match(readFileSync(join(dist,name),'utf8'),/<html/i);
  }
  console.log('QUADRO · карта стадиона, завод, автодром и карточки проверены');
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  verifyMaps(resolve(process.argv[2] || 'dist'));
}
