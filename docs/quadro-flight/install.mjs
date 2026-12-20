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

const kit = 'docs/quadro-flight';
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
function music() {
  const name = 'Slipstream.wav';
  const from = kit + '/' + name, to = 'src/music/' + name;
  const manifest = JSON.parse(text(kit + '/hashes.json'));
  const digest = hash(from), old = hash(to);
  ensure(digest && digest === manifest[name], 'Не совпала контрольная сумма ' + from + '. Распакуйте полный архив.');
  ensure(!old || digest === old, 'Обнаружена другая версия ' + to + '. Сохраните местную копию и сравните файл с комплектом.');
  return { from, to, digest: undo ? null : digest, old };
}
function plan() {
  ensure(args.every(a => ['--check', '--undo'].includes(a)) && new Set(args).size === args.length,
    'Команда запуска — node docs/quadro-flight/install.mjs [--check] [--undo]');
  process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
  const repo = git(['rev-parse', '--show-prefix']);
  ensure(repo.status === 0 && !repo.stdout.trim() && hash('package.json'),
    'Распакуйте комплект в корень Git-клона симулятора рядом с package.json.');
  // If the supplied standalone player was installed, only replace its two
  // entry-point lines. The original module stays intact for a clean rollback.
  const entry = text('src/start.js');
  const bridge = entry.includes('QUADRO-FLIGHT-LEGACY') || entry.includes('QUADRO-MENU-MUSIC');
  ensure(bridge || !/installMenuMusic|menu-music\/music\.js/.test(entry),
    'Обнаружено нестандартное подключение музыки. Сравните src/start.js с music-bridge.patch.');
  if (!undo) ensure(hash('src/ui/MainMenu.js') && hash('map-editor/src/model.js') &&
    hash('map-editor/src/race/course.js') && hash('src/osd/editor.js'),
    'Сначала установите главное меню, редактор карт, гоночные элементы и OSD для QUADRO.TEAM SIM.');

  const wav = music();
  let patch = text(kit + '/flight.patch');
  if (bridge) {
    const parts = patch.split(/(?=^diff --git )/m);
    const i = parts.findIndex(s => s.startsWith('diff --git a/src/start.js b/src/start.js\n'));
    ensure(i >= 0, 'Нет изменений для src/start.js.');
    parts[i] = text(kit + '/music-bridge.patch');
    patch = parts.join('');
    console.log('Учтена предыдущая установка QUADRO-Menu-Music.');
  }
  const report = git(['apply', '--numstat', '-z'], patch);
  ensure(report.status === 0 && report.stdout, 'Ошибка чтения flight.patch. ' + report.stderr);
  const files = report.stdout.split('\0').filter(Boolean).map(row => {
    const [add, del, to] = row.split('\t');
    const allowed = /^(?:index\.html|vite\.config\.js|(?:src|tests|map-editor)\/(?:[\w-]+\/)*[\w.-]+\.(?:html|css|js|mjs))$/.test(to);
    const header = 'diff --git a/' + to + ' b/' + to + '\n';
    ensure(allowed && /^\d+$/.test(add) && /^\d+$/.test(del) && patch.includes(header),
      'Неожиданный путь в flight.patch.');
    return { to, old: hash(to), added: patch.includes(header + 'new file mode 100644\n') };
  });
  const targets = new Set(files.map(e => e.to.toLowerCase()));
  ensure(targets.size === files.length &&
    ['src/main.js', 'src/start.js', 'src/music/music.js', 'map-editor/src/race/timer.js'].every(p => targets.has(p)) &&
    !/^(?:deleted file mode|new file mode (?!100644)|old mode|rename from|copy from)/m.test(patch),
    'Проверьте состав flight.patch. Нужен полный комплект обновления.');
  const forward = git(['apply', '--check'], patch);
  const reverse = git(['apply', '--reverse', '--check'], patch);
  const installed = reverse.status === 0;
  ensure(installed !== (forward.status === 0),
    'Конфликт местных правок. Сравните файлы с flight.patch.\n' + (undo ? reverse : forward).stderr.trim());
  ensure(Boolean(wav.old) === installed, 'Установка неполная. Сверьте src/music/Slipstream.wav и изменения из flight.patch.');
  console.log('Проверено текстовых файлов — ' + files.length + '. Контрольная сумма Slipstream.wav совпала.');
  return installed === undo ? { patch, files, wav } : null;
}

function apply({ patch, files, wav }) {
  const temp = mkdtempSync('.quadro-flight-');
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
    for (const { from, to, old, digest } of (undo ? [...files, wav] : [wav, ...files])) {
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
  if (undo) for (const dir of ['src/music', 'src/flight']) {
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
      'Готово. Запустите npm run dev и нажмите «Полёт».');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
