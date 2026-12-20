#!/usr/bin/env node
// Stage the text patch in a private directory. Never touch the Git index.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmdirSync, rmSync, unlinkSync,
} from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const kit = 'docs/quadro-fleet';
const args = process.argv.slice(2);
const undo = args.includes('--undo');
const check = args.includes('--check');
const stat = p => lstatSync(p, { throwIfNoEntry: false });
const copy = (a, b) => copyFileSync(a, b, constants.COPYFILE_EXCL);
function ensure(ok, why) { if (!ok) throw Error(why); }
function git(args, input) {
  const result = spawnSync('git', args, { input, encoding: 'utf8' });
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
function text(path) {
  const data = read(path);
  ensure(data, 'Не найден файл ' + path);
  return data.toString('utf8');
}
function images() {
  const expected = new Set(['void', 'solovey', 'type-r', 'moth26', 'pyro', 'vader']);
  const list = JSON.parse(text(kit + '/hashes.json'));
  ensure(list && Object.keys(list).length === expected.size, 'В hashes.json должны быть перечислены шесть фотографий.');
  return Object.entries(list).map(([name, digest]) => {
    const slug = /^images\/([a-z0-9-]+)\.(?:jpg|png)$/.exec(name)?.[1];
    ensure(expected.delete(slug) && /^[a-f0-9]{64}$/.test(digest), 'Проверьте запись в hashes.json — ' + name);
    const from = kit + '/' + name, to = 'src/fleet/' + name;
    ensure(hash(from) === digest, 'Не совпала контрольная сумма ' + from + '. Распакуйте полный архив.');
    const old = hash(to);
    ensure(!old || old === digest, 'Сохраните местные изменения в ' + to + ' перед обновлением.');
    return { from, to, digest: undo ? null : digest, old };
  });
}
function plan() {
  ensure(args.every(a => ['--check', '--undo'].includes(a)) && new Set(args).size === args.length,
    'Команда запуска — node docs/quadro-fleet/install.mjs [--check] [--undo]');
  process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
  const repo = git(['rev-parse', '--show-prefix']);
  ensure(repo.status === 0 && !repo.stdout.trim() && hash('package.json'),
    'Распакуйте комплект в корень Git-клона симулятора рядом с package.json.');
  if (!undo) ensure(hash('src/flight/picker.js') && hash('src/flight/session.js') && hash('src/drone/DroneModel.js'),
    'Сначала установите обновление QUADRO Flight с выбором карты и режима полёта.');

  const photos = images();
  const patch = text(kit + '/fleet.patch');
  const report = git(['apply', '--numstat', '-z'], patch);
  ensure(report.status === 0 && report.stdout, 'Ошибка чтения fleet.patch. ' + report.stderr);
  const files = report.stdout.split('\0').filter(Boolean).map(row => {
    const [add, del, to] = row.split('\t');
    const allowed = /^(?:index\.html|vite\.config\.js|(?:src|tests|map-editor)\/(?:[\w-]+\/)*[\w.-]+\.(?:html|css|js|mjs))$/.test(to);
    const header = 'diff --git a/' + to + ' b/' + to + '\n';
    ensure(allowed && /^\d+$/.test(add) && /^\d+$/.test(del) && patch.includes(header),
      'Неожиданный путь в fleet.patch.');
    return { to, old: hash(to), added: patch.includes(header + 'new file mode 100644\n') };
  });
  const targets = new Set(files.map(e => e.to.toLowerCase()));
  ensure(targets.size === files.length &&
    ['src/main.js', 'src/flight/picker.js', 'src/drone/dronemodel.js'].every(p => targets.has(p)) &&
    !/^(?:deleted file mode|new file mode (?!100644)|old mode|rename from|copy from)/m.test(patch),
    'Проверьте состав fleet.patch. Нужен полный комплект обновления.');
  const forward = git(['apply', '--check'], patch);
  const reverse = git(['apply', '--reverse', '--check'], patch);
  const installed = reverse.status === 0;
  ensure(installed !== (forward.status === 0),
    'Конфликт местных правок. Сравните файлы с fleet.patch.\n' + (undo ? reverse : forward).stderr.trim());
  ensure(photos.every(p => Boolean(p.old) === installed),
    'Установка неполная. Сверьте src/fleet/images и изменения из fleet.patch.');
  console.log('Проверено текстовых файлов — ' + files.length + '. Контрольные суммы шести фотографий совпали.');
  return installed === undo ? { patch, files, photos } : null;
}

function apply({ patch, files, photos }) {
  const temp = mkdtempSync('.quadro-fleet-');
  const changes = [], dirs = [];
  let keep = false;
  try {
    for (const e of files) {
      e.from = temp + '/' + e.to;
      mkdirSync(dirname(e.from), { recursive: true });
      if (e.old) copy(e.to, e.from);
    }
    const result = git(['apply', ...(undo ? ['--reverse'] : []), '--directory=' + temp], patch);
    ensure(result.status === 0, 'Ошибка подготовки обновления. ' + result.stderr);
    for (const e of files) {
      e.digest = hash(e.from);
      ensure(Boolean(e.digest) === !(undo && e.added), 'Неожиданный результат для ' + e.to);
    }
    for (const { from, to, old, digest } of (undo ? [...files, ...photos] : [...photos, ...files])) {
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
  if (undo) for (const dir of ['src/fleet/images', 'src/fleet']) {
    try { rmdirSync(dir); } catch { /* Keep extra files. */ }
  }
}

try {
  const pending = plan();
  if (!pending) console.log(undo ? 'Обновление уже удалено.' : 'Обновление уже установлено.');
  else if (check) console.log('Проверка пройдена. Файлы не изменены.');
  else {
    apply(pending);
    console.log(undo ? 'Обновление удалено. Настройки браузера сохранены.' :
      'Готово. Запустите npm run dev и выберите дрон в меню «Полёт».');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
