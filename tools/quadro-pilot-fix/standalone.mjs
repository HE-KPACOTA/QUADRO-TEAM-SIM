// A manually started local Vite can attach to the same user's running social service.
// No child processes, changes to manager.lock, or redirects to another browser origin.
import {lstatSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {request} from 'node:http';
import {pathToFileURL} from 'node:url';

const hosts=['localhost','127.0.0.1','[::1]'];
const loopback=new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
const marker='/__quadro_pilot/bridge', pilot='/api/social/pilot';
const routes=new Set([marker,pilot,'/api/social/health','/api/social/ready']);
const unavailable={service:'quadro-social',ok:false};

function active(base) {
  const file=join(base,'manager.lock'), st=lstatSync(file);
  if(!st.isFile()||st.nlink!==1||st.uid!==process.getuid()||(st.mode&0o077)||st.size>4096)return false;
  const {pid,action}=JSON.parse(readFileSync(file,'utf8'));
  if(!['all','start'].includes(action)||!Number.isSafeInteger(pid)||pid<=1)return false;
  process.kill(pid,0);
  return true;
}

export async function connectExisting(server) {
  const cfg=server.config, opts=cfg.server||{};
  const proxy=opts.proxy?.['^/api/social/']||cfg.preview?.proxy?.['^/api/social/'];
  const offline=process.env.npm_lifecycle_event==='dev:offline';
  const local=h=>h==null||h===false||hosts.includes(h)||h==='::1';
  if(!local(opts.host)||!local(cfg.preview?.host))return;
  const mod=pathToFileURL(join(cfg.root,'tools/quadro-social-01/system.mjs')).href;
  async function localPort(current) {
    const {localDir,configuration}=await import(mod);
    const base=localDir();
    if(!active(base))return null;
    const port=(await configuration(base,{})).ports.api;
    return port===current?null:port;
  }
  server.middlewares.use(async(req,res,next)=>{
    const path=req.url;
    if(!routes.has(path)||(offline||proxy)&&path!==marker)return next();
    const {host,origin,'sec-fetch-site':site}=req.headers, post=path===pilot;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Type','application/json; charset=utf-8');
    const end=(status,body=unavailable)=>{
      if(res.destroyed||res.writableEnded)return;
      if(res.headersSent)return res.destroy();
      res.statusCode=status;
      res.end(JSON.stringify(body));
    };
    if(!loopback.has(req.socket.remoteAddress)||!loopback.has(req.socket.localAddress)||
       !hosts.some(h=>host===h+':'+req.socket.localPort)||
       (site&&!['same-origin','none'].includes(site))||
       ((post||origin!==undefined)&&origin!=='http://'+host))return end(403);
    if(req.method!==(post?'POST':'GET'))return end(405);
    if(path===marker){
      // Mac startup identifies the bridge even before it starts the API.
      // Only the browser uses the extra field to decide on a background read.
      if(offline)return end(200,{service:'quadro-guest',version:'02.1'});
      if(proxy)return end(200,{service:'quadro-social-proxy',version:'02.1',available:true});
      let available=false;
      try {
        const port=await localPort(req.socket.localPort);
        if(port){
          const response=await fetch('http://127.0.0.1:'+port+'/api/social/health',
            {redirect:'error',signal:AbortSignal.timeout(2000)});
          const health=await response.json();
          available=response.ok&&health?.service==='quadro-social'&&health.ok===true;
        }
      } catch { /* No local installation or the optional service is stopped. */ }
      return end(200,{service:'quadro-pilot-bridge',version:'02.1',available});
    }
    try {
      const port=await localPort(req.socket.localPort);
      if(!port)return end(503);
      const headers={accept:'application/json'};
      if(post){
        const type=req.headers['content-type']||'';
        if(!/^application\/json(?:\s*;|$)/i.test(type))return end(415);
        headers.origin=origin;
        headers['content-type']=type;
        const cookie=/(?:^|;\s*)(quadro_pilot_session=[a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'');
        if(cookie)headers.cookie=cookie[1];
      }
      const upstream=request({host:'127.0.0.1',port,method:req.method,path,headers,
        agent:false,signal:AbortSignal.timeout(14500)},reply=>{
        reply.on('error',()=>end(502));
        if(!/^application\/json\b/i.test(reply.headers['content-type']||'')){
          reply.resume();
          return end(502);
        }
        const cookie=reply.headers['set-cookie']?.find(v=>
          /^quadro_pilot_session=(?:[a-f0-9]{64})?; Path=\/api\/social\/; HttpOnly; SameSite=Strict; Max-Age=\d+$/.test(v));
        if(post&&cookie)res.setHeader('Set-Cookie',cookie);
        res.statusCode=reply.statusCode;
        reply.pipe(res);
      });
      upstream.on('error',()=>end(502));
      res.once('close',()=>upstream.destroy());
      if(post)req.pipe(upstream);
      else upstream.end();
    }catch{end(503);}
  });
}
