import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { fork } from 'node:child_process';
import { createServer, request } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { target, listen } from './worker.mjs';
import { assets } from './static.mjs';

function build(t) {
  const dir = mkdtempSync(join(tmpdir(),'QUADRO карта '));
  t.after(() => rmSync(dir,{recursive:true,force:true,maxRetries:3}));
  mkdirSync(join(dir,'map-editor'));
  for (const file of ['index.html','quadro-hangar-v8.html','map-editor/index.html']) {
    writeFileSync(join(dir,file), file);
  }
  writeFileSync(join(dir,'Интро.mp4'),'0123456789');
  return dir;
}

async function occupied(host='127.0.0.1') {
  const server = createServer();
  server.listen(0,host);
  await once(server,'listening');
  return server;
}
async function address(host='127.0.0.1') {
  const server = await occupied();
  const url = 'http://' + host + ':' + server.address().port + '/';
  await new Promise(resolve => server.close(resolve));
  return url;
}
function raw(url, path, headers) {
  return new Promise((ok,fail) => {
    const req = request(url,{path,headers},res => {
      res.resume();
      ok(res.statusCode);
    });
    req.on('error',fail);
    req.end();
  });
}

test('allow only exact local game origins, including an explicit legacy port', () => {
  for (const url of ['http://localhost:5173/','http://[::1]:5181/','http://127.0.0.1:5187/']) {
    assert.equal(target(url).href,url);
  }
  for (const url of ['https://sim.quadro.team/','http://127.0.0.1:88/','http://127.0.0.1/',
    'http://user@localhost:5173/','http://0.0.0.0:5187/','http://localhost:5187/?x=1',
    'http://localhost:5187/other','http://localhost.evil.invalid:5187/','http://127.1:5173/']) {
    assert.throws(() => target(url));
  }
});

test('public files, media ranges and local relay reject foreign origins',async t => {
  const dir = build(t);
  const url = await address();
  let stopped = 0;
  t.after(await listen(url,dir,({watcher}) => watcher.once('close', () => stopped++)));
  for (const [path,body] of [['','index.html'],['map-editor/?section=race','map-editor/index.html'],
    ['quadro-hangar-v8.html','quadro-hangar-v8.html']]) {
    const result = await fetch(url+path);
    assert.equal(await result.text(),body);
    assert.match(result.headers.get('content-type'),/^text\/html/);
  }
  const marker = await fetch(url+'__quadro_pilot/bridge');
  assert.equal((await marker.json()).service,'quadro-social-proxy');
  for (const path of ['/desktop-runtime/worker.mjs','/native/installed.json',
    '/api/private','/..%2findex.html','/%2e%2e/partition/k','/C:%5cUsers%5cname']) {
    assert.equal(await raw(url,path,{}),404);
  }
  assert.equal(await raw(url,'/%00%qq',{}),400);
  assert.equal(await raw(url,'/',{host:'example.invalid'}),403);
  assert.equal(await raw(url,'/',{origin:'https://example.invalid'}),403);
  assert.equal(await raw(url,'/',{'sec-fetch-site':'cross-site'}),403);
  assert.equal((await fetch(url+'api/social/pilot',{method:'POST',body:'{}'})).status,403);
  assert.equal((await fetch(url,{method:'HEAD'})).headers.get('content-length'),'10');
  for (const [range,bytes] of [['2-4','234'],['7-','789'],['-3','789'],['8-24','89']]) {
    const r = await fetch(url+'Интро.mp4',{headers:{range:'bytes='+range}});
    assert.equal(r.status,206);
    assert.equal(r.headers.get('content-type'),'video/mp4');
    assert.equal(await r.text(),bytes);
  }
  assert.equal((await fetch(url+'Интро.mp4',{headers:{range:'bytes=10-11'}})).status,416);
  assert.equal(stopped,0);
  writeFileSync(join(dir,'.env'),'placeholder');
  assert.throws(() => assets(dir),/Unexpected/);
});

test('localhost reserves both interfaces and fails closed on a conflicting listener',async t => {
  const dir = build(t);
  const busy = await occupied('::1').catch(e => {
    if (!['EAFNOSUPPORT','EADDRNOTAVAIL'].includes(e.code)) throw e;
  });
  const url = busy ? 'http://localhost:'+busy.address().port+'/' : await address('localhost');
  if (busy) {
    try { await assert.rejects(listen(url,dir,()=>{}), {code:'EADDRINUSE'}); }
    finally { await new Promise(resolve => busy.close(resolve)); }
  }
  t.after(await listen(url,dir,()=>{}));
  const port = new URL(url).port;
  const hosts = busy ? ['127.0.0.1','[::1]'] : ['127.0.0.1'];
  for (const host of hosts) {
    const endpoint = 'http://'+host+':'+port+'/';
    assert.equal(await raw(endpoint,'/',{}),403);
    assert.equal(await raw(endpoint,'/__quadro_pilot/bridge',{host:'localhost:'+port}),200);
  }
});

test('packaged IPC uses supplied dist, refuses takeover, stops and releases sockets on parent exit',
  {timeout:30000}, async t => {
    const dir = build(t);
    const url = await address();
    const entry = fileURLToPath(new URL('./worker.mjs',import.meta.url));
    async function child(code) {
      const proc = fork(entry,[url],{execArgv:[],env:{...process.env,QUADRO_CLIENT_DIST:dir}});
      const end = once(proc,'exit');
      t.after(() => { if (proc.exitCode === null && !proc.signalCode) proc.kill(); });
      const [message] = await Promise.race([once(proc,'message'),end]);
      assert.deepEqual(message,code ? {type:'error',code} : {type:'ready'});
      return {proc,end};
    }
    const a = await child();
    const b = await child('localBusy');
    assert.equal((await b.end)[0],1);
    assert.equal(await (await fetch(url)).text(),'index.html');
    a.proc.send('stop');
    assert.deepEqual(await a.end,[0,null]);
    const c = await child();
    c.proc.disconnect();
    assert.deepEqual(await c.end,[0,null]);
  });

test('WS requires the exact local origin even without optional Fetch Metadata',async t => {
  const dir = build(t);
  const url = await address();
  const origin = new URL(url).origin;
  const headers = {origin,connection:'Upgrade',upgrade:'websocket'};
  t.after(await listen(url,dir,({httpServer}) => {
    httpServer.on('upgrade',(_req,socket) => socket.end('HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n'));
  }));
  for (const path of ['/__quadro_bf/flight','/__quadro_bf/bench']) {
    assert.equal(await raw(url,path,headers),204);
    assert.equal(await raw(url,path,{...headers,'sec-fetch-site':'same-origin'}),204);
    for (const other of [{origin:'https://example.invalid'},{origin:''},{'sec-fetch-site':'cross-site'}]) {
      await assert.rejects(raw(url,path,{...headers,...other}),{code:'ECONNRESET'});
    }
    await assert.rejects(raw(url,path+'?q',headers),{code:'ECONNRESET'});
  }
  await assert.rejects(raw(url,'/__quadro_bf/bench/',headers),{code:'ECONNRESET'});
});
