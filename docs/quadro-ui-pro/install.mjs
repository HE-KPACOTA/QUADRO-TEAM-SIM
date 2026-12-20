// QUADRO.TEAM SIM · UI Pro. No network, child processes, Git or npm.
import {
  chmodSync, linkSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync,
  rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = 'docs/quadro-ui-pro/';
const root = realpathSync(process.cwd());
const manifestHash = 'be47a190597d24a162e4c4d3d2948c3979cc5288b1a63e7569d0530d778711fc';
const backup = folder+'.ui-pro-backup.json';
const lock = folder+'.ui-pro.lock';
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

function normalized(input, binary=false) {
  if (input === null || binary) return input;
  const text = input.toString();
  const rest = text.replaceAll('\r\n', '');
  requireTrue(Buffer.from(text).equals(input) && !text.includes('\0') && !rest.includes('\r') &&
    !(text.includes('\r\n') && rest.includes('\n')), 'Ожидается UTF-8 с единообразными окончаниями строк LF или CRLF.');
  return text.includes('\r\n') ? Buffer.from(text.replaceAll('\r\n', '\n')) : input;
}

function source(name, hash, binary=false) {
  const bytes = normalized(read(folder+name), binary);
  requireTrue(bytes && digest(bytes) === hash, 'Комплект неполный или изменён · '+folder+name);
  return bytes;
}

function manifest(action) {
  const m = JSON.parse(source('manifest.json', manifestHash).toString());
  requireTrue(m.format === 'quadro-ui-pro/1' && m.files.length, 'Неизвестный формат.');
  if (action !== '--rollback') source('ui-pro.patch', m.patch);
  const seen = new Set();
  for (const item of m.files) {
    const n = item.name;
    requireTrue(/^(?:src\/|tests\/|map-editor\/|desktop-mac\/app\/|index\.html$)/.test(n) &&
      n.split('/').every(part => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(part) &&
        !/^(?:node_modules|runtime|vendor|dist|build|coverage|backups?|tmp)$/i.test(part)) &&
      !seen.has(n.toLowerCase()), 'Неверный путь · '+n);
    seen.add(n.toLowerCase());
    requireTrue(item.mode === 0o644 && typeof item.binary === 'boolean' &&
      (item.before === null || /^[a-f0-9]{64}$/.test(item.before)) &&
      /^[a-f0-9]{64}$/.test(item.after), 'Неверная запись · '+n);
    if (action === '--rollback') continue;
    const stored = n+(item.binary ? '.bin' : '.txt');
    if (item.before !== null) source('base/'+stored, item.before, item.binary);
    item.output = source('payload/'+stored, item.after, item.binary);
  }
  return m.files;
}

function project() {
  const needed = [
    'package.json', 'src/main.js', 'src/fleet/specs.js', 'src/betaflight/flight.js',
    'src/betaflight/videoProfile.js', 'src/betaflight/osd.js',
    'tools/betaflight/bridge.mjs', 'tools/betaflight/engine.mjs', 'tools/betaflight/workshop-load.mjs',
    'src/ui/MainMenu.js', 'src/flight/picker.js', 'src/flight/raceSites.js',
    'src/workshop/library.js', 'src/workshop/contract.js', 'src/workshop/lab.js',
    'src/quadroAudio/index.js', 'map-editor/index.html',
  ];
  const missing = needed.filter(name => !read(name)?.length);
  requireTrue(!missing.length, 'Проверь корень QUADRO и наличие SITL, VideoLink v2, трасс и Мастерской 4. Отсутствуют файлы · '+missing.join(', '));
  const pkg = JSON.parse(read('package.json').toString());
  requireTrue(pkg.type === 'module' && pkg.dependencies?.three && (pkg.devDependencies?.vite || pkg.dependencies?.vite),
    'Нужен проект QUADRO на Vite и Three.js.');
}

// A backup owns only files changed by this installer. Validate all restored
// bytes against the original manifest and restrict directory cleanup to their parents.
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
      (f.before === null ? row.data === null && row.mode === f.mode : typeof row.data === 'string'), invalid);
    const data = row.data === null ? null : Buffer.from(row.data, 'base64');
    requireTrue(digest(normalized(data, f.binary)) === f.before && [f.after, 'crlf'].includes(row.output), invalid);
    if (row.output === 'crlf') requireTrue(!f.binary && data?.includes('\r\n'), invalid);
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
      const current = digest(normalized(input, f.binary));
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
      requireTrue(current === f.before, f.before === null ? 'Файл уже существует и отличается.' :
        input === null ? 'Нет исходного файла.' : 'Исходник отличается от эталона.');
      const crlf = !f.binary && !!input?.includes('\r\n');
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
  if (!undo) project();
  if (undo && !old) {
    console.log('Резервная копия не найдена. Изменений нет.');
    return;
  }
  const {plan, dirs} = replacements(files, old, action);
  if (action === '--verify') {
    console.log('UI Pro · проверено файлов '+files.length+'. Содержимое совпадает с комплектом.');
    return;
  }
  for (const item of plan) console.log((undo ? '↶ ' : item.input ? '~ ' : '+ ')+item.name);
  if (action === '--check') {
    console.log('Совместимо. Файлов к обновлению '+plan.length+'. Изменений нет.');
    return;
  }
  if (!undo && !plan.length) {
    console.log('UI Pro уже установлен. Изменений нет.');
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
  console.log((undo ? 'Откат выполнен.' : 'UI Pro установлен.')+' Изменено файлов '+plan.length+'.');
  if (!undo) console.log('Резервная копия · '+backup);
}

function run() {
  const [action='--check'] = process.argv.slice(2);
  requireTrue(Number(process.versions.node.split('.')[0]) >= 18, 'Требуется Node.js 18 или новее.');
  requireTrue(process.argv.length <= 3 && ['--check','--apply','--verify','--rollback'].includes(action),
    'Используй --check, --apply, --verify или --rollback.');
  console.log('Корень QUADRO · '+root);
  requireTrue(read(folder+'install.mjs') && fileURLToPath(import.meta.url) === join(root,folder,'install.mjs'),
    'Запусти установщик из корня игры, где находятся package.json и src/main.js.');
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
