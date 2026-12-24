import test from 'node:test';
import assert from 'node:assert/strict';
import {checkFlightClock} from '../../src/betaflight/flightWatch.js';

test('SITL · only advancing FC data cancels a suspected stall for the same live session',()=>{
  for (const [change,count] of [[{},1],[{osd:2},1],[{advancedAt:5103},0],
    [{paused:true},0],[{ready:false},0],[{gen:4},0],[{advancedAt:null},0]]) {
    const link={ready:true,gen:3,paused:false,advancedAt:100};
    const queue=[];
    let fails=0;
    const run=now=>checkFlightClock(link,now,()=>fails++,(fn,ms)=>{
      assert.equal(ms,200);
      return queue.push(fn);
    });
    assert.equal(run(5100),true);
    assert.equal(run(5101),false);
    assert.equal(run(5102),false);
    assert.equal(queue.length,1);
    Object.assign(link,change);
    queue[0]();
    assert.equal(fails,count);
    assert.equal(link.clockCheck,null);
  }
});
