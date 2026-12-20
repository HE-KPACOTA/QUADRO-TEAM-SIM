// QUADRO.TEAM SIM · VideoLink v4. No network, child processes, Git or npm.
import {
  chmodSync, linkSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync,
  rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = 'docs/quadro-video-v4/';
const root = realpathSync(process.cwd());
const manifestHash = 'a5934a4be55d8ddf400873d8d6ccd7fcceaab38d11226b30b1b428a93f8ee600';
const backup = folder+'.video-v4-backup.json';
const lock = folder+'.video-v4.lock';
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
  requireTrue(m.format === 'quadro-video/4' && m.files.length, 'Неизвестный формат.');
  if (action !== '--rollback') source('video-v4.patch', m.patch);
  const names = new Set();
  for (const item of m.files) {
    const n = item.name;
    requireTrue(/^(?:src|tests|tools\/betaflight)\//.test(n) &&
      /\.(?:js|mjs|ts)$/.test(n) &&
      n.split('/').every(part => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(part) &&
        !/^(?:node_modules|runtime|vendor|dist|build|third[-_]?party|qa-artifacts|coverage|__pycache__|data|cache|caches|profiles|backups|logs|tmp|temp|assets)$/i.test(part)) &&
      !names.has(n.toLowerCase()), 'Неверный или повторный путь · '+n);
    names.add(n.toLowerCase());
    requireTrue([0o644, 0o755].includes(item.mode) && /^[a-f0-9]{64}$/.test(item.after) &&
      (item.before === null || /^[a-f0-9]{64}$/.test(item.before)), 'Проверь манифест · '+n);
    if (Object.hasOwn(item, 'legacy')) {
      const loader = n === 'tools/betaflight/workshop-load.mjs';
      requireTrue(item.before !== null && (loader ? item.legacy === null :
        (/^tools\/betaflight\/(?:bridge|engine|profiles|hd-profile)\.mjs$/.test(n) ||
          ['src/betaflight/videoProfile.js','src/betaflight/osd.js','src/render/Renderer.js'].includes(n)) &&
        typeof item.legacy === 'string' && /^[a-f0-9]{64}$/.test(item.legacy)),
        'Неверная исходная версия моста SITL · '+n);
    }
    if (action === '--rollback') continue;
    if (item.before !== null) source('base/'+n+'.txt', item.before);
    item.output = source('payload/'+n+'.txt', item.after);
  }
  return m.files;
}

function project(files) {
  const needed = [
    'package.json', 'src/main.js', 'src/fleet/specs.js', 'src/betaflight/flight.js',
    'src/betaflight/videoProfile.js', 'src/betaflight/osd.js',
    'tools/betaflight/bridge.mjs', 'tools/betaflight/engine.mjs',
  ];
  if (files.some(f => Object.hasOwn(f, 'legacy'))) needed.push('src/workshop/contract.js', 'src/betaflight/videoShadow.js', 'src/betaflight/videoReceiver.js');
  const missing = needed.filter(name => !read(name)?.length);
  requireTrue(!missing.length, 'Проверь корень QUADRO, SITL и VideoLink v3. Отсутствуют файлы · '+missing.join(', '));
  const pkg = JSON.parse(read('package.json').toString());
  requireTrue(pkg.type === 'module' && pkg.dependencies?.three && (pkg.devDependencies?.vite || pkg.dependencies?.vite),
    'Нужен проект QUADRO на Vite и Three.js.');
}

// A backup owns only files changed by this installer. Validate all restored
// bytes against the original manifest and restrict directory cleanup to their parents.
function baseline(f, hash) {
  return f.before === hash || (Object.hasOwn(f, 'legacy') && f.legacy === hash);
}

function journal(raw, files) {
  if (!raw) return null;
  const state = JSON.parse(raw.toString());
  const invalid = 'Некорректная резервная копия или другой выпуск · '+backup;
  requireTrue(state?.id === manifestHash && Array.isArray(state.records) && state.records.length &&
    Array.isArray(state.dirs), invalid);
  const records = new Map(), parents = new Set();
  for (const row of state.records) {
    const f = files.find(item => item.name === row.name);
    requireTrue(f && !records.has(f.name) && Number.isInteger(row.mode) && row.mode >= 0 && row.mode <= 0o777 &&
      (row.data === null ? baseline(f, null) && row.mode === f.mode : typeof row.data === 'string'), invalid);
    const data = row.data === null ? null : Buffer.from(row.data, 'base64');
    requireTrue(baseline(f, digest(normalized(data))) && [f.after, 'crlf'].includes(row.output), invalid);
    if (row.output === 'crlf') requireTrue(data?.includes('\r\n'), invalid);
    requireTrue(typeof row.result === 'string' && /^[a-f0-9]{64}$/.test(row.result) &&
      (row.output === 'crlf' || row.result === f.after), invalid);
    records.set(f.name, { data, mode:row.mode, result:row.result });
    for (const dir of parentNames(f.name)) parents.add(dir);
  }
  requireTrue(state.dirs.every(d => parents.has(d)) && new Set(state.dirs).size === state.dirs.length, invalid);
  return { records, dirs:state.dirs };
}

function replacements(files, old, action) {
  const plan = [], errors = [], dirs = new Set();
  for (const f of files) {
    const name = f.name;
    const record = old?.records.get(name);
    try {
      if (action === '--rollback' && !record) continue;
      const input = read(name);
      const mode = input ? stat(join(root, name)).mode & 0o777 : f.mode;
      const current = digest(normalized(input));
      if (record) {
        const original = digest(input) === digest(record.data);
        const installed = current === f.after && digest(input) === record.result;
        requireTrue(original || installed, 'Файл изменён после установки. Сверь свои правки.');
        if (input) requireTrue(mode === record.mode, 'Изменены права файла после установки.');
        if (action === '--rollback') {
          if (!original) plan.push({name, input, output:record.data, mode:record.mode});
          continue;
        }
      }
      if (current === f.after) continue;
      requireTrue(action !== '--verify', 'Отличается от установленной версии.');
      requireTrue(!old || record, 'Файл не входил в предыдущую установку. Сверь вручную.');
      requireTrue(baseline(f, current), f.before === null ? 'Файл уже существует и отличается.' :
        input === null ? 'Нет исходного файла.' : 'Исходник отличается от эталона.');
      const crlf = !!input?.includes('\r\n');
      const output = crlf ? Buffer.from(f.output.toString().replaceAll('\n', '\r\n')) : f.output;
      if (record) requireTrue(digest(output) === record.result, 'Версия не совпадает с резервной копией.');
      for (const dir of parentNames(name)) if (!stat(join(root, dir))) dirs.add(dir);
      plan.push({name, input, output, mode, crlf, after:f.after});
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
  if (!undo) project(files);
  if (undo && !old) {
    console.log('Резервная копия не найдена. Изменений нет.');
    return;
  }
  const {plan, dirs} = replacements(files, old, action);
  if (action === '--verify') {
    console.log('VideoLink v4 · проверено файлов '+files.length+'. Содержимое совпадает с комплектом.');
    return;
  }
  for (const item of plan) console.log((undo ? '↶ ' : item.input ? '~ ' : '+ ')+item.name);
  if (action === '--check') {
    console.log('Совместимо. Файлов к обновлению '+plan.length+'. Изменений нет.');
    return;
  }
  if (!undo && !plan.length) {
    console.log('VideoLink v4 уже установлен. Изменений нет.');
    return;
  }
  const updates = [...plan];
  if (undo) {
    updates.push({name:backup, input:raw, output:null, mode:stat(join(root,backup)).mode & 0o777});
  } else if (!old) {
    const records = plan.map(f => ({
      name:f.name, mode:f.mode, data:f.input === null ? null : f.input.toString('base64'),
      output:f.crlf ? 'crlf' : f.after, result:digest(f.output),
    }));
    const bytes = Buffer.from(JSON.stringify({id:manifestHash, records, dirs}, null, 2)+'\n');
    journal(bytes, files);
    updates.unshift({name:backup, input:null, output:bytes, mode:0o600});
  }
  apply(updates, dirs);
  if (undo) cleanup(old.dirs);
  console.log((undo ? 'Откат выполнен.' : 'VideoLink v4 установлен.')+' Изменено файлов '+plan.length+'.');
  if (!undo) console.log('Резервная копия · '+backup);
}

function run() {
  const [action='--check'] = process.argv.slice(2);
  requireTrue(Number(process.versions.node.split('.')[0]) >= 18, 'Требуется Node.js 18 или новее.');
  requireTrue(process.argv.length <= 3 && ['--check','--apply','--verify','--rollback'].includes(action),
    'Используй --check, --apply, --verify или --rollback.');
  console.log('Корень QUADRO · '+root);
  requireTrue(fileURLToPath(import.meta.url) === join(root,folder,'install.mjs') && read(folder+'install.mjs')?.length,
    'Запусти установщик из корня игры, где находятся package.json и src/.');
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
