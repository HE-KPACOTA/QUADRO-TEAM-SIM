// Exclusive local /drive channel. Never attached to the hosted flight worker.
import { parseDrive } from '../../src/hangar/driveConfig.js';
import { aero } from './drive-aero.mjs';
import { runLockstep } from './drive-closed.mjs';
import { runAM32 } from './drive-am32.mjs';
import { openDrivePort } from './drive-port.mjs';

export async function serveDrive(ws,paths) {
  const abort=new AbortController();
  const send=(type,value)=>{
    if (!abort.signal.aborted && ws.readyState===1) ws.send(JSON.stringify({type,value}));
  };
  let port,job,resolve,active=false,timer,prev;
  const closed=new Promise(r=>{resolve=r;});
  const end=()=>{
    if (abort.signal.aborted) return;
    abort.abort();
    clearInterval(timer);
    clearTimeout(idle);
    resolve();
    if (ws.readyState===1) ws.close();
  };
  const idle=setTimeout(end,610000);
  ws.once('close',end);
  ws.once('error',end);
  function emit(){
    if (!port) return;
    const state=port.snapshot();
    const signature=JSON.stringify(state);
    if (signature!==prev) send('port',state);
    prev=signature;
  }
  async function start(request) {
    if (!['run','loop','port'].includes(request.op)) throw Error('operation');
    const {motors,blades}=parseDrive(request.settings);
    if (request.op==='loop') {
      const result=await runLockstep({paths,settings:{motors,blades},signal:abort.signal,id:request.id,onProgress:f=>send('progress',Math.min(100,Math.round(f*100)))});
      send('loop',result);
      end();
    } else if (request.op==='run') {
      let last=-1;
      const results=await runAM32({binary:paths.am32,motors,signal:abort.signal,kQ:aero[blades-2].kQ,
        profile:request.profile==='racer'?'racer':'2216',
        onProgress:f=>{const n=Math.round(f*100);if(n!==last)send('progress',last=n);}});
      send('trace',results);
      end();
    } else {
      port=await openDrivePort({helper:paths.drivePort,motors,onChange:()=>queueMicrotask(emit),onClose:()=>end()});
      if (abort.signal.aborted) return;
      emit();
      timer=setInterval(emit,350);
    }
  }
  ws.on('message',(data,binary)=>{
    if (binary || active || data.length>2048 || abort.signal.aborted) return end();
    active=true;
    job=Promise.resolve().then(()=>start(JSON.parse(data.toString()))).catch(()=>{
      send('error','unavailable');
      end();
    });
  });
  try { await closed; await job; }
  finally { if (port) await port.close(); }
}
