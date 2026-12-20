// Run from any directory. Git checks the working tree and applies text diffs
// to a private staging directory. The repository index is never changed.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmdirSync, rmSync, unlinkSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const kit = 'docs/quadro-osd';
const args = process.argv.slice(2);
const undo = args.includes('--undo');
const checkOnly = args.includes('--check');
const stat = p => lstatSync(p, {throwIfNoEntry:false});
const copy = (a,b) => copyFileSync(a,b,constants.COPYFILE_EXCL);
function ensure(ok,message) { if (!ok) throw Error(message); }
function git(...args) {
  const r = spawnSync('git', args, {encoding:'utf8'});
  if (r.error) throw Error('Не удалось запустить Git. ' + r.error.message);
  return r;
}

// Never write through a link in any path component.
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
function hash(path) {
  parents(path);
  const info = stat(path);
  if (!info) return null;
  ensure(info.isFile(), 'Нужен обычный файл без перенаправления — ' + path);
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}
function text(path) {
  ensure(hash(path), 'Не найден файл ' + path);
  return readFileSync(path,'utf8');
}
function moduleFiles() {
  const manifest = JSON.parse(text(kit + '/hashes.json'));
  const names = ['course.webp','frame.webp','editor.css','overlay.css','editor.js',
    'flight.js','render.js','settings.js','telemetry.js','text.js'];
  ensure(Object.keys(manifest).length === names.length, 'Проверьте список файлов в hashes.json.');
  return names.map(name => {
    const from = kit + '/src/' + name, to = 'src/osd/' + name;
    const digest = hash(from), old = hash(to);
    ensure(digest && digest === manifest[name], 'Не совпала контрольная сумма ' + from);
    ensure(!old || old === digest, 'Обнаружен другой вариант ' + to +
      '. Сохраните местные изменения. Если установлен исходный QUADRO-OSD, используйте его собственный install.mjs --undo --check и затем --undo или объедините правки вручную.');
    return {from, to, digest:undo ? null : digest, old};
  });
}

function patchPlan(maps) {
  const patch = kit + (maps ? '/maps.patch' : '/core.patch');
  const native = 'map-editor/src/native.js';
  if (maps && !hash(native)) {
    console.warn('Редактор карт не найден. Подключение OSD к картам пропущено.');
    return null;
  }
  const data = text(patch);
  const report = git('apply','--numstat','-z',patch);
  ensure(report.status === 0 && report.stdout, 'Ошибка чтения ' + patch + '. ' + report.stderr);
  const files = report.stdout.split('\0').filter(Boolean).map(line => {
    const [add,del,to] = line.split('\t');
    const allowed = maps ? to === native :
      /^(?:src\/(?:start|ui\/HUD)|tests\/(?:unit\/osd-[a-zA-Z0-9_-]+\.test|browser\/osd\.spec))\.js$/.test(to);
    ensure(allowed && /^\d+$/.test(add) && /^\d+$/.test(del) &&
      data.includes('diff --git a/' + to + ' b/' + to + '\n'), 'Неожиданный путь в ' + patch);
    return {to, old:hash(to)};
  });
  const targets = new Set(files.map(e => e.to));
  ensure(targets.size === files.length && (maps || (targets.has('src/start.js') && targets.has('src/ui/HUD.js'))),
    'Неполный или повторяющийся набор путей в ' + patch);
  const forward = git('apply','--check',patch);
  const reverse = git('apply','--reverse','--check',patch);
  if (forward.status === 0 && reverse.status !== 0) return {patch,files,installed:false};
  if (reverse.status === 0 && forward.status !== 0) return {patch,files,installed:true};
  if (maps && !/mountMapOSD|\/osd\/|QUADRO-OSD/.test(text(native))) {
    console.warn('Файл ' + native + ' отличается. Пропущено подключение OSD к картам. Объедините изменения из maps.patch вручную.');
    return null;
  }
  throw Error('Конфликт местных правок при проверке ' + patch + '. ' + (undo ? reverse : forward).stderr.trim());
}

function inspect() {
  ensure(args.every(a => ['--check','--undo'].includes(a)) && new Set(args).size === args.length,
    'Команда запуска — node docs/quadro-osd/install.mjs [--check] [--undo]');
  process.chdir(fileURLToPath(new URL('../../', import.meta.url)));
  const repo = git('rev-parse','--show-prefix');
  ensure(repo.status === 0 && !repo.stdout.trim() && hash('package.json'),
    'Распакуйте комплект в корень Git-клона симулятора рядом с package.json.');
  if (!undo) ensure(text('index.html').includes('id="qm-options-btn"') &&
    text('src/ui/preflight.html').includes('id="qm-options"') && hash('src/ui/MainMenu.js'),
    'Не найдены настройки главного меню QUADRO.TEAM SIM.');
  const mod = moduleFiles(), core = patchPlan(false), maps = patchPlan(true);
  ensure(mod.every(e => Boolean(e.old) === core.installed),
    'Найдена неполная установка OSD. Сравните src/osd, src/start.js, src/ui/HUD.js и тесты с комплектом.');
  const patches = [core,maps].filter(p => p && p.installed === undo);
  console.log('Проверено файлов OSD — ' + mod.length + '. Изменения кода — ' +
    (patches.map(p => p.patch).join(', ') || 'не требуются') + '.');
  return {patches, module:core.installed === undo ? mod : []};
}

function apply({patches, module}) {
  const temp = mkdtempSync('.quadro-osd-');
  const changes = [], dirs = [];
  let keep = false;
  try {
    const edits = patches.flatMap(p => p.files);
    for (const e of edits) {
      e.from = temp + '/' + e.to;
      mkdirSync(dirname(e.from),{recursive:true});
      if (e.old) copy(e.to,e.from);
    }
    const result = git('apply',...(undo ? ['--reverse'] : []),'--directory=' + temp,...patches.map(p => p.patch));
    ensure(result.status === 0, 'Ошибка подготовки обновления. ' + result.stderr);
    for (const e of edits) {
      e.digest = hash(e.from);
      ensure(e.digest || (undo && e.to.startsWith('tests/')), 'Нет результата для ' + e.to);
    }
    for (const {from,to,old,digest} of (undo ? [...edits,...module] : [...module,...edits])) {
      parents(to,dirs);
      ensure(hash(to) === old, 'Во время установки изменён файл ' + to);
      const backup = old ? temp + '/original-' + changes.length : null;
      if (backup) renameSync(to,backup);
      const change = {to,backup,digest,written:false};
      changes.push(change);
      if (digest) {
        copy(from,to);
        change.written = true;
        ensure(hash(to) === digest, 'Не удалось проверить ' + to);
      }
    }
  } catch (error) {
    for (const {to,backup,digest,written} of changes.reverse()) {
      try {
        if (written && hash(to) === digest) unlinkSync(to);
        if (backup) copy(backup,to);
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
    if (!keep) rmSync(temp,{recursive:true,force:true});
  }
  if (undo && module.length) {
    try { rmdirSync('src/osd'); } catch { /* Preserve any additional files. */ }
  }
}

try {
  const plan = inspect();
  if (checkOnly) console.log('Проверка пройдена. Файлы не изменены.');
  else if (!plan.patches.length) console.log(undo ? 'OSD уже удалён.' : 'OSD уже установлен.');
  else {
    apply(plan);
    console.log(undo ? 'OSD удалён. Настройки браузера сохранены.' :
      'Готово. Запустите npm run dev и откройте «Настройки игры» → «Настройка OSD».');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
