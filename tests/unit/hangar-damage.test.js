import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FlightDamage} from '../../tools/betaflight/damage.mjs';

function craft(id='type-r',options={}) {
  const keys=['frame','lens','bat','esc2','motor2','prop2','wire','rx','cam','vtx','imu'];
  return {id,buildKey:'qa8',massG:800,cells:6,capacityMah:1400,wheelbase:200,kv:1750,esc:60,propIn:5,hd:false,hangar:{
    enabled:true,hd:false,seed:42,blades:3,issues:[],age:0,guard:id==='moth26',rc:100,vtx:25,lossR:true,lossV:true,
    wear:Object.fromEntries(keys.map(k=>[k,{secs:0,hits:0,stress:0,rev:0}])),
    rotors:Array.from({length:4},()=>({thrust:1,torque:1,shake:0,geometry:[{},{},{}]})),...options,
  }};
}
const sample=(timeS,extra={})=>({
  timeS,motorCmd:[.4,.4,.4,.4],velocityNedMps:{x:1,y:2,z:0},attitude:{w:1,x:0,y:0,z:0},
  ...extra,
});
function impact(d,t,speed) {
  return d.collision({kind:13,timeS:t,message:'HIT gate '+speed+' m/s'});
}
function init(build=craft()){
  const d=new FlightDamage(build);
  d.start({timeS:0});
  d.tick(sample(.1));
  return d;
}

test('hangar · same impact affects just one blade on M2, leaves the other rotors intact',()=>{
  const d=init();
  assert(impact(d,.1,3));
  assert.equal(impact(d,.2,9),false);
  assert.equal(d.hangar.hits,1);
  assert.equal(d.hangar.wear.motor2.hits,1);
  assert.equal(d.hangar.rotors[1].geometry.filter(x=>x.bend>0).length,1);
  assert.equal(d.hangar.grounded,false);
  const {p1:{propDamage:prop}}=d.faults();
  assert.equal(prop.prop,1);
  assert(prop.thrustScale>0&&prop.thrustScale<1&&prop.imbalanceKgm>0);
  assert.equal(d.hangar.rotors.filter(r=>r.thrust===1).length,3);
  const before=d.snapshot(true);
  d.tick(sample(.5));
  assert(impact(d,.5,16));
  assert.equal(d.hangar.rotors[1].geometry.every(x=>!x.extent),true);
  assert.equal(d.faults().p1.propDamage.thrustScale,0);
  assert.equal(d.faults().p1.propDamage.imbalanceKgm,0);
  assert.equal(d.hangar.grounded,true);
  assert.equal(before.grounded,false);
  assert.equal(before.hits,1);
});

test('hangar · TinyWhoop ring absorbs glancing impact; lockstep pause and R do not repair or add wear',()=>{
  const d=init(craft('moth26'));
  impact(d,.1,3);
  assert.equal(d.hangar.wear.frame.hits,1);
  assert.equal(d.hangar.wear.motor2.hits,0);
  assert.deepEqual(d.faults(),{});
  d.tick(sample(.1));
  assert.equal(d.hangar.seconds,.1);
  d.start({timeS:4.5});
  d.tick(sample(4.6,{motorCmd:[0,0,0,0]}));
  assert.equal(d.hangar.seconds,.1);
  assert.equal(d.hangar.wear.frame.hits,1);
});

test('hangar · frontal hit damages camera while an inverted impact triggers simulated battery failure and delayed fire',()=>{
  const d=init();
  d.tick(sample(.5,{velocityNedMps:{x:8,y:0,z:0}}));
  impact(d,.5,8);
  assert(d.has('V02','lens'));
  assert(!d.hangar.powerOff);
  d.tick(sample(1,{velocityNedMps:{x:0,y:0,z:-20}}));
  impact(d,1,20);
  assert(d.has('D41','bat'));
  assert(d.hangar.powerOff);
  assert.equal(d.hangar.fire,'off');
  for(let i=0;i<4;i++)assert.equal(d.faults()['m'+i].motorFailure.scale,0);
  for(const [t,phase] of [[1.8,'smoke'],[3.5,'fire'],[17,'spent']]){
    d.tick(sample(t));
    assert.equal(d.hangar.fire,phase);
    assert.equal(d.hangar.seconds,1);
  }
});

test('hangar · last ten percent give progressively less torque and empty pack needs service',()=>{
  const d=init();
  for(const [s,used,l,u] of [[.5,1330,.4,.6],[.6,1372,.15,.3],[.7,1400,0,0]]){
    d.tick(sample(s,{fcTelemetry:{batteryMah:used}}));
    const torque=d.faults().m2.motorFailure.scale;
    assert(torque>=l&&torque<=u);
  }
  assert(d.has('D40','bat'));
  assert(d.hangar.powerOff);
});

test('hangar · deterministic age checks and input isolation, no extra failure on repeated updates',()=>{
  const b=craft('type-r',{age:5000,issues:[{id:'D35',k:'bat'},{id:'F29',k:'imu'}]});
  b.hangar.wear.wire.stress=2e8;
  const one=init(b),two=init(b);
  one.tick(sample(1.1));
  two.tick(sample(1.1));
  two.tick(sample(1.1));
  assert.deepEqual(one.hangar,two.hangar);
  assert(one.has('V01','wire'));
  assert(one.faults().radio.radioLinkLoss);
  assert(one.faults().pack.weakCell.rOffsetOhm>0);
  assert(one.faults().gyro.gyroFault.noiseScale>1);
  assert.equal(b.hangar.issues.length,2);
  assert.equal(b.hangar.wear.wire.secs,0);
});

test('hangar · mount protector reduces impact stress only for its own motor',()=>{
  const plain=init(),guarded=init(craft('type-r',{protection:[1,.8,1,1]}));
  impact(plain,.1,6.1);
  impact(guarded,.1,6.1);
  assert(plain.has('D02','motor2')&&!guarded.has('D02','motor2'));
  assert(plain.hangar.wear.motor2.stress>guarded.hangar.wear.motor2.stress);
  assert.deepEqual(plain.hangar.rotors[1].geometry,guarded.hangar.rotors[1].geometry);
});


// Explicit opt-in. The optional OFS runtime, gRPC and SITL binaries are
// installed by bf:setup. Test state never touches the pilot's EEPROM.
test('hangar · native OFS v18 · damage persists through link recovery and Betaflight owns failsafe',
  {skip: process.env.QUADRO_HANGAR_NATIVE !== '1', timeout:120000},async()=>{
    const {mkdtemp,rm}=await import('node:fs/promises');
    const {tmpdir}=await import('node:os');
    const {join}=await import('node:path');
    const {assertInstalled}=await import('../../tools/betaflight/paths.mjs');
    const {Engine}=await import('../../tools/betaflight/engine.mjs');
    const {controls,neutral}=await import('../../tools/betaflight/contract.mjs');
    const paths=assertInstalled();
    paths.data=await mkdtemp(join(tmpdir(),'quadro-damage-'));
    const engine=new Engine(paths);
    try {
      await engine.connect();
      const world={spawn:[0,0,0,0],groundOffset:0,grid:null,boxes:[[10,1,1,1,1,1,0]]};
      const {state}=await engine.loadWorkshop({id:'type-r',build:craft()},world,false);
      assert.equal(state.hangar.seconds,0);
      const step=async(seconds,throttle)=>{
        await engine.call('setSticks',controls({...neutral(),arm:true,angle:true,throttle}));
        const sample=await engine.call('run',{seconds});
        engine.sampleDamage(sample,()=>{});
        await engine.updating;
        return sample;
      };
      await step(.6,0);
      const airborne=await step(.4,.8);
      assert(airborne.motorCmd.every(m=>m>0));
      assert(state.positionNedM.z-airborne.positionNedM.z>.1);
      engine.damage.add('motor3','D08','fixture');
      engine.damage.add('wire','V28','fixture');
      engine.damage.blade(1,3);
      engine.damage.update();
      await engine.syncDamage();
      await engine.call('clearFaults');
      const failed=await step(.3,.8);
      assert.equal(failed.radio.linkUp,false);
      assert(failed.motorRpm[2]<airborne.motorRpm[2]);
      assert(failed.motorCmd[2]>failed.motorCmd[0]);
      const failsafe=await step(2,.8);
      assert(failsafe.motorCmd.every(m=>m<.001));
    } finally {
      await engine.close();
      await rm(paths.data,{recursive:true,force:true});
    }
  });

