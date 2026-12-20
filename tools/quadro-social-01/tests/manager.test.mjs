import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { plan, scripts } from '../scripts.mjs';
import { localDir, configuration, lock, postgres, serviceEnv } from '../system.mjs';

function sandbox(t,extra={}) {
  const root=fs.mkdtempSync(join(tmpdir(),'quadro test '));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const main=join(root,'package.json');
  fs.mkdirSync(join(root,'src'));
  for(const name of ['src/main.js','index.html','vite.config.js']) fs.writeFileSync(join(root,name),'');
  const obj={private:true,devDependencies:{vite:'6'},scripts:{dev:'vite','bf:doctor':'keep it',...extra},name:'original'};
  const raw=JSON.stringify(obj,null,2)+'\n';
  fs.writeFileSync(main,raw);
  const read=()=>fs.readFileSync(main,'utf8');
  return {root,raw,read,main,base:localDir(root,true),obj};
}
test('setup preserves game scripts and is idempotent, unlink keeps user overrides',t=>{
  const {root,read,main,base,obj}=sandbox(t);
  plan(root)(base);
  const once=read();
  plan(root)(base);
  assert.equal(once,read());
  const current=JSON.parse(once);
  assert.deepEqual(current,{...obj,scripts:{...obj.scripts,...scripts}});
  current.scripts['social:doctor']='custom';
  fs.writeFileSync(main,JSON.stringify(current,null,2));
  plan(root,true)(base);
  assert.deepEqual(JSON.parse(read()),{...obj,scripts:{...obj.scripts,'social:doctor':'custom'}});
});
test('conflicting aliases and concurrent edits are preserved',t=>{
  const a=sandbox(t,{'dev:all':'custom'});
  assert.throws(()=>plan(a.root),/dev:all/);
  assert.equal(a.read(),a.raw);
  const b=sandbox(t);
  const save=plan(b.root);
  fs.appendFileSync(b.main,' ');
  assert.throws(()=>save(b.base),/изменился/);
  assert.equal(b.read(),b.raw+' ');
});
test('local config is private and stable across runs and missing secrets never trigger a reset',async t=>{
  const {base}=sandbox(t);
  const a=await configuration(base,{},true);
  const b=await configuration(base,{},true);
  assert.deepEqual(a,b);
  assert.notEqual(a.admin.password,a.db.password);
  assert.equal(a.db.host,'127.0.0.1');
  const file=join(base,'local.json');
  assert.equal(fs.statSync(file).mode&0o077,0);
  fs.chmodSync(file,0o644);
  await assert.rejects(configuration(base,{},true),/приватность/);
  fs.unlinkSync(file);
  fs.mkdirSync(a.data);
  await assert.rejects(configuration(base,{},true),/local.json/);
  assert.equal(fs.existsSync(file),false);
});
test('no reinitialization of lost data and no probing an external cluster',async t=>{
  const {base}=sandbox(t);
  const cfg=await configuration(base,{},true);
  fs.writeFileSync(join(base,'installation.id'),'fixture');
  await assert.rejects(postgres(cfg,true),/отсутствует/);
  fs.symlinkSync(base,cfg.data,'dir');
  await assert.rejects(postgres(cfg,true),/приватность/);
});
test('single manager, diagnostics share a live manager without unlocking it',t=>{
  const {base}=sandbox(t);
  const owner=lock(base,'all');
  assert.throws(()=>lock(base,'setup'),/выполняется/);
  const watcher=lock(base,'doctor');
  assert.equal(watcher.active,'all');
  watcher.release();
  assert.throws(()=>lock(base,'start'),/выполняется/);
  owner.release();
  lock(base,'setup').release();
});
test('PG and Mailpit settings from other projects are not inherited',()=>{
  const keys=['PGHOST','PGPASSWORD','MP_SMTP_RELAY_CONFIG','MP_UI_BIND_ADDR','MP_SMTP_FORWARD_CONFIG','DATABASE_URL'];
  for(const key of keys) {
    const prev=process.env[key];
    try {
      process.env[key]='from-shell';
      assert.equal(serviceEnv()[key],undefined);
    } finally { if(prev===undefined) delete process.env[key]; else process.env[key]=prev; }
  }
});
