import fs from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { toolsForMac } from './brew.mjs';
import { localDir, lock, configuration, dir, postgres, root } from './system.mjs';
import { plan } from './scripts.mjs';

function dependencies() {
  const cwd=join(dir,'backend');
  const r=spawnSync('npm',['ci','--ignore-scripts','--no-fund','--no-audit','--include=prod'],{
    cwd,stdio:'inherit',env:{...process.env,npm_config_update_notifier:'false'}});
  if(r.status!==0) throw Error('Не удалось установить зависимости локального сервера. Проверьте Node.js, npm и доступ к реестру.');
}

export async function execute(action,{resolveTools=toolsForMac,home,file}={}) {
  if(!['setup','doctor','migrate','start','backup','restore-check','all','unlink'].includes(action)) throw Error('Неизвестный режим управления.');
  const setup=action==='setup';
  const saveScripts=plan(root,action==='unlink');
  if(action==='unlink') return saveScripts(localDir(home));
  if(!fs.existsSync(join(root,'node_modules','vite','package.json'))) throw Error('Сначала восстановите зависимости игры из её lock-файла. Не заменяйте существующий node_modules.');
  const aborter=new AbortController();
  const cancel=()=>aborter.abort();
  const signals=['SIGTERM','SIGINT','SIGHUP'];
  signals.forEach(s=>process.on(s,cancel));
  const mask=process.umask();
  let stop,manager;
  try {
    const tools=await resolveTools({install:setup});
    process.umask(0o077);
    console.log('PostgreSQL 18 · '+tools.pgBin+'\nMailpit · '+tools.mailpit);
    const base=localDir(home,setup);
    manager=lock(base,action);
    const cfg=await configuration(base,tools,setup);
    console.log('Каталог · '+base);
    console.log('Локальные порты · PostgreSQL '+cfg.ports.pg+' · API '+cfg.ports.api+' · SMTP '+cfg.ports.smtp+' · Mailpit '+cfg.ports.web);
    if(setup) dependencies();
    aborter.signal.throwIfAborted();
    if(!fs.existsSync(join(dir,'backend','node_modules','pg','package.json'))) throw Error('Нужен повторный запуск social:setup.');
    // No implicit connection from the developer shell to a different PostgreSQL.
    for(const k of Object.keys(process.env)) if(k.startsWith('PG')) delete process.env[k];
    const db=await import('./backend/db.mjs');
    stop=await postgres(cfg,setup,!!manager.active);
    aborter.signal.throwIfAborted();
    if(setup) await db.prepare(cfg);
    if(setup||action==='migrate') await db.migrate(cfg);
    if(action==='backup'||action==='restore-check') {
      if(action==='backup') return console.log('OK · копия БД · '+await db.backup(cfg));
      const last=file||fs.readdirSync(cfg.backupDir).filter(f=>f.endsWith('.dump')).sort().at(-1);
      if(!last) throw Error('Нет локальных копий PostgreSQL.');
      const r=await db.rehearse(cfg,resolve(cfg.backupDir,last));
      console.log('OK · пробное восстановление схемы '+r.version+' в отдельной временной базе');
      return;
    }
    const proof=await db.verify(cfg);
    const identity=join(base,'installation.id');
    if(fs.existsSync(identity)){
      if(!fs.lstatSync(identity).isFile()||fs.readFileSync(identity,'utf8').trim()!==proof.installationId)
        throw Error('Идентификатор БД не совпадает. Сверьте локальные данные и резервные копии.');
    } else if(setup) fs.writeFileSync(identity,proof.installationId+'\n',{mode:0o600,flag:'wx'});
    console.log('OK · база quadro_sim · права quadro_app · миграция '+proof.version);
    if(action==='migrate') return;
    const services=await import('./backend/services.mjs');
    aborter.signal.throwIfAborted();
    if(manager.active) await services.inspect(cfg,proof.version,manager.active==='all');
    else await services.serve(cfg,action,proof.version,aborter.signal);
    if(setup) {
      aborter.signal.throwIfAborted();
      const dump=await db.backup(cfg);
      const restored=await db.rehearse(cfg,dump);
      if(restored.installationId!==proof.installationId) throw Error('Не совпал идентификатор восстановленной БД.');
      console.log('OK · резервная копия и проверка восстановления · '+dump);
      saveScripts(base);
      console.log('Этап 01 установлен. Для запуска игры с бэкендом выполните npm run dev:all');
    } else if(action==='doctor') console.log('OK · диагностика завершена');
  } finally {
    try { if(stop) stop(); }
    finally {
      manager?.release();
      process.umask(mask);
      signals.forEach(s=>process.off(s,cancel));
    }
  }
}

if(resolve(process.argv[1]||'')===fileURLToPath(import.meta.url)) {
  execute(process.argv[2],{file:process.argv[3]}).catch(e=>{
    const clean=String(e.message).replace(/[0-9a-f]{64}/gi,'[защищено]').replace(/postgres(?:ql)?:\/\/\S+/gi,'[защищено]');
    console.error('QUADRO Social · '+clean);
    process.exitCode=1;
  });
}
