// QUADRO.TEAM SIM · Гонки Лужников и стартовые площадки.
// Git applies each file only to a private scratch copy, never to the user's checkout.
import {
  chmodSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  renameSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const folder = 'docs/quadro-stadium-races/';
const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '../..'));
const expected = '32171a2bb15c703491a47d47565ac0e3230c03927d77e6de680b9e37104ba2f3';
const journal = folder+'.races-state.json';
const manifest = [
  {
    "name": "src/fleet/garage.js",
    "mode": null
  },
  {
    "name": "src/flight/picker.css",
    "mode": null
  },
  {
    "name": "src/flight/picker.js",
    "mode": null
  },
  {
    "name": "src/flight/raceMenu.js",
    "mode": "100644"
  },
  {
    "name": "src/flight/raceSites.js",
    "mode": "100644"
  },
  {
    "name": "src/flight/session.js",
    "mode": null
  },
  {
    "name": "src/flight/siteMap.css",
    "mode": "100644"
  },
  {
    "name": "src/flight/siteMap.js",
    "mode": "100644"
  },
  {
    "name": "src/luzhniki/arenaCourses.js",
    "mode": "100644"
  },
  {
    "name": "src/luzhniki/courts.js",
    "mode": "100644"
  },
  {
    "name": "src/luzhniki/park.js",
    "mode": null
  },
  {
    "name": "src/luzhniki/parkCourses.js",
    "mode": "100644"
  },
  {
    "name": "src/savok/courses.js",
    "mode": null
  },
  {
    "name": "src/savok/raceGates.js",
    "mode": null
  },
  {
    "name": "src/savok/raceMarks.js",
    "mode": null
  },
  {
    "name": "src/savok/trials.js",
    "mode": null
  },
  {
    "name": "tests/browser/savok.spec.js",
    "mode": null
  },
  {
    "name": "tests/browser/stadium-races.spec.js",
    "mode": "100644"
  },
  {
    "name": "tests/unit/stadium-races.test.js",
    "mode": "100644"
  }
];
const sha = bytes => bytes === null ? null : createHash('sha256').update(bytes).digest('hex');
const stat = p => lstatSync(p, {throwIfNoEntry:false});
function guard(ok, message) { if (!ok) throw new Error(message); }

// Do not follow symlinks or modify hardlinked files, including a symlinked parent.
function read(name) {
  let parent = root;
  for (const segment of name.split('/').slice(0,-1)) {
    parent = join(parent,segment);
    const info = stat(parent);
    if (!info) return null;
    guard(info.isDirectory(), 'Ожидался каталог без ссылок · '+parent);
  }
  const file = join(root,name);
  const info = stat(file);
  if (!info) return null;
  guard(info.isFile() && info.nlink===1, 'Нужен обычный файл без ссылок · '+name);
  return readFileSync(file);
}

function changes() {
  const raw = read(folder+'races.patch');
  guard(sha(raw)===expected,'Изменён или отсутствует races.patch. Проверь комплект.');
  const patches = raw.toString().split(/(?=^diff --git )/m);
  guard(patches.length===manifest.length,'Неполный комплект файлов.');
  return manifest.map(({name,mode},i) => {
    guard(patches[i].startsWith('diff --git a/'+name+' b/'+name+'\n'),'Неверный путь в патче.');
    return {name, mode, patch:patches[i]};
  });
}

function git(cwd, patch, reverse, check) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('GIT_')));
  env.GIT_CEILING_DIRECTORIES = dirname(cwd);
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = '/dev/null';
  const args = ['apply','--whitespace=nowarn'];
  if (reverse) args.push('--reverse');
  if (check) args.push('--check');
  const r = spawnSync('git',[...args,'-'],{cwd,env,input:patch,encoding:'utf8'});
  if (r.error) throw r.error;
  guard(r.status!==null,'Git не завершил проверку.');
  return r;
}

// Require one unambiguous direction and verify an exact round trip before any
// write. Preserve CRLF, unrelated local changes and the original permission bits.
function evaluate(work, item, input, undo) {
  const {name,mode,patch} = item;
  const file = join(work,name);
  mkdirSync(dirname(file),{recursive:true});
  const text = input?.toString() ?? '';
  const crlf = text.includes('\r\n');
  guard(!input || (Buffer.from(text).equals(input) && !text.includes('\0')),
    'Ожидается текст UTF-8.');
  guard(!text.replaceAll('\r\n','').includes('\r') && !(crlf && /(?<!\r)\n/.test(text)),
    'Смешанные окончания строк.');
  if (input!==null) {
    writeFileSync(file,text.replaceAll('\r\n','\n'),{flag:'wx',mode:stat(join(root,name)).mode & 0o777});
  }
  const result = () => {
    if (!stat(file)) return null;
    const bytes = readFileSync(file);
    return crlf ? Buffer.from(bytes.toString().replaceAll('\n','\r\n')) : bytes;
  };
  const forward = git(work,patch,undo,true);
  const backward = git(work,patch,!undo,true);
  if (!undo && forward.status!==0 && backward.status===0) {
    // For an addition Git may recognise a larger file with local trailing edits.
    // Never claim a different file under the same name as an existing installation.
    if (mode) {
      const match = git(work,patch,true,false);
      guard(match.status===0 && result()===null,'Уже есть другой файл с таким именем.');
      guard(git(work,patch,false,false).status===0 && sha(input)===sha(result()),
        'Существующий файл отличается от поставляемого.');
    }
    return null;
  }
  guard(forward.status===0 && backward.status!==0,
    'Конфликт. '+(forward.stderr.trim().slice(-440) || 'Неоднозначный контекст.'));
  const apply = git(work,patch,undo,false);
  guard(apply.status===0,'Ошибка Git. '+apply.stderr.trim().slice(-440));
  const output = result();
  guard(sha(input)!==sha(output),'Git не преобразовал файл.');
  if (!undo && /\.[cm]?js$/.test(name)) {
    const kind = name.endsWith('.cjs')?'commonjs':'module';
    const syntax = spawnSync(process.execPath,['--input-type='+kind,'--check'],{input:output,encoding:'utf8'});
    guard(syntax.status===0,'Ошибка синтаксиса. '+(syntax.stderr || '').slice(-440));
  }
  const reverse = git(work,patch,!undo,false);
  guard(reverse.status===0 && sha(input)===sha(result()),'Невозможен точный откат.');
  return {name,input,output,permissions:stat(join(root,name))?.mode & 0o777 || (mode==='100755'?0o755:0o644)};
}

function replace(name, input, output, permissions) {
  const path = join(root,name);
  const check = () => guard(sha(read(name))===sha(input),'Во время установки изменён файл · '+name);
  check();
  if (output===null) { unlinkSync(path); return; }
  if (input===null) mkdirSync(dirname(path),{recursive:true});
  const staged = path+'.tmp-'+randomUUID();
  try {
    writeFileSync(staged,output,{flag:'wx',mode:0o600});
    chmodSync(staged,permissions);
    check();
    // link() fails if someone else created a file in the meantime.
    if (input===null) linkSync(staged,path);
    else renameSync(staged,path);
  } finally { rmSync(staged,{force:true}); }
}

function writeAll(plan) {
  const written = [];
  try {
    for (const item of plan) {
      replace(item.name,item.input,item.output,item.permissions);
      written.push(item);
      guard(sha(read(item.name))===sha(item.output),'Не удалось проверить · '+item.name);
    }
  } catch (error) {
    let incomplete = false;
    for (const item of written.reverse()) {
      if (incomplete && item.name===journal) continue;
      try { replace(item.name,item.output,item.input,item.permissions); }
      catch (problem) {
        incomplete = true;
        console.error('Проверь вручную · '+problem.message);
      }
    }
    throw error;
  }
}

function main(work) {
  const [action='--check'] = process.argv.slice(2);
  guard(process.argv.length<=3 && ['--check','--apply','--rollback'].includes(action),
    'Используй --check, --apply или --rollback.');
  guard(realpathSync('.')===root,'Запусти установщик из корня игры, рядом с package.json и src.');
  const undo = action==='--rollback';
  const files = changes();
  const raw = read(journal);
  const state = raw ? JSON.parse(raw.toString()) : {sha:expected,files:{}};
  const digest = s => typeof s==='string' && /^[a-f0-9]{64}$/.test(s);
  guard(state?.sha===expected && state.files && !Array.isArray(state.files)
    && typeof state.files==='object' && Object.entries(state.files).every(([name,r])=>{
      const item = files.find(f=>f.name===name);
      return item && r && digest(r.after) && (item.mode ? r.before===null : digest(r.before));
    }), 'Журнал от другой версии или повреждён · '+journal);
  if (undo && !raw) {
    console.log('Нет изменений этого установщика. Файлы оставлены на месте.');
    return;
  }
  if (!undo) {
    const needed = ['package.json','src/main.js','src/flight/picker.js','src/flight/session.js',
      'src/fleet/specs.js','src/savok/world.js','src/savok/courses.js','src/savok/trials.js',
      'src/savok/raceGates.js','map-editor/src/race/course.js','map-editor/src/race/timer.js',
      'src/luzhniki/world.js','src/luzhniki/entry.js','src/luzhniki/posters.js'];
    const missing = needed.filter(name=>!read(name)?.length);
    guard(!missing.length, 'Нужны карты «Савок» с гонками и «Лужники». Проверь файлы · '+missing.join(', '));
  }
  console.log('Корень игры · '+root);
  const plan = [], conflicts = [];
  for (const item of files) {
    const {name} = item;
    const record = state.files[name];
    if (undo && !record) continue;
    try {
      const input = read(name);
      const current = sha(input);
      if (record && current===(undo ? record.before : record.after)) continue;
      if (record) guard(current===(undo ? record.after : record.before),
        'Файл изменился после установки. Сначала сверить локальные правки.');
      const change = evaluate(work,item,input,undo);
      if (!change) {
        guard(!record,'Исходная версия больше не совпадает с журналом.');
        continue;
      }
      const hash = sha(change.output);
      if (record) guard(hash===(undo ? record.before : record.after),'Невозможно восстановить исходные байты.');
      else state.files[name] = {before:current,after:hash};
      plan.push(change);
    } catch (error) {
      if (error.code==='ENOENT' && error.syscall?.includes('git')) throw new Error('Для установки нужен Git.');
      conflicts.push(name+' · '+error.message);
    }
  }
  guard(!conflicts.length,'Ничего не записано.\n'+conflicts.join('\n'));
  if (!undo && !plan.length) {
    console.log('Гонки уже подключены. Изменений нет. Проверь сборку и адрес игры.');
    return;
  }
  for (const item of plan) console.log((undo?'↶ ':item.input===null?'+ ':'~ ')+item.name);
  if (action==='--check') {
    console.log('Патч совместим. Файлов к обновлению · '+plan.length+'. Изменений на диске нет.');
    return;
  }
  const log = {name:journal,input:raw,output:undo?null:Buffer.from(JSON.stringify(state,null,2)+'\n'),permissions:0o600};
  writeAll(undo ? [...plan,log] : [log,...plan]);
  console.log((undo?'Откат выполнен':'Гонки установлены')+' · '+plan.length+' файлов. Выполни npm run build.');
}

const work = mkdtempSync(join(realpathSync(tmpdir()),'quadro-stadium-races-'));
try { main(work); }
catch (error) { console.error(error.message); process.exitCode = 1; }
finally { rmSync(work,{force:true,recursive:true}); }
