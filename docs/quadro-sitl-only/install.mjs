// QUADRO.TEAM SIM • Betaflight SITL. Git работает только с копиями во временном каталоге.
// Исходный индекс Git, настройки игры, локальные профили и dist не меняются.
import {
  chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  renameSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const dir = fileURLToPath(new URL('.', import.meta.url));
const root = realpathSync(resolve(dir, '../..'));
const expected = 'cd61f385c23aa254ac508c5d52679ec99139324df9fc5cb063327decbc968bf2';
const classicExpected = '';
const sha = data => data === null ? null : createHash('sha256').update(data).digest('hex');
const statePath = 'docs/quadro-sitl-only/.install-state.json';
const stat = p => lstatSync(p, { throwIfNoEntry:false });
function ensure(condition, message) { if (!condition) throw new Error(message); }

// Do not traverse symlinks, including dangling links or a symlinked subdirectory.
function read(name) {
  let base = root;
  for (const component of name.split('/').slice(0,-1)) {
    base = join(base, component);
    const parent = stat(base);
    if (!parent) return null;
    ensure(parent.isDirectory(), 'Ожидался каталог без символьных ссылок: ' + base);
  }
  const file = join(root,name);
  const info = stat(file);
  if (!info) return null;
  ensure(info.isFile() && info.nlink === 1, 'Нужен обычный файл без ссылок: ' + name);
  return readFileSync(file);
}

function changes(filename, digest) {
  const patch = read('docs/quadro-sitl-only/' + filename);
  ensure(sha(patch) === digest, 'Нарушена контрольная сумма ' + filename + '. Проверь комплект.');
  const files = new Map();
  for (const part of patch.toString().split(/(?=^diff --git )/m)) {
    const name = part.match(/^diff --git a\/([\w./-]+) b\/\1\n/)?.[1];
    ensure(name && !files.has(name) && !name.split('/').some(s => !s || (s.startsWith('.') && s !== '.gitignore')),
      'Неожиданный заголовок патча.');
    files.set(name,part);
  }
  return files;
}

function git(cwd, patch, ...args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  env.GIT_CEILING_DIRECTORIES = dirname(cwd);
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = '/dev/null';
  const cmd = spawnSync('git',['apply','--whitespace=nowarn',...args,'-'],
    { cwd, env, input:patch, encoding:'utf8' });
  if (cmd.error) throw cmd.error;
  return cmd;
}

// Try both directions for each file. Only accept reversible transformations.
// An already installed file is never claimed by a new installation.
function evaluate(work, name, part, input, undo) {
  const file = join(work,name);
  mkdirSync(dirname(file), {recursive:true});
  const crlf = input !== null && input.includes('\r\n') && !/(^|[^\r])\n/.test(input.toString());
  if (input !== null) writeFileSync(file, crlf ? input.toString().replaceAll('\r\n','\n') : input);
  const result = () => {
    if (!stat(file)) return null;
    const bytes = readFileSync(file);
    return crlf ? Buffer.from(bytes.toString().replaceAll('\n','\r\n')) : bytes;
  };
  const gitApply = (reverse, check) => git(work,part,...(reverse?['--reverse']:[]),...(check?['--check']:[]));
  const forward = gitApply(undo,true);
  const backward = gitApply(!undo,true);
  if (!undo && forward.status !== 0 && backward.status === 0) return null;
  ensure(forward.status === 0 && backward.status !== 0,
    'Конфликт в ' + name + '. ' + (forward.stderr.trim() || 'Неоднозначный контекст.'));
  const apply = gitApply(undo,false);
  ensure(apply.status === 0, 'Ошибка в ' + name + '. ' + apply.stderr);
  const output = result();
  ensure(sha(output) !== sha(input), 'Git не обработал ' + name);
  const reverse = gitApply(!undo,false);
  ensure(reverse.status === 0 && sha(input) === sha(result()), 'Невозможен точный откат ' + name);
  return {name,input,output,executable:part.includes('\nnew file mode 100755\n') || !!(stat(join(root,name))?.mode & 0o111)};
}

function replace(name, input, output, executable) {
  const path = join(root,name);
  ensure(sha(read(name)) === sha(input), 'Во время установки изменён файл ' + name);
  if (!output) { unlinkSync(path); return; }
  if (!input) {
    mkdirSync(dirname(path), {recursive:true});
    writeFileSync(path,output,{flag:'wx',mode:executable ? 0o755 : 0o644});
    return;
  }
  const staged = path + '.tmp-' + randomUUID();
  try {
    writeFileSync(staged, output, {flag:'wx'});
    chmodSync(staged, stat(path).mode & 0o777);
    renameSync(staged,path);
  } finally { rmSync(staged,{force:true}); }
}

function writeAll(plan) {
  const written = [];
  try {
    for (const item of plan) {
      replace(item.name, item.input, item.output, item.executable);
      written.push(item);
      ensure(sha(read(item.name))===sha(item.output), 'Не удалось проверить ' + item.name);
    }
  } catch (failure) {
    for (const item of written.reverse()) {
      try { replace(item.name,item.output,item.input,item.executable); }
      catch (error) { console.error('Проверь вручную. ' + error.message); }
    }
    throw failure;
  }
}

function main(work) {
  const [action='--check'] = process.argv.slice(2);
  ensure(process.argv.length <= 3 && ['--check','--apply','--rollback'].includes(action),
    'Используй install.mjs --check, --apply или --rollback.');
  ensure(realpathSync('.') === root, 'Запусти установщик из корня игры, где находятся package.json и src.');
  const undo = action === '--rollback';
  const files = changes('sitl-only.patch', expected);
  const variants = classicExpected ? changes('no-stadium.patch', classicExpected) : new Map();
  for (const name of variants.keys()) ensure(files.has(name), 'Неожиданный файл для версии без стадиона.');
  const state = read(statePath);
  const previous = state ? JSON.parse(state) : {sha:expected,files:{}};
  ensure(previous.sha === expected && previous.files && Object.keys(previous.files).every(name=>files.has(name)),
    'Изменён журнал установки или использовался другой выпуск. Проверь ' + statePath);
  if (undo && !state) {
    console.log('Нет журнала автоматической установки. Файлы оставлены без изменений.');
    return;
  }
  if (!undo) {
    const prerequisites = ['package.json','index.html','vite.config.js','src/main.js','src/fleet/catalog.js',
      'src/fleet/specs.js','src/flight/session.js','src/input/InputManager.js','src/physics/Quad.js',
      'src/savok/world.js','src/savok/trials.js','src/savok/courses.js','src/osd/flight.js',
      'map-editor/src/race/course.js','map-editor/src/race/timer.js'];
    prerequisites.push('src/flight/picker.js','src/flight/picker.css','src/betaflight/choice.js',
      'src/betaflight/flight.js','src/betaflight/osd.js','src/betaflight/pilot.js','src/betaflight/world.js',
      'tools/betaflight/setup.mjs','tools/betaflight/engine.mjs','tools/betaflight/bridge.mjs',
      'tools/betaflight/package.json','tools/betaflight/profiles.mjs');
    const missing = prerequisites.filter(name=>read(name)===null);
    ensure(!missing.length, 'Сначала установи обновление QUADRO Betaflight SITL. Отсутствуют файлы: ' + missing.join(', '));
  }

  const classic = !read('src/flight/picker.js')?.includes('qf-luzhniki');
  const next = {sha:expected,files:{...previous.files}};
  const plan = [];
  const conflicts = [];
  for (const [name,part] of files) {
    const record = previous.files[name];
    if (undo && !record) continue;
    const variant = record ? !!record.variant : classic && variants.has(name);
    const diff = variant ? variants.get(name) : part;
    try {
      const input = read(name);
      const digest = sha(input);
      if (record && digest === (undo ? record.before : record.after)) continue;
      if (record) ensure(digest === (undo ? record.after : record.before),
        'Конфликт в ' + name + '. Файл изменился после установки. Сохрани локальные правки отдельно.');
      const item = evaluate(work,name,diff,input,undo);
      if (!item) continue;
      const hash = sha(item.output);
      if (record) ensure(hash === (undo ? record.before : record.after), 'Несовпадение версии ' + name);
      else next.files[name] = {before:digest,after:hash,variant};
      plan.push(item);
    } catch (error) {
      if (error.code === 'ENOENT' && error.syscall?.includes('git')) throw new Error('Для установки нужен Git.');
      conflicts.push(error.message);
    }
  }
  ensure(!conflicts.length, 'Файлы игры не изменены.\n' + conflicts.join('\n'));
  if (!undo && !plan.length) {
    console.log('Патч уже установлен. Изменений нет.');
    return;
  }
  if (action === '--check') {
    console.log('Патч совместим. Будет изменено файлов: ' + plan.length + '. Изменений пока нет.');
    return;
  }
  const log = {name:statePath,input:state,output:undo?null:Buffer.from(JSON.stringify(next,null,2)+'\n')};
  // Keep the journal during interrupted installations and remove it last on rollback.
  writeAll(undo ? [...plan,log] : [log,...plan]);
  console.log((undo?'Изменения отменены.':'Патч установлен.') + ' Файлов: ' + plan.length + '.');
}

const work = mkdtempSync(join(realpathSync(tmpdir()),'quadro-sitl-only-'));
try { main(work); }
catch (error) { console.error(error.message); process.exitCode = 1; }
finally { rmSync(work,{force:true,recursive:true}); }
