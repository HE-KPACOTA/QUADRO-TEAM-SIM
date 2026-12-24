'use strict';
// This module is used only inside the packaged app, not by the Vite checkout.
const fs = require('node:fs');
const {join,resolve} = require('node:path');
const {homedir} = require('node:os');
const {fork} = require('node:child_process');
const {readServer} = require('./config.cjs');

function endpoint(folder) {
  // Opening an existing origin in persist:quadro keeps all web storage, including H8 meshes.
  // Never pick a free port by incrementing it. Never overwrite an explicit remote choice.
  return readServer(folder, 'http://127.0.0.1:5187/');
}

function backup(folder) {
  const marker=join(folder,'pre-desktop-v1');
  if (fs.existsSync(marker)) return;
  const temp=fs.mkdtempSync(join(folder,'.snapshot-'));
  try {
    const files=['server.json','Partitions/quadro/Local Storage','Partitions/quadro/IndexedDB',
      'Partitions/quadro/Session Storage','Partitions/quadro/File System'];
    for (const relative of files) {
      const file=join(folder,relative);
      if(!fs.existsSync(file)) continue;
      const to=join(temp,relative);
      fs.mkdirSync(require('node:path').dirname(to), {recursive:true, mode:0o700});
      fs.cpSync(file,to,{recursive:true,errorOnExist:true,force:false,filter:src=>{
        if(fs.lstatSync(src).isSymbolicLink())throw Error('link in profile');
        return true;
      }});
    }
    fs.renameSync(temp,marker);
  } catch(e) {fs.rmSync(temp,{recursive:true,force:true});throw e;}
}
function childEnv(dist,home=homedir()) {
  const env = {};
  for (const key of ['PATH','SystemRoot','WINDIR','USERPROFILE','LOCALAPPDATA','APPDATA','ProgramData',
                     'HOME','TMPDIR','TMP','TEMP','USER','USERNAME','LOGNAME','LANG','TZ','LC_CTYPE']) {
    if (process.env[key]) env[key]=process.env[key];
  }
  env.ELECTRON_RUN_AS_NODE='1';
  env.QUADRO_BF_HOME=join(home,'.quadro-sim','betaflight');
  if(dist) env.QUADRO_CLIENT_DIST=resolve(dist);
  if (process.platform==='win32' && /^COM[1-9]\d{0,2},COM[1-9]\d{0,2}$/.test(process.env.QUADRO_ESC_PAIR||'')) {
    env.QUADRO_ESC_PAIR=process.env.QUADRO_ESC_PAIR;
  }
  return env;
}
function bundled(root,updates,crash,home) {
  let active;
  async function stop(){
    if(!active)return;
    const c=active;
    c.stopping=true;
    if(c.proc.connected)c.proc.send('stop',()=>{});
    const timer=setTimeout(()=>{if(active===c)c.proc.kill();},15000);
    const hard=setTimeout(()=>{if(active===c)c.proc.kill('SIGKILL');},19000);
    try {await c.ended;} finally {clearTimeout(timer);clearTimeout(hard);}
  }
  async function prepare(address) {
    const url=new URL(address);
    if(url.protocol==='https:') {await stop();return;}
    if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.pathname!=='/'||Number(url.port)<1024)
      throw Error('localConfig');
    if(active) {
      if(active.ready && active.url===url.href)return;
      await stop();
    }
    const proc=fork(join(root,'desktop-runtime','worker.mjs'),[url.href],{
      env:childEnv(updates?.dist,home),cwd:root,execArgv:[],windowsHide:true,
      stdio:['ignore','ignore','ignore','ipc']
    });
    const child=active={proc,url:url.href,ready:false,stopping:false};
    child.ended=new Promise(done=>{
      const end=()=>{
        if (active===child) {
          active=null;
          if(child.ready&&!child.stopping)crash();
        }
        done();
      };
      proc.once('exit',end);proc.once('close',end);
      proc.on('error',()=>{if(!proc.pid)end()});
    });
    try {
      await new Promise((ok,fail)=>{
        const timer=setTimeout(()=>fail(Error('localTimeout')),85000);
        const finish=err=>{clearTimeout(timer);err?fail(Error(err)):ok()};
        proc.once('message',m=>finish(m?.type==='ready'?'':m?.code==='localBusy'?'localBusy':'localFailed'));
        proc.once('exit',()=>finish('localFailed'));
        proc.once('error',()=>finish('localFailed'));
      });
      if(active!==child||child.stopping)throw Error('localFailed');
      child.ready=true;
    } catch(e){if(active===child)await stop();throw e;}
  }
  return {prepare,stop,active:()=>!!active};
}
module.exports={endpoint,backup,bundled,childEnv};
