// QUADRO.TEAM SIM · Видеосистемы Analog и HDZero для Betaflight SITL.
// Git applies each file only to a private scratch copy, never to the user's checkout.
import {
  chmodSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  renameSync, rmSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const folder = 'docs/quadro-video-link/';
const root = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '../..'));
const expected = '4bfee9ae8c866ef77b6a03bc7d9459e8dc9fdafe3f6dcfe3ca7dde7ba4c46b9c';
const journal = folder+'.video-link-state.json';
const manifest = [
  {
    "name": "docs/cycles/008-video-link.md",
    "mode": "100644",
    "createdSha": "fe45ffcec2c59b75b6350b7de8459179205118fa4cf1fb1b6053709a288f8039"
  },
  {
    "name": "src/betaflight/.gitignore",
    "mode": "100644",
    "createdSha": "8e1ea22196ce8b4133655f0dcfce1aaea29f5543dc9a264c221b22150433f645"
  },
  {
    "name": "src/betaflight/echo.js",
    "mode": "100644",
    "createdSha": "3f264098a29326464646fa41d10bb2184cc21a3d4087beced1865091b4e7cac6"
  },
  {
    "name": "src/betaflight/flight.js",
    "mode": null
  },
  {
    "name": "src/betaflight/hdFont.js",
    "mode": "100644",
    "createdSha": "9cb72ec6030f873019cdd362ddb5ca9f50f4fbd495b13a74b392f49fde2efc41"
  },
  {
    "name": "src/betaflight/help.js",
    "mode": null
  },
  {
    "name": "src/betaflight/osd.js",
    "mode": null
  },
  {
    "name": "src/betaflight/pilot.js",
    "mode": null
  },
  {
    "name": "src/betaflight/videoProfile.js",
    "mode": "100644",
    "createdSha": "000d96584c32a433f96aca5498e867157fbfd43271a69d83e45e45162e261232"
  },
  {
    "name": "src/betaflight/videoReceiver.js",
    "mode": "100644",
    "createdSha": "f8f1dc72645981b406ec5d373299c51f017b8a2cc1ffd9fae470421aca923c67"
  },
  {
    "name": "src/fleet/garage.js",
    "mode": null
  },
  {
    "name": "src/render/Renderer.js",
    "mode": null
  },
  {
    "name": "tests/browser/hdzero.spec.js",
    "mode": "100644",
    "createdSha": "2f74f76f6fb1b65b74f348076ca6aaaf8a259e6ab186c97164b60cdd16e8ee94"
  },
  {
    "name": "tests/browser/osd-pixel.spec.js",
    "mode": null
  },
  {
    "name": "tests/browser/simulator.spec.js",
    "mode": null
  },
  {
    "name": "tests/unit/bf-echo.test.js",
    "mode": "100644",
    "createdSha": "e08494fdbbdb050b2674fd991f1152f73d815d97e5d0f3067900f318bac227ae"
  },
  {
    "name": "tests/unit/bf-hd-font.test.js",
    "mode": "100644",
    "createdSha": "291e433788cb71f1da3b52ae066971f714021b128be47b513b355f99eba9104b"
  },
  {
    "name": "tests/unit/bf-hd-profile.test.js",
    "mode": "100644",
    "createdSha": "a866770cdfa23586e36124c2417789e47ce7b9f96acc287f9746808cfe10507d"
  },
  {
    "name": "tests/unit/bf-pilot.test.js",
    "mode": null
  },
  {
    "name": "tests/unit/bf-video.test.js",
    "mode": "100644",
    "createdSha": "503bcb0a9e5cd9438a85372126a50da9184e47180335c0afe960dc30ecfe9baa"
  },
  {
    "name": "tests/video-link/verify.mjs",
    "mode": "100644",
    "createdSha": "469f05183dd294be696192112d85fc80e4750964cfb073167e6fcbcff16b86e8"
  },
  {
    "name": "tools/betaflight/arm-window.mjs",
    "mode": "100644",
    "createdSha": "d6daa9072531f5ab8558b11945d61288ee10c683c6a57d396e14e55b8c614d8b"
  },
  {
    "name": "tools/betaflight/bridge.mjs",
    "mode": null
  },
  {
    "name": "tools/betaflight/engine.mjs",
    "mode": null
  },
  {
    "name": "tools/betaflight/hd-font.mjs",
    "mode": "100644",
    "createdSha": "b27193ac77379e6b7ee451b49e86da0c4e4c124cd873c4c313601d67352c9975"
  },
  {
    "name": "tools/betaflight/hd-profile.mjs",
    "mode": "100644",
    "createdSha": "c21078daae643f2d3291f2fa3ce08f77ed61898e776bc96e7cfe1406cdfad847"
  },
  {
    "name": "tools/betaflight/msp-test.mjs",
    "mode": null
  },
  {
    "name": "tools/betaflight/profiles.mjs",
    "mode": null
  },
  {
    "name": "tools/betaflight/sitl-client.mjs",
    "mode": "100644",
    "createdSha": "4ffb8c3f07638f14b88e4c35de1dcaf6a6083ca76e1ab2df6576da049c8d52ca"
  },
  {
    "name": "tools/betaflight/smoke.mjs",
    "mode": null
  }
];
const sha = bytes => bytes === null ? null : createHash('sha256').update(bytes).digest('hex');
const stat = p => lstatSync(p, {throwIfNoEntry:false});
function guard(ok, message) { if (!ok) throw new Error(message); }

// Do not follow symlinks or modify hardlinked files, including a symlinked parent.
function read(name) {
  let parent = root;
  for (const segment of name.split('/').slice(0,-1)) {
    parent = join(parent,segment);
    const info = stat(parent);
    if (!info) return null;
    guard(info.isDirectory(), 'Ожидался каталог без ссылок · '+parent);
  }
  const file = join(root,name);
  const info = stat(file);
  if (!info) return null;
  guard(info.isFile() && info.nlink===1, 'Нужен обычный файл без ссылок · '+name);
  return readFileSync(file);
}

function changes() {
  const raw = read(folder+'video-link.patch');
  guard(sha(raw)===expected,'Изменён или отсутствует video-link.patch. Проверь комплект.');
  const patches = raw.toString().split(/(?=^diff --git )/m);
  guard(patches.length===manifest.length,'Неполный комплект файлов.');
  return manifest.map(({name,mode},i) => {
    guard(patches[i].startsWith('diff --git a/'+name+' b/'+name+'\n'),'Неверный путь в патче.');
    return {name, mode, createdSha:manifest[i].createdSha, patch:patches[i]};
  });
}

function git(cwd, patch, reverse, check) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('GIT_')));
  env.GIT_CEILING_DIRECTORIES = dirname(cwd);
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = process.platform==='win32' ? 'NUL' : '/dev/null';
  const args = ['apply','--whitespace=nowarn'];
  if (reverse) args.push('--reverse');
  if (check) args.push('--check');
  const r = spawnSync('git',['-c','core.autocrlf=false',...args,'-'],{cwd,env,input:patch,encoding:'utf8'});
  if (r.error) throw r.error;
  guard(r.status!==null,'Git не завершил проверку.');
  return r;
}

// Require one unambiguous direction and verify an exact round trip before any
// write. Preserve CRLF, unrelated local changes and the original permission bits.
function evaluate(work, item, input, undo) {
  const {name,mode,patch} = item;
  const file = join(work,name);
  mkdirSync(dirname(file),{recursive:true});
  const text = input?.toString() ?? '';
  const crlf = text.includes('\r\n');
  guard(!input || (Buffer.from(text).equals(input) && !text.includes('\0')),
    'Ожидается текст UTF-8.');
  guard(!text.replaceAll('\r\n','').includes('\r') && !(crlf && /(?<!\r)\n/.test(text)),
    'Смешанные окончания строк.');
  if (input!==null) {
    writeFileSync(file,text.replaceAll('\r\n','\n'),{flag:'wx',mode:stat(join(root,name)).mode & 0o777});
  }
  const result = () => {
    if (!stat(file)) return null;
    const bytes = readFileSync(file);
    return crlf ? Buffer.from(bytes.toString().replaceAll('\n','\r\n')) : bytes;
  };
  // Never claim a different file under a newly introduced name. Check
  // additions by their content, including versions present without a journal.
  const contentHash = sha(Buffer.from(text.replaceAll('\r\n','\n')));
  if (!undo && mode && input!==null) {
    guard(contentHash===item.createdSha,'Существующий файл отличается от поставляемого.');
    return null;
  }
  const forward = git(work,patch,undo,true);
  const backward = git(work,patch,!undo,true);
  if (!undo && forward.status!==0 && backward.status===0) {
    guard(!mode,'Файл для добавления не найден в рабочей копии.');
    // Check roundtrip even for pre-existing edits that lacked our journal.
    const reverse = git(work,patch,true,false);
    guard(reverse.status===0 && git(work,patch,false,false).status===0 && sha(input)===sha(result()),
      'Похожее изменение уже есть, но отличается от поставляемого.');
    return null;
  }
  guard(forward.status===0 && backward.status!==0,
    'Конфликт. '+(forward.stderr.trim().slice(-440) || 'Неоднозначный контекст.'));
  const apply = git(work,patch,undo,false);
  guard(apply.status===0,'Ошибка Git. '+apply.stderr.trim().slice(-440));
  const output = result();
  guard(sha(input)!==sha(output),'Git не преобразовал файл.');
  if (!undo && mode) guard(sha(output)===item.createdSha,'Добавляемый файл отличается от патча.');
  if (!undo && /\.[cm]?js$/.test(name)) {
    const kind = name.endsWith('.cjs')?'commonjs':'module';
    const syntax = spawnSync(process.execPath,['--input-type='+kind,'--check'],{input:output,encoding:'utf8'});
    guard(syntax.status===0,'Ошибка синтаксиса. '+(syntax.stderr || '').slice(-440));
  }
  const reverse = git(work,patch,!undo,false);
  guard(reverse.status===0 && sha(input)===sha(result()),'Невозможен точный откат.');
  return {name,input,output,permissions:input===null ? (mode==='100755' ? 0o755 : 0o644) : stat(join(root,name)).mode & 0o777};
}

function replace(name, input, output, permissions) {
  const path = join(root,name);
  const check = () => guard(sha(read(name))===sha(input),'Во время установки изменён файл · '+name);
  check();
  if (output===null) { unlinkSync(path); return; }
  if (input===null) mkdirSync(dirname(path),{recursive:true});
  const staged = path+'.tmp-'+randomUUID();
  try {
    writeFileSync(staged,output,{flag:'wx',mode:0o600});
    chmodSync(staged,permissions);
    check();
    // link() fails if someone else created a file in the meantime.
    if (input===null) linkSync(staged,path);
    else renameSync(staged,path);
  } finally { rmSync(staged,{force:true}); }
}

function writeAll(plan) {
  const written = [];
  try {
    for (const item of plan) {
      replace(item.name,item.input,item.output,item.permissions);
      written.push(item);
      guard(sha(read(item.name))===sha(item.output),'Не удалось проверить · '+item.name);
    }
  } catch (error) {
    let incomplete = false;
    for (const item of written.reverse()) {
      if (incomplete && item.name===journal) continue;
      try { replace(item.name,item.output,item.input,item.permissions); }
      catch (problem) {
        incomplete = true;
        console.error('Проверь вручную · '+problem.message);
      }
    }
    throw error;
  }
}

function main(work) {
  guard(Number(process.versions.node.split('.')[0]) >= 18, 'Требуется Node.js 18 или новее.');
  const [action='--check'] = process.argv.slice(2);
  guard(process.argv.length<=3 && ['--check','--apply','--rollback'].includes(action),
    'Используй --check, --apply или --rollback.');
  guard(realpathSync('.')===root,'Запусти установщик из корня игры, рядом с package.json и src.');
  const undo = action==='--rollback';
  const files = changes();
  const raw = read(journal);
  const state = raw ? JSON.parse(raw.toString()) : {sha:expected,files:{}};
  const digest = s => typeof s==='string' && /^[a-f0-9]{64}$/.test(s);
  guard(state?.sha===expected && state.files && !Array.isArray(state.files)
    && typeof state.files==='object' && Object.entries(state.files).every(([name,r])=>{
      const item = files.find(f=>f.name===name);
      return item && r && digest(r.after) && (item.mode ? r.before===null : digest(r.before));
    }), 'Журнал от другой версии или повреждён · '+journal);
  if (undo && !raw) {
    console.log('Нет изменений этого установщика. Файлы оставлены на месте.');
    return;
  }
  if (!undo) {
    const needed = [
      'package.json', 'src/main.js', 'src/fleet/specs.js', 'src/betaflight/flight.js',
      'src/betaflight/state.js', 'src/betaflight/osd.js', 'tools/betaflight/engine.mjs',
      'tools/betaflight/bridge.mjs', 'tools/betaflight/profiles.mjs', 'tools/betaflight/world.mjs',
    ];
    const missing = needed.filter(name=>!read(name)?.length);
    guard(!missing.length, 'Нужна версия с Betaflight SITL. Проверь файлы · '+missing.join(', '));
    guard(/new\s+FlightLink\s*\(/.test(read('src/main.js').toString()),
      'Проверь интеграцию FlightLink в src/main.js. Ожидается QUADRO с Betaflight SITL.');
  }
  console.log('Корень игры · '+root);
  const plan = [], conflicts = [];
  for (const item of files) {
    const {name} = item;
    const record = state.files[name];
    if (undo && !record) continue;
    try {
      const input = read(name);
      const current = sha(input);
      if (record && current===(undo ? record.before : record.after)) continue;
      if (record) guard(current===(undo ? record.after : record.before),
        'Файл изменился после установки. Сначала сверить локальные правки.');
      const change = evaluate(work,item,input,undo);
      if (!change) {
        guard(!record,'Исходная версия больше не совпадает с журналом.');
        continue;
      }
      const hash = sha(change.output);
      if (record) guard(hash===(undo ? record.before : record.after),'Невозможно восстановить исходные байты.');
      else state.files[name] = {before:current,after:hash};
      plan.push(change);
    } catch (error) {
      if (error.code==='ENOENT' && error.syscall?.includes('git')) throw new Error('Для установки нужен Git.');
      conflicts.push(name+' · '+error.message);
    }
  }
  guard(!conflicts.length,'Ничего не записано.\n'+conflicts.join('\n'));
  if (!undo && !plan.length) {
    console.log('Профили видеосвязи уже подключены. Изменений нет. Проверь сборку и адрес игры.');
    return;
  }
  for (const item of plan) console.log((undo?'↶ ':item.input===null?'+ ':'~ ')+item.name);
  if (action==='--check') {
    console.log('Патч совместим. Файлов к обновлению · '+plan.length+'. Изменений на диске нет.');
    return;
  }
  // Ignore untouched pre-existing files. Record only what this invocation owns.
  const log = {name:journal,input:raw,output:undo?null:Buffer.from(JSON.stringify(state,null,2)+'\n'),permissions:0o600};
  const updates = undo ? [...plan, log] : [log, ...plan];
  writeAll(updates);
  console.log((undo?'Откат выполнен':'Видеосистемы установлены')+' · '+plan.length+' файлов. Проверь npm test, npm run build и npm run bf:doctor. Перед полётом перезапусти сервер.');
}

const work = mkdtempSync(join(realpathSync(tmpdir()),'quadro-video-link-'));
try { main(work); }
catch (error) { console.error(error.message); process.exitCode = 1; }
finally { rmSync(work,{force:true,recursive:true}); }
