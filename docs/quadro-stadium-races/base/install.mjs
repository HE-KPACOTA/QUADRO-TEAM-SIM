// QUADRO.TEAM SIM · карта «Лужники». Изолирован от журналов предыдущих обновлений.
import {
  chmodSync, lstatSync, mkdirSync, readFileSync, realpathSync,
  renameSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const dir = dirname(fileURLToPath(import.meta.url));
const root = realpathSync(resolve(dir,'../../..'));
const expected = 'cd3a96eb3db64ffbe6ec8c54553e768a7c46434a1f79fcfd3188a3b8c8b21216';
const sha = data => data === null ? null : createHash('sha256').update(data).digest('hex');
const statePath = 'docs/quadro-stadium-races/base/.restore.json';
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



// Read only the pinned unified diff shipped in this directory. The old
// installer considered an entire file installed or absent. Here individual
// edits to the menu, stylesheet and scene dispatch are checked independently.
function changes() {
  const raw = read('docs/quadro-stadium-races/base/luzhniki.patch');
  ensure(sha(raw) === expected, 'Проверь целостность luzhniki.patch.');
  const result = new Map();
  for (const section of raw.toString().split(/(?=^diff --git )/m)) {
    const name = section.match(/^diff --git a\/([\w./-]+) b\/\1\n/)?.[1];
    ensure(name && !name.includes('..') && !result.has(name), 'Неожиданный файл в патче.');
    const hunks = section.trimEnd().split(/^@@ [^\n]*@@[^\n]*\n/m).slice(1);
    ensure(hunks.length, 'Нет контекста в ' + name);
    if (section.includes('\nnew file mode ')) {
      // Preserve the original final newline and any final blank lines.
      const content = section.slice(section.indexOf('\n',section.indexOf('\n@@ ')+1)+1);
      const lines = content.slice(0,-1).split('\n');
      ensure(content.endsWith('\n') && lines.every(x=>x.startsWith('+')), 'Некорректный ресурс ' + name);
      result.set(name,{asset:Buffer.from(lines.map(x=>x.slice(1)).join('\n')+'\n')});
      continue;
    }
    const edits = [];
    for (const hunk of hunks) {
      const lines = hunk.split('\n');
      for (let i=0; i<lines.length;) {
        if (!/^[+-]/.test(lines[i])) { i++; continue; }
        const before = [], after = [];
        while (i<lines.length && /^[+-]/.test(lines[i])) {
          const line = lines[i++];
          (line[0] === '+' ? after : before).push(line.slice(1));
        }
        ensure(after.length, 'Неподдерживаемое удаление.');
        // The pad-change handler and button click binding may be missing separately.
        if (after[0].includes("$('pad').onchange") && before.length === 1) {
          edits.push({before,after:after.slice(-1),anchor:lines[i]?.slice(1),handler:true});
          edits.push({before:[],after:after.slice(0,-1),anchor:after.at(-1)});
        } else if (after[0].trimStart().startsWith('luzhniki: [')) {
          // Repair a missing translation independently from the rest of the block.
          for (let j=6; j>=0; j--) {
            const key = after[j].trim().split(':')[0];
            edits.push({before:[],after:j===6 ? after.slice(j) : [after[j]],
              anchor:j===6 ? lines[i]?.slice(1) : after[j+1], key});
          }
        } else {
          edits.push({before,after,anchor:lines[i]?.slice(1)});
        }
      }
    }
    result.set(name,{edits});
  }
  ensure(result.size===17, 'Пакет карты неполный.');
  return result;
}

function patchText(name,input,edits) {
  ensure(input?.length, 'Не найден исходный файл.');
  const raw = input.toString();
  ensure(Buffer.from(raw).equals(input) && !raw.includes('\0'), 'Ожидался файл UTF-8.');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  ensure(!raw.replaceAll(eol,'').includes('\r') && !(eol==='\r\n' && /(?<!\r)\n/.test(raw)),
    'Смешанные окончания строк. Сохрани файл в одном формате.');
  const lines = raw.split(eol);
  const hits = part => lines.flatMap((line,i) => line===part[0] &&
    part.every((x,j)=>lines[i+j]===x) ? [i] : []);
  for (const {before,after,anchor,key,handler} of edits) {
    const done = hits(after);
    const old = before.length ? hits(before) : [];
    const detail = 'Проверь фрагмент «' + after[0].trim().slice(0,83) + '».';
    if (key) ensure(lines.filter(x=>x.trimStart().startsWith(key+':')).length===done.length,
      'Изменённая версия перевода. ' + detail);
    if (done.length===1 && !old.length) continue;
    ensure(!done.length, 'Дублирующийся фрагмент. ' + detail);
    if (handler && !old.length && !lines.some(x=>x.includes('onclick = () => select(id)'))) {
      const pos = hits([anchor]);
      ensure(pos.length===1,detail);
      lines.splice(pos[0],0,...after);
      continue;
    }
    if (before.length===1 && before[0].includes('id="qf-savok"') && !old.length) {
      // An interrupted manual merge may have deleted the whole last button,
      // including the closing tag of the button grid.
      const pos = hits([after[0]]);
      if (pos.length===1 && !raw.includes('id="qf-luzhniki"')) {
        const next = pos[0]+1;
        if (lines[next]?.trim()==='</div>') lines.splice(next,1,after[1]);
        else if (lines[next]?.trim()==='<div id="qf-card">') lines.splice(next,0,after[1]);
        else throw new Error(detail);
        continue;
      }
    }
    const at = before.length ? old : hits([anchor]);
    ensure(at.length===1,'Неоднозначная или изменённая версия. ' + detail);
    lines.splice(at[0],before.length,...after);
  }
  const text = lines.join(eol);
  const checks = name.endsWith('picker.js')
    ? ['id="qf-luzhniki"', 'id="qf-stadium"', 'id="qf-pad"', "luzhniki: [", "$('pad').onchange",
       "import('../luzhniki/posters.js')", "if (type==='luzhniki')", "['stock','sprint','savok','luzhniki']"]
    : name.endsWith('session.js') ? ["import('../luzhniki/world.js')",'if (isStadium(doc))']
    : ['#qf-stadium:not([hidden])', '#qf-pad:focus-visible'];
  for (const part of checks) ensure(text.split(part).length===2,'Отсутствует или повторяется ' + part);
  return Buffer.from(text);
}

function checkModule(name,bytes) {
  if (!name.endsWith('.js')) return;
  const r = spawnSync(process.execPath,['--input-type=module','--check'],{input:bytes});
  ensure(r.status===0,'Ошибка синтаксиса ' + name + '. ' + (r.stderr?.toString() || '').slice(-360));
}

function main() {
  const action = process.argv[2] || '--check';
  ensure(process.argv.length<=3 && ['--check','--apply','--rollback'].includes(action),
    'Используй --check, --apply или --rollback.');
  ensure(realpathSync('.')===root, 'Выполни команду в корне QUADRO рядом с package.json и src.');
  const files = changes();
  const previous = read(statePath);
  const state = previous ? JSON.parse(previous.toString()) : {sha:expected,files:{}};
  const undo = action==='--rollback';
  ensure(state.sha===expected && state.files && Object.keys(state.files).every(key=>files.has(key)),
    'Журнал восстановления принадлежит другой версии.');
  if (undo && !previous) { console.log('Изменений этого исправления нет.'); return; }
  if (!undo) {
    for (const name of ['package.json','index.html','src/main.js','src/flight/picker.js',
      'src/flight/picker.css','src/flight/session.js','src/savok/entry.js','src/world/noise.js',
      'src/fleet/specs.js','map-editor/src/race/course.js']) {
      ensure(read(name)?.length,'Проверь корень и версию проекта. Нет файла ' + name);
    }
    console.log('Папка игры · ' + root);
    console.log('Меню до проверки · ' + (read('src/flight/picker.js').includes('id="qf-luzhniki"') ?
      'кнопка найдена, проверяю все привязки и ресурсы' : 'кнопка «Лужники» отсутствует'));
  }
  const plan = [], conflicts = [];
  for (const [name,part] of files) {
    const record = state.files[name];
    if (undo && !record) continue;
    try {
      const input = read(name);
      const current = sha(input);
      let output;
      if (undo) {
        if (current===record.before) continue;
        ensure(current===record.after,'Есть новые правки после установки. Отмена остановлена.');
        output = record.original===null ? null : Buffer.from(record.original,'base64');
        ensure(sha(output)===record.before,'Повреждена резервная копия.');
      } else {
        if (part.asset) {
          if (input?.length) {
            if (!input.equals(part.asset) && !Buffer.from(input.toString().replaceAll('\r\n','\n')).equals(part.asset)) {
              console.warn('Сохраняю имеющуюся локальную версию · ' + name);
            }
            output = input;
          } else output = part.asset;
        } else output = patchText(name,input,part.edits);
        checkModule(name,output);
        if (sha(output)===current) continue;
        if (record) {
          ensure(sha(output)===record.after,
            'Файл изменялся после установки. Нужна проверка локальных правок.');
        } else {
          state.files[name] = {before:current,after:sha(output),original:input?.toString('base64') ?? null};
        }
      }
      plan.push({name,input,output});
    } catch (e) { conflicts.push(name + ' · ' + e.message); }
  }
  ensure(!conflicts.length,'Ничего не записано.\n'+conflicts.join('\n'));
  if (!undo && !plan.length) {
    console.log('Карта уже подключена. Пересобери игру и проверь меню на адресе клиента.');
    return;
  }
  for (const item of plan) console.log((undo?'↶ ':item.input?'~ ':'+ ')+item.name);
  if (action==='--check') { console.log('Изменений на диске нет. Файлов к восстановлению · '+plan.length); return; }
  const journal = {name:statePath,input:previous,output:undo?null:Buffer.from(JSON.stringify(state)+'\n')};
  writeAll(undo ? [...plan,journal] : [journal,...plan]);
  console.log((undo?'Откат выполнен':'Карта подключена к исходникам')+' · '+plan.length+' файлов. Выполни npm run build.');
}
try { main(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
