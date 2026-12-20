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
const folder = 'docs/quadro-savok3/', receipt = folder + 'installed.json';
const flight = ['src/flight/picker.js', 'src/flight/picker.css', 'src/flight/session.js'];
const tests = ['tests/unit/savok.test.js', 'tests/browser/savok.spec.js'];
const oldMap = ['autos', 'entry', 'fences', 'ground', 'houses', 'life', 'light', 'load',
  'paint', 'plan', 'posters', 'sport', 'street', 'trees', 'walls', 'world'].map(s => 'src/savok/' + s + '.js');
const markers = ['commerce', 'courtyard', 'playcourt'].map(s => 'src/savok/' + s + '.js');
const v1 = [...flight, ...tests, ...oldMap];
const v2 = [...v1, ...markers];
const stat = p => lstatSync(p, { throwIfNoEntry: false });
const copy = (a,b) => copyFileSync(a, b, constants.COPYFILE_EXCL);
const digest = data => data === null ? null : createHash('sha256').update(data).digest('hex');
const hash = path => digest(read(path));
function ensure(ok, why) { if (!ok) throw Error(why); }
function git(args, input) {
  const result = spawnSync('git', ['-c', 'apply.ignoreWhitespace=no', ...args], {
    input, encoding:'utf8', maxBuffer:16 * 1024 * 1024,
  });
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

// Проверяем и заголовки Git, и перечень файлов, который прочитал сам Git.
// Патчи поставляются в формате git diff -U1 с обычными текстовыми файлами.
function inspect(name, baseline) {
  const patch = read(folder + name + '.patch')?.toString('utf8').replace(/\r\n/g, '\n');
  ensure(patch, 'Не найден файл ' + name + '.patch');
  const report = git(['apply','--numstat','-z'], patch);
  const rows = report.stdout.split('\0').filter(Boolean);
  const chunks = patch.split(/^(?=diff --git )/m);
  ensure(!report.status && rows.length === chunks.length, 'Проверьте состав ' + name + '.patch. ' + report.stderr);
  const files = rows.map((row,i) => {
    const [add,del,to,extra] = row.split('\t');
    ensure(extra === undefined && /^\d+$/.test(add) && /^\d+$/.test(del) &&
      (flight.includes(to) || tests.includes(to) || /^src\/savok\/[\w-][\w.-]*\.js$/.test(to)),
      'Неожиданный путь в ' + name + '.patch.');
    const added = !baseline.includes(to);
    const header = 'diff --git a/' + to + ' b/' + to + '\n' + (added ? 'new file mode 100644\n' : '');
    const lines = chunks[i].slice(header.length).split('\n', 4);
    ensure(chunks[i].startsWith(header) &&
      (added ? /^index 0+\.\.[a-f0-9]+$/ : /^index [a-f0-9]+\.\.[a-f0-9]+ 100644$/).test(lines[0]) &&
      lines[1] === '--- ' + (added ? '/dev/null' : 'a/' + to) && lines[2] === '+++ b/' + to &&
      lines[3]?.startsWith('@@ '), 'Неожиданный тип изменения — ' + to);
    return { to, old:hash(to), added };
  });
  const targets = new Set(files.map(e => e.to));
  ensure(new Set(files.map(e => e.to.toLowerCase())).size === files.length &&
    files.some(e => e.to.startsWith('src/savok/')) &&
    (name !== 'full' || v2.every(p => targets.has(p))), 'Неполный комплект ' + name + '.patch.');
  return { name, patch, files, baseline, targets };
}

function plan() {
  ensure(args.every(a => ['--check','--undo'].includes(a)) && new Set(args).size === args.length,
    'Запуск — node docs/quadro-savok3/install.mjs [--check] [--undo]');
  process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
  const repo = git(['rev-parse','--show-prefix']);
  ensure(!repo.status && !repo.stdout.trim() && hash('package.json'),
    'Распакуйте архив в корень Git-клона симулятора рядом с package.json.');
  ensure(flight.every(hash), 'Нужно обновление QUADRO Flight с выбором карты перед полётом.');
  const raw = read(receipt);
  const state = raw && JSON.parse(raw.toString('utf8'));
  const full = inspect('full', flight);
  const fromV1 = inspect('from-v1', v1), fromV2 = inspect('from-v2', v2);
  const variants = [fromV2, fromV1, full];
  for (const delta of [fromV1, fromV2]) {
    ensure(delta.files.every(e => full.targets.has(e.to)) &&
      full.files.every(e => delta.baseline.includes(e.to) || delta.targets.has(e.to)),
      'Состав full.patch и ' + delta.name + '.patch расходится.');
  }
  if (raw) {
    const task = variants.find(t => t.name === state?.source);
    ensure(state?.version === 3 && task, 'Повреждена запись установки ' + receipt);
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

  const present = new Set(full.files.filter(e => e.old).map(e => e.to));
  const has = p => present.has(p);
  const task = markers.some(has) ? fromV2 : oldMap.some(has) || tests.some(has) ? fromV1 : full;
  if (task !== full) {
    const missing = task.baseline.filter(p => !has(p));
    ensure(!missing.length, 'Предыдущая версия неполна. Отсутствуют файлы — ' + missing.join(', '));
    ensure(flight.every(path => read(path).toString('utf8').includes(path.endsWith('.css') ? '#qf-city' : 'savok')),
      'Не найдены подключения карты в QUADRO Flight.');
    if (full.files.every(e => e.old) && variants.some(t =>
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
  const next = { version:3, source:name, patch:digest(patch), files:{} };
  for (const e of files) {
    e.after = hash(e.from);
    ensure(Boolean(e.after) === !(undo && e.added), 'Неожиданный результат для ' + e.to);
    if (undo) ensure(state.files[e.to].before === e.after, 'Не удаётся точно восстановить файл ' + e.to);
    next.files[e.to] = { before:e.old, after:e.after };
  }
  // До записи в проект проверяем точное восстановление исходников,
  // включая собственные изменения пользователя вне затронутых фрагментов.
  if (!undo) {
    const proof = temp + '/undo';
    for (const e of files) {
      mkdirSync(dirname(proof + '/' + e.to), { recursive:true });
      copy(e.from, proof + '/' + e.to);
    }
    const result = git(['apply','--reverse','--whitespace=nowarn','--directory=' + proof], patch);
    ensure(!result.status, 'Не удаётся проверить откат. ' + result.stderr);
    for (const e of files) ensure(hash(proof + '/' + e.to) === e.old, 'Откат изменил бы файл ' + e.to);
  }
  const from = temp + '/receipt.json';
  if (!undo) writeFileSync(from, JSON.stringify(next,null,2) + '\n', { flag:'wx' });
  return [...files, { to:receipt, old:origin, from, after:hash(from) }];
}

function apply(task) {
  const temp = mkdtempSync('.quadro-savok3-'), changes = [], dirs = [];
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
  if (!task) console.log(undo ? 'Обновление «Савок 3.0» не установлено.' : 'Карта «Савок 3.0» уже установлена.');
  else {
    apply(task);
    if (check) console.log('Проверка пройдена. Файлы проекта не изменены.');
    else console.log(undo ? 'Восстановлена исходная версия проекта до установки карты «Савок 3.0».' :
      'Готово. Запустите npm run dev и откройте «Полёт» → «Савок» → «Свободный полёт».');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
