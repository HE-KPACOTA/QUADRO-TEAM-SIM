#!/usr/bin/env node
// Prepare files away from the worktree targets. Never update the Git index.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmdirSync, rmSync, unlinkSync,
} from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const undo = args.includes('--undo');
const check = args.includes('--check');
const patchPath = 'docs/quadro-tuning/tuning.patch';
const stat = p => lstatSync(p, { throwIfNoEntry: false });
const copy = (a, b) => copyFileSync(a, b, constants.COPYFILE_EXCL);
function ensure(ok, why) { if (!ok) throw Error(why); }
function git(args, input) {
  const result = spawnSync('git', ['-c', 'apply.ignoreWhitespace=no', ...args], { input, encoding: 'utf8' });
  if (result.error) throw Error('Не удалось запустить Git. ' + result.error.message);
  return result;
}

// Reject symlinks even when they point to regular files or directories.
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
function hash(path) {
  const data = read(path);
  return data && createHash('sha256').update(data).digest('hex');
}
function plan() {
  ensure(args.every(a => ['--check', '--undo'].includes(a)) && new Set(args).size === args.length,
    'Команда запуска — node docs/quadro-tuning/install.mjs [--check] [--undo]');
  process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
  const repo = git(['rev-parse', '--show-prefix']);
  ensure(repo.status === 0 && !repo.stdout.trim() && hash('package.json'),
    'Распакуйте комплект в корень Git-клона симулятора рядом с package.json.');
  if (!undo) ensure(hash('src/fleet/catalog.js') && hash('src/fleet/garage.js'),
    'Сначала установите обновление QUADRO Fleet с выбором дрона перед полётом.');

  const patch = read(patchPath)?.toString('utf8');
  ensure(patch, 'Не найден файл ' + patchPath);
  const report = git(['apply', '--numstat', '-z'], patch);
  ensure(report.status === 0 && report.stdout, 'Ошибка чтения tuning.patch. ' + report.stderr);
  const files = report.stdout.split('\0').filter(Boolean).map(row => {
    const [add, del, to, extra] = row.split('\t');
    const allowed = /^(?:index\.html|vite\.config\.js|(?:src|tests|map-editor)\/(?:[\w-]+\/)*[\w-][\w.-]*\.(?:html|css|js|mjs|json))$/.test(to);
    const header = 'diff --git a/' + to + ' b/' + to + '\n';
    ensure(extra === undefined && allowed && /^\d+$/.test(add) && /^\d+$/.test(del) && patch.includes(header),
      'Неожиданный путь в tuning.patch.');
    return { to, old: hash(to), added: patch.includes(header + 'new file mode 100644\n') };
  });
  const targets = new Set(files.map(e => e.to.toLowerCase()));
  ensure(targets.size === files.length &&
    ['src/main.js', 'src/flight/picker.js', 'src/physics/quad.js'].every(p => targets.has(p)) &&
    files.some(f => f.added && f.to.startsWith('src/tune/')) &&
    !/^(?:deleted file mode|new file mode (?!100644)|old mode|rename from|copy from)/m.test(patch),
    'Проверьте состав tuning.patch. Нужен полный комплект обновления.');
  const forward = git(['apply', '--check', '--whitespace=nowarn'], patch);
  const reverse = git(['apply', '--reverse', '--check', '--whitespace=nowarn'], patch);
  const installed = reverse.status === 0;
  ensure(installed !== (forward.status === 0),
    'Конфликт местных правок или неполная установка. Сравните файлы с tuning.patch.\n' +
    (undo ? reverse : forward).stderr.trim());
  ensure(files.every(f => Boolean(f.old) === (installed || !f.added)),
    'Проверьте наличие файлов из tuning.patch. Рабочая копия не изменена.');
  console.log('Проверено текстовых файлов — ' + files.length + '.');
  return installed === undo ? { patch, files } : null;
}

function apply({ patch, files }) {
  const temp = mkdtempSync('.quadro-tuning-');
  const changes = [], dirs = [];
  let keep = false;
  try {
    for (const e of files) {
      e.from = temp + '/' + e.to;
      mkdirSync(dirname(e.from), { recursive: true });
      if (e.old) copy(e.to, e.from);
    }
    const result = git(['apply', '--whitespace=nowarn', ...(undo ? ['--reverse'] : []), '--directory=' + temp], patch);
    ensure(result.status === 0, 'Ошибка подготовки обновления. ' + result.stderr);
    for (const e of files) {
      e.digest = hash(e.from);
      ensure(Boolean(e.digest) === !(undo && e.added), 'Неожиданный результат для ' + e.to);
    }
    for (const { from, to, old, digest } of files) {
      parents(to, dirs);
      ensure(hash(to) === old, 'Во время установки изменён файл ' + to);
      const backup = old ? temp + '/original-' + changes.length : null;
      if (backup) renameSync(to, backup);
      const change = { to, backup, digest, written: false };
      changes.push(change);
      if (digest) {
        copy(from, to);
        change.written = true;
        ensure(hash(to) === digest, 'Не удалось проверить ' + to);
      }
    }
  } catch (error) {
    for (const { to, backup, digest, written } of changes.reverse()) {
      try {
        if (written && hash(to) === digest) unlinkSync(to);
        if (backup) copy(backup, to);
      } catch {
        keep = true;
        console.error('Не удалось автоматически восстановить ' + to);
      }
    }
    for (const dir of dirs.reverse()) {
      try { rmdirSync(dir); } catch { /* Leave non-empty directories alone. */ }
    }
    if (keep) console.error('Резервные копии сохранены в ' + temp);
    throw error;
  } finally {
    if (!keep) rmSync(temp, { recursive: true, force: true });
  }
  if (undo) {
    try { rmdirSync('src/tune'); } catch { /* Keep extra files. */ }
  }
}

try {
  const pending = plan();
  if (!pending) console.log(undo ? 'Обновление уже удалено.' : 'Обновление уже установлено.');
  else if (check) console.log('Проверка пройдена. Файлы не изменены.');
  else {
    apply(pending);
    console.log(undo ? 'Обновление удалено. Профили в браузере сохранены.' :
      'Готово. Запустите npm run dev и откройте настройки выбранного дрона в меню «Полёт».');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
