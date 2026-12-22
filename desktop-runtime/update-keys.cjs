'use strict';
// Manual, optional provisioning on the release owner's machine. Never run in CI.
const fs=require('node:fs');
const {join}=require('node:path');
const {homedir}=require('node:os');
const {spawnSync}=require('node:child_process');
const {generateKeyPairSync,createPublicKey}=require('node:crypto');
const repo='HE-KPACOTA/QUADRO-TEAM-SIM';
function gh(args,input) {
  const cmd=spawnSync('gh',args,{input,encoding:'utf8',env:{...process.env,GH_HOST:'github.com',GH_PROMPT_DISABLED:'1'}});
  if (cmd.status!==0) throw Error('Проверьте gh auth status и доступ к Actions в '+repo);
  return cmd.stdout.trim();
}
if(process.argv[2]!=='--enable' || process.env.CI || process.platform!=='darwin')
  throw Error('Только по запросу владельца на Mac. Используйте --enable.');
if(gh(['api','user','--jq','.login'])!=='HE-KPACOTA')throw Error('Нужен аккаунт владельца.');
const dir=join(homedir(),'.quadro-desktop-release');
const pem=join(dir,'private.pem');
function names(what){
  return gh(['api','--paginate','repos/'+repo+'/actions/'+what+'s','--jq','.'+what+'s[].name']).split('\n');
}
if(names('secret').includes('QUADRO_UI_PRIVATE')||names('variable').includes('QUADRO_UI_PUBLIC'))
  throw Error('Настройки подписи уже существуют. Автоматическая замена ключа запрещена.');
fs.mkdirSync(dir,{recursive:true,mode:0o700});
if(!fs.lstatSync(dir).isDirectory()||(fs.statSync(dir).mode&0o077))throw Error('Нужен закрытый каталог 0700');
if(!fs.existsSync(pem)){
  const {privateKey}=generateKeyPairSync('ed25519');
  fs.writeFileSync(pem,privateKey.export({format:'pem',type:'pkcs8'}),{mode:0o600,flag:'wx'});
}
if(!fs.lstatSync(pem).isFile()||(fs.statSync(pem).mode&0o077))throw Error('Нужен закрытый файл 0600');
const priv=fs.readFileSync(pem);
const pub=createPublicKey(priv);
if(pub.asymmetricKeyType!=='ed25519')throw Error('Нужен ключ Ed25519');
const publicData=Buffer.from(pub.export({format:'pem',type:'spki'})).toString('base64');
gh(['secret','set','QUADRO_UI_PRIVATE','-R',repo],priv.toString('base64'));
gh(['variable','set','QUADRO_UI_PUBLIC','-R',repo,'--body',publicData]);
console.log('Ключ обновлений интерфейса подключён. Сохраните резервную копию ~/.quadro-desktop-release/private.pem отдельно.');
