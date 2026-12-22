'use strict';
// A signed, data-only update for compatible Vite builds. Never run shell commands,
// extract archives or accept a custom feed from the game or server.json.
const fs=require('node:fs'),path=require('node:path');
const {verify,createHash}=require('node:crypto');
const {join}=path;
const releases='https://github.com/HE-KPACOTA/QUADRO-TEAM-SIM/releases/';
const valid=v=>typeof v==='string' && /^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/.test(v);
function newer(a,b){
  if(!valid(a)||!valid(b))return false;
  const aa=a.split('.'),bb=b.split('.');
  for(let i=0;i<3;i++)if(aa[i]!==bb[i])return Number(aa[i])>Number(bb[i]);
  return false;
}
const sha=b=>createHash('sha256').update(b).digest('hex');
function check(envelope,key,abi){
  const {manifest:m,signature}=envelope;
  if(!verify(null,Buffer.from(JSON.stringify(m)),key,Buffer.from(signature,'base64')) ||
     m.abi!==abi || !valid(m.version) || !Array.isArray(m.files) || m.files.length>2500) throw Error('update');
  const paths=new Set();
  let total=0;
  for(const [name,n,h] of m.files){
    if(typeof name!=='string' || name.length>200 || !/^(?:index\.html|quadro-hangar-v8\.html|map-editor\/index\.html|assets\/[\w-][\w.-]+)$/.test(name) ||
       !Number.isSafeInteger(n)||n<1||n>128*1024*1024||!/^[a-f0-9]{64}$/.test(h)||
       paths.has(name.toLowerCase()))throw Error('file');
    paths.add(name.toLowerCase()); total+=n;
  }
  if(total>320*1024*1024||!['index.html','quadro-hangar-v8.html','map-editor/index.html'].every(k=>paths.has(k)))throw Error('size');
  return m;
}
function read(file,limit=524288){
  const st=fs.lstatSync(file);
  if(!st.isFile()||st.size>limit)throw Error('size');
  return JSON.parse(fs.readFileSync(file,'utf8'));
}
function write(file,value){
  fs.writeFileSync(file+'.partial',JSON.stringify(value),{mode:0o600});
  fs.renameSync(file+'.partial',file);
}
function manager(root,config,request=fetch) {
  const {publicKey:key,version:base,abi}=config;
  if(!key||!valid(base))return null;
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  const stateFile=join(root,'state.json');
  let s={};try{s=read(stateFile,2048)||{};}catch{}
  function dist(v) {
    if(!newer(v,base))return;
    const dir=join(root,v);
    try{
      const data=check(read(join(dir,'signed.json')),key,abi);
      if(data.version!==v)return;
      const folder=join(dir,'dist');
      if(!fs.lstatSync(dir).isDirectory() || !fs.lstatSync(folder).isDirectory())return;
      const names=new Set(data.files.map(row=>row[0]));
      function walk(rel){
        for(const entry of fs.readdirSync(join(folder,rel),{withFileTypes:true})){
          const path=rel+entry.name;
          if(entry.isDirectory() && (path==='assets'||path==='map-editor'))walk(path+'/');
          else if(!entry.isFile() || (entry.name!=='.DS_Store' && !names.delete(path)))throw Error('tree');
        }
      }
      walk('');
      if(names.size)return;
      for(const [name,n,h] of data.files) {
        const f=join(folder,name),st=fs.lstatSync(f);
        if(!st.isFile()||st.size!==n||sha(fs.readFileSync(f))!==h)return;
      }
      return folder;
    } catch {return;}
  }
  // An unconfirmed startup never replaces the last known working client.
  if(s.trial){s.failed=s.trial;delete s.trial;write(stateFile,s);}
  let choice=dist(s.current);
  let live=choice?s.current:base;
  if(s.next && newer(s.next,live)){
    const next=dist(s.next);
    if(next){s.trial=live=s.next;choice=next;}else s.failed=s.next;
    delete s.next;write(stateFile,s);
  }
  const controller=new AbortController();
  async function get(url,limit,consume){
    const res=await request(releases+url,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(240000)]),redirect:'follow'});
    if(!res.ok || !res.body || Number(res.headers.get('content-length'))>limit ||
       (res.url && new URL(res.url).protocol!=='https:')) throw Error('HTTP');
    let bytes=0;
    for await(const b of res.body){
      if((bytes+=b.length)>limit)throw Error('size');
      await consume(Buffer.from(b));
    }
  }
  async function download(){
    const chunks=[];
    await get('latest/download/QUADRO-UI.json',524288,b=>chunks.push(b));
    const env=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const m=check(env,key,abi);
    if(!newer(m.version,live) || m.version===s.failed || s.next)return;
    const dir=join(root,m.version);
    if(!dist(m.version)){
      const tmp=fs.mkdtempSync(join(root,'.download-'));
      try{
        const out=join(tmp,'dist');
        let index=0,offset=0,fd;
        const limit=m.files.reduce((v,r)=>v+r[1],0);
        const finish=()=>{
          fs.closeSync(fd);fd=undefined;
          const [name,,digest]=m.files[index++];
          if(sha(fs.readFileSync(join(out,name)))!==digest)throw Error('digest');
          offset=0;
        };
        try {
          await get('download/desktop-v'+m.version+'/QUADRO-UI.bin',limit,b=>{
            while(b.length){
              const [name,n]=m.files[index],target=join(out,name);
              if(fd===undefined){fs.mkdirSync(path.dirname(target),{recursive:true});fd=fs.openSync(target,'wx',0o600);}
              if(n>offset){
                const count=fs.writeSync(fd,b,0,Math.min(n-offset,b.length));
                if(!count)throw Error('write');offset+=count;b=b.subarray(count);
              }
              if(offset===n)finish();
            }
          });
          if(index!==m.files.length)throw Error('incomplete');
        } finally {if(fd!==undefined)fs.closeSync(fd);}
        write(join(tmp,'signed.json'),env);
        fs.renameSync(tmp,dir);
      } finally {fs.rmSync(tmp,{force:true,recursive:true});}
    }
    s.next=m.version;write(stateFile,s);
  }
  let checked=false;
  return {dist:choice,stop(){controller.abort();},async ready(){
    if(checked)return;
    checked=true;
    if(s.trial){s.current=s.trial;delete s.trial;write(stateFile,s);}
    await download();
  }};
}
module.exports={sha,check,newer,manager,valid};
