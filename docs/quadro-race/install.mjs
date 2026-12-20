// Run from any directory. The working tree and the Git index stay separate.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmdirSync, rmSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = 'docs/quadro-race';
const dest = 'map-editor/src/race/glb';
const patch = src + '/editor.patch';
const checkOnly = process.argv[2] === '--check';
const stat = p => lstatSync(p, { throwIfNoEntry: false });
const sha = p => createHash('sha256').update(readFileSync(p)).digest('hex');
const copy = (a, b) => copyFileSync(a, b, constants.COPYFILE_EXCL);
function requireThat(ok, message) { if (!ok) throw new Error(message); }
function git(...args) {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  if (result.error) throw new Error('Не удалось запустить Git. ' + result.error.message);
  return result;
}

// Inspect parents as well, so a link cannot redirect writes outside the project.
function parents(path, created) {
  const parent = dirname(path);
  if (parent === '.') return;
  parents(parent, created);
  const info = stat(parent);
  if (!info && created) {
    mkdirSync(parent);
    created.push(parent);
  } else requireThat(!info || info.isDirectory(), 'Ожидалась папка без перенаправления — ' + parent);
}
function fingerprint(path) {
  parents(path);
  const info = stat(path);
  if (!info) return null;
  requireThat(info.isFile(), 'Ожидался обычный файл — ' + path);
  return sha(path);
}

function inspect() {
  requireThat(process.argv.length === (checkOnly ? 3 : 2), 'Допустим единственный параметр --check.');
  process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
  const repo = git('rev-parse', '--show-prefix');
  requireThat(repo.status === 0 && !repo.stdout.trim() && stat('package.json')?.isFile(),
    'Распакуй архив в корень Git-клона симулятора рядом с package.json.');
  requireThat(fingerprint('map-editor/src/editor.js') && fingerprint('map-editor/index.html'),
    'Не найден установленный редактор. Сначала установи QUADRO-Map-Editor.');
  requireThat(fingerprint(patch) && fingerprint(src + '/hashes.json'),
    'Пакет неполный. Проверь распаковку папки docs/quadro-race.');

  const manifest = JSON.parse(readFileSync(src + '/hashes.json', 'utf8'));
  const names = Object.keys(manifest).sort();
  requireThat(names.length === 42, 'В hashes.json должны быть перечислены 42 модели GLB.');
  const models = [];
  for (const [i, name] of names.entries()) {
    const hash = manifest[name];
    requireThat(/^\d\d-[a-z0-9-]+\.glb$/.test(name) && +name.slice(0, 2) === i + 1 &&
      typeof hash === 'string' && /^[a-f0-9]{64}$/i.test(hash), 'Проверь запись в hashes.json — ' + name);
    const from = src + '/glb/' + name, to = dest + '/' + name;
    const digest = fingerprint(from);
    requireThat(digest === hash.toLowerCase(), 'Модель отсутствует или повреждена — ' + from);
    const old = fingerprint(to);
    requireThat(!old || old === digest, 'Уже есть отличающаяся модель — ' + to);
    if (!old) models.push({ from, to, digest, old });
  }

  const report = git('apply', '--numstat', '-z', patch);
  requireThat(report.status === 0 && report.stdout, 'Не удалось прочитать editor.patch. ' + report.stderr);
  const files = report.stdout.split('\0').filter(Boolean).map(line => {
    const [add, del, to] = line.split('\t');
    requireThat(/^\d+$/.test(add) && /^\d+$/.test(del) &&
      /^map-editor\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:html|css|m?js|json)$/i.test(to),
      'В editor.patch обнаружен неожиданный путь. Проверь пакет.');
    return { to, old: fingerprint(to) };
  });
  const forward = git('apply', '--check', patch);
  if (forward.status === 0) return { files, models };
  if (git('apply', '--reverse', '--check', patch).status === 0) return { files: [], models };
  throw new Error('Патч не совпал с местными файлами. ' + forward.stderr.trim());
}

function install({ files, models }) {
  // First build the exact result in an isolated tree. git apply never writes to
  // the live editor. Keep originals in this same filesystem until verification.
  const temp = mkdtempSync('.quadro-race-');
  const changes = [], dirs = [];
  let keep = false;
  try {
    if (files.length) {
      for (const entry of files) {
        entry.from = temp + '/' + entry.to;
        mkdirSync(dirname(entry.from), { recursive: true });
        if (entry.old) copy(entry.to, entry.from);
      }
      const result = git('apply', '--directory=' + temp, patch);
      requireThat(result.status === 0, 'Не удалось собрать обновление. ' + result.stderr.trim());
      for (const entry of files) {
        entry.digest = fingerprint(entry.from);
        requireThat(entry.digest, 'В пакете не найден результат для ' + entry.to);
      }
    }
    for (const entry of [...models, ...files]) {
      const { to, from, digest, old } = entry;
      parents(to, dirs);
      requireThat(fingerprint(to) === old, 'Во время установки изменён файл ' + to);
      const backup = old ? temp + '/original-' + changes.length : null;
      if (backup) renameSync(to, backup);
      const action = { to, backup, digest, created: false };
      changes.push(action);
      copy(from, to);
      action.created = true;
      requireThat(sha(to) === digest, 'Ошибка проверки записанного файла ' + to);
    }
  } catch (error) {
    for (const { to, backup, created, digest } of changes.reverse()) {
      try {
        if (created && fingerprint(to) === digest) unlinkSync(to);
        if (backup) copy(backup, to);
      } catch {
        keep = true;
        console.error('Не удалось автоматически восстановить ' + to);
      }
    }
    for (const dir of dirs.reverse()) {
      try { rmdirSync(dir); } catch { /* Leave non-empty directories alone. */ }
    }
    if (keep) console.error('Сохранил резервные файлы в ' + temp);
    throw error;
  } finally {
    if (!keep) rmSync(temp, { recursive: true, force: true });
  }
}

try {
  const plan = inspect();
  console.log('Проверено 42 модели. Копирование GLB — ' + plan.models.length +
    ', обновление файлов редактора — ' + plan.files.length + '.');
  if (checkOnly) console.log('Проверка пройдена. Файлы не изменены.');
  else if (!plan.models.length && !plan.files.length) console.log('Обновление уже установлено.');
  else {
    install(plan);
    console.log('Обновление установлено. Открой редактор карт через npm run dev.');
  }
} catch (error) {
  console.error(error.message + '\nПри конфликте местных правок выполни /quadro-race в OpenCode.');
  process.exitCode = 1;
}
