import test from 'node:test';
import assert from 'node:assert/strict';
import {availability,endpoint} from '../../src/betaflight/endpoint.js';

test('Flight origins are fixed and an HTTP LAN cannot access local SITL',()=>{
  assert.equal(endpoint(new URL('http://sim.example/')),null);
  for (const host of ['127.0.0.1','localhost','[::1]']) {
    const t=endpoint(new URL('http://'+host+':5173/'));
    assert.equal(t.socket,'/__quadro_bf/flight');
    assert.equal(t.font,'/__quadro_bf/font.png');
  }
  assert.equal(endpoint(new URL('https://sim.example/path')).socket,'/api/social/flight');
});
test('Remote menu requires a hosted bridge and a pilot session. Only the server can authorize the socket.',async()=>{
  let login=null,busy=false,hosted=false;
  const t=endpoint(new URL('https://sim.example/'));
  const check=async()=>availability(undefined,true,t,async (path,opts)=>{
    assert.equal(opts.redirect,'error');
    if (path===t.status) return Response.json({ready:true,hosted,busy,workshopProtocol:'q'});
    assert.equal(path,'/api/social/pilot');
    assert.deepEqual(JSON.parse(opts.body),{cmd:'revision',b:{}});
    return Response.json({uid:login,revision:'2'});
  });
  assert.equal((await check()).state,'unavailable');
  hosted=true;
  assert.equal((await check()).state,'login');
  login='user';busy=true;
  assert.equal((await check()).state,'busy');
  busy=false;
  assert.deepEqual(await check(),{state:'ready',protocol:'q'});
});
