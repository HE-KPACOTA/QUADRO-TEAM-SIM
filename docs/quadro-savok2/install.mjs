#!/usr/bin/env node
// Рабочие файлы сначала собираются в отдельной папке. Индекс Git не меняется.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmdirSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const undo = args.includes('--undo'), check = args.includes('--check');
const folder = 'docs/quadro-savok2/', receipt = folder + 'installed.json';
const flight = ['src/flight/picker.js', 'src/flight/picker.css', 'src/flight/session.js'];
const tests = ['tests/unit/savok.test.js', 'tests/browser/savok.spec.js'];
const oldMap = ['autos', 'entry', 'fences', 'ground', 'houses', 'life', 'light', 'load',
  'paint', 'plan', 'posters', 'sport', 'street', 'trees', 'walls', 'world'].map(s => 'src/savok/' + s + '.js');
const original = [...flight, ...tests, ...oldMap];
const stat = p => lstatSync(p, { throwIfNoEntry: false });
const copy = (a,b) => copyFileSync(a, b, constants.COPYFILE_EXCL);
const digest = data => data === null ? null : createHash('sha256').update(data).digest('hex');
const hash = path => digest(read(path));
function ensure(ok, why) { if (!ok) throw Error(why); }
function git(args, input) {
  const result = spawnSync('git', ['-c', 'apply.ignoreWhitespace=no', ...args], { input, encoding:'utf8' });
  if (result.error) throw Error('Не удалось запустить Git. ' + result.error.message);
  return result;
}

function parents(path, created) {
  const dir = dirname(path);
  if (dir === '.') return;
  parents(dir, created);
  const info = stat(dir);
  if (!info && created) {
    mkdirSync(dir);
    created.push(dir);
  } else ensure(!info || info.isDirectory(), 'Нужна обычная папка без перенаправления — ' + dir);
}
function read(path) {
  parents(path);
  const info = stat(path);
  if (!info) return null;
  ensure(info.isFile(), 'Нужен обычный файл без перенаправления — ' + path);
  return readFileSync(path);
}

function inspect(name) {
  const patch = read(folder + name + '.patch')?.toString('utf8');
  ensure(patch, 'Не найден файл ' + name + '.patch');
  const report = git(['apply','--numstat','-z'], patch);
  ensure(!report.status && report.stdout &&
    !/^(?:deleted file mode|new file mode (?!100644)|old mode|rename from|copy from|GIT binary patch)/m.test(patch),
    'Проверьте состав ' + name + '.patch. ' + report.stderr);
  const files = report.stdout.split('\0').filter(Boolean).map(row => {
    const [add,del,to,extra] = row.split('\t');
    const header = 'diff --git a/' + to + ' b/' + to + '\n';
    ensure(extra === undefined && /^\d+$/.test(add) && /^\d+$/.test(del) && patch.includes(header)
      && (original.includes(to) || /^src\/savok\/[\w-][\w.-]*\.js$/.test(to)),
    'Неожиданный путь в ' + name + '.patch.');
    const added = patch.includes(header + 'new file mode 100644\n');
    ensure(added !== (name === 'full' ? flight : original).includes(to), 'Неожиданный тип изменения — ' + to);
    return { to, old:hash(to), added };
  });
  const targets = new Set(files.map(e => e.to.toLowerCase()));
  ensure(targets.size === files.length && files.some(e => e.to.startsWith('src/savok/')) &&
    (name !== 'full' || original.every(p => targets.has(p))), 'Неполный комплект ' + name + '.patch.');
  return { name, patch, files };
}

function plan() {
  ensure(args.every(a => ['--check','--undo'].includes(a)) && new Set(args).size === args.length,
    'Запуск — node docs/quadro-savok2/install.mjs [--check] [--undo]');
  process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
  const repo = git(['rev-parse','--show-prefix']);
  ensure(!repo.status && !repo.stdout.trim() && hash('package.json'),
    'Распакуйте архив в корень Git-клона симулятора рядом с package.json.');
  ensure(flight.every(hash), 'Нужно обновление QUADRO Flight с выбором карты перед полётом.');
  const raw = read(receipt);
  const state = raw && JSON.parse(raw.toString('utf8'));
  const full = inspect('full'), update = inspect('update');
  const all = new Set(full.files.map(e => e.to));
  ensure(update.files.every(e => all.has(e.to)) &&
    full.files.every(e => original.includes(e.to) || update.files.some(x => x.to === e.to)),
    'Состав full.patch и update.patch расходится.');
  if (raw) {
    ensure(state?.version === 2 && ['full','update'].includes(state.source),
      'Повреждена запись установки ' + receipt);
    const task = state.source === 'full' ? full : update;
    ensure(state.patch === digest(task.patch), 'Патч отличается от установленного. Нужен прежний комплект.');
    for (const e of task.files) {
      ensure(e.old && e.old === state.files?.[e.to]?.after, 'После установки изменён файл ' + e.to +
        '. Сохраните изменения отдельно и сравните с установленной версией. Рабочая копия не изменена.');
    }
    if (!undo) {
      ensure(full.files.every(e => e.old), 'Отсутствует часть установленной карты.');
      return null;
    }
    return { ...task, state, origin:digest(raw) };
  }

  const upgrade = oldMap.some(hash) || tests.some(hash);
  const task = upgrade ? update : full;
  if (upgrade) {
    const missing = original.filter(p => !hash(p));
    ensure(!missing.length, 'Предыдущая версия неполна. Отсутствуют файлы — ' + missing.join(', '));
    ensure(flight.every(path => read(path).toString('utf8').includes(path.endsWith('.css') ? '#qf-city' : 'savok')),
      'Не найдены подключения первой версии карты в QUADRO Flight.');
    if (full.files.every(e => e.old) && [update,full].some(t =>
      !git(['apply','--reverse','--check','--whitespace=nowarn'], t.patch).status)) {
      ensure(!undo, 'Карта уже установлена, но отсутствует ' + receipt + '. Автоматический откат невозможен.');
      return null;
    }
  }
  for (const f of task.files) ensure(Boolean(f.old) !== f.added, 'Конфликт файлов — ' + f.to);
  const test = git(['apply','--check','--whitespace=nowarn'], task.patch);
  ensure(!test.status, 'Конфликт с ' + task.name + '.patch. Рабочая копия не изменена.\n' + test.stderr.trim());
  return undo ? null : { ...task, origin:null };
}

function prepare({ name, patch, files, state, origin }, temp) {
  for (const e of files) {
    e.from = temp + '/' + e.to;
    mkdirSync(dirname(e.from), { recursive:true });
    if (e.old) copy(e.to, e.from);
  }
  const result = git(['apply','--whitespace=nowarn',...(undo ? ['--reverse'] : []),'--directory=' + temp], patch);
  ensure(!result.status, 'Ошибка подготовки обновления. ' + result.stderr);
  const next = { version:2, source:name, patch:digest(patch), files:{} };
  for (const e of files) {
    e.after = hash(e.from);
    ensure(Boolean(e.after) === !(undo && e.added), 'Неожиданный результат для ' + e.to);
    if (undo) ensure(state.files[e.to].before === e.after, 'Не удаётся точно восстановить файл ' + e.to);
    next.files[e.to] = { before:e.old, after:e.after };
  }
  const from = temp + '/receipt.json';
  if (!undo) writeFileSync(from, JSON.stringify(next,null,2) + '\n', { flag:'wx' });
  return [...files, { to:receipt, old:origin, from, after:hash(from) }];
}

function apply(task) {
  const temp = mkdtempSync('.quadro-savok2-'), changes = [], dirs = [];
  let keep = false;
  try {
    const writes = prepare(task,temp);
    console.log('Патч ' + task.name + '.patch, проверено файлов — ' + task.files.length + '.');
    if (check) return;
    for (const { from, to, old, after } of writes) {
      parents(to,dirs);
      ensure(hash(to) === old, 'Во время установки изменён файл ' + to);
      const backup = old ? temp + '/original-' + changes.length : null;
      if (backup) renameSync(to,backup);
      const change = { to, backup, after, written:false };
      changes.push(change);
      if (after) {
        copy(from,to);
        change.written = true;
        ensure(hash(to) === after, 'Не удалось проверить ' + to);
      }
    }
  } catch (error) {
    for (const { to, backup, after, written } of changes.reverse()) {
      try {
        if (written && hash(to) === after) unlinkSync(to);
        if (backup) copy(backup,to);
      } catch {
        keep = true;
        console.error('Не удалось автоматически восстановить ' + to);
      }
    }
    for (const dir of dirs.reverse()) {
      try { rmdirSync(dir); } catch { /* Оставляем непустые папки. */ }
    }
    if (keep) console.error('Резервные копии сохранены в ' + temp);
    throw error;
  } finally {
    if (!keep) rmSync(temp,{ recursive:true, force:true });
  }
  if (undo && task.name === 'full') {
    try { rmdirSync('src/savok'); } catch { /* Оставляем посторонние файлы. */ }
  }
}

try {
  const task = plan();
  if (!task) console.log(undo ? 'Обновление «Савок 2» не установлено.' : 'Карта «Савок 2» уже установлена.');
  else {
    apply(task);
    if (check) console.log('Проверка пройдена. Файлы проекта не изменены.');
    else console.log(undo ? 'Восстановлена версия до установки «Савка 2».' :
      'Готово. Запустите npm run dev и откройте «Полёт» → «Савок» → «Свободный полёт».');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
