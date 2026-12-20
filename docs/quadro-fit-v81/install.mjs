#!/usr/bin/env node
// Run in the game root. Only two fixed paths can be changed by this installer.
import * as fs from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { gzipSync, gunzipSync } from 'node:zlib';
import vm from 'node:vm';

const targets = ['quadro-hangar-v8.html', 'src/hangar/host.js'];
const v8 = [
  'c960db21b4a250b06af954d199ce9d075dd466b701cb11776725e1b5bf221b5c',
  'fd5aba47420345c523b8743f5c34c036587eeb3c7237cae3d9baf3642e9ff879'
];
const marker = '/* QUADRO_FIT_81 */';
const backup = '.quadro-fit-v81.backup.json';
const lock = '.quadro-fit-v81.lock';
const hash = data => createHash('sha256').update(data).digest('hex');
const stat = name => fs.lstatSync(name, { throwIfNoEntry: false });
function need(ok, message) { if (!ok) throw new Error(message); }

function read(name) {
  if (name === targets[1]) {
    for (const dir of ['src', 'src/hangar']) {
      need(stat(dir)?.isDirectory(), 'Нужен каталог без ссылок · ' + dir);
    }
  }
  const info = stat(name);
  need(info?.isFile() && info.nlink === 1, 'Нужен обычный файл без ссылок · ' + name);
  const data = fs.readFileSync(name);
  return { name, data, sha: hash(data), mode: info.mode & 0o777 };
}

function decode(data) {
  const text = data.toString('utf8');
  need(Buffer.from(text).equals(data) && !text.includes('\0'), 'Требуется исходник в UTF-8.');
  const crlf = text.includes('\r\n');
  const plain = crlf ? text.replaceAll('\r\n', '\n') : text;
  need(!plain.includes('\r') && !(crlf && /(^|[^\r])\n/.test(text)), 'Смешаны переносы строк.');
  return { plain, encode: s => Buffer.from(crlf ? s.replaceAll('\n', '\r\n') : s) };
}

// Parse without evaluating any game code. The large bundled IIFE follows
// several independent scripts and is itself followed by a short UI hook.
function validate(html, host) {
  for (const source of [html, host]) {
    need(source.indexOf(marker) >= 0 && source.indexOf(marker) === source.lastIndexOf(marker),
      'В каждом файле требуется один маркер QUADRO_FIT_81.');
  }
  let count = 0, bundle = false;
  for (const [, js] of html.matchAll(/<script>([\s\S]*?)<\/script>/gi)) {
    new vm.Script(js, { filename: targets[0] + '#script-' + (++count) });
    if (js.includes(marker) && js.includes('window.flightContext') && /\(\s*\(\s*\)\s*=>\s*\{/.test(js)) bundle = true;
  }
  need(bundle, 'Не найден встроенный модуль ангара v8.');
  const syntax = spawnSync(process.execPath, ['--check', '--input-type=module'],
    { input: host, encoding: 'utf8' });
  need(syntax.status === 0, 'Ошибка синтаксиса host.js · ' +
    String(syntax.error?.message || syntax.stderr).slice(0, 420));
}

function pack(rows) {
  const body = { format: 'quadro-fit/8.1', files: rows.map(r => ({
    name: r.name, mode: r.mode, before: r.sha, after: hash(r.out),
    original: gzipSync(r.data, { level: 1 }).toString('base64')
  })) };
  return Buffer.from(JSON.stringify({ ...body, checksum: hash(JSON.stringify(body)) }) + '\n');
}

function unpack(data) {
  const { checksum, ...body } = JSON.parse(data.toString('utf8'));
  need(body.format === 'quadro-fit/8.1' && hash(JSON.stringify(body)) === checksum &&
    Array.isArray(body.files) && body.files.length === targets.length,
    'Неверный формат или контрольная сумма · ' + backup);
  return body.files.map((file, i) => {
    const name = targets[i];
    need(file.name === name && Number.isInteger(file.mode) && file.mode >= 0 && file.mode <= 0o777 &&
      /^[0-9a-f]{64}$/.test(file.after) && file.before !== file.after, 'Ошибка журнала · ' + name);
    const original = gunzipSync(Buffer.from(file.original, 'base64'), { maxOutputLength: 128 * 1024 * 1024 });
    need(hash(original) === file.before, 'Повреждена резервная копия · ' + name);
    return { ...file, original };
  });
}

// Each rename is atomic within its own directory. Verify the previous
// bytes immediately before replacing them, including on error recovery.
function replace(name, bytes, mode, expected) {
  const tmp = name + '.fit-' + randomUUID();
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, bytes);
      fs.fchmodSync(fd, mode);
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    need(expected === null ? !stat(name) : read(name).sha === expected,
      'Файл изменился в процессе установки · ' + name);
    fs.renameSync(tmp, name);
  } finally { fs.rmSync(tmp, { force: true }); }
}

function transaction(plan, journal, undo) {
  const done = [];
  fs.mkdirSync(lock, { mode: 0o700 });
  try {
    for (const row of plan) need(read(row.name).sha === row.sha, 'Файл изменён · ' + row.name);
    if (!journal) {
      const data = pack(plan);
      unpack(data);
      replace(backup, data, 0o600, null);
      journal = { sha: hash(data) };
    }
    need(read(backup).sha === journal.sha, 'Изменена резервная копия · ' + backup);
    for (const row of plan) {
      replace(row.name, row.out, row.outMode ?? row.mode, row.sha);
      done.push(row);
    }
    for (const row of plan) need(read(row.name).sha === hash(row.out), 'Ошибка записи · ' + row.name);
    if (undo) {
      need(read(backup).sha === journal.sha, 'Изменена резервная копия · ' + backup);
      fs.unlinkSync(backup);
    }
  } catch (error) {
    for (const row of done.reverse()) {
      try { replace(row.name, row.data, row.mode, hash(row.out)); }
      catch (e) { console.error('Нужна ручная проверка · ' + e.message); }
    }
    throw error;
  } finally { fs.rmdirSync(lock); }
}

async function main() {
  const [action = '--check'] = process.argv.slice(2);
  need(Number(process.versions.node.split('.')[0]) >= 18, 'Требуется Node.js 18 или новее.');
  need(process.argv.length <= 3 && ['--check', '--apply', '--verify', '--rollback'].includes(action),
    'Укажите --check, --apply, --verify или --rollback.');
  need(!stat(lock), 'Уже идёт установка или осталась блокировка · ' + lock);
  const rows = targets.map(read);
  const journal = stat(backup) ? read(backup) : null;
  const saved = journal && unpack(journal.data);
  if (saved) {
    for (const [i, row] of rows.entries()) {
      const f = saved[i];
      need(row.sha === f.before || row.sha === f.after,
        'Конфликт с локальными правками · ' + row.name + '. Файлы сохранены без изменений.');
    }
  } else {
    need(!rows.some(row => row.data.includes(marker)),
      'Найден маркер установки без журнала. Найдите исходную копию ' + backup + '.');
  }
  if (action === '--rollback') {
    if (!saved) return console.log('Резервной копии нет. Изменений нет.');
    const plan = rows.map((row, i) => ({ ...row, out: saved[i].original, outMode: saved[i].mode }))
      .filter((row, i) => row.sha === saved[i].after);
    transaction(plan, journal, true);
    return console.log('Ангар восстановлен. Файлов · ' + plan.length);
  }
  if (saved && rows.every((r, i) => r.sha === saved[i].after)) {
    validate(...rows.map(row => decode(row.data).plain));
    return console.log('QUADRO Fit 8.1 уже установлен. Оба SHA-256 и синтаксис проверены. Изменений нет.');
  }
  need(action !== '--verify', 'Установка не завершена. Выполните --check.');
  const base = rows.map((r, i) => decode(saved ? saved[i].original : r.data));
  const { compose } = await import('./src/compose.mjs');
  const { html, host } = compose(...base.map(f => f.plain));
  validate(html, host);
  const plan = [];
  for (const [i, row] of rows.entries()) {
    const out = base[i].encode(i === 0 ? html : host);
    const sha = hash(out);
    if (saved) need(sha === saved[i].after, 'Другая версия патча. Проверьте --rollback.');
    if (sha !== row.sha) plan.push({ ...row, out });
    console.log(row.name, hash(base[i].plain) === v8[i] ? '· v8' : '· совместимые правки', '→', sha);
  }
  if (action === '--check') return console.log('Совместимо. К обновлению · ' + plan.length + '. Изменений нет.');
  transaction(plan, journal, false);
  console.log('QUADRO Fit 8.1 установлен. Резервная копия · ' + backup);
}

main().catch(error => {
  console.error('QUADRO Fit 8.1 · ' + String(error.message).slice(0, 700));
  process.exitCode = 1;
});
