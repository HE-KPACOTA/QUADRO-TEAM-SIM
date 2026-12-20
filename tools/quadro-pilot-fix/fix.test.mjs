import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {scripts} from './install.mjs';
import {request} from './transport.js';
import {endpoint,freeGame,probe} from './profile-probe.mjs';
const direct='node tools/quadro-social-01/cli.mjs all';
const pkg=dev=>JSON.stringify({name:'sim',scripts:{dev,'dev:all':direct,'social:doctor':'keep',test:'as is'}},null,2);
const state={uid:null,revision:'9',state:{me:null,serverTime:3,courses:{}}};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8'}});
const instant=async()=>{};
test('ordinary start selects the full server, keeps guest and other scripts',()=>{
  const result=scripts(pkg('vite')),s=JSON.parse(result).scripts;
  assert.equal(s.dev,direct);
  assert.equal(s.test,'as is');
  assert.match(s['dev:offline'],/^vite/);
  assert.equal(scripts(result),result);
  assert.throws(()=>scripts(pkg('my-custom-launcher')));
});
test('Mac address is limited to loopback and respects the selected port and IP family',()=>{
  assert.equal(endpoint().origin,'http://localhost:5173');
  assert.equal(endpoint('http://127.0.0.1:5182/').port,5182);
  assert.equal(endpoint('http://[::1]:5173/').host,'::1');
  for(const s of ['http://example.test:5173/','http://localhost:5173/test','http://x@localhost:5173/','https://localhost:5173/','http://localhost:80/'])
    assert.throws(()=>endpoint(s));
});
test('detect a stale listener even when localhost resolves to the other IP family',async()=>{
  for(const taken of ['127.0.0.1','::1'])await assert.rejects(freeGame(endpoint(),async(port,host)=>{
    if(host===taken)throw Object.assign(Error(),{code:'EADDRINUSE'});
  }),{code:'PORT_BUSY'});
});
test('client preserves same origin and does not send tokens across redirects',async()=>{
  const data=await request('state',{},async(path,x)=>{
    assert.equal(path,'/api/social/pilot');assert.equal(x.method,'POST');
    assert.equal(x.credentials,'same-origin');assert.equal(x.mode,'same-origin');assert.equal(x.redirect,'error');
    return json(state);
  });
  assert.equal(data.uid,null);
});
test('empty Vite 404 and HTML 200 are explicitly classified',async()=>{
  for(const r of [new Response(null,{status:404}),new Response('<html>sim</html>',{headers:{'Content-Type':'text/html'}})])
    await assert.rejects(request('state',{},async()=>r),/NO_PROXY/);
});
test('reject incomplete JSON and distinguish an invalid origin',async()=>{
  await assert.rejects(request('state',{},async()=>json({ok:true})),/RESPONSE/);
  await assert.rejects(request('state',{},async()=>json({ok:false},403)),/ORIGIN/);
});
test('recover from a transient startup error for read-only state',async()=>{
  let n=0;
  assert.deepEqual(await request('state',{},async()=>++n===1?json({},503):json(state),instant),state);
  assert.equal(n,2);
});
test('never replay a write or an OTP request after an interrupted response',async()=>{
  for(const cmd of ['auth.request','auth.register','logs.record','teams.create','chat.send']){
    let calls=0;
    await assert.rejects(request(cmd,{},async()=>{calls++;throw Error('network')},instant),/NETWORK/);
    assert.equal(calls,1);
  }
});
function host(t,cb){
  const s=createServer(cb);
  s.listen(0,'127.0.0.1');
  t.after(()=>s.close());
  return once(s,'listening').then(()=>'http://127.0.0.1:'+s.address().port);
}
test('real HTTP probe uses anonymous POST state with game Origin after checking schema',async t=>{
  let posted=false;
  const url=await host(t,(req,res)=>{
    res.setHeader('content-type','application/json');
    if(req.url==='/api/social/ready')return res.end(JSON.stringify({ok:true,service:'quadro-social',version:'002'}));
    assert.equal(req.url,'/api/social/pilot');assert.equal(req.method,'POST');assert.equal(req.headers.origin,url);
    assert.equal(req.headers.cookie,undefined);
    let b='';req.on('data',d=>b+=d);
    req.on('end',()=>{assert.equal(JSON.parse(b).cmd,'state');posted=true;res.end(JSON.stringify(state))});
  });
  await probe(url);assert(posted);
});
test('a valid ready endpoint alone must not pass when /pilot is missing',async t=>{
  const url=await host(t,(req,res)=>{
    if(req.method==='POST'){res.writeHead(404);res.end();return}
    res.writeHead(200,{'content-type':'application/json'});res.end('{"ok":true,"version":"002","service":"quadro-social"}');
  });
  await assert.rejects(probe(url),{code:'NO_PROXY'});
});
test('reject SPA fallback instead of a database response',async t=>{
  const url=await host(t,(_req,res)=>{res.writeHead(200,{'content-type':'text/html'});res.end('<html></html>')});
  await assert.rejects(probe(url),{code:'NO_PROXY'});
});
test('detect the old schema',async t=>{
  const url=await host(t,(_req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end('{"ok":true,"version":"001","service":"quadro-social"}')});
  await assert.rejects(probe(url),{code:'OLD_API'});
});
