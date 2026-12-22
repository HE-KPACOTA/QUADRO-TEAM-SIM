'use strict';
// No private key in the installer, repository, build artifacts or logs.
const fs=require('node:fs'),{join}=require('node:path');
const {sign}=require('node:crypto');
const {sha,check}=require('../desktop-mac/app/update.cjs');
const meta=require('../desktop-mac/app/package.json');
function pack(input,output,priv,pub){
  const files=[];
  function walk(rel){
    for(const de of fs.readdirSync(join(input,rel),{withFileTypes:true})){
      const name=rel+de.name;
      if(de.isDirectory())walk(name+'/');
      else if(de.isFile()){
        const data=fs.readFileSync(join(input,name));
        files.push([name,data.length,sha(data)]);
      }else throw Error('unexpected file');
    }
  }
  walk('');
  const manifest={abi:meta.quadroABI,version:meta.version,files};
  const envelope={manifest,signature:sign(null,Buffer.from(JSON.stringify(manifest)),priv).toString('base64')};
  check(envelope,pub,meta.quadroABI);
  fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(join(output,'QUADRO-UI.json'),JSON.stringify(envelope),{flag:'wx'});
  const fd=fs.openSync(join(output,'QUADRO-UI.bin'),'wx');
  try{for(const [f] of files)fs.writeFileSync(fd,fs.readFileSync(join(input,f)));}
  finally{fs.closeSync(fd);}
}
if(require.main===module){
  const {QUADRO_UI_PUBLIC:pub,QUADRO_UI_PRIVATE:priv}=process.env;
  if(!!pub!==!!priv)throw Error('Set both update keys or neither');
  if(pub)pack(process.argv[2],process.argv[3],Buffer.from(priv,'base64'),Buffer.from(pub,'base64'));
}
module.exports={pack};
