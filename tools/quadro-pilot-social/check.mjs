// An end-to-end check of the installed API. Everything (including the two
// test users and the test inbox) belongs to this invocation's fresh temp dir.
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { spawn } from 'node:child_process';
import { toolsForMac } from '../quadro-social-01/brew.mjs';
import { configuration, ip, portTest, postgres, serviceEnv } from '../quadro-social-01/system.mjs';
import { prepare, migrate, verify } from '../quadro-social-01/backend/db.mjs';
import { startApi } from '../quadro-social-01/backend/api.mjs';

function ensure(ok,message) {
  if(!ok) throw Error('Проверка профиля · '+message);
}
const secret=()=>randomBytes(24).toString('hex');
const url=(port,path)=>'http://'+ip+':'+port+path;

async function isolatedConfig(base,tools) {
  const local=await configuration(base,tools,true);
  // Avoid taking a configured production port even when the main game is offline.
  const excluded=new Set([5173,4173,...Object.values(local.ports)]);
  const ports={};
  for(const key of ['pg','api','smtp','web','front']){
    let p;
    do { p=await portTest(); } while(excluded.has(p));
    excluded.add(p);
    ports[key]=p;
  }
  return {...local,ports,db:{...local.db,port:ports.pg},admin:{...local.admin,port:ports.pg}};
}

function startMailbox(cfg) {
  const {web,smtp}=cfg.ports;
  const proc=spawn(cfg.mailpit,['--listen',ip+':'+web,'--smtp',ip+':'+smtp,
    '--database',join(cfg.base,'test.db'),'--disable-version-check','--quiet'],{
    cwd:cfg.base,env:{...serviceEnv(),HOME:cfg.base},stdio:'ignore'
  });
  let stopped=false;
  const ended=new Promise(resolve=>{
    const stop=()=>{stopped=true;resolve();};
    proc.once('close',stop);
    proc.once('error',stop);
  });
  return {
    active:()=>!stopped,
    async close(){
      if(stopped)return;
      proc.kill('SIGTERM');
      const watchdog=setTimeout(()=>{if(!stopped)proc.kill('SIGKILL');},4000);
      try { await ended; } finally {clearTimeout(watchdog);}
    }
  };
}

async function exercise({api,web,front},mail,signal) {
  async function fetchJson(target,opts={}) {
    signal.throwIfAborted();
    ensure(mail.active(),'Тестовый Mailpit остановлен.');
    const res=await fetch(target,{redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(9000)]),...opts});
    ensure(res.ok,'Служба не ответила, HTTP '+res.status+'.');
    return res.json();
  }
  async function inbox() {
    return (await fetchJson(url(web,'/api/v1/messages?limit=20'))).messages;
  }
  for(let i=0;;i++) {
    try {
      const rows=await inbox();
      ensure(Array.isArray(rows)&&!rows.length,'Тестовый ящик должен быть пустым.');
      break;
    } catch(e) {
      if(i>=50||!mail.active()||signal.aborted||e.name!=='TypeError')throw e;
      await sleep(120);
    }
  }

  const ready=await fetchJson(url(api,'/api/social/ready'));
  ensure(ready.ok&&Number(ready.version)>=2,'Не применена миграция социального модуля.');
  function browser() {
    let cookie='';
    return async (cmd,b={},expected=200)=>{
      signal.throwIfAborted();
      ensure(mail.active(),'Тестовый ящик отключился.');
      const r=await fetch(url(api,'/api/social/pilot'),{
        method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(12000)]),
        headers:{'Content-Type':'application/json',Origin:'http://localhost:'+front,...(cookie?{cookie}:{})},
        body:JSON.stringify({cmd,b})
      });
      ensure(r.status===expected,cmd+' · ожидался HTTP '+expected+', получен '+r.status+'.');
      const data=await r.json();
      const session=r.headers.get('set-cookie');
      if(session) {
        ensure(/HttpOnly/i.test(session)&&/SameSite=Strict/i.test(session),'Проверьте параметры сессии.');
        cookie=session.split(';')[0];
      }
      return data;
    };
  }
  const guest=browser(),one=browser(),two=browser(),oldSession=browser();
  async function otp(call,email,purpose) {
    const before=new Set((await inbox()).map(m=>m.ID));
    const requested=await call('auth.request',{email,purpose});
    ensure(requested.result?.sent && requested.state.mailpitPort===web,'Проверьте настройку тестовой почты.');
    for(let i=0;i<50;i++) {
      const msg=(await inbox()).find(m=>!before.has(m.ID)&&m.To.some(t=>t.Address===email));
      if(msg) {
        const letter=await fetchJson(url(web,'/api/v1/message/'+encodeURIComponent(msg.ID)));
        const code=letter.Text?.match(/\b\d{6}\b/)?.[0];
        ensure(code,'Код не найден в тестовом письме.');
        return code;
      }
      await sleep(100);
    }
    throw Error('Тестовое письмо не найдено.');
  }
  async function create(call,handle) {
    const email=handle+'@example.test',password=secret();
    const code=await otp(call,email,'register');
    const data={handle,email,code,password,terms:true,lang:'ru',number:'07'};
    const user=await call('auth.register',data);
    ensure(user.uid&&user.uid===user.state.me?.id&&user.state.email===email,'Не совпадает владелец профиля.');
    return {id:user.uid,email,password};
  }
  const initial=await guest('state');
  ensure(!initial.uid&&!Object.keys(initial.state.users).length,'Проверка допускается только в новой БД.');
  await guest('profile.read',{},401);
  const a=await create(one,'test_fox'),b=await create(two,'test_sky');
  ensure(a.id!==b.id,'Ожидались два отдельных профиля.');
  await one('auth.logout');
  ensure(!(await one('state')).uid,'Выход не завершил сеанс.');
  await one('auth.login',{email:a.email,password:a.password});
  await oldSession('auth.login',{email:a.email,password:a.password});
  const newPassword=secret(),code=await otp(guest,a.email,'recover');
  const reset={email:a.email,password:newPassword,code};
  await one('auth.recover',reset);
  await guest('auth.recover',reset,400);
  ensure(!(await oldSession('revision')).uid,'Сброс пароля не отозвал прежнюю сессию.');
  await oldSession('auth.login',{email:a.email,password:a.password},401);
  await one('auth.logout');
  ensure((await one('auth.login',{email:a.email,password:newPassword})).uid===a.id,'Ошибка входа после сброса пароля.');
  console.log('OK · два профиля, Mailpit, вход, выход, восстановление и отзыв сессии');

  const team=(await one('teams.create',{name:'Test Flight',tag:'QTF',open:false})).result.id;
  const post={team,title:'Для команды',body:'Только состав',private:true};
  const item=(await one('teams.post',post)).result.id;
  const hidden=(await two('state')).state;
  ensure(!hidden.teamNews.some(x=>x.id===item)&&!hidden.chats['team:'+team],'Закрытая лента или чат доступны постороннему.');
  ensure(!JSON.stringify(hidden).includes(a.email),'Почта другого пилота видна в профиле.');
  await two('teams.post',post,400);
  const id=(await one('teams.invite',{team,user:b.id})).result.id;
  const accepted=(await two('teams.accept',{id})).state;
  ensure(accepted.teamNews.some(x=>x.id===item)&&accepted.chats['team:'+team],'После вступления недоступна командная лента или чат.');
  await two('teams.post',post,400);
  const kit=accepted.teams[team].kit;
  ensure(kit.digits[a.id]!==kit.digits[b.id],'Участники получили одинаковые номера.');
  const saved=await one('teams.kit',{team,kit:{...kit,pattern:1}});
  ensure(saved.result.version===kit.version+1,'Версия формы не обновилась.');
  await one('chat.friend',{id:b.id});
  await two('chat.friend',{id:a.id});
  await one('chat.send',{id:b.id,text:'Проверка канала'});
  const direct=(await two('state')).state;
  ensure(direct.chats[a.id].messages.some(x=>x.text==='Проверка канала'),'Не доставлено личное сообщение.');
  console.log('OK · приватная лента, права участников, приглашение, форма, дружба и личные сообщения');

  const courseId=Object.keys(direct.courses)[0],start=Date.now();
  const race=await one('events.create',{title:'Закрытый тест',team:false,hidden:true,
    start,end:start+3600000,invited:[a.id],courseId});
  const event=race.result.id;
  ensure(!(await two('state')).state.events[event],'Приватная гонка видна без приглашения.');
  await two('events.join',{id:event},400);
  await one('events.join',{id:event});
  const publicView=(await guest('state')).state;
  ensure(!publicView.events[event]&&!publicView.teamNews.some(x=>x.id===item)&&!Object.keys(publicView.chats).length,
    'Гостевой доступ раскрыл закрытые данные.');
  await one('auth.logoutAll');
  await two('auth.logout');
  console.log('OK · закрытая гонка, заявка и проверка доступа гостя');
}

export async function check(tools) {
  ensure(process.getuid?.()>0,'Запускайте от обычного пользователя без sudo.');
  const base=mkdtempSync(join(tmpdir(),'quadro-pilot-check-'));
  const signal=new AbortController();
  const interrupt=()=>signal.abort(Error('Проверка остановлена.'));
  const signals=['SIGINT','SIGTERM','SIGHUP'];
  signals.forEach(s=>process.on(s,interrupt));
  let stop,mail,app;
  try {
    const cfg=await isolatedConfig(base,tools);
    stop=await postgres(cfg,true);
    signal.signal.throwIfAborted();
    await prepare(cfg);
    await migrate(cfg);
    const db=await verify(cfg);
    ensure(Number(db.version)>=2,'В установленном бэкенде нет миграции 002.');
    mail=startMailbox(cfg);
    const {api,smtp,web,front}=cfg.ports;
    app=await startApi({port:api,db:cfg.db,frontendPorts:[front],smtp,web});
    await exercise(cfg.ports,mail,signal.signal);
  } finally {
    try {
      try { await app?.close(); } finally { await mail?.close(); }
    } finally {
      try {
        stop?.();
        // A failed shutdown must never result in deleting a live cluster.
        ensure(!existsSync(join(base,'postgres-18','postmaster.pid')),'Проверьте остановку временной БД в '+base);
        rmSync(base,{recursive:true,force:true});
      } finally { signals.forEach(s=>process.off(s,interrupt)); }
    }
  }
  console.log('OK · временные службы остановлены, тестовые данные удалены');
}

if(resolve(process.argv[1]||'')===fileURLToPath(import.meta.url)) {
  toolsForMac().then(check).catch(e=>{
    console.error(String(e.message).replace(/[0-9a-f]{48,}/gi,'[защищено]'));
    process.exitCode=1;
  });
}
