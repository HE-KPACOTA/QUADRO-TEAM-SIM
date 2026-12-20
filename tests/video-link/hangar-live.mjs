// Run from the game root with an installed simulator. This exercises the
// local game bridge and the actual FC. No user EEPROM or profiles are used.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { init } from '../../src/workshop/data.js';
import { sync } from '../../src/workshop/net.js';
import { packFlightBuild, validateFlightBuild } from '../../src/workshop/contract.js';
import { profileIssues, workshopProtocol } from '../../src/betaflight/workshopProfile.js';
import { hangarBootMatches } from '../../src/betaflight/hangarLink.js';
import { assertInstalled } from '../../tools/betaflight/paths.mjs';
import { attach } from '../../tools/betaflight/bridge.mjs';

const WebSocket = createRequire(new URL('../../tools/betaflight/package.json',import.meta.url))('ws');
const drone = 'vader';
const b = {...init(drone),layout:{fcYaw:0}};
b.p[5] = b.p[6] = 1;
sync(b);
const workshop = packFlightBuild(b,'vader-qa');
const parts = ['bat','frame','fc','wire','cam','lens','vtx','rx','imu',
  ...['motor','prop','esc'].flatMap(k=>[1,2,3,4].map(i=>k+i))];
workshop.hangar = {
  enabled:true, v:8, seed:42, age:0, guard:false, hd:false, blades:3,
  pitch:4.3, propMass:8.5, protection:[1,1,1,1], vtx:600, rc:500, lossR:false, lossV:true,
  optics:{id:'probe',angles:[120,90,150],shape:0,hfov:120,tilt:22,strength:80,edge:0,fall:0,video:0},
  wear:Object.fromEntries(parts.map(k=>[k,{secs:0,hits:0,stress:0,rev:0}])),
  issues:[],rotors:Array.from({length:4},()=>({thrust:1,torque:1,shake:0,geometry:
    Array.from({length:3},()=>({extent:100,hinge:.62,bend:0,drift:0,twist:0,crack:0}))})),
};
const spec = validateFlightBuild(drone,workshop);
assert.equal(spec.hd,false);
const old = process.env.QUADRO_BF_HOME;
const {runtime} = assertInstalled();
const root = await mkdtemp(join(tmpdir(),'quadro-bridge-check-'));
const httpServer = createServer();
let ws, interval, url;
try {
  await symlink(runtime,join(root,basename(runtime)),'dir');
  process.env.QUADRO_BF_HOME = root;
  attach({httpServer,middlewares:{use:handler=>httpServer.on('request',handler)}});
  httpServer.listen(0,'127.0.0.1');
  await once(httpServer,'listening');
  const host = '127.0.0.1:'+httpServer.address().port;
  url = 'http://'+host+'/__quadro_bf/status';
  const status = await (await fetch(url)).json();
  assert.equal(status.workshopProtocol, workshopProtocol);
  ws = new WebSocket('ws://'+host+'/__quadro_bf/flight',{origin:'http://'+host});
  await once(ws,'open');
  let gen = 1, failure, boot, frame, state, arm = false, paused = false;
  const send = msg => ws.send(JSON.stringify({...msg,gen}));
  const until = async (condition,description,ms=12000) => {
    const end = Date.now()+ms;
    while (!condition()) {
      if (failure) throw Error(failure);
      if (Date.now()>end || ws.readyState!==1) throw Error('SITL timeout or disconnect: '+description);
      await sleep(20);
    }
  };
  ws.on('error', e=>{failure=e.message;});
  ws.on('message', raw=>{
    const packet=JSON.parse(raw.toString());
    if (packet.gen!==gen) return;
    if (packet.type==='failure') failure=packet.value;
    if (packet.type==='ready') boot=packet.value;
    if (packet.type==='state') state=packet.value;
    if (packet.type==='osd' && packet.value.present) frame=packet.value;
  });
  const load = () => send({type:'load',drone,workshop,workshopProtocol,world:{
    spawn:[0,0,0,0], groundOffset:0, ...(gen===1 ? {grid:null,boxes:[]} : {}),
  }});
  load();
  await until(()=>boot,'first load',90000);
  assert.deepEqual(profileIssues(spec,boot.profile),[]);
  assert.equal(hangarBootMatches(spec.hangar,boot),true);
  assert.equal(boot.state.vtx.powerMw,600);
  assert.equal(boot.state.radio.linkUp,true);
  interval=setInterval(()=>{
    if (ws.readyState===1) send({type:'control',arm,paused,angle:true,armId:1,roll:0,pitch:0,yaw:0,throttle:0});
  },16);
  await until(()=>state?.running && frame,'unpause + live OSD');
  assert.deepEqual([frame.cols,frame.rows],[30,16]);
  arm=true;
  await until(()=>state.motorCmd.every(m=>m>.001),'ARM');
  await sleep(400);
  arm=false;
  await until(()=>state.motorCmd.every(m=>m===0),'DISARM');
  paused=true;
  await until(()=>!state.running && state.hangar,'final pause');
  clearInterval(interval);
  const seconds=state.hangar.seconds;
  assert(seconds>0);
  assert.equal(state.hangar.wear.motor1.secs,seconds);
  gen++;
  boot=undefined;
  load();
  await until(()=>boot,'respawn',90000);
  assert.equal(hangarBootMatches(spec.hangar,boot),true);
  assert.equal(boot.state.hangar.seconds,seconds);
  assert.equal(boot.state.hangar.wear.motor1.secs,seconds);
  console.log('VADER PAL · 30×16 · 600 mW · ARM / DISARM · wear retained after reset');
} finally {
  clearInterval(interval);
  ws?.close();
  if (url) for(let i=0;i<100;i++){
    const status=await fetch(url).then(r=>r.json()).catch(()=>null);
    if (!status?.busy) break;
    await sleep(100);
  }
  httpServer.close();
  if(old===undefined) delete process.env.QUADRO_BF_HOME;
  else process.env.QUADRO_BF_HOME=old;
  await rm(root,{recursive:true,force:true});
}

