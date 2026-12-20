import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { spawn, fork } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { once } from 'node:events';
import nodemailer from 'nodemailer';
import WebSocket from 'ws';
import { ip, portTest, root, serviceEnv, exists } from '../system.mjs';
import { startApi } from './api.mjs';
import { probe, localGame, freeGame } from './profile-probe.mjs';

const hostUrl=port=>'http://'+ip+':'+port;
async function json(url) {
  const r=await fetch(url,{signal:AbortSignal.timeout(2500),redirect:'error'});
  if(!r.ok) throw Error('HTTP '+r.status+' при проверке '+url);
  return r.json();
}
async function waitFor(probe,what,alive=()=>true) {
  for(let i=0;i<60 && alive();i++) {
    try { if(await probe()) return; } catch { /* wait for startup */ }
    await sleep(120);
  }
  throw Error('Не пройдена проверка '+what+'.');
}
const inbox=ports=>json(hostUrl(ports.web)+'/api/v1/messages?limit=20');
async function mailProbe(ports) {
  const subject='QUADRO local '+randomUUID();
  const client=nodemailer.createTransport({host:ip,port:ports.smtp,secure:false,ignoreTLS:true,
    name:'localhost',connectionTimeout:3000,greetingTimeout:3000,socketTimeout:5000});
  try {
    await client.sendMail({from:'local@quadro.test',to:'pilot@example.test',subject,
      text:'Тест локального Mailpit для QUADRO.TEAM SIM. Внешняя доставка отключена.'});
    await waitFor(async()=> (await inbox(ports)).messages.some(m=>m.Subject===subject),'доставки SMTP в Mailpit');
  } finally { client.close(); }
  console.log('OK · локальное письмо найдено в Mailpit');
}
function socketProbe(url) {
  return new Promise((ok,fail)=>{
    const client=new WebSocket(url.replace('http:','ws:')+'/api/social/ws',{origin:url,handshakeTimeout:3500});
    const timer=setTimeout(()=>{client.terminate();fail(Error('WebSocket не ответил.'));},4500);
    client.once('open',()=>client.send('ping'));
    client.once('message',data=>{
      clearTimeout(timer);
      if(data.toString()==='pong') ok(); else fail(Error('WebSocket вернул неожиданный ответ.'));
      client.close();
    });
    client.on('error',e=>{clearTimeout(timer);fail(e);});
    client.once('close',()=>{clearTimeout(timer);fail(Error('WebSocket закрыт до ответа.'));});
  });
}
async function apiProbe(url,version) {
  const [health,ready]=await Promise.all(['health','ready'].map(k=>json(url+'/api/social/'+k)));
  if(![health,ready].every(r=>r.service==='quadro-social'&&r.ok===true)||ready.version!==version)
    throw Error('API не подтвердил готовность схемы PostgreSQL.');
  await socketProbe(url);
  if(version==='002')await probe(url,{ready:false});
  console.log('OK · HTTP /ready и WebSocket ping/pong · '+url+'/api/social/');
}
export async function inspect(cfg,version,full=false) {
  await apiProbe(hostUrl(cfg.ports.api),version);
  if(full) await apiProbe(localGame().origin,version);
  await mailProbe(cfg.ports);
}
export async function serve(cfg,mode,version,signal) {
  const test=['doctor','setup'].includes(mode);
  const proxy=mode!=='start';
  const p=cfg.ports;
  for(const port of [p.web,p.smtp,p.api]) await portTest(port);
  const front=test?{host:ip,port:await portTest()}:localGame();
  const frontPort=front.port;
  if(mode==='all'){
    if(Object.values(p).includes(frontPort))throw Error('Порт игры совпадает с портом локальной службы. Проверьте server.json.');
    await freeGame(front,portTest);
  }
  const mailbox=join(cfg.base,'mailpit.db');
  if(exists(mailbox) && !exists(mailbox).isFile()) throw Error('Проверьте файл mailpit.db.');
  const child=spawn(cfg.mailpit,['--listen',ip+':'+p.web,'--smtp',ip+':'+p.smtp,'--database',mailbox,
    '--disable-version-check','--quiet'],{cwd:cfg.base,env:serviceEnv(),stdio:['ignore','ignore','inherit']});
  let closed=false;
  const ended=new Promise(resolve=>{
    const done=()=>{closed=true;resolve('mailpit');};
    child.once('close',done);
    child.once('error',done);
  });
  let api,vite;
  try {
    await waitFor(async()=>Array.isArray((await inbox(p)).messages),'HTTP Mailpit',()=>!closed);
    api=await startApi({port:p.api,smtp:p.smtp,web:p.web,db:cfg.db,frontendPorts:[5173,4173,frontPort]});
    await apiProbe(hostUrl(p.api),version);
    if(proxy) {
      vite=gameProcess(cfg,mode,frontPort,front.host);
      await vite.ready;
      const game=test?hostUrl(frontPort):front.origin;
      await apiProbe(game,version);
      if(test) {
        const response=await fetch(game+'/',{signal:AbortSignal.timeout(6000),redirect:'error'});
        if(!response.ok||!(response.headers.get('content-type')||'').includes('text/html'))
          throw Error('Vite не вернул страницу игры.');
        await response.text();
        console.log('OK · главная страница игры');
        if(exists(join(root,'tools','betaflight','bridge.mjs'))) {
          const bf=await fetch(game+'/__quadro_bf/status',{signal:AbortSignal.timeout(3500),redirect:'error'});
          const status=await bf.json().catch(()=>({}));
          if([200,503].includes(bf.status) && typeof status.ready==='boolean')
            console.log('SITL · маршрут отвечает · ready='+status.ready+' · полёт не запускался');
          else console.warn('SITL · маршрут статуса не подтверждён, проверьте отдельно через bf:doctor.');
        }
      }
      if(mode==='all') console.log('QUADRO.TEAM SIM · '+game+'/');
    }
    if(test) { await mailProbe(p); return; }
    console.log('Mailpit · '+hostUrl(p.web)+'/ · остановить службы через Ctrl+C');
    if(signal.aborted) return;
    const reason=await Promise.race([ended,...(vite?[vite.ended]:[]),once(signal,'abort').then(()=>'stop')]);
    if(reason==='vite'&&!signal.aborted) throw Error('Сервер Vite неожиданно завершился.');
    if(reason==='mailpit'&&!signal.aborted) throw Error('Mailpit неожиданно завершился.');
  } finally {
    try { if(vite) await vite.close(); }
    finally {
      try { if(api) await api.close(); }
      finally {
        if(!closed) {
          child.kill('SIGTERM');
          const killer=setTimeout(()=>{if(!closed) child.kill('SIGKILL');},5000);
          await ended;
          clearTimeout(killer);
        }
      }
    }
  }
}

export function gameProcess(cfg,mode,port,host) {
  const proc=fork(new URL('./game.mjs',import.meta.url),[String(port),String(cfg.ports.api),mode,cfg.base,host],
    {cwd:root,execArgv:[],stdio:['ignore','inherit','inherit','ipc']});
  let closed=false;
  const ended=new Promise(resolve=>{
    const done=()=>{closed=true;resolve('vite');};
    proc.once('close',done);
    proc.once('error',done);
  });
  const ready=new Promise((ok,fail)=>{
    const timer=setTimeout(()=>fail(Error('Истекло время запуска Vite.')),30000);
    proc.once('message',msg=>{
      clearTimeout(timer);
      if(msg==='ready') ok(); else fail(Error('Недопустимый ответ Vite.'));
    });
    ended.then(()=>{clearTimeout(timer);fail(Error('Проверьте конфигурацию и зависимости Vite.'));});
  });
  return {ready,ended,async close(){
    if(closed) return;
    if(proc.connected) proc.send('stop',()=>{});
    const killer=setTimeout(()=>{if(!closed) proc.kill('SIGKILL');},5000);
    await ended;
    clearTimeout(killer);
  }};
}
