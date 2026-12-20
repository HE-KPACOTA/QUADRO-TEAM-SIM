'use strict';
// Electron main process only. The renderer never receives spawn or filesystem access.
const fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const {createHash}=require('node:crypto');
const {homedir}=require('node:os');
function localPaths(){
  const base=path.join(homedir(),'Library','Application Support','QUADRO-SIM','Social-01');
  const file=path.join(base,'pilot-client.json');
  for(const name of [base,file]){
    const f=fs.lstatSync(name);
    if(f.uid!==process.getuid()||(f.mode&0o077)!==0||(name===file?(!f.isFile()||f.nlink!==1||f.size>16384):!f.isDirectory()))throw Error('config');
  }
  const {root,node,version}=JSON.parse(fs.readFileSync(file,'utf8'));
  if(version!=='02.1'||![root,node].every(x=>typeof x==='string'&&path.isAbsolute(x))||
    path.basename(node)!=='node'||!fs.lstatSync(root).isDirectory()||!fs.statSync(node).isFile())throw Error('config');
  const worker=path.join(root,'tools','quadro-pilot-fix','boot.mjs');
  if(!fs.lstatSync(worker).isFile()||createHash('sha256').update(fs.readFileSync(worker)).digest('hex')!=='1c9c62bc2a79e9548b326f342eceb938d4023ff4e5de409a3d9353bf540991c0')throw Error('worker');
  return {root,node,worker};
}
function launcher(){
  let active;
  async function stop(){
    const current=active;
    if(!current)return;
    const {proc,ended}=current;
    if(proc.connected)proc.send('stop',()=>{});
    const timer=setTimeout(()=>{if(proc.exitCode===null&&!proc.signalCode)proc.kill('SIGTERM');},12000);
    try {await ended;}finally{clearTimeout(timer)}
  }
  async function prepare(address){
    const u=new URL(address);
    if(u.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(u.hostname))return;
    if(u.pathname!=='/'||Number(u.port)<1024)throw Error('config');
    if(active) {
      if(active.ready&&active.origin===u.origin)return;
      await stop();
    }
    let conf;
    try{conf=localPaths()}catch{throw Error('localConfig')}
    const {node,worker,root}=conf;
    const env={};
    for(const k of ['HOME','TMPDIR','USER','LOGNAME','LANG','TZ','LC_CTYPE'])if(process.env[k])env[k]=process.env[k];
    env.PATH=[path.dirname(node),'/opt/homebrew/bin','/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin'].join(':');
    const proc=spawn(node,[worker,u.origin],{env,cwd:root,shell:false,stdio:['ignore','ignore','ignore','ipc']});
    const rec={proc,origin:u.origin,ready:false};
    active=rec;
    rec.ended=new Promise(done=>{
      const end=()=>{if(active===rec)active=null;done()};
      proc.once('exit',end);proc.once('close',end);
      proc.once('error',()=>{if(!proc.pid)end()});
    });
    try{
      const answer=await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('localTimeout')),85000);
        const finish=(reason,value)=>{clearTimeout(timer);reason?reject(Error(reason)):resolve(value)};
        proc.once('message',m=>finish(m?.ok?null:m?.error||'localFailed',m));
        proc.once('error',()=>finish('localConfig'));
        proc.once('exit',()=>finish('localFailed'));
      });
      if(answer.owned){rec.ready=true;return 'owned';}
      await rec.ended;
      return answer.guest?'guest':'shared';
    }catch(e){if(active===rec)await stop();throw e}
  }
  return {prepare,stop,active:()=>!!active};
}
module.exports={launcher};
