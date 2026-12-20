// QUADRO.TEAM SIM · Ангар PRO v8. Offline. git merge-file runs only against scratch copies.
import {
  chmodSync, linkSync, mkdtempSync, rmSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync,
  rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = 'docs/quadro-hangar-v8/';
const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '../..'));
const manifestHash = 'f52d246fc9b48b1f2cc1b6dad1827860a40ac8f26f4cee638df0a8ea7969fa49';
const backup = folder+'.hangar-backup.json';
const lock = folder+'.hangar.lock';
const digest = data => data === null ? null : createHash('sha256').update(data).digest('hex');
const stat = p => lstatSync(p, { throwIfNoEntry:false });
const parentNames = name => {
  const segments = name.split('/');
  return segments.slice(0, -1).map((_, i) => segments.slice(0, i+1).join('/'));
};
function requireTrue(ok, detail) {
  if (!ok) throw new Error(detail);
}

// Never follow directory symlinks or change linked files in the project.
function read(name) {
  for (const dir of parentNames(name)) {
    const info = stat(join(root, dir));
    if (!info) return null;
    requireTrue(info.isDirectory(), 'Ожидался каталог без ссылок · '+dir);
  }
  const file = join(root, name);
  const info = stat(file);
  if (!info) return null;
  requireTrue(info.isFile() && info.nlink === 1, 'Нужен обычный файл без ссылок · '+name);
  return readFileSync(file);
}

function normalized(input) {
  if (input === null) return null;
  const text = input.toString();
  const rest = text.replaceAll('\r\n', '');
  requireTrue(Buffer.from(text).equals(input) && !text.includes('\0') && !rest.includes('\r') &&
    !(text.includes('\r\n') && rest.includes('\n')), 'Ожидается UTF-8 с единообразными окончаниями строк LF или CRLF.');
  return text.includes('\r\n') ? Buffer.from(text.replaceAll('\r\n', '\n')) : input;
}

function source(name, hash) {
  const bytes = normalized(read(folder+name));
  requireTrue(bytes && digest(bytes) === hash, 'Комплект неполный или изменён · '+folder+name);
  return bytes;
}

function manifest(action) {
  const m = JSON.parse(source('manifest.json', manifestHash).toString());
  requireTrue(m.format === 'quadro-hangar/8' && m.files.length, 'Неизвестный формат.');
  if (action !== '--rollback') source('hangar.patch', m.patch);
  for (const item of m.files) {
    const n = item.name;
    requireTrue(/^(?:src\/|tests\/|tools\/betaflight\/|map-editor\/src\/race\/guides\.js$|quadro-hangar-v8\.html$|sw\.config\.js$|index\.html$|vite\.config\.js$)/.test(n) &&
      n.split('/').every(part => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(part) &&
        !/^(?:node_modules|runtime|vendor)$/i.test(part)), 'Неверный путь · '+n);
    if (action === '--rollback') continue;
    if (item.before !== null) item.base = source('base/'+n+'.txt', item.before);
    item.output = source('payload/'+n+'.txt', item.after);
  }
  m.files.imports=m.imports;
  return m.files;
}

function checkImports(files, plan) {
  const virtual = new Map(plan.map(item=>[item.name,item.output]));
  const content = name => {
    if (!virtual.has(name)) virtual.set(name,read(name));
    return virtual.get(name);
  };
  const missing=new Set();
  for(const [from,reference,name] of files.imports) {
    if(content(from)?.includes(reference)&&!content(name)?.length) missing.add(from+' → '+name);
  }
  requireTrue(!missing.size,'Не найдены зависимости UI Pro, VideoLink, SITL или профиля. Сверь исходники.\n'+[...missing].join('\n'));
}

function project() {
  const needed = [
    'package.json', 'src/main.js', 'src/fleet/specs.js', 'src/betaflight/flight.js',
    'src/betaflight/videoProfile.js', 'src/betaflight/osd.js',
    'tools/betaflight/bridge.mjs', 'tools/betaflight/engine.mjs',
    'src/workshop/contract.js', 'src/fleet/garage.js', 'tools/betaflight/workshop-load.mjs',
  ];
  const missing = needed.filter(name => !read(name)?.length);
  requireTrue(!missing.length, 'Проверь корень QUADRO, SITL, VideoLink и Мастерскую v4. Отсутствуют файлы · '+missing.join(', '));
  const pkg = JSON.parse(read('package.json').toString());
  requireTrue(pkg.type === 'module' && pkg.dependencies?.three && (pkg.devDependencies?.vite || pkg.dependencies?.vite),
    'Нужен проект QUADRO на Vite и Three.js.');
}

// Compare only user sources and the supplied base. Git never writes to the
// user's checkout or index. Without git, leave a conflict for manual review.
const reviewDir = folder + '.review/';
const unresolved = buf => /^(?:<{7} |>{7} |\|{7} |={7}\s*$)/m.test(buf.toString());
const same = (a,b) => digest(a) === digest(b);
const keepEol = (old,out) => old?.includes('\r\n') ? Buffer.from(out.toString().replaceAll('\n', '\r\n')) : out;
const ru = 'Требуется перенос в .review/resolved/.';
const hex = t => typeof t === 'string' && /^[a-f0-9]{64}$/.test(t);
function merge(f, input) {
  const local = normalized(input);
  if (local && f.base) {
    const dir = mkdtempSync(join(tmpdir(), 'quadro-hangar-'));
    try {
      const trio = { current:local, base:f.base, incoming:f.output };
      for (const [file, text] of Object.entries(trio)) writeFileSync(join(dir,file), text, {flag:'wx', mode:0o600});
      const g = spawnSync('git', ['merge-file','-p','--diff3','-L','current','-L','base','-L','incoming',
        'current','base','incoming'], {cwd:dir, timeout:25000, maxBuffer:64*1024*1024,
        env:{PATH:process.env.PATH,HOME:dir,LANG:'C',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}});
      if (g.status===0 && g.stdout.length && !unresolved(g.stdout)) return {text:g.stdout, kind:'auto'};
      if (g.stdout?.length && unresolved(g.stdout)) return {text:g.stdout, kind:'conflict'};
    } finally { rmSync(dir,{recursive:true,force:true}); }
  }
  const lines = body => body?.length ? body.toString()+(body.at(-1)===10?'':'\n') : '';
  return {kind:'conflict',text:Buffer.from('<<<<<<< current\n'+lines(local)+'||||||| base\n'+
    lines(f.base)+'=======\n'+lines(f.output)+'>>>>>>> incoming\n')};
}

// Only .review/resolved is editable. Save exact snapshots for the input
// checks. Existing work is retained even after a successful install.
function prepare(files) {
  requireTrue(!stat(join(root,reviewDir)), 'Папка .review уже есть. Сохрани ручную работу, повторное создание пропущено.');
  const report={id:manifestHash, files:[]}, updates=[], dirs=new Set();
  function add(name,output) {
    for(const dir of parentNames(name))if(!stat(join(root,dir)))dirs.add(dir);
    updates.push({name,output,input:null,mode:0o600});
  }
  for(const f of files) {
    const input=read(f.name), current=digest(normalized(input));
    if(current===f.after||current===f.before)continue;
    const m=merge(f,input);
    const rec={name:f.name,kind:m.kind,input:digest(input),candidate:digest(m.text)};
    report.files.push(rec);
    if(input!==null)add(reviewDir+'current/'+f.name,input);
    if(f.base)add(reviewDir+'base/'+f.name,f.base);
    add(reviewDir+'incoming/'+f.name,f.output);
    add(reviewDir+'resolved/'+f.name,m.text);
    console.log(m.kind==='auto'?'✓ Автообъединение · '+f.name:'! Перенести вручную · '+f.name);
  }
  if(!report.files.length){console.log('Расхождений нет. Подготовка копий не требуется.');return;}
  add(reviewDir+'report.json',Buffer.from(JSON.stringify(report,null,2)+'\n'));
  apply(updates,[...dirs]);
  console.log('Исходники не изменены. Вноси правки только в '+reviewDir+'resolved/ и повтори --check.');
}
function reviewNotes() {
  const raw=read(reviewDir+'report.json');
  if(!raw)return new Map();
  const review=JSON.parse(raw.toString());
  requireTrue(review.id===manifestHash&&Array.isArray(review.files),'Проверь .review/report.json и версию архива.');
  return new Map(review.files.map(r=>[r.name,r]));
}
function proposed(f,input,review) {
  const rec=review.get(f.name);
  if(!rec){
    const m=merge(f,input);
    requireTrue(m.kind==='auto', 'Конфликт. Запусти --prepare. '+ru);
    return m;
  }
  requireTrue(rec.input===digest(input)&&same(input,read(reviewDir+'current/'+f.name)),
    'Исходник изменился после --prepare. Сохрани .review отдельно и повтори подготовку.');
  const text=normalized(read(reviewDir+'resolved/'+f.name));
  requireTrue(text?.length&&!unresolved(text),ru);
  if(rec.kind==='conflict')requireTrue(!same(normalized(input),text),'Не перенесены изменения для ангара. '+ru);
  return {text,kind:rec.kind==='auto'&&digest(text)===rec.candidate?'auto':'manual'};
}

// The backup stores the exact local bytes (not necessarily the shipped base),
// file modes, a digest for each installed result and a checksum for the journal.
function journal(raw, files) {
  if (!raw) return null;
  const state = JSON.parse(raw.toString());
  const invalid = 'Некорректная резервная копия или другой выпуск · '+backup;
  const {checksum,...body}=state;
  requireTrue(state?.id === manifestHash && Array.isArray(state.records) && state.records.length &&
    Array.isArray(state.dirs) && checksum===digest(JSON.stringify(body)), invalid);
  const records = new Map(), parents = new Set();
  for (const row of state.records) {
    const f = files.find(item => item.name === row.name);
    requireTrue(f && !records.has(f.name) && Number.isInteger(row.mode) && row.mode >= 0 && row.mode <= 0o777 &&
      (row.data===null?row.mode===f.mode:typeof row.data==='string') && hex(row.result), invalid);
    const data = row.data === null ? null : Buffer.from(row.data, 'base64');
    requireTrue(digest(data)===row.input && (row.input===null||hex(row.input)),invalid);
    records.set(f.name, { data, mode:row.mode, result:row.result });
    for (const dir of parentNames(f.name)) parents.add(dir);
  }
  requireTrue(state.dirs.every(d => parents.has(d)) && new Set(state.dirs).size === state.dirs.length, invalid);
  return { records, dirs:state.dirs };
}

function replacements(files, old, action) {
  const plan = [], errors = [], dirs = new Set();
  const review=action==='--rollback'?new Map():reviewNotes();
  for (const f of files) {
    const name = f.name;
    const record = old?.records.get(name);
    try {
      if (action === '--rollback' && !record) continue;
      const input = read(name);
      const mode = input ? stat(join(root, name)).mode & 0o777 : f.mode;
      const current = digest(normalized(input));
      if (record) {
        const original = same(input, record.data);
        const installed = digest(input) === record.result;
        requireTrue(original || installed, 'Файл изменён после установки. Сверь свои правки.');
        if (input) requireTrue(mode === record.mode, 'Изменены права файла после установки.');
        if (action === '--rollback') {
          if (!original) plan.push({name, input, output:record.data, mode:record.mode});
          continue;
        }
        if (installed) continue;
      }
      if (current === f.after) continue;
      let output = f.output, kind='base';
      if(current!==f.before) {
        const proposal=proposed(f,input,review);
        output=proposal.text;kind=proposal.kind;
        if(digest(output)===current&&!record)continue;
      } else if (review.has(name)) throw Error('Исходник изменился после --prepare.');
      requireTrue(action !== '--verify', 'Отличается от установленной версии.');
      requireTrue(!old || record, 'Файл не входил в предыдущую установку. Сверь вручную.');
      output=keepEol(input,output);
      if (record) requireTrue(digest(output) === record.result, 'Версия не совпадает с резервной копией.');
      for (const dir of parentNames(name)) if (!stat(join(root, dir))) dirs.add(dir);
      plan.push({name, input, output, mode, kind});
    } catch (e) {
      errors.push(name+' · '+e.message);
    }
  }
  requireTrue(!errors.length, 'Исходники оставлены без изменений.\n'+errors.join('\n'));
  return {plan, dirs:[...dirs]};
}


function replace({name, input, output, mode}) {
  const file = join(root, name);
  const check = () => {
    requireTrue(digest(read(name)) === digest(input), 'Файл изменился во время операции · '+name);
    if (input) requireTrue((stat(file).mode & 0o777) === mode, 'Изменились права файла · '+name);
  };
  check();
  if (output === null) { unlinkSync(file); return; }
  for (const dir of parentNames(name)) {
    const path = join(root, dir);
    if (!stat(path)) mkdirSync(path);
    requireTrue(stat(path)?.isDirectory(), 'Недоступный каталог · '+dir);
  }
  const tmp = file+'.tmp-'+randomUUID();
  try {
    writeFileSync(tmp, output, {flag:'wx', mode:0o600});
    chmodSync(tmp, mode);
    check();
    if (input === null) linkSync(tmp, file);
    else renameSync(tmp, file);
  } finally {
    if (stat(tmp)) unlinkSync(tmp);
  }
}

function cleanup(dirs) {
  for (const dir of [...dirs].reverse()) {
    try {
      if (parentNames(dir+'/_').every(d => stat(join(root, d))?.isDirectory())) rmdirSync(join(root, dir));
    } catch (e) {
      if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(e.code)) console.warn('Сохранён каталог · '+dir);
    }
  }
}

function apply(updates, dirs) {
  const done = [];
  try {
    for (const item of updates) {
      replace(item);
      done.push(item);
      requireTrue(digest(read(item.name)) === digest(item.output), 'Ошибка записи · '+item.name);
    }
  } catch (error) {
    let incomplete = false;
    for (const item of done.reverse()) {
      if (incomplete && item.name === backup) continue;
      try { replace({...item, input:item.output, output:item.input}); }
      catch (e) {
        console.error('Нужна ручная проверка · '+item.name+' · '+e.message);
        incomplete = true;
      }
    }
    if (!incomplete) cleanup(dirs);
    throw error;
  }
}

function main(action, files) {
  const raw = read(backup);
  const old = journal(raw, files);
  const undo = action === '--rollback';
  if (!undo) project();
  if (action==='--prepare') {
    requireTrue(!old,'Установка уже записана. Проверь --verify.');
    return prepare(files);
  }
  if (undo && !old) {
    console.log('Резервная копия не найдена. Изменений нет.');
    return;
  }
  const {plan, dirs} = replacements(files, old, action);
  if(!undo)checkImports(files, plan);
  if (action === '--verify') {
    console.log('Ангар PRO · проверено файлов '+files.length+'. Содержимое сверено с комплектом и журналом установки.');
    return;
  }
  for (const item of plan) console.log((undo ? '↶ ' : item.kind==='auto'?'~ авто · ':item.kind==='manual'?'~ вручную · ':item.input ? '~ ' : '+ ')+item.name);
  if (action === '--check') {
    console.log('Совместимо. Файлов к обновлению '+plan.length+'. Изменений нет.');
    return;
  }
  if (!undo && !plan.length) {
    console.log('Ангар PRO уже установлен. Изменений нет.');
    return;
  }
  const updates = [...plan];
  if (undo) {
    updates.push({name:backup, input:raw, output:null, mode:stat(join(root,backup)).mode & 0o777});
  } else if (!old) {
    const records = plan.map(f => ({
      name:f.name, mode:f.mode, data:f.input === null ? null : f.input.toString('base64'),
      kind:f.kind, input:digest(f.input), result:digest(f.output),
    }));
    const body={id:manifestHash, records, dirs};
    const bytes = Buffer.from(JSON.stringify({...body,checksum:digest(JSON.stringify(body))}, null, 2)+'\n');
    journal(bytes, files);
    updates.unshift({name:backup, input:null, output:bytes, mode:0o600});
  }
  apply(updates, dirs);
  if (undo) cleanup(old.dirs);
  console.log((undo ? 'Откат выполнен.' : 'Ангар PRO установлен.')+' Изменено файлов '+plan.length+'.');
  if (!undo) console.log('Резервная копия · '+backup);
}

function run() {
  const [action='--check'] = process.argv.slice(2);
  requireTrue(Number(process.versions.node.split('.')[0]) >= 18, 'Требуется Node.js 18 или новее.');
  requireTrue(process.argv.length <= 3 && ['--check','--prepare','--apply','--verify','--rollback'].includes(action),
    'Используй --check, --prepare, --apply, --verify или --rollback.');
  console.log('Корень QUADRO · '+root);
  const files = manifest(action);
  const locked = join(root, lock);
  if (action === '--check' || action === '--verify') {
    requireTrue(!stat(locked), 'Обнаружена активная операция · '+lock);
    main(action, files);
    return;
  }
  try { mkdirSync(locked, {mode:0o700}); }
  catch (e) {
    if (e.code === 'EEXIST') throw new Error('Проверь незавершённую операцию · '+lock);
    throw e;
  }
  try { main(action, files); }
  finally { rmdirSync(locked); }
}

try { run(); }
catch (e) { console.error(e.message); process.exitCode = 1; }
