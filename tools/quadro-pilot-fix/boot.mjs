// Started only by the locally installed desktop supervisor over a private IPC pipe.
import {execute} from '../quadro-social-01/cli.mjs';
import {localDir,lock,portTest,configuration,exists} from '../quadro-social-01/system.mjs';
import {join} from 'node:path';
import {desktop,probe,assertLoopback,bridge,freeGame} from './profile-probe.mjs';
import {setTimeout as wait} from 'node:timers/promises';
if(!process.send) throw Error('Запускайте приложение QUADRO.TEAM SIM.');
const cancel=new AbortController();
let stopping=false,running=false,reported=false,owned=false;
function stop(){
  if(stopping)return;
  stopping=true;
  cancel.abort();
  if(running)process.emit('SIGTERM');
}
process.once('disconnect',stop);
process.once('message',m=>{if(m==='stop')stop()});
function send(value){
  if(reported||!process.connected)return;
  reported=true;owned=!!value.owned;
  process.send(value,()=>{if(!value.owned&&process.connected)process.disconnect()});
}
// The user may already be running social:start. Own only the missing Vite process.
async function launch(front,mode){
  const base=localDir();
  if(mode==='all'&&exists(join(base,'manager.lock'))){
    const reader=lock(base,'doctor');
    reader.release();
    if(reader.active==='start'){
      const cfg=await configuration(base,{});
      await probe('http://127.0.0.1:'+cfg.ports.api);
      await freeGame(front,portTest);
      const {gameProcess}=await import('../quadro-social-01/backend/services.mjs');
      if(stopping)return;
      const game=gameProcess(cfg,'all',front.port,front.host);
      try {
        await game.ready;
        if(!stopping)await Promise.race([game.ended,new Promise(done=>cancel.signal.addEventListener('abort',done,{once:true}))]);
      }finally{await game.close()}
      return;
    }
  }
  if(!stopping)await execute(mode);
}
async function run(){
  const front=desktop();
  if(front.origin!==process.argv[2])throw Error('config');
  await assertLoopback(front);
  let mode='all';
  try {
    await probe(front.origin);
    return send({ok:true,owned:false});
  }catch(e){
    if(e.code!=='NO_SERVER'){
      const kind=await bridge(front.origin);
      if(kind==='offline')return send({ok:true,guest:true});
      if(kind!=='bridge')return send({error:'localBusy'});
      mode='start';
    }
  }
  if(stopping)return;
  running=true;
  let completed=false,issue;
  const task=launch(front,mode).catch(e=>{issue=e}).finally(()=>{completed=true;running=false;});
  let code='localFailed';
  try{
    // The local API and the game both need to be ready before Electron navigates.
    for(let i=0;i<220&&!stopping&&!completed;i++){
      await wait(240);
      if(completed||stopping)break;
      try {
        await probe(front.origin);
        if(!completed&&!stopping){send({ok:true,owned:true});break}
      }catch(e){
        if(e.code==='ORIGIN')code='localOrigin';
        if(e.code==='NO_PROXY'&&mode==='all')code='localBusy';
      }
    }
    if(!reported&&running)stop();
    await task;
    if(!reported&&issue){
      const reason=String(issue.message);
      if(/занят|EADDRINUSE|Уже выполняется/.test(reason))code='localBusy';
      if(/миграц|схем|PostgreSQL|pg_ctl/.test(reason))code='localDb';
    }
    if(!reported)send({error:code});
  }finally{if(completed&&process.connected&&owned)process.disconnect();}
}
run().catch(()=>send({error:'localFailed'}));
