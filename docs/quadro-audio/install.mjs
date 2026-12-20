#!/usr/bin/env node
// Node 22+. Работает с файлами напрямую, не вызывает Git и не меняет его индекс.
import { createHash } from 'node:crypto';
import {
  chmodSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync,
  rmdirSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const check = args.includes('--check'), undo = args.includes('--undo');
const pack = 'docs/quadro-audio/', receipt = pack + 'installed.json';
const start = 'src/start.js', html = 'index.html', config = 'playwright.config.js';
const flight = 'tests/browser/flight-choice.spec.js', legacy = 'src/quadroAudio/legacy.js';
const stat = p => lstatSync(p, { throwIfNoEntry:false });
const sha = data => data === null ? null : createHash('sha256').update(data).digest('hex');
function need(ok, message) { if (!ok) throw new Error(message); }

function parents(path, missing) {
  const dir = dirname(path);
  if (dir === '.') return;
  parents(dir, missing);
  const info = stat(dir);
  need(!info || info.isDirectory(), 'Нужна обычная папка без перенаправления — ' + dir);
  if (!info) missing?.add(dir);
}
function read(path, optional = false) {
  parents(path);
  const info = stat(path);
  if (!info && optional) return null;
  need(info?.isFile(), 'Нужен обычный файл без перенаправления — ' + path);
  return readFileSync(path);
}

// Каждый пункт замены состоит из позиции, старой строки и нового текста.
// В квитанции сохраняются только удалённые фрагменты и контрольные суммы.
function edits(path, text, slip, score) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const conflict = 'Несовместимая версия или повторное подключение в ' + path;
  function one(re) {
    const matches = [...text.matchAll(re)];
    need(matches.length === 1, conflict);
    return matches[0];
  }
  if (path === start) {
    need(/\bmountMainMenu\s*\(/.test(text) && !/quadroAudio\/|intro\.(js|mp4)|installIntro\b|showIntro\b/i.test(text), conflict);
    const link = "import { installMusic } from './quadroAudio/index.js';";
    if (/\binstallMusic\b|music\/music\.js/.test(text)) {
      const old = one(/^import[ \t]*\{[ \t]*installMusic[ \t]*\}[ \t]*from[ \t]*['"]\.\/music\/music\.js['"];?[ \t]*(?=\r?$)/gm);
      one(/^installMusic\([ \t]*\);?[ \t]*(?=\r?$)/gm);
      need(text.match(/\binstallMusic\b/g)?.length === 2 && text.match(/music\/music\.js/g)?.length === 1, conflict);
      return [[old.index, old[0], link]];
    }
    return [[text.length, '', (text.endsWith('\n') ? '' : nl) + 'installMusic();' + nl],
      [text.startsWith('\ufeff') ? 1 : 0, '', link + nl]];
  }
  if (path === html) {
    need(!/qa-boot|quadroAudio\/|intro\.(js|mp4)|<video\b/i.test(text), conflict);
    one(/<script\b[^>]*\bsrc=['"](?:\.\/|\/)?src\/start\.js['"]/gi);
    for (const id of ['start-overlay', 'menu', 'qm-dialog']) {
      need(new RegExp('\\bid=["\']' + id + '["\']').test(text), conflict);
    }
    const head = one(/<\/head>/gi);
    return [[head.index, '', '  <style id="qa-boot">#start-overlay{visibility:hidden!important}</style>' + nl]];
  }
  if (path === config) {
    one(/^const origin = ['"]http:\/\/127\.0\.0\.1:4173['"];/gm);
    one(/^\s*baseURL:\s*origin,/gm);
    need(!/storageState\b|QUADRO-AUDIO/.test(text), conflict);
    const anchor = one(/^  use: \{(?=\r?$)/gm);
    const row = "    storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: 'quadro.intro.enabled.v1', value: '0' }] }] }, // QUADRO-AUDIO";
    return [[anchor.index + anchor[0].length, '', nl + row]];
  }
  if (path === flight) {
    if (!/Slipstream/i.test(text)) return [];
    const row = "  await expect(player).toHaveAttribute('src', /Slipstream.*\\.wav/i);";
    need(text.includes(row) && text.indexOf(row) === text.lastIndexOf(row), conflict);
    const rows = [row.replace('Slipstream.*\\.wav', 'Contour-Lines.*\\.mp3')];
    if (slip) rows.push("  await page.locator('#qa-track').selectOption('slipstream');", row,
      '  await expect.poll(playing).toBe(true);');
    const changes = [[text.indexOf(row), row, rows.join(nl)]];
    if (score) {
      // The optional QUADRO-Soundtrack keeps a ducked flight score on pause.
      // Exercise the same mute/unmute controls in the main menu instead.
      const before = "  await page.locator('#qm-music-volume').press('ArrowRight');";
      const controls = [
        "  await expect(page.locator('#pause-music-volume')).toHaveValue('19');",
        "  await page.locator('#pause-music-enable').uncheck();",
        '  await expect.poll(quiet).toBe(true);',
        "  await page.locator('#pause-music-enable').check();",
        '  await expect.poll(playing).toBe(true);',
      ].join(nl);
      const original = '  await expect.poll(playing).toBe(true);' + nl + controls;
      const onPause = [
        "  await expect(page.locator('#menu')).toBeVisible();",
        "  await expect(page.locator('#pause-music')).toHaveCount(0);",
        '  await expect.poll(quiet).toBe(true);',
      ].join(nl);
      const at = text.indexOf(before), after = text.indexOf(original);
      need(at > text.indexOf(row) && after > at && at === text.lastIndexOf(before) &&
        after === text.lastIndexOf(original), conflict);
      changes.unshift([after, original, onPause], [at, before, before + nl + controls.replaceAll('#pause-', '#qm-')]);
    }
    return changes;
  }
  throw new Error('Неожиданный файл в квитанции.');
}

function transform(path, data, slip, score, saved) {
  const current = data.toString('utf8');
  const damaged = 'Нельзя восстановить ' + path + '. Проверьте ' + receipt;
  need(Buffer.from(current).equals(data), 'Нужен файл UTF-8 — ' + path);
  let original = current;
  if (saved) {
    need(sha(data) === saved.after, 'После установки изменён файл ' + path + '. Ваши правки сохранены.');
    for (const [at, length, old] of saved.reverse) {
      original = original.slice(0, at) + old + original.slice(at + length);
    }
    need(sha(original) === saved.before, damaged);
  }
  let result = original;
  const reverse = [];
  for (const [at, old, insert] of edits(path, original, slip, score)) {
    reverse.unshift([at, insert.length, old]);
    result = result.slice(0, at) + insert + result.slice(at + old.length);
  }
  if (!reverse.length) { need(!saved, damaged); return null; }
  const record = { before:sha(original), after:sha(result), reverse };
  if (saved) need(result === current, damaged);
  return { record, next:Buffer.from(saved ? original : result) };
}

function plan() {
  const usage = 'Из корня симулятора запустите node ' + pack + 'install.mjs [--check] [--undo]';
  need(args.every(a => ['--check', '--undo'].includes(a)) && new Set(args).size === args.length, usage);
  need(Number(process.versions.node.split('.')[0]) >= 22, 'Нужен Node.js 22 или новее.');
  need(resolve(pack + 'install.mjs') === fileURLToPath(import.meta.url), usage);
  read(pack + 'install.mjs');
  read('package.json');
  read('src/main.js');
  const raw = read(receipt, true);
  const state = raw && JSON.parse(raw);
  const manifest = read(pack + 'manifest.json'), files = JSON.parse(manifest);
  const bad = 'Проверьте manifest.json и состав архива.';
  need(files?.['src/quadroAudio/index.js'] && !files[legacy], bad);
  if (raw) need(state?.version === 1 && state.manifest === sha(manifest) &&
    state.edits?.[start] && state.edits?.[html], 'Повреждена квитанция или подменён комплект. Нужен прежний архив.');
  const slip = read('src/music/Slipstream.wav', true) !== null;
  const score = /<script\b[^>]*\bsrc=['"](?:\.\/|\/)?src\/soundtrack\/score\.js['"]/i.test(read(html).toString());
  const bridge = (slip ? "export { default } from '../music/Slipstream.wav?url';" : 'export default null;') +
    '\nexport const hasFlightScore = ' + score + ';\n';
  const next = { version:1, manifest:sha(manifest), bridge:sha(bridge), edits:{}, dirs:[] };
  if (raw) need(state.bridge === next.bridge, 'После установки изменилось подключение прежнего саундтрека.');
  const writes = [], missing = new Set(), dirs = new Set(), seen = new Set();
  function queue(path, prev, data) {
    if (!raw) parents(path, missing);
    writes.push({ path, prev:sha(prev), data, hash:sha(data) });
  }
  for (const [path, digest] of [...Object.entries(files), [legacy, next.bridge]]) {
    need((/^src\/quadroAudio\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-][\w.-]*\.(?:js|css|mp3|wav|mp4|webm|webp|svg|ogg|m4a|json)$/.test(path) ||
      /^tests\/(?:browser|unit)\/quadro-audio[\w-]*\.(?:spec|test)\.js$/.test(path)) &&
      !seen.has(path.toLowerCase()), bad + ' Путь — ' + path);
    seen.add(path.toLowerCase());
    for (let dir = dirname(path); dir !== '.'; dir = dirname(dir)) dirs.add(dir);
    const data = path === legacy ? Buffer.from(bridge) : read(pack + 'files/' + path);
    need(data.length && sha(data) === digest, 'Не совпадает SHA-256 — ' + path);
    const prev = read(path, true);
    if (raw) need(sha(prev) === digest, 'Изменён или удалён ' + path + '. Проверьте свои правки.');
    else need(!prev, 'Уже существует ' + path + '. Автоматическая замена отменена.');
    queue(path, prev, raw ? null : data);
  }
  for (const path of [start, html, config, flight]) {
    if (raw && !state.edits[path]) continue;
    const data = read(path, !raw && (path === config || path === flight));
    if (data === null) continue;
    const edit = transform(path, data, slip, score, state?.edits[path]);
    if (!edit) continue;
    if (!raw) need(transform(path, edit.next, slip, score, edit.record).next.equals(data), 'Необратимое изменение ' + path);
    next.edits[path] = edit.record;
    queue(path, data, edit.next);
  }
  if (raw) need(Array.isArray(state.dirs) && state.dirs.every(d => dirs.has(d)) &&
    Object.keys(state.edits).length === Object.keys(next.edits).length, 'Повреждён список файлов в ' + receipt);
  if (!!raw !== undo) return null;
  next.dirs = [...missing];
  queue(receipt, raw, undo ? null : Buffer.from(JSON.stringify(next, null, 2) + '\n'));
  return { writes, dirs:undo ? state.dirs : next.dirs };
}

function apply({ writes, dirs }) {
  const temp = mkdtempSync('.quadro-audio-'), changes = [], created = [];
  let keep = false;
  try {
    // У каждого файла есть готовая копия до первой правки проекта.
    for (const [i, row] of writes.entries()) {
      if (!row.data) continue;
      row.from = temp + '/new-' + i;
      writeFileSync(row.from, row.data, { flag:'wx' });
      if (row.prev) chmodSync(row.from, stat(row.path).mode & 0o777);
      need(sha(read(row.from)) === row.hash, 'Ошибка подготовки ' + row.path);
    }
    if (!undo) for (const dir of dirs) {
      parents(dir);
      mkdirSync(dir);
      created.push(dir);
    }
    for (const [i, row] of writes.entries()) {
      const { path, prev, from, hash } = row;
      need(sha(read(path, true)) === prev, 'Во время установки изменён ' + path);
      const backup = prev && temp + '/bak-' + i;
      if (backup) renameSync(path, backup);
      const change = { path, backup, hash, written:false };
      changes.push(change);
      if (backup) need(sha(read(backup)) === prev, 'Изменён исходный файл ' + path);
      if (from) {
        linkSync(from, path); // Атомарное создание, существующий файл не заменяется.
        change.written = true;
        need(sha(read(path)) === hash, 'Ошибка записи ' + path);
      }
    }
  } catch (error) {
    for (const { path, backup, written, hash } of changes.reverse()) {
      try {
        parents(path);
        if (written && sha(read(path, true)) === hash) unlinkSync(path);
        if (backup) linkSync(backup, path);
      } catch {
        keep = true;
        console.error('Проверьте копию ' + backup + ' и файл ' + path);
      }
    }
    for (const dir of created.reverse()) {
      try { parents(dir); rmdirSync(dir); } catch { /* Сохраняем непустую папку. */ }
    }
    if (keep) console.error('Оставлены резервные копии в ' + temp);
    throw error;
  } finally {
    if (!keep) rmSync(temp, { recursive:true, force:true });
  }
  if (undo) for (const dir of [...dirs].reverse()) {
    try { parents(dir); rmdirSync(dir); } catch { /* Сохраняем непустую папку. */ }
  }
}

try {
  const task = plan();
  if (!task) console.log(undo ? 'Обновление не установлено.' : 'Обновление уже установлено и проверено.');
  else if (check) console.log('Проверка пройдена. Изменений нет. Файлов в плане — ' + (task.writes.length - 1));
  else {
    apply(task);
    console.log(undo ? 'Восстановлены исходные файлы.' : 'Интро, музыка и звуки интерфейса установлены.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
