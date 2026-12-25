'use strict';
const fs=require('node:fs');
const {join,resolve}=require('node:path');
const {tmpdir}=require('node:os');
const {generateKeyPairSync}=require('node:crypto');
const test=require('node:test');
const assert=require('node:assert/strict');
const {endpoint,backup,childEnv}=require('../app/packaged.cjs');
const {allowExport,shortcut}=require('../app/config.cjs');
const {manager,check,newer}=require('../app/update.cjs');
const {ico}=require('../../desktop-runtime/branding.cjs');
const {pack}=require('../../desktop-runtime/sign-ui.cjs');
function folder(t){
  const dir=fs.mkdtempSync(join(tmpdir(),'QUADRO проверка '));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('Preserve pre-existing Mac URL and a local-only, non-destructive IndexedDB snapshot',t=>{
  const dir=folder(t);
  const old=join(dir,'server.json'),path='Partitions/quadro/IndexedDB/db';
  fs.writeFileSync(old,'{"url":"http://localhost:5173/","future":12}');
  fs.mkdirSync(join(dir,'Partitions/quadro/IndexedDB'),{recursive:true});
  fs.writeFileSync(join(dir,path),'TPU');
  backup(dir);
  fs.writeFileSync(join(dir,path),'updated');
  backup(dir);
  assert.equal(endpoint(dir),'http://localhost:5173/');
  assert.equal(JSON.parse(fs.readFileSync(old)).future,12);
  assert.equal(fs.readFileSync(join(dir,'pre-desktop-v1',path),'utf8'),'TPU');
  assert.equal(fs.readFileSync(join(dir,path),'utf8'),'updated');
  assert.equal(endpoint(folder(t)),'http://127.0.0.1:5187/');
  assert.equal(childEnv(undefined,dir).QUADRO_BF_HOME,join(dir,'.quadro-sim','betaflight'));
  assert.ok(!('NODE_OPTIONS' in childEnv()));
});
test('Drive Lab exports only the three CSV variants from the same-origin hangar',()=>{
  const origin='http://127.0.0.1:5187';
  const hangar=origin+'/quadro-hangar-v8.html';
  const blob='blob:'+origin+'/doc';
  const save=(file,source=hangar,address=blob,mime='text/csv;charset=utf-8')=>
    allowExport(origin,source,address,file,mime);
  for(const kind of ['reference','stand','closed-loop']){
    const name='QUADRO-Drive-'+kind+'.csv';
    assert.ok(save(name));
    assert.ok(!save(name,origin+'/'));
    assert.ok(!save(name,origin+'/map-editor/index.html'));
    assert.ok(!save(name,'https://other.invalid/quadro-hangar-v8.html'));
    assert.ok(!save(name,hangar,'blob:https://other.invalid/doc'));
    assert.ok(!save(name,hangar,origin+'/file'));
    assert.ok(!save(name,hangar,blob,'text/plain'));
    assert.ok(!save('../'+name));
    assert.ok(!save(name+'.exe'));
  }
  assert.ok(!save('QUADRO-Drive-custom.csv'));
  const board = 'QUADRO-Virtual-Board.csv';
  assert.ok(save(board));
  for (const invalid of ['../'+board, 'copy-'+board, board+'.exe']) assert.ok(!save(invalid));
  assert.ok(!save(board, origin+'/'));
  assert.ok(!save(board, hangar, 'blob:https://other.invalid/doc'));
  assert.ok(!save('QUADRO-type-r-BOM.csv'));
});
test('Narrow workshop CSV export, JSON and Windows system keys',()=>{
  const origin='http://127.0.0.1:5187';
  const save=(file,mime='text/csv',src=origin+'/')=>allowExport(origin,src,'blob:'+origin+'/doc',file,mime);
  assert.ok(save('QUADRO-type-r-BOM.csv','text/csv;charset=utf-8'));
  assert.ok(save('QUADRO-moth26-wires.csv'));
  assert.ok(save('QUADRO-flights-2026-12-22.csv','text/csv;charset=utf-8'));
  assert.ok(!save('QUADRO-flights-out.csv'));
  assert.ok(save('QUADRO-Пилот.workshop.quadro.json','application/json'));
  for(const name of ['x.csv','QUADRO-type-r-BOM.csv.exe','../QUADRO-x-BOM.csv','QUADRO-x-BOM.csv\n']) assert.ok(!save(name));
  assert.ok(!save('QUADRO-void-wires.csv','text/csv',origin+'/map-editor/index.html'));
  assert.ok(!save('QUADRO-void-wires.csv','text/plain'));
  const key=(code,control=false)=>shortcut({type:'keyDown',code,control},'win32');
  assert.equal(key('F11'),'fullscreen');
  assert.equal(key('Comma',true),'reveal');
  for(const code of ['Escape','KeyP','Space','Enter','KeyK'])assert.equal(key(code),'');
});
test('Windows icon uses all PNG sizes through 256',()=>{
  const bytes=ico(fs.readFileSync(join(__dirname,'../assets/QUADRO.icns')));
  assert.equal(bytes.readUInt16LE(2),1);
  assert.equal(bytes.readUInt16LE(4),5);
});
test('A signed update is deferred and rolls back on unconfirmed boot',async t=>{
  const dir=folder(t),src=join(dir,'dist'),feed=join(dir,'assets'),root=join(dir,'updates');
  for(const f of ['index.html','quadro-hangar-v8.html','map-editor/index.html','assets/app.js']){
    fs.mkdirSync(join(src,f,'..'),{recursive:true});fs.writeFileSync(join(src,f),f);
  }
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  pack(src,feed,privateKey,publicKey);
  const data=JSON.parse(fs.readFileSync(join(feed,'QUADRO-UI.json')));
  const config={publicKey,abi:data.manifest.abi,version:'0.0.1'};
  const get=async url=>new Response(fs.readFileSync(join(feed,url.split('/').pop())));
  const old=manager(root,config,get);
  assert.equal(old.dist,undefined);
  await old.ready();
  assert.equal(old.dist,undefined);
  const trial=manager(root,config,get);
  assert.equal(fs.readFileSync(join(trial.dist,'index.html'),'utf8'),'index.html');
  assert.equal(manager(root,config,get).dist,undefined);
  assert.ok(newer('1.10.0','1.9.9'));
  const tampered=JSON.parse(JSON.stringify(data));
  tampered.manifest.version='9.9.9';
  assert.throws(()=>check(tampered,publicKey,config.abi));
  const other=join(dir,'verified');
  await manager(other,config,get).ready();
  const updated=manager(other,config,get);
  await updated.ready();
  assert.equal(manager(other,config,get).dist,updated.dist);
  fs.writeFileSync(join(updated.dist,'assets/extra.js'),'extra');
  assert.equal(manager(other,config,get).dist,undefined);
  fs.unlinkSync(join(updated.dist,'assets/extra.js'));
  fs.writeFileSync(join(updated.dist,'index.html'),'tampered');
  assert.equal(manager(other,config,get).dist,undefined);
  assert.equal(manager(other,{...config,publicKey:null}),null);
});
