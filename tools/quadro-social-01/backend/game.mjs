// Separate process: Vite's signal handling must not interrupt PostgreSQL cleanup.
import { createServer } from 'vite';
import { root, ip } from '../system.mjs';
import { join } from 'node:path';

if(!process.send) throw Error('Запускайте через npm run dev:all.');
const [front,api,mode,base,gameHost]=process.argv.slice(2);
if(!['127.0.0.1','localhost','::1'].includes(gameHost))throw Error('Ожидался локальный адрес игры.');
const test=mode!=='all';
let vite;
const stop=async()=>{
  await vite?.close();
  process.exit(0);
};
process.on('message',m=>{ if(m==='stop') void stop(); });
process.on('disconnect',stop);
vite=await createServer({root,clearScreen:false,logLevel:test?'error':'info',
  ...(test ? {optimizeDeps:{noDiscovery:true,include:[]},cacheDir:join(base,'vite-doctor')}:{}),
  server:{host:test ? ip : gameHost,port:Number(front),strictPort:true,open:false,
    ...(test ? {hmr:false,watch:null,preTransformRequests:false}:{}),
    proxy:{'^/api/social/':{target:'http://'+ip+':'+Number(api),changeOrigin:true,ws:true}}}});
await vite.listen();
process.send('ready');
