import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { EventEmitter } from 'node:events';
import { WebSocket } from 'ws';
import { attach } from './bridge.mjs';
import { defaults } from '../../src/hangar/driveConfig.js';

test('Drive Lab · reject non-local upgrade, invalid client data, no shared ownership',async t=>{
  const http=createServer();
  const server={httpServer:http,watcher:new EventEmitter(),middlewares:{use:()=>{}}};
  attach(server);
  http.listen(0,'127.0.0.1');
  await once(http,'listening');
  const host='127.0.0.1:'+http.address().port;
  const clients=[];
  t.after(()=>{server.watcher.emit('close'); for(const c of clients)c.terminate(); http.close();});
  const connect=(origin='http://'+host)=>{
    const s=new WebSocket('ws://'+host+'/__quadro_bf/drive',{origin});
    clients.push(s);return s;
  };
  await once(connect('https://sim.quadro.team'),'error');
  const a=connect();await once(a,'open');
  await once(connect(),'error');
  const done=once(a,'close');
  a.send(JSON.stringify({op:'run',settings:{...defaults(),path:'unexpected'}}));
  const [msg]=await once(a,'message');
  assert.equal(JSON.parse(msg).type,'error');
  await done;
});
