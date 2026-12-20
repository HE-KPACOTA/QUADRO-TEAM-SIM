import fs from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';

export const dir = dirname(fileURLToPath(import.meta.url));
export const root = resolve(dir,'../..');
export const ip = '127.0.0.1';
export const exists = file => fs.lstatSync(file,{throwIfNoEntry:false});
export function portTest(port=0,host=ip) {
  return new Promise((ok,fail)=>{
    const s=createServer();
    s.once('error',e=>fail(Error('Порт '+host+':'+port+' недоступен ('+e.code+'). Не останавливайте чужой процесс.',{cause:e})));
    s.listen({port,host,exclusive:true},()=>{
      const open=s.address().port;
      s.close(()=>ok(open));
    });
  });
}
async function choose(start,taken) {
  for (let port=start;port<start+64;port++) {
    if (taken.includes(port)) continue;
    try { return await portTest(port); }
    catch (e) { if(e.cause?.code!=='EADDRINUSE') throw e; }
  }
  throw Error('Нет свободного порта в диапазоне от '+start);
}
function privatePath(file,folder=false) {
  const stat=exists(file);
  if (!stat || !(folder ? stat.isDirectory() : stat.isFile() && stat.nlink===1)
     || stat.uid!==process.getuid() || (stat.mode&0o077)!==0) throw Error('Проверьте владельца и приватность '+file);
}
export function localDir(home=homedir(),create=false) {
  const base=join(home,'Library','Application Support','QUADRO-SIM','Social-01');
  if (create) fs.mkdirSync(base,{recursive:true,mode:0o700});
  if (!exists(base)) throw Error('Сначала выполните настройку social:setup.');
  privatePath(base,true);
  return base;
}
export function lock(base,action) {
  const path=join(base,'manager.lock');
  if (exists(path)) {
    privatePath(path);
    const prev=JSON.parse(fs.readFileSync(path,'utf8'));
    if (!Number.isSafeInteger(prev.pid)||prev.pid<=1) throw Error('Повреждён manager.lock. Убедитесь, что службы остановлены.');
    let live=true;
    try { process.kill(prev.pid,0); } catch(e) { if (e.code==='ESRCH') live=false; else throw e; }
    if (live) {
      if (['doctor','backup','restore-check'].includes(action) && ['all','start'].includes(prev.action)) return {active:prev.action,release(){}};
      throw Error('Уже выполняется '+prev.action+' (PID '+prev.pid+'). Завершите её через Ctrl+C и повторите.');
    }
    // A previous manager exited without cleanup. Never signal that PID.
    fs.renameSync(path,join(base,'stale-'+randomUUID()+'.lock'));
  }
  const record=JSON.stringify({pid:process.pid,action});
  fs.writeFileSync(path,record,{flag:'wx',mode:0o600});
  return {release(){ if (fs.readFileSync(path,'utf8')===record) fs.unlinkSync(path); }};
}
const secret=()=>randomBytes(32).toString('hex');
export async function configuration(base,tools,create=false) {
  const data=join(base,'postgres-18'),file=join(base,'local.json');
  if (!exists(file)) {
    if (!create || exists(data) || exists(join(base,'mailpit.db')) || exists(join(base,'installation.id'))) throw Error('Нет local.json. Существующие данные не изменены. Восстановите файл с ключами.');
    const ports={};
    for (const [k,p] of Object.entries({pg:55432,api:3001,smtp:11025,web:18025})) ports[k]=await choose(p,Object.values(ports));
    fs.writeFileSync(file,JSON.stringify({schema:1,ports,admin:secret(),app:secret()},null,2)+'\n',{mode:0o600,flag:'wx'});
  }
  privatePath(file);
  const a=JSON.parse(fs.readFileSync(file,'utf8'));
  const keys=['pg','api','smtp','web'];
  if (a.schema!==1 || !a.ports || keys.some(k=>!Number.isInteger(a.ports[k])||a.ports[k]<1024||a.ports[k]>65535) ||
       new Set(keys.map(k=>a.ports[k])).size!==4 || a.app===a.admin ||
       [a.app,a.admin].some(k=>typeof k!=='string'||!/^[a-f0-9]{64}$/.test(k))) throw Error('Некорректный local.json. Автоматический сброс запрещён.');
  const auth={port:a.ports.pg,host:ip,ssl:false};
  return {...tools,base,data,ports:a.ports,backupDir:join(base,'backups'),
    db:{...auth,user:'quadro_app',password:a.app,database:'quadro_sim'},
    admin:{...auth,user:'quadro_admin',password:a.admin,database:'postgres'}};
}
export function serviceEnv() {
  const entries=Object.entries(process.env).filter(([k])=>/^(PATH|LANG|HOME|USER|LOGNAME|TMPDIR|TZ|LC_[A-Z_]+|LD_LIBRARY_PATH)$/.test(k));
  return {...Object.fromEntries(entries),LC_ALL:'C'};
}
function runPg(cfg,bin,args,check=false) {
  const r=spawnSync(join(cfg.pgBin,bin),args,{cwd:cfg.base,env:serviceEnv(),timeout:90000,encoding:'utf8'});
  if (check && r.status===3) return false;
  if (r.status!==0) throw Error(bin+' завершился с ошибкой ('+(r.status??r.error?.code??'timeout')+'). Проверьте права, свободное место и '+join(cfg.base,'postgres.log')+'.');
  return true;
}
function init(cfg) {
  const t=fs.mkdtempSync(join(cfg.base,'.init-'));
  const pw=join(t,'bootstrap'),cluster=join(t,'cluster');
  try {
    fs.writeFileSync(pw,cfg.admin.password+'\n',{mode:0o600,flag:'wx'});
    runPg(cfg,'initdb',['-D',cluster,'--username=quadro_admin','--pwfile='+pw,'--locale=C','--encoding=UTF8',
      '--auth-local=scram-sha-256','--auth-host=scram-sha-256','--no-instructions']);
    fs.appendFileSync(join(cluster,'postgresql.conf'),"\n# QUADRO local only\nlisten_addresses = '127.0.0.1'\nport = "+cfg.ports.pg+
      "\nunix_socket_directories = ''\nshared_buffers = '32MB'\nmax_connections = 30\nlog_parameter_max_length_on_error = 0\n");
    if (exists(cfg.data)) throw Error('Каталог PostgreSQL уже занят.');
    fs.renameSync(cluster,cfg.data);
  } finally { fs.rmSync(t,{recursive:true,force:true}); }
}
function checkPid(cfg) {
  const lines=fs.readFileSync(join(cfg.data,'postmaster.pid'),'utf8').split('\n');
  if(fs.realpathSync(lines[1])!==fs.realpathSync(cfg.data)||Number(lines[3])!==cfg.ports.pg||lines[5]!==ip)
    throw Error('Каталог, адрес или порт работающего PostgreSQL не совпадает. Запуск отменён.');
}
export async function postgres(cfg,create=false,active=false) {
  if (!exists(cfg.data)) {
    if (!create || exists(join(cfg.base,'installation.id')) || exists(cfg.backupDir)) throw Error('Каталог базы отсутствует. Проверьте прежние данные до новой инициализации.');
    await portTest(cfg.ports.pg);
    init(cfg);
  }
  privatePath(cfg.data,true);
  if(fs.readFileSync(join(cfg.data,'PG_VERSION'),'utf8').trim()!=='18') throw Error('Ожидался каталог PostgreSQL 18.');
  const ctl=(args,check=false)=>runPg(cfg,'pg_ctl',['-D',cfg.data,...args],check);
  if(ctl(['status'],true)) {
    checkPid(cfg);
    return ()=>{};
  }
  if(active) throw Error('Менеджер активен, но PostgreSQL не отвечает.');
  await portTest(cfg.ports.pg);
  const log=join(cfg.base,'postgres.log');
  if(exists(log)) privatePath(log);
  ctl(['-l',log,'-w','-t','45','start']);
  const stop=()=>ctl(['-m','fast','-w','-t','30','stop']);
  try { checkPid(cfg); } catch (e) { stop(); throw e; }
  return stop;
}
