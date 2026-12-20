// QUADRO.TEAM SIM · Mailpit is only used by the local development server.
// All authentication secrets stay out of social.pilot_graph and client JSON.
import { randomBytes, randomInt, randomUUID, createHash, createHmac, timingSafeEqual, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { Rejection } from './common.mjs';

const derive = promisify(scrypt);
const maxBody = 8 * 1024 * 1024;
const sessionTTL = 7 * 86400;
const cookieName = hosted => hosted ? '__Secure-quadro_pilot_session' : 'quadro_pilot_session';
const invalidOTP = 'Код неверный или устарел. Проверьте последнее письмо или запросите новый код.';
const noAuth = 'Сеанс завершён. Войдите в профиль пилота.';
const invalid = 'Проверьте данные запроса.';
const serviceUnavailable = 'Сервер профиля временно недоступен.';
const serverError = serviceUnavailable + ' Проверьте social:doctor.';
function check(test,message=invalid,status=400) {
  if (!test) throw new Rejection(message,status);
}
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const safeCommand = /^[a-zA-Z][a-zA-Z0-9._-]{0,80}$/;
function clean(x,depth=0) {
  check(depth<=60);
  if (typeof x==='string') check(!x.includes('\0') && x.isWellFormed());
  if (typeof x==='number') check(Number.isFinite(x));
  if (x && typeof x==='object') {
    for (const [k,v] of Object.entries(x)) {
      check(!['__proto__','constructor','prototype'].includes(k) && !k.includes('\0') && k.isWellFormed());
      clean(v,depth+1);
    }
  }
}
function normEmail(raw) {
  const email=typeof raw==='string'?raw.trim().toLowerCase():'';
  check(email.length<=254 && /^[a-z0-9][a-z0-9._+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)
    && !email.includes('..') && !email.includes('.@') &&
    email.split('@')[1].split('.').every(t=>t.length<=63&&!t.startsWith('-')&&!t.endsWith('-')),
    'Введите корректную почту.');
  return email;
}
function registration(b) {
  check(b.terms===true,'Нужно принять правила.');
  const handle=typeof b.handle==='string'?b.handle.trim().replace(/^@/,''):'';
  check(/^[A-Za-z0-9_]{3,24}$/.test(handle),'В позывном должно быть 3–24 латинских буквы, цифры или знака подчёркивания.');
  const name=typeof b.name==='string' && b.name.trim() ? b.name.trim() : handle;
  check(name.length<=32&&!/[\x00-\x1f]/.test(name),'Проверьте имя пилота.');
  check(['ru','be','en'].includes(b.lang),'Выберите язык.');
  const num=b.number==null||b.number==='' ? '00' : b.number;
  check(['string','number'].includes(typeof num)&&/^\d{1,2}$/.test(String(num)),'Укажите номер от 00 до 99.');
  return {id:randomUUID(),handle,name,lang:b.lang,number:String(num).padStart(2,'0'),createdAt:Date.now(),
    avatar:'',cover:'',bio:'',activeTeam:'',favorite:'',privacy:{messages:'all',stats:true,discover:true}};
}
async function passwordRecord(raw,reference) {
  check(typeof raw==='string'&&raw.length>=12&&raw.length<=128 && raw.trim().length>0,'Нужен пароль длиной от 12 до 128 символов.');
  const salt=reference ? Buffer.from(reference.split(':')[1],'hex') : randomBytes(16);
  const bytes=await derive(raw,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024});
  return ['s1',salt.toString('hex'),bytes.toString('hex')].join(':');
}
function equal(a,b) { return a.length===b.length && timingSafeEqual(a,b); }
const digest=v=>createHash('sha256').update(v).digest();
function getSession(headers,hosted) {
  const pattern=new RegExp('(?:^|;\\s*)'+cookieName(hosted)+'=([a-f0-9]{64})(?:;|$)');
  const m=pattern.exec(headers.cookie||'');
  return m ? digest(m[1]) : null;
}
function sessionCookie(value,hosted) {
  return cookieName(hosted)+'='+value+'; Path=/api/social/; HttpOnly; SameSite=Strict; Max-Age='+
    (value?sessionTTL:0)+(hosted?'; Secure':'');
}
function limiter() {
  const counts=new Map();
  return (key,max)=>{
    const now=Date.now();
    // All windows have the same duration, so insertion order is expiry order.
    for (const [k,v] of counts) {
      if(now<v.until) break;
      counts.delete(k);
    }
    const item=counts.get(key) || {until:now+60000,total:0};
    check(++item.total<=max,'Слишком много попыток. Попробуйте через минуту.',429);
    counts.set(key,item);
  };
}

async function sendCode({smtp,hosted},to,purpose,code) {
  if(!hosted) check(Number.isInteger(smtp)&&smtp>0&&smtp<=65535,serverError,503);
  const mailer=(await import('nodemailer')).default;
  const client=mailer.createTransport(hosted?smtp.transport:{
    host:'127.0.0.1',port:smtp,name:'localhost',secure:false,ignoreTLS:true,
    connectionTimeout:2500,greetingTimeout:2500,socketTimeout:4500,disableFileAccess:true,disableUrlAccess:true});
  const subject=purpose==='register'?'Подтверждение почты':'Восстановление пароля';
  try {
    await client.sendMail({from:hosted?smtp.from:'QUADRO.TEAM SIM <pilot@quadro.test>',to,subject:'QUADRO · '+subject,
      text:'Код для профиля пилота — '+code+'\n\nОн действует 10 минут. Никому его не сообщайте.'+
        (hosted?'':'\nЭто тестовое письмо в локальном Mailpit.')});
  } finally { client.close(); }
}

async function issue(options,email,purpose) {
  const {pool,tag,hosted}=options;
  const code=String(randomInt(100000,1000000));
  const mac=tag(email,purpose,code);
  await pool.query('DELETE FROM social.pilot_challenges WHERE expires_at<=now()');
  await pool.query(`INSERT INTO social.pilot_challenges(email,purpose,tag,expires_at)
    VALUES ($1,$2,$3,now()+interval '10 minutes')
    ON CONFLICT(email,purpose) DO UPDATE SET tag=excluded.tag,expires_at=excluded.expires_at,attempts=0`,[email,purpose,mac]);
  try { await sendCode(options,email,purpose,code); }
  catch {
    await pool.query('DELETE FROM social.pilot_challenges WHERE email=$1 AND purpose=$2 AND tag=$3',[email,purpose,mac]);
    throw new Rejection(hosted?'Ошибка доставки. Запросите код позже.':
      'Ошибка доставки. Проверьте локальный Mailpit и запросите код снова.',503);
  }
}
async function consume(c,tag,email,purpose,code) {
  // A bad guess must commit the failed-attempt counter, even when the response is an error.
  const {rows:[row]}=await c.query(`UPDATE social.pilot_challenges SET attempts=attempts+1
    WHERE email=$1 AND purpose=$2 AND expires_at>clock_timestamp() AND attempts<5 RETURNING tag`,[email,purpose]);
  if(!row || !equal(row.tag,tag(email,purpose,code))) return false;
  await c.query('DELETE FROM social.pilot_challenges WHERE email=$1 AND purpose=$2',[email,purpose]);
  return true;
}
async function transact(pool,fn) {
  const c=await pool.connect();
  let discard=false;
  try {
    await c.query('BEGIN');
    const result=await fn(c);
    await c.query('COMMIT');
    return result;
  } catch(e) {
    try { await c.query('ROLLBACK'); } catch {discard=true;}
    throw e;
  } finally { c.release(discard); }
}

async function authorize({pool,rate,hosted},raw,cmd,b) {
  if (!cmd.startsWith('auth.')) return {};
  check(['auth.request','auth.register','auth.login','auth.recover','auth.logout','auth.logoutAll'].includes(cmd));
  if (cmd==='auth.logout'||cmd==='auth.logoutAll') return {};
  if(hosted) {
    const ip=await hosted.clientIp(raw);
    check(ip,'Не удалось определить адрес клиента.',403);
    rate('auth:'+ip,60);
    if(cmd==='auth.request') rate('otp:'+ip,12);
  } else rate('auth',90);
  const email=normEmail(b.email);
  rate(cmd+':'+email,cmd==='auth.request'?4:12);
  if(cmd==='auth.request') {
    check(['register','recover'].includes(b.purpose));
    return {email};
  }
  if(cmd==='auth.login') {
    const {rows:[a]}=await pool.query('SELECT password_record FROM social.pilot_accounts WHERE email=$1',[email]);
    const record=await passwordRecord(b.password,a?.password_record);
    check(a && equal(Buffer.from(record),Buffer.from(a.password_record)),'Почта или пароль неверны.',401);
    return {email,record};
  }
  check(typeof b.code==='string' && /^\d{6}$/.test(b.code),'Введите шестизначный код из письма.');
  const profile=cmd==='auth.register'?registration(b):null;
  return {email,profile,record:await passwordRecord(b.password)};
}


const identitySQL=`SELECT a.id,a.email FROM social.pilot_sessions x JOIN social.pilot_accounts a ON x.pilot_id=a.id
  WHERE x.token_hash=$1 AND x.expires_at>clock_timestamp()`;
const appendIdentity=` LEFT JOIN (`+identitySQL+`) i ON true WHERE g.singleton`;
async function readView(invoke,s,uid,email,cmd,b,web) {
  const me=uid?s.users[uid]:null;
  check(!uid || !!me,serverError,503);
  const result=await invoke({s,uid,me,now:Date.now()},cmd,b);
  if(result?.state) {
    if(email) result.state.email=email;
    if(Number.isInteger(web)) result.state.mailpitPort=web;
  }
  return result;
}
async function requestHandler(options,raw,cmd,b) {
  const {pool,hosted,web,invoke,tag}=options;
  const token=getSession(raw.headers,hosted);
  const credentials=await authorize(options,raw,cmd,b);
  if(cmd==='auth.request') await issue(options,credentials.email,b.purpose);
  if(['revision','state','auth.request'].includes(cmd)) {
    const short=cmd==='revision';
    const {rows:[row]}=await pool.query('SELECT g.revision,i.id,i.email'+(short?'':',g.body')+
      ' FROM social.pilot_graph g'+appendIdentity,[token]);
    const payload={uid:row.id,revision:String(row.revision)};
    if(!short) Object.assign(payload,await readView(invoke,row.body,row.id,row.email,'state',{},web));
    if(cmd==='auth.request') payload.result={sent:true};
    return {payload};
  }
  // Serialize each mutation together with session validation. Failure rolls back
  // both the account and graph writes. No SMTP or scrypt in this critical section.
  return transact(pool,async c=>{
    const {rows:[g]}=await c.query('SELECT revision,body FROM social.pilot_graph WHERE singleton FOR UPDATE');
    const s=g.body;
    const {rows:[old]}=token ? await c.query(identitySQL,[token]) : {rows:[]};
    let uid=old?.id??null, email=old?.email??null, cookie;
    const isAuth=cmd.startsWith('auth.');
    if(cmd==='auth.logout'||cmd==='auth.logoutAll') {
      if(cmd==='auth.logoutAll' && uid) await c.query('DELETE FROM social.pilot_sessions WHERE pilot_id=$1',[uid]);
      else if(token) await c.query('DELETE FROM social.pilot_sessions WHERE token_hash=$1',[token]);
      cookie=sessionCookie('',hosted);
      uid=email=null;
    } else if(isAuth) {
      email=credentials.email;
      const {record,profile}=credentials;
      if(cmd==='auth.register'||cmd==='auth.recover') {
        const purpose=cmd==='auth.register'?'register':'recover';
        if(!await consume(c,tag,email,purpose,b.code)) return {failure:new Rejection(invalidOTP)};
      }
      if(cmd==='auth.register') {
        check(!Object.values(s.users).some(u=>u.handle.toLowerCase()===profile.handle.toLowerCase()),
          'Этот позывной уже занят. Выберите другой.',409);
        uid=profile.id;
        const created=await c.query(`INSERT INTO social.pilot_accounts(id,email,password_record)
          VALUES ($1,$2,$3) ON CONFLICT(email) DO NOTHING`,[uid,email,record]);
        check(created.rowCount===1,'Такая почта уже зарегистрирована. Войдите или восстановите пароль.',409);
        s.users[uid]=profile;
      } else if(cmd==='auth.recover') {
        const {rows:[row]}=await c.query('UPDATE social.pilot_accounts SET password_record=$2 WHERE email=$1 RETURNING id',[email,record]);
        check(row,'Профиль не найден. Зарегистрируйтесь с этой почтой.');
        uid=row.id;
        await c.query('DELETE FROM social.pilot_sessions WHERE pilot_id=$1',[uid]);
      } else {
        const {rows:[row]}=await c.query('SELECT id FROM social.pilot_accounts WHERE email=$1 AND password_record=$2',[email,record]);
        check(row,'Почта или пароль неверны.',401);
        uid=row.id;
      }
      const secret=randomBytes(32).toString('hex');
      await c.query('DELETE FROM social.pilot_sessions WHERE token_hash=$1 OR expires_at<=now()',[token]);
      await c.query(`INSERT INTO social.pilot_sessions(token_hash,pilot_id,expires_at)
        VALUES ($1,$2,now()+make_interval(secs=>$3))`,[digest(secret),uid,sessionTTL]);
      cookie=sessionCookie(secret,hosted);
    } else {
      check(uid,noAuth,401);
      check(!Object.hasOwn(b,'_pilot') || b._pilot===uid,'Сменился аккаунт. Откройте профиль заново.',409);
    }
    const payload=await readView(invoke,s,uid,email,isAuth?'state':cmd,isAuth?{}:b,web);
    if(!isAuth || cmd==='auth.register') {
      const updated=await c.query(`UPDATE social.pilot_graph SET body=$1::jsonb,revision=revision+1
        WHERE singleton RETURNING revision`,[JSON.stringify(s)]);
      g.revision=updated.rows[0].revision;
    }
    return {payload:{...payload,uid,revision:String(g.revision)},cookie};
  });
}

export function register(app,{pool,smtp,web,hosted,allowed,invoke}) {
  const otpKey=hosted?hosted.otpKey:randomBytes(32);
  const tag=(email,purpose,code)=>createHmac('sha256',otpKey).update(email+'\0'+purpose+'\0'+code).digest();
  const options={pool,smtp,hosted,web:hosted?undefined:web,invoke,tag,rate:limiter()};
  // Caddy forward_auth calls this route before passing the WebSocket to flight.
  // Never send the cookie, address or profile graph to the flight process.
  if(hosted) app.get('/api/social/flight-session',async (req,reply)=>{
    const token=getSession(req.headers,hosted);
    if(!token) return reply.code(401).send();
    const {rows:[pilot]}=await pool.query(identitySQL,[token]);
    if(!pilot) return reply.code(401).send();
    return reply.header('X-Quadro-Pilot',pilot.id).code(204).send();
  });
  app.post('/api/social/pilot',{
    bodyLimit:maxBody,
    errorHandler(error,req,reply) {
      const large=error.statusCode===413;
      return reply.code(large?413:400).send({error:large?'Размер запроса превышает 8 МБ.':invalid});
    }
  },async (req,reply)=>{
    try {
      check(req.headers.origin && allowed(req.raw),'Запросите профиль из окна игры.',403);
      check(/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''),invalid,415);
      check(isObject(req.body));
      const {cmd,b={}}=req.body;
      check(typeof cmd==='string'&&safeCommand.test(cmd)&&isObject(b));
      clean(b);
      const {payload,cookie,failure}=await requestHandler(options,req.raw,cmd,b);
      if(failure) throw failure;
      if(cookie) reply.header('Set-Cookie',cookie);
      if(hosted && payload.state) payload.state.hosted=true;
      return payload;
    } catch (e) {
      if(e instanceof Rejection && !(hosted && e.message===serverError))
        return reply.code(e.status).send({error:e.message});
      return reply.code(503).send({error:hosted?serviceUnavailable:serverError});
    }
  });
}

