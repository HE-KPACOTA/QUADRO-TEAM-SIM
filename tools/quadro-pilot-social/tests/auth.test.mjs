import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from '../backend/auth.mjs';

// No connection to the operator's database. The live smoke test uses separate
// Mailpit/PostgreSQL and exercises the full HTTP flow independently.
function api({pool={},invoke=()=>({state:{}})}={}) {
  const local='http://localhost:5173';
  let handler;
  const app={post(url,opts,fn) {
    assert.equal(url,'/api/social/pilot');
    assert.equal(opts.bodyLimit,8*1024*1024);
    handler=fn;
  }};
  register(app,{pool,smtp:11025,web:18025,allowed:raw=>raw.headers.origin===local,invoke});
  return async (cmd,b={},headers={})=>{
    const req={body:{cmd,b},headers:{origin:local,'content-type':'application/json',...headers}};
    req.raw={headers:req.headers};
    const res={status:200,headers:{}};
    const reply={code(n){res.status=n;return this;}, header(k,v){res.headers[k]=v;return this;}, send(v){return v;}};
    res.body=await handler(req,reply);
    return res;
  };
}

test('pilot API blocks external or absent origin, wrong type, and unsafe payloads',async()=>{
  const send=api();
  for(const origin of [undefined,'https://other.invalid']) assert.equal((await send('state',{},{origin})).status,403);
  assert.equal((await send('state',{}, {'content-type':'text/plain'})).status,415);
  for(const bad of [false,null,[],{code:'a\0b'},JSON.parse('{"nested":{"__proto__":{}}}')]) {
    assert.equal((await send('auth.request',bad)).status,400);
  }
  assert.equal((await send('1 ?')).status,400);
});

test('registration rejects bad fields before reaching the database',async()=>{
  const send=api();
  const valid={email:'pilot@example.test',handle:'ace01',lang:'ru',number:'05',
    code:'999999',terms:true,password:'not-a-real-password'};
  for(const patch of [{terms:false},{code:999999},{number:'100'},{lang:'extra'},{handle:'?'},{password:'short'},
    {email:'pilot@x.test\r\nBcc: other@x.test'},{email:'x@@bad.test'}]) {
    const response=await send('auth.register',{...valid,...patch});
    assert.equal(response.status,400);
    assert.ok(response.body.error);
    assert.ok(!JSON.stringify(response).includes(valid.password));
  }
  assert.equal((await send('auth.request',{email:valid.email,purpose:'login'})).status,400);
});

test('revision poll never returns profile data, session token or e-mail',async()=>{
  const pool={async query(sql,params) {
    assert.equal(params[0].length,32);
    assert.ok(!sql.includes('g.body'));
    return {rows:[{id:'pilot',email:'private@example.test',revision:'9223372036854775800'}]};
  }};
  const res=await api({pool})('revision',{},{cookie:'quadro_pilot_session='+'a'.repeat(64)});
  assert.equal(res.status,200);
  assert.deepEqual(res.body,{uid:'pilot',revision:'9223372036854775800'});
});

test('guest mutations always roll back, and database failures hide internals',async()=>{
  const queries=[];
  const pool={async connect(){return {
    async query(q){queries.push(q);return {rows:[{body:{users:{}}}]};},
    release(){queries.push('release');}
  };},async query(){throw Error('sensitive database diagnostics');}};
  const send=api({pool});
  assert.equal((await send('profile.update',{name:'xyz'})).status,401);
  assert.equal(queries[0],'BEGIN');
  assert.match(queries[1],/FOR UPDATE/);
  assert.deepEqual(queries.slice(2),['ROLLBACK','release']);
  const e=await send('state');
  assert.equal(e.status,503);
  assert.doesNotMatch(e.body.error,/sensitive/);
});

test('a failed OTP attempt counts even though the API returns a validation error',async()=>{
  const trace=[];
  const pool={async connect(){return {
    async query(q) {
      trace.push(q);
      if(q.includes('pilot_graph')) return {rows:[{body:{users:{}}}]};
      return {rows:[]};
    },
    release(){trace.push('release');}
  };}};
  const res=await api({pool})('auth.recover',{email:'pilot@example.test',code:'000000',password:'only-a-test-string'});
  assert.equal(res.status,400);
  assert.ok(trace.some(q=>q.includes('attempts=attempts+1')));
  assert.deepEqual(trace.slice(-2),['COMMIT','release']);
  assert.ok(!trace.some(q=>q.includes('password_record')));
});

test('a stale pilot form cannot overwrite another signed-in profile',async()=>{
  const pool={async connect(){return {
    async query(q) {
      if(q.includes('pilot_graph')) return {rows:[{body:{users:{one:{id:'one'}}}}]};
      if(q.includes('pilot_sessions')) return {rows:[{id:'one',email:'one@example.test'}]};
      return {rows:[]};
    },
    release(){}
  };}};
  const res=await api({pool})('profile.update',{_pilot:'two',name:'other'},{cookie:'quadro_pilot_session='+'b'.repeat(64)});
  assert.equal(res.status,409);
});
