// QUADRO Pilot 02.1 — source-only repair. No DDL, service installation or user data changes.
import fs from 'node:fs';
import {resolve,dirname,join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID,createHash} from 'node:crypto';
import {lock,localDir} from '../quadro-social-01/system.mjs';

const here=dirname(fileURLToPath(import.meta.url)),root=resolve(here,'../..');
const base='tools/quadro-social-01/backend/',fix='tools/quadro-pilot-fix/';
const localKey='@local/pilot-client.json';
const src=p=>p===localKey?join(localDir(),'pilot-client.json'):join(root,p),stat=p=>fs.lstatSync(p,{throwIfNoEntry:false});
const sha=b=>b===null?null:createHash('sha256').update(b).digest('hex');
const guard=path=>{
  const abs=src(path);
  if(path===localKey) {
    const info=stat(abs);
    if(info&&(!info.isFile()||info.nlink!==1||info.uid!==process.getuid()||(info.mode&0o077)!==0))throw Error('Проверьте доступ к pilot-client.json.');
    return abs;
  }
  if(!path||path.split('/').some(s=>!s||s==='.'||s==='..')||relative(root,abs)!==path)throw Error('Недопустимый путь.');
  for(let f=abs;f!==root;f=dirname(f))if(stat(f)?.isSymbolicLink())throw Error('Символьная ссылка · '+path);
  if(stat(abs)&&!stat(abs).isFile())throw Error('Нужен обычный файл · '+path);
  return abs;
};
const read=p=>fs.readFileSync(guard(p),'utf8');
const before=p=>stat(guard(p))?fs.readFileSync(src(p)):null;
function integrity(){
  const m=read(fix+'SHA256SUMS').trim().split('\n');
  const files=new Set();
  for(const row of m){
    const [sum,p]=row.split('  ');
    if(!p||!(p.startsWith(fix)||p==='.opencode/commands/quadro-pilot-fix.md')||sha(before(p))!==sum)
      throw Error('Не совпала контрольная сумма · '+(p||'SHA256SUMS'));
    files.add(p);
  }
  for(const n of ['install.mjs','profile-probe.mjs','transport.js','verify.mjs','fix.test.mjs','boot.mjs','standalone.mjs','local-server.cjs','deploy-mac.sh','client-smoke.cjs'])
    if(!files.has(fix+n))throw Error('Неполный комплект · '+n);
}
function change(text,a,b){
  if(text.includes(b))return text;
  if(text.split(a).length!==2)throw Error('Не совпадает исходный код · '+a.slice(0,85));
  return text.replace(a,()=>b);
}
export function scripts(raw){
  const obj=JSON.parse(raw),s=obj.scripts;
  const cli='node tools/quadro-social-01/cli.mjs all';
  if(s?.['dev:all']!==cli||!s['social:doctor'])throw Error('Не найдены команды QUADRO Social 01.');
  const add={'dev:offline':'vite --strictPort','profile:check':'node '+fix+'verify.mjs check','profile:verify':'node '+fix+'verify.mjs smoke'};
  if(s.dev!==cli&&!/^vite(?: --strictPort)?$/.test(s.dev))throw Error('Свой сценарий dev. Сохраните параметры запуска и сверьте их с dev:all.');
  const match=raw.match(/^([ \t]*)"dev"\s*:\s*"(?:[^"\\]|\\.)*"/m);
  if(!match)throw Error('Проверьте scripts.dev.');
  const lines=[];
  for(const [k,v] of Object.entries(add)){
    if(Object.hasOwn(s,k)&&s[k]!==v)throw Error('Уже задана другая команда '+k+'.');
    if(!Object.hasOwn(s,k))lines.push(match[1]+JSON.stringify(k)+': '+JSON.stringify(v)+',');
  }
  const offline=s.dev==='vite'||s.dev==='vite --strictPort';
  if(offline&&s['predev']&&/social:start/.test(s.predev))throw Error('predev уже запускает отдельный сервер. Сверьте сценарий.');
  lines.push(match[1]+'"dev": '+JSON.stringify(cli));
  const result=raw.replace(match[0],()=>lines.join(raw.includes('\r\n')?'\r\n':'\n'));
  const check=JSON.parse(result);
  for(const [k,v] of Object.entries({...add,dev:cli})) {
    if(check.scripts[k]!==v)throw Error('Ошибка проверки scripts.'+k);
    if(k in s)check.scripts[k]=s[k];else delete check.scripts[k];
  }
  if(JSON.stringify(obj)!==JSON.stringify(check))throw Error('Лишнее изменение package.json.');
  return result;
}
function services(text){
  text=change(text,"import { startApi } from './api.mjs';","import { startApi } from './api.mjs';\nimport { probe, localGame, freeGame } from './profile-probe.mjs';");
  text=change(text,'  await socketProbe(url);',"  await socketProbe(url);\n  if(version==='002')await probe(url,{ready:false});");
  text=change(text,"if(full) await apiProbe('http://localhost:5173',version);","if(full) await apiProbe(localGame().origin,version);");
  text=change(text,"  const frontPort=test ? await portTest() : 5173;\n  const frontHost=test ? ip : 'localhost';\n  if(mode==='all') await portTest(frontPort,frontHost);",`  const front=test?{host:ip,port:await portTest()}:localGame();
  const frontPort=front.port;
  if(mode==='all'){
    if(Object.values(p).includes(frontPort))throw Error('Порт игры совпадает с портом локальной службы. Проверьте server.json.');
    await freeGame(front,portTest);
  }`);
  text=change(text,'vite=gameProcess(cfg,mode,frontPort);','vite=gameProcess(cfg,mode,frontPort,front.host);');
  text=change(text,"const game='http://'+frontHost+':'+frontPort;","const game=test?hostUrl(frontPort):front.origin;");
  text=change(text,'function gameProcess(cfg,mode,port) {','export function gameProcess(cfg,mode,port,host) {');
  text=change(text,'[String(port),String(cfg.ports.api),mode,cfg.base]','[String(port),String(cfg.ports.api),mode,cfg.base,host]');
  return text;
}
function vite(text){
  text=change(text,'const [front,api,mode,base]=process.argv.slice(2);',`const [front,api,mode,base,gameHost]=process.argv.slice(2);
if(!['127.0.0.1','localhost','::1'].includes(gameHost))throw Error('Ожидался локальный адрес игры.');`);
  return change(text,"server:{host:test ? ip : 'localhost',","server:{host:test ? ip : gameHost,");
}
function entry(text){
  const block=`import { request } from './profile-transport.js';
export { request };
`;
  if(text.includes(block))return text;
  const old=`const endpoint='/api/social/pilot';
export async function request(cmd,b={}) {
  let response,data;
  try {
    response=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({cmd,b}),signal:AbortSignal.timeout(16000)});
    data=await response.json();
  } catch {
    throw Error('Нет связи с профилем. Запусти игру через npm run dev:all и повтори вход.');
  }
  if(!response.ok) throw Error(data.error||'Запрос не выполнен. Обнови профиль.');
  return data;
}
`;
  return change(text,old,block);
}
function mainMac(text){
  text=change(text,"let client;",`let client;
const local=require('./local-server.cjs').launcher();
let quitting=false;
app.on('before-quit',event=>{
  if(!local.active())return;
  event.preventDefault();
  if(quitting)return;
  quitting=true;
  local.stop().then(()=>app.quit()).catch(()=>app.exit(1));
});`);
  return change(text,'client = createClient(folder, { reveal, quit:', 'client = createClient(folder, { reveal, prepare:local.prepare, quit:');
}
function windowMac(text){
  text=change(text,'{ reveal, quit, ask = dialog.showMessageBox }','{ reveal, quit, prepare, ask = dialog.showMessageBox }');
  return change(text,"    update('connecting');",`    update('connecting');
    if(prepare) {
      try { await prepare(target); }
      catch(e) {
        const known=['config','localBusy','localFailed','localConfig','localDb','localTimeout','localOrigin'];
        return fail(known.includes(e.message)?e.message:'localFailed');
      }
      if(closed)return;
    }`);
}
function statusMac(text){
  return change(text,"  connecting:['Подключение', 'Проверяем, запущен ли симулятор.'],",`  connecting:['Подключение', 'Проверяем игру и профиль пилота. Первый запуск может занять до минуты.'],
  localConfig:['Проверьте установку', 'Не найдены Node.js или папка игры. Если папка переместилась, повторите /quadro-pilot-fix в новом каталоге.'],
  localFailed:['Службы не запустились', 'Закройте приложение. Проверьте npm run social:doctor в папке игры и повторите запуск.'],
  localTimeout:['Службы ещё не готовы', 'Дождитесь остановки предыдущего сеанса и нажмите «Повторить».'],
  localDb:['Проверьте базу профилей', 'Проверьте npm run social:doctor и версию 002. Данные профилей сохранены.'],
  localOrigin:['Проверьте адрес', 'Порт в server.json должен совпадать с портом игрового сервера.'],
  localBusy:['Порт уже занят', 'Обнаружен другой сервер или старая версия игры без профиля. Остановите свой прежний сервер через Ctrl+C и нажмите «Повторить».'],`);
}
function patchViteConfig(text){
  return change(text,'async function enableLocalFlight(server) {',`async function enableLocalFlight(server) {
  try {
    const link=pathToFileURL(join(server.config.root,'tools/quadro-pilot-fix/standalone.mjs'));
    await (await import(link.href)).connectExisting(server);
  } catch { console.warn('[QUADRO] Проверьте подключение профиля.'); }`);
}
function launchConfig(old){
  if(old){
    const c=JSON.parse(old);
    if(c.version!=='02.1'||c.root!==root&&stat(c.root))throw Error('Для Mac уже настроен другой экземпляр игры. Проверьте pilot-client.json.');
  }
  return Buffer.from(JSON.stringify({version:'02.1',root,node:process.execPath},null,2)+'\n');
}
const mac='desktop-mac/app/';
const paths=['package.json',base+'services.mjs',base+'game.mjs','src/pilot/entry.js',mac+'main.cjs',mac+'window.cjs',mac+'status.js','vite.config.js',base+'profile-probe.mjs','src/pilot/profile-transport.js',mac+'local-server.cjs',localKey];
export function plan(){
  integrity();
  for(const [path,key] of [
    [base+'api.mjs','pilotRoutes(app,'],[base+'pilot/auth.mjs',"'/api/social/pilot'"],
    [base+'migrations/002_pilot.sql','social.pilot_graph'],['src/start.js','pilot/entry.js'],
    ['src/pilot/app.js',"call('state')"],[base+'game.mjs','^/api/social/'],
    [base+'services.mjs','smtp:p.smtp,web:p.web'],[base+'services.mjs','frontendPorts:[5173,4173,frontPort]']
  ])if(!read(path).includes(key))throw Error('Не найдено подключение этапа 02 · '+path+' · '+key);
  const patches=[scripts,services,vite,entry,mainMac,windowMac,statusMac,patchViteConfig];
  const result=[];
  for(const [i,path] of paths.entries()){
    const old=before(path);
    let next;
    if(path===localKey)next=launchConfig(old);
    else if(i<patches.length) {
      const current=old.toString();
      const raw=patches[i](i===0?current:current.replaceAll('\r\n','\n'));
      next=Buffer.from(i>0&&current.includes('\r\n')?raw.replaceAll('\n','\r\n'):raw);
    } else {
      if(path===mac+'local-server.cjs')next=Buffer.from(read(fix+'local-server.cjs').replace('@@WORKER@@',sha(before(fix+'boot.mjs'))));
      else next=before(fix+(path.startsWith(base)?'profile-probe.mjs':'transport.js'));
      if(old&&!old.equals(next))throw Error('Другая версия файла · '+path);
    }
    if(!next.equals(old||Buffer.alloc(0)))result.push({path,old,next});
  }
  return result;
}
function write(path,data){
  const file=guard(path);
  if(data===null)return fs.unlinkSync(file);
  const tmp=file+'.'+randomUUID()+'.tmp';
  try {
    fs.writeFileSync(tmp,data,{mode:0o600,flag:'wx'});
    fs.chmodSync(tmp,(stat(file)?.mode??(path===localKey?0o600:0o644))&0o777);
    fs.renameSync(tmp,file);
  }finally{fs.rmSync(tmp,{force:true})}
}
function commit(rows){
  const done=[];
  try {
    for(const row of rows){
      if(sha(before(row.path))!==sha(row.old))throw Error('Конфликт изменения · '+row.path);
      write(row.path,row.next);done.push(row);
    }
  }catch(e){
    for(const row of done.reverse())if(sha(before(row.path))===sha(row.next))write(row.path,row.old);
    throw e;
  }
}
function apply(mode,name){
  integrity();
  const local=localDir(),manager=lock(local,'profile-fix');
  try{
    const backups=join(local,'source-backups');
    if(stat(backups)&&!stat(backups).isDirectory())throw Error('Проверьте каталог копий исходников.');
    if(mode==='rollback'){
      if(!/^pilot-fix-[a-f0-9-]{36}$/.test(name))throw Error('Укажите идентификатор копии pilot-fix-…');
      const dir=join(backups,name);
      if(!stat(dir)?.isDirectory())throw Error('Нет указанной копии.');
      const rows=JSON.parse(fs.readFileSync(join(dir,'manifest.json'),'utf8')).map(({path,from,to})=>{
        if(!paths.includes(path))throw Error('Недопустимая запись копии.');
        const old=before(path),next=from===null?null:fs.readFileSync(join(dir,String(paths.indexOf(path))));
        if(sha(old)!==to||sha(next)!==from)throw Error('Файл изменился после установки · '+path);
        return {path,old,next};
      });
      commit(rows); console.log('Код восстановлен. Данные не менялись.');return;
    }
    const rows=plan();
    if(rows.length){
      const backup=join(backups,'pilot-fix-'+randomUUID());
      fs.mkdirSync(backup,{recursive:true,mode:0o700});
      const meta=rows.map(({path,old,next})=>{
        if(old)fs.writeFileSync(join(backup,String(paths.indexOf(path))),old,{flag:'wx',mode:0o600});
        return {path,from:sha(old),to:sha(next)};
      });
      fs.writeFileSync(join(backup,'manifest.json'),JSON.stringify(meta,null,2),{flag:'wx',mode:0o600});
      console.log('Копия исходников · '+backup);
      commit(rows);
    }
    console.log('OK · обновлено файлов '+rows.length+' · БД не изменялась');
  }finally{manager.release()}
}
if(resolve(process.argv[1]||'')===fileURLToPath(import.meta.url)){
  try{
    const [mode='plan',name]=process.argv.slice(2);
    if(mode==='plan'){
      const rows=plan();
      for(const row of rows)console.log('  '+row.path);
      console.log('Файлов к обновлению · '+rows.length);
    }else if(['apply','rollback'].includes(mode))apply(mode,name);
    else throw Error('Доступно plan, apply или rollback <идентификатор копии>.');
  }catch(e){console.error(e.message);process.exitCode=1}
}
