import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fleet } from '../../src/fleet/catalog.js';
import { videoProfile } from '../../src/betaflight/videoProfile.js';
import { DigitalReceiver, drawDigital } from '../../src/betaflight/videoReceiver.js';
import { FirmwareOsd, paintGrid } from '../../src/betaflight/osd.js';

test('same class, different hardware and matching Betaflight grids for all six aircraft', () => {
  for (const { id } of fleet) {
    const p = videoProfile(id);
    assert.ok(Object.isFrozen(p));
    if (['type-r','solovey'].includes(id)) {
      assert.deepEqual(p, {id:'analog', hd:false, cols:30, rows:16, hz:50});
    } else {
      assert.deepEqual(p, {id:'hdzero', hd:true, cols:53, rows:20, hz:60});
    }
  }
});

test('digital loss and recovery depend on video SNR and elapsed simulation time', () => {
  const d = new DigitalReceiver();
  const sample = (t,snrDb) => d.sample({present:true, snrDb, fieldValid:false, sync:3, noise:1, chroma:0}, t);
  assert.deepEqual(sample(0, 25), { lost:false, damage:0 });
  assert.ok(sample(.1, 16).damage < sample(.2, 9).damage);
  for (let i=0; i<30; i++) assert.equal(sample(.3, 0).lost, false);
  assert.equal(sample(.32, -5).lost, false);
  assert.equal(sample(.34, -5).lost, false); // 40 ms is a fade, not a blackout
  for (let i=18; i<=68; i++) sample(i/50,-5);
  assert.equal(sample(1.38, -5).lost, true);
  assert.equal(sample(1.4, 4).lost, true);
  assert.equal(sample(1.6, 12).lost, true);
  assert.equal(sample(1.64, 15).lost, true);
  assert.equal(sample(1.65, 15).lost, false);
  assert.equal(d.sample({present:false},1.66).lost, true);
  assert.equal(sample(0, 30).lost, false);
  assert.equal(sample(.1, NaN).lost, true);
  d.reset();
  assert.equal(d.sample({present:true, snrDb:7},0,2).lost,true);
});

test('HD glyph 255 and its alert page can be drawn in the last column and row', () => {
  const result = [];
  const ctx = {canvas:{width:1280,height:720},save(){},restore(){},drawImage(...p){ result.push(p); }};
  const cells = Array(1060).fill(32);
  cells[1059] = 0x3ff;
  paintGrid(ctx, {cols:53,rows:20,present:true,cells}, {timeS:1}, [0,1,2,'alarm'], true);
  assert.deepEqual(result, [['alarm',360,1116,24,36,1256,684,24,36]]);
});

test('HD noise is repeatable and signal loss hides both video and OSD', () => {
  function output(reception, tick) {
    const trace = [], pixels = new Uint32Array(640*360);
    const patterns = {tile:'noise',pixels,map:{},pen:{
      putImageData(){ trace.push(pixels); }
    }};
    const ctx = {drawImage(source){ trace.push(source==='noise' ? 'noise' : 'frame'); },
      save(){}, restore(){}, fillRect(){ trace.push(this.fillStyle); }};
    drawDigital(ctx, {width:1280,height:720}, reception, tick, patterns);
    return trace;
  }
  assert.deepEqual(output({lost:false, damage:0}, 6), ['frame']);
  const weak = {lost:false, damage:.7};
  assert.deepEqual(output(weak, 6), output(weak, 6));
  assert.notDeepEqual(output(weak, 6), output(weak, 7));
  assert.deepEqual(output({lost:true, damage:1}, 6), ['#090b10']);
});

test('HD playout advances once per 60 Hz tick, ignores PAL holds and releases stale OSD', () => {
  const osd = Object.create(FirmwareOsd.prototype);
  const pictures = [];
  osd.profile = videoProfile('void');
  osd.digital = new DigitalReceiver();
  osd.facades = {sample(){ return {fadeDb:0}; }};
  osd.screen = {height:720,width:1280,style:{},dataset:{}};
  osd.ctx = {canvas:osd.screen, drawImage(s){pictures.push(s.picture);}, save(){},restore(){},
    fillRect(){pictures.push('lost');},strokeText(){},fillText(ch){pictures.push(ch);} };
  osd.atlas = [];
  osd.free = Array.from({length:2}, () => {
    const obj = {width:1280,height:720};
    obj.getContext = () => ({drawImage(canvas){ obj.picture = canvas.picture; }});
    return obj;
  });
  osd.last = -1;
  osd.delay = 1;
  osd.pending = [];
  osd.frames = [];
  const draw = (k, present = true, paused = false) => {
    const state = {timeS:k/60, video:{present, snrDb:30, fieldValid:false, latencyMs:560}};
    osd.sample(state);
    osd.update({state, fpv:true, paused, canvas:{width:1920,height:1080,picture:k}});
  };
  osd.receive({present:true, cols:30,rows:16,cells:Array(480).fill(65),timeS:0});
  assert.equal(osd.screen.dataset.grid, 'mismatch');
  const cells = Array(1060).fill(32);
  cells[3] = 65;
  osd.receive({present:true,cols:53,rows:20,cells,timeS:0});
  draw(0); draw(0); draw(1); draw(2,true,true);
  assert.deepEqual(pictures,[0,'A']);
  draw(2,false); draw(3);
  assert.deepEqual(pictures,[0,'A',1,'A','lost']);
  osd.receive({present:false,timeS:3/60});
  draw(6); draw(7);
  assert.deepEqual(pictures,[0,'A',1,'A','lost','lost',6]);
  assert.equal(osd.pending.length, 1);
  osd.update({fpv:false});
  assert.equal(osd.pending.length, 0);
  assert.equal(osd.screen.hidden, true);
});

test('PAL shows snow on sync loss even with no valid field, then reacquires live video', () => {
  const osd = Object.create(FirmwareOsd.prototype);
  const fills = [];
  osd.profile = videoProfile('type-r');
  osd.screen = {height:576,width:720,style:{},dataset:{}};
  osd.ctx = {canvas:osd.screen, drawImage(){}, save(){}, restore(){}, translate(){},
    fillRect(){fills.push([this.fillStyle,this.globalAlpha]);} };
  osd.grain = 'snow';
  osd.free = [{width:720,height:576,getContext:() => ({drawImage(){}})}];
  osd.last = -1;
  osd.delay = 0;
  osd.pending = [];
  osd.frames = [];
  function draw(k,video) {
    osd.update({state:{timeS:k/50,video},fpv:true,canvas:osd.screen});
    return osd.screen.dataset.signal;
  }
  assert.equal(draw(0,{present:false}),'lost');
  assert.equal(draw(1,{present:true,sync:3,fieldValid:false}),'lost');
  assert.equal(draw(2,{present:true,sync:1,fieldValid:true}),'clear');
  assert.equal(fills.length,2);
  assert.ok(fills.every(([style,a]) => style === 'snow' && a >= .84));
});
