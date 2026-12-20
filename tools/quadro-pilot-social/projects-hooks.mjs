import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// Merge only newly imported rows. Unsaved editor state and local revisions stay intact.
export function projectChanges(rootAbs){
 const file='src/workshop/lab.js', code=readFileSync(join(rootAbs,file),'utf8');
 const marker='// QUADRO Pilot · append imported workshop copies';
 if(code.includes(marker)) return {[file]:code};
 const anchor='if(first)await boot(preset);';
 if(code.split(anchor).length!==2||!code.includes('vault=await makeVault('))
   throw Error('Проверьте showWorkshop в src/workshop/lab.js. Структура мастерской изменилась.');
 return {[file]:code.replace(anchor,anchor+`
 else {
  ${marker}
  let failed=false;
  const refreshed=await makeVault(()=>{failed=true});
  const imported=refreshed.entries.filter(row=>row.socialCopy===true && !vault.entries.some(old=>old.id===row.id));
  refreshed.close();
  if(!failed && imported.length) vault.entries.unshift(...imported);
 }`)};
}
