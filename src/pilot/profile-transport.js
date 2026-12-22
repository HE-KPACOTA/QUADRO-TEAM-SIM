import { desktopApp } from '../desktop.js';
// QUADRO Pilot 02.1. Never send credentials to a second origin or replay writes.
function notice(code,message,transient=false){
  if (desktopApp) {
    // Preserve the transport code and retry policy. Don't show developer commands.
    const kind = code.split(' · ')[0];
    if (kind === 'NETWORK' || kind === 'TIMEOUT') {
      message = 'Нет ответа от сервера профилей. Проверьте подключение и обновите профиль перед повтором действия.';
    } else if (['PROXY','UNAVAILABLE'].includes(kind)) {
      message = 'Сервер профилей временно недоступен. Проверьте подключение и повторите попытку позже.';
    } else {
      message = 'Не удалось подключиться к профилю. Проверьте версию приложения и повторите попытку.';
    }
  }
  return Object.assign(new Error(message+' ['+code+']'),{code,transient});
}
async function once(cmd,b,send){
  const read=cmd==='state'||cmd==='revision';
  let response;
  try {
    response=await send('/api/social/pilot',{method:'POST',credentials:'same-origin',mode:'same-origin',
      cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json','Accept':'application/json'},
      body:JSON.stringify({cmd,b}),signal:AbortSignal.timeout(16000)});
  } catch(e){
    const timeout=e?.name==='TimeoutError'||e?.name==='AbortError';
    throw notice(timeout?'TIMEOUT':'NETWORK',(timeout?'Сервер профиля долго не отвечает.':'Сервер игры не ответил.')+
      (read?' Проверьте окно запуска игры и нажмите «Повторить».':' Обновите профиль и проверьте, сохранилось ли действие.'),true);
  }
  const status=response.status;
  const type=response.headers.get('content-type')||'';
  if(status===404||status===405||/^text\/html\b/i.test(type))
    throw notice('NO_PROXY · HTTP '+status,'Игра открыта без API профиля. Остановите прежний сервер через Ctrl+C и запустите npm run dev в папке обновлённой игры. Для проверки используйте npm run profile:check.');
  if(status===403)throw notice('ORIGIN · HTTP 403','Сервер отклонил запрос. Сверьте адрес в Mac-клиенте с адресом игры в терминале.');
  let data;
  if(/^application\/json\b/i.test(type))try{data=await response.json()}catch{}
  if(!response.ok){
    if(status===502||status===504||status===500&&!data)
      throw notice('PROXY · HTTP '+status,'Vite не может связаться с сервером профилей. Проверьте npm run profile:check.',true);
    const reason=typeof data?.error==='string'&&data.error.length<=500&&!/[<>\x00-\x1f]/.test(data.error)?data.error.trim():'';
    if(status===503)throw notice('UNAVAILABLE · HTTP 503',reason||'Сервер профилей временно недоступен. Проверьте npm run social:doctor.',true);
    if(reason)throw Error(reason);
    throw notice('HTTP '+status,'Сервер отклонил запрос профиля. Проверьте npm run profile:check.');
  }
  const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
  if(!object(data)|| (read&&(typeof data.revision!=='string'||!(data.uid===null||typeof data.uid==='string')))||
    (cmd==='state'&&(!object(data.state)||!object(data.state.courses)||!Object.hasOwn(data.state,'me')||typeof data.state.serverTime!=='number')))
    throw notice('RESPONSE · HTTP '+status,'Игра получила неожиданный ответ. Проверьте версию сервера через npm run profile:check.');
  return data;
}
export async function request(cmd,b={},send=globalThis.fetch,wait=ms=>new Promise(r=>setTimeout(r,ms))){
  try {return await once(cmd,b,send)}
  catch(e){
    if(!e.transient||e.code==='TIMEOUT'||!['state','revision'].includes(cmd))throw e;
    await wait(550);
    return once(cmd,b,send);
  }
}
