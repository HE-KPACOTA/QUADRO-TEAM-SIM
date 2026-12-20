// QUADRO Pilot 02.1. Same local origin as the game, no cookies and no redirects.
import {readFileSync,lstatSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {request} from 'node:http';
import {lookup} from 'node:dns/promises';

const local=new Set(['localhost','127.0.0.1','[::1]']);
const defaultURL='http://localhost:5173/';
const fail=(code,msg)=>Object.assign(Error('['+code+'] '+msg),{code});
export function endpoint(value=defaultURL) {
  let u;
  try { u=new URL(value); } catch { throw fail('CLIENT_URL','Проверьте поле url в server.json клиента.'); }
  if(typeof value!=='string'||u.protocol!=='http:'||!local.has(u.hostname)||u.username||u.password||
    u.pathname!=='/'||u.search||u.hash||!u.port||Number(u.port)<1024||/[\s\\?#]/.test(value))
    throw fail('CLIENT_URL','Для локального профиля нужен адрес вида http://localhost:5173/ в server.json приложения. Файл не изменён.');
  return {host:u.hostname==='[::1]'?'::1':u.hostname,port:Number(u.port),origin:u.origin};
}
export function desktop(home=homedir()){
  const file=join(home,'Library','Application Support','QUADRO.TEAM SIM','server.json');
  const st=lstatSync(file,{throwIfNoEntry:false});
  if(!st)return endpoint();
  if(!st.isFile()||st.size>8192)throw fail('CLIENT_FILE','Проверьте файл адреса Mac-клиента server.json.');
  let value;
  try {value=JSON.parse(readFileSync(file,'utf8')).url;} catch {}
  if(typeof value!=='string')throw fail('CLIENT_FILE','В server.json должен быть адрес url.');
  return endpoint(value);
}
export function localGame(home) {
  try {return desktop(home)}
  catch(e) {console.warn(e.code==='CLIENT_URL'||e.code==='CLIENT_FILE'?e.message:'Адрес клиента не прочитан.');
    console.warn('Локальный сервер будет доступен только на '+defaultURL);
    return endpoint();
  }
}
export async function assertLoopback({host}) {
  if(host==='127.0.0.1'||host==='::1')return;
  if(host==='localhost') {
    const rows=await lookup(host,{all:true});
    if(rows.length&&rows.every(r=>['127.0.0.1','::1'].includes(r.address)))return;
  }
  throw fail('LOOPBACK','Проверьте локальное разрешение localhost.');
}
export function onlinePort(front,home=homedir()){
  return front.host==='127.0.0.1' && front.port>=5187 && front.port<=5199 &&
    !!lstatSync(join(home,'.quadro-sim','firstvds',front.port+'.origin'),{throwIfNoEntry:false});
}
export async function freeGame(front,test){
  await assertLoopback(front);
  if(onlinePort(front))throw fail('ONLINE_PORT','Порт занят настройками play:online. Верните http://localhost:5173/ в server.json для локальной игры.');
  // A stale Vite may be serving on the other address family on macOS.
  for(const host of ['127.0.0.1','::1']){
    try { await test(front.port,host); }
    catch(e){
      const reason=e.cause?.code||e.code;
      if(host==='::1'&&front.host!=='::1'&&['EAFNOSUPPORT','EADDRNOTAVAIL'].includes(reason))continue;
      if(reason==='EADDRINUSE')throw fail('PORT_BUSY','Порт '+front.port+' занят на '+host+'. Остановите прежний сервер игры через Ctrl+C. Не запускайте два сервера.');
      throw e;
    }
  }
}

function read(origin,path,body){
  const u=new URL(path,origin);
  const post=body!==undefined;
  const headers={Accept:'application/json','Cache-Control':'no-store'};
  if(post)Object.assign(headers,{'Content-Type':'application/json',Origin:origin,'Sec-Fetch-Site':'same-origin'});
  return new Promise((ok,reject)=>{
    const req=request(u,{agent:false,method:post?'POST':'GET',headers,signal:AbortSignal.timeout(11000)},res=>{
      const chunks=[];let n=0;
      res.on('data',b=>{if((n+=b.length)>64*1024*1024)res.destroy(fail('SIZE','Превышен размер ответа диагностики.'));else chunks.push(b);});
      res.on('error',reject);
      res.on('end',()=>{
        let json;
        const type=res.headers['content-type']||'';
        if(/^application\/json\b/i.test(type))try{json=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{}
        ok({status:res.statusCode,json,html:/^text\/html/i.test(type)});
      });
    });
    req.on('error',reject);
    req.end(body);
  });
}
export async function probe(origin,{ready=true}={}){
  const site=endpoint(origin);
  await assertLoopback(site);
  const call=async (path,body)=>{
    try { return await read(site.origin,'/api/social/'+path,body); }
    catch(e) {
      if(e.code==='SIZE')throw e;
      // Mac boot starts the local database on NO_SERVER. Never replace an online client with it.
      if(onlinePort(site))throw fail('ONLINE_PORT','Сначала запустите npm run play:online для выбранного сервера.');
      throw fail('NO_SERVER',site.origin+' недоступен. Проверьте, запущена ли игра через npm run dev.');
    }
  };
  const db=ready?await call('ready'):null;
  const pilot=await call('pilot',JSON.stringify({cmd:'state',b:{}}));
  const tag=site.origin+' · POST /api/social/pilot → HTTP '+pilot.status;
  if(pilot.status===403)throw fail('ORIGIN',tag+'. Сервер отклонил адрес игры. Сверьте Origin и порт.');
  if(db?.json?.service==='quadro-social'&&db.json.version==='001')throw fail('OLD_API',tag+'. Работает этап 01. Нужен этап 02 и схема 002.');
  if(pilot.status===404||pilot.html||db?.html)throw fail('NO_PROXY',tag+'. '+(db?.html?'Вместо /ready получен HTML. ':'')+'Проверьте подключение профиля к Vite и версию API.');
  if(pilot.status!==200||!pilot.json)throw fail('PILOT_REPLY',tag+'. Ответ профиля не подтверждён.');
  if(db&&(db.status!==200||db.json?.service!=='quadro-social'||db.json?.ok!==true||db.json?.version!=='002'))
    throw fail('NOT_READY','Игра не подтвердила схему PostgreSQL 002.');
  const d=pilot.json;
  if(d.uid!==null||typeof d.revision!=='string'||d.state?.me!==null||!d.state?.courses||typeof d.state?.serverTime!=='number')
    throw fail('PILOT_STATE',tag+'. Неверный формат состояния гостя.');
  console.log('OK · '+tag+' · JSON · гостевой профиль');
}

export async function bridge(origin) {
  const site=endpoint(origin);
  await assertLoopback(site);
  const marker=await read(site.origin,'/__quadro_pilot/bridge');
  if(marker.status===200&&marker.json?.service==='quadro-pilot-bridge'&&marker.json.version==='02.1')return 'bridge';
  if(marker.status===200&&marker.json?.service==='quadro-guest')return 'offline';
  return 'unknown';
}
