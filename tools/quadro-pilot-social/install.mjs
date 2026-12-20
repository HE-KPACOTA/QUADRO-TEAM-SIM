import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {randomUUID,createHash} from 'node:crypto';
import {join,dirname,resolve,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {flightChanges} from './logs-hooks.mjs';
import {projectChanges} from './projects-hooks.mjs';
import {courses} from './backend/courses.mjs';
import {courseHash} from './backend/projects-hash.mjs';

const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'../..');
const base='tools/quadro-social-01/backend/',src='src/pilot/',server=base+'pilot/';
const project=p=>join(root,p),content=p=>fs.readFileSync(project(p),'utf8');
const sha=b=>createHash('sha256').update(b).digest('hex');
const exists=p=>fs.lstatSync(p,{throwIfNoEntry:false});
function guard(path){
  for(let f=project(path);f!==root;f=dirname(f)){
    if(!f.startsWith(root+'/')||exists(f)?.isSymbolicLink())throw Error('Недопустимый путь '+path);
  }
  if(exists(project(path))&&!exists(project(path)).isFile())throw Error('Ожидался файл '+path);
}
function patch(old,a,b){
  if(old.includes(b))return old;
  if(old.split(a).length!==2)throw Error('Версия исходников отличается. Проверьте участок '+a.slice(0,68));
  return old.replace(a,()=>b);
}
function atomic(file,buf){
  fs.mkdirSync(dirname(file),{recursive:true});
  const tmp=file+'.'+randomUUID()+'.tmp';
  try {
    fs.writeFileSync(tmp,buf,{flag:'wx',mode:0o600});
    fs.chmodSync(tmp,(exists(file)?.mode??0o644)&0o777);
    fs.renameSync(tmp,file);
  }finally{fs.rmSync(tmp,{force:true})}
}
function verifyPackage(){
  const m=fs.readFileSync(join(here,'SHA256SUMS'),'utf8').trim().split('\n');
  const files=new Set();
  for(const row of m){
    const [sum,p]=row.split('  ');
    if(!p||p.includes('..')||(!p.startsWith('tools/quadro-pilot-social/')&&p!=='.opencode/commands/quadro-pilot-social.md'))throw Error('Проверьте SHA256SUMS.');
    guard(p);
    if(sha(fs.readFileSync(project(p)))!==sum)throw Error('Изменён файл патча '+p+'. Проверьте версию архива.');
    files.add(relative(here,project(p)));
  }
  return files;
}
function dependencies(){
  const pkg=JSON.parse(content('package.json'));
  for(const [k,v] of Object.entries({'dev:all':'all','social:backup':'backup','social:doctor':'doctor','social:migrate':'migrate'})){
    if(pkg.scripts?.[k]!=='node tools/quadro-social-01/cli.mjs '+v)throw Error('Требуется установленный этап 01 · '+k);
  }
  for(const p of ['src/main.js','src/start.js','src/flight/raceSites.js','src/workshop/lab.js','map-editor/src/model.js',base+'migrations/001_infrastructure.sql',base+'api.mjs',base+'db.test.mjs',base+'services.mjs'])guard(p);
  for(const name of ['pg','nodemailer','fastify','ws'])if(!exists(project(base+'node_modules/'+name+'/package.json')))throw Error('Нет зависимости '+name+' этапа 01. Проверьте social:setup.');
  if(!content('index.html').includes('id="start-overlay"') || !content('index.html').includes('src/start.js'))throw Error('Проверьте точку входа главного меню. Не удалось опознать start-overlay или src/start.js.');
}
export async function plan(){
  const files=verifyPackage();
  dependencies();
  const {sitesFor}=await import(pathToFileURL(project('src/flight/raceSites.js')).href);
  const routes=['savok','luzhniki'].flatMap(k=>sitesFor(k));
  if(routes.length!==Object.keys(courses).length)throw Error('Состав встроенных трасс изменился. Сверьте каталог перед установкой.');
  for(const t of routes) if(courses[t.id]?.mm!==t.mm||courses[t.id]?.hash!==await courseHash(t.doc))
    throw Error('Несовпадение геометрии или класса маршрута '+t.id+'. Сверьте каталог до установки.');
  const work={...flightChanges(root),...projectChanges(root)};
  let start=content('src/start.js');
  const link="import('./pilot/entry.js').catch(() => console.warn('[QUADRO] Профиль пилота временно недоступен.'));";
  if(!start.includes(link)){
    if(start.includes('pilot/entry.js'))throw Error('Уже найден другой способ входа в профиль.');
    start+='\n// QUADRO Pilot Social · isolated entry\n'+link+'\n';
  }
  work['src/start.js']=start;
  let api=content(base+'api.mjs');
  api=patch(api,"import Fastify from 'fastify';","import { register as pilotRoutes } from './pilot/auth.mjs';\nimport { invoke as pilotDispatch } from './pilot/dispatcher.mjs';\nimport Fastify from 'fastify';");
  api=patch(api,'function buildApi({ db, port','function buildApi({ db, smtp, web, port');
  api=patch(api,'  attachProbe(app, allowed);','  pilotRoutes(app,{pool,smtp,web,allowed:raw=>allowed(raw,true),invoke:pilotDispatch});\n  attachProbe(app, allowed);');
  work[base+'api.mjs']=api;
  work[base+'services.mjs']=patch(content(base+'services.mjs'),'startApi({port:p.api,db:cfg.db,','startApi({port:p.api,smtp:p.smtp,web:p.web,db:cfg.db,');
  // Keep the original negative ledger tests and simulate both installed rows for the happy path.
  let dbtest=content(base+'db.test.mjs');
  dbtest=patch(dbtest,'const mockPool =',`const second='002_pilot.sql';
const rowTwo={name:second,version:'002',sha256:createHash('sha256').update(await readFile(new URL('./migrations/'+second,import.meta.url))).digest('hex')};
const mockPool =`);
  dbtest=patch(dbtest,"assert.equal(await readiness(mockPool([row])),'001');","assert.equal(await readiness(mockPool([row,rowTwo])),'002');\n  await assert.rejects(readiness(mockPool([row])),/миграции/);");
  dbtest=patch(dbtest,'mockPool([row],false)','mockPool([row,rowTwo],false)');
  work[base+'db.test.mjs']=dbtest;
  const values=new Map();
  for(const f of files){
    if(f.startsWith('client/')||f.startsWith('backend/')){
      const dest=f==='backend/002_pilot.sql'?base+'migrations/002_pilot.sql':f.startsWith('client/')?src+f.slice(7):server+f.slice(8);
      guard(dest);
      const data=fs.readFileSync(join(here,f));
      if(exists(project(dest))&&!fs.readFileSync(project(dest)).equals(data))throw Error('Сохранён существующий файл другой версии · '+dest);
      values.set(dest,data);
    }
  }
  for(const [p,data] of Object.entries(work))values.set(p,Buffer.from(data));
  const result=[];
  for(const [path,data] of values){
    guard(path);
    const old=exists(project(path))?fs.readFileSync(project(path)):null;
    if(!old?.equals(data))result.push({path,old,data});
  }
  console.log('OK · проверены этап 01, редактор, мастерская и '+routes.length+' трассы · файлов к установке '+result.length);
  return result;
}
const isCurrent=({path,old})=>old===null?!exists(project(path)):!!exists(project(path))&&fs.readFileSync(project(path)).equals(old);
export async function install({home,run}={}){
  const changes=await plan();
  const {localDir,lock}=await import('../quadro-social-01/system.mjs');
  const data=localDir(home);
  const execute=run|| (async action=>{
    const ret=spawnSync(process.execPath,['tools/quadro-social-01/cli.mjs',action],{cwd:root,stdio:'inherit'});
    if(ret.status!==0)throw Error('Не пройден этап '+action+'. Сохраните журнал ошибки и повторите команду после исправления.');
  });
  const idle=()=>lock(data,'pilot-install');
  idle().release();
  if(changes.length){
    await execute('backup');
    await execute('restore-check');
    const manager=idle();
    try{
      const dir=join(data,'source-backups',new Date().toISOString().replaceAll(':','-')+'-'+randomUUID());
      fs.mkdirSync(dir,{recursive:true,mode:0o700});
      if(!changes.every(isCurrent))throw Error('Исходные файлы изменились во время проверки.');
      for(const {path,old} of changes)if(old){
        const copy=join(dir,path);
        fs.mkdirSync(dirname(copy),{recursive:true,mode:0o700});
        fs.writeFileSync(copy,old,{flag:'wx',mode:0o600});
      }
      fs.writeFileSync(join(dir,'manifest.json'),JSON.stringify(changes.map(({path,old,data})=>({path,before:old?sha(old):null,after:sha(data)})),null,2),{flag:'wx',mode:0o600});
      console.log('Копия исходников · '+dir);
      const done=[];
      try{
        for(const c of changes){
          if(!isCurrent(c))throw Error('Конфликт изменения '+c.path);
          atomic(project(c.path),c.data);done.push(c);
        }
      }catch(e){
        for(const c of done.reverse())if(fs.readFileSync(project(c.path)).equals(c.data)){
          if(c.old)atomic(project(c.path),c.old);else fs.unlinkSync(project(c.path));
        }
        throw e;
      }
    }finally{manager.release()}
  }
  await execute('migrate');
  await execute('doctor');
  console.log('Готово · QUADRO Pilot Social · запускайте игру через npm run dev:all.');
}
if(resolve(process.argv[1]||'')===fileURLToPath(import.meta.url)){
  const action=process.argv[2]||'plan';
  (action==='apply'?install():action==='plan'?plan():Promise.reject(Error('Укажите plan или apply.'))).catch(e=>{console.error(e.message);process.exitCode=1;});
}
