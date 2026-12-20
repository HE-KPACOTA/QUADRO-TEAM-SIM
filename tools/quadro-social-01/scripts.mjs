import fs from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { root } from './system.mjs';

export const scripts=Object.fromEntries(['setup','start','doctor','migrate','backup','restore-check','all'].map(action=>
  [action==='all'?'dev:all':'social:'+action,'node tools/quadro-social-01/cli.mjs '+action]));
scripts['social:test']='node --test tools/quadro-social-01/backend/*.test.mjs tools/quadro-social-01/tests/*.test.mjs';

export function plan(project=root,remove=false) {
  const file=join(project,'package.json');
  if(!fs.lstatSync(file).isFile()) throw Error('Нужен обычный файл package.json проекта.');
  const raw=fs.readFileSync(file,'utf8');
  const obj=JSON.parse(raw);
  if(!remove && (!obj.scripts?.dev || !(obj.devDependencies?.vite||obj.dependencies?.vite) ||
    !['src/main.js','index.html','vite.config.js'].every(f=>fs.existsSync(join(project,f)))))
    throw Error('Не найдена ожидаемая структура проекта QUADRO.TEAM SIM / Vite. Проверьте текущий каталог.');
  const added=[];
  const existing=join(project,'tools','quadro-social-01','backend','node_modules');
  if(!remove && fs.lstatSync(existing,{throwIfNoEntry:false})?.isSymbolicLink()) throw Error('node_modules сервера не должен быть символьной ссылкой.');
  for(const [key,value] of Object.entries(scripts)){
    if(remove) {
      if(obj.scripts[key]===value) delete obj.scripts[key];
    } else {
      if(Object.hasOwn(obj.scripts,key) && obj.scripts[key]!==value) throw Error('Уже есть другая команда '+key+'. Существующий скрипт сохранён.');
      if(!Object.hasOwn(obj.scripts,key)) added.push([key,value]);
    }
  }
  let next=raw;
  const eol=raw.includes('\r\n')?'\r\n':'\n';
  const unit=raw.match(/\n([ \t]+)"/)?.[1]||'  ';
  if(!remove && added.length) {
    // Limit the diff to new lines inside scripts. An unfamiliar layout fails closed.
    const re=/^([ \t]*)"scripts"\s*:\s*\{/m;
    const match=raw.match(re);
    if(!match) throw Error('Нестандартное форматирование scripts в package.json. Требуется проверка.');
    const pos=match.index+match[0].length;
    next=raw.slice(0,pos)+added.map(([k,v])=>eol+match[1]+unit+JSON.stringify(k)+': '+JSON.stringify(v)+',').join('')+raw.slice(pos);
    const parsed=JSON.parse(next);
    for(const [k,v] of added) {
      if(parsed.scripts[k]!==v) throw Error('Ошибка проверки scripts. Ничего не изменено.');
      delete parsed.scripts[k];
    }
    if(JSON.stringify(parsed)!==JSON.stringify(obj)) throw Error('Обнаружено неожиданное изменение package.json.');
  }
  if(remove && JSON.stringify(obj)!==JSON.stringify(JSON.parse(raw)))
    next=JSON.stringify(obj,null,unit).replaceAll('\n',eol)+eol;
  return base=>{
    if(next===raw) return;
    if(fs.readFileSync(file,'utf8')!==raw) throw Error('package.json изменился во время установки. Повторите настройку.');
    fs.writeFileSync(join(base,'package-'+Date.now()+'-'+randomUUID()+'.json.bak'),raw,{flag:'wx',mode:0o600});
    const tmp=file+'.'+randomUUID()+'.tmp';
    try {
      fs.writeFileSync(tmp,next,{flag:'wx',mode:0o600});
      fs.chmodSync(tmp,fs.statSync(file).mode&0o777);
      fs.renameSync(tmp,file);
    } finally { fs.rmSync(tmp,{force:true}); }
    console.log(remove?'Команды модуля отключены.':'OK · команды npm зарегистрированы. Копия package.json сохранена в каталоге модуля.');
  };
}
