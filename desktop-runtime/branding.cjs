'use strict';
// Convert the existing ICNS container without resampling any brand artwork.
const fs=require('node:fs'),path=require('node:path');
const {createPublicKey}=require('node:crypto');
function ico(bytes) {
  const found=new Map();
  for(let off=8;off<bytes.length;){
    const n=bytes.readUInt32BE(off+4);
    if(n<36||off+n>bytes.length)throw Error('ICNS');
    const size=bytes.readUInt32BE(off+24);
    if(bytes.toString('ascii',off+9,off+12)==='PNG' && size<=256)found.set(size,bytes.subarray(off+8,off+n));
    off+=n;
  }
  if(!found.has(256)||!found.has(16))throw Error('ICNS sizes');
  const header=Buffer.alloc(6+16*found.size);
  header.writeUInt16LE(1,2);header.writeUInt16LE(found.size,4);
  let p=6,cursor=header.length;
  for(const [size,b] of found){
    header[p]=header[p+1]=size%256;header.writeUInt16LE(1,p+4);header.writeUInt16LE(32,p+6);
    header.writeUInt32LE(b.length,p+8);header.writeUInt32LE(cursor,p+12);cursor+=b.length;p+=16;
  }
  return Buffer.concat([header,...found.values()]);
}
if(require.main===module){
  const dir=process.argv[2];
  if(process.platform==='win32'||process.argv.includes('--ico')){
    fs.writeFileSync(path.join(dir,'QUADRO.ico'),ico(fs.readFileSync(path.join(__dirname,'../desktop-mac/assets/QUADRO.icns'))));
  }
  if(process.env.QUADRO_UI_PUBLIC){
    const key=createPublicKey(Buffer.from(process.env.QUADRO_UI_PUBLIC,'base64'));
    if(key.asymmetricKeyType!=='ed25519')throw Error('QUADRO_UI_PUBLIC must be Ed25519');
    fs.writeFileSync(path.join(dir,'quadro-updates.pub'),key.export({format:'pem',type:'spki'}));
  }
}
module.exports={ico};
