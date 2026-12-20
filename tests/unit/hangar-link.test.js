import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { FlightLink } from '../../src/betaflight/flight.js';
import { Radio } from '../../src/betaflight/pilot.js';
import { FirmwareOsd } from '../../src/betaflight/osd.js';
import { DigitalReceiver } from '../../src/betaflight/videoReceiver.js';
import { hangarVideo, hangarBootMatches, lensRect } from '../../src/betaflight/hangarLink.js';
import { profileIssues, workshopProtocol } from '../../src/betaflight/workshopProfile.js';
import { droneSpec } from '../../src/fleet/specs.js';
import { prepareQuad, profileInfo, workshopStem } from '../../tools/betaflight/profiles.mjs';

const cfg = {enabled:true, hd:false, seed:45, lossV:true, lossR:false, rc:500, vtx:600, issues:[]};
const build = {...droneSpec('vader'), id:'vader', buildKey:'custom-vader', hd:false, hangar:cfg};
const picture = {timeS:10, vtx:{powerMw:600}, video:{present:true, snrDb:20, sync:1, fieldValid:true}};
const issues = id => ({issues:[{id,k:'test'}]});

test('VADER switched to PAL keeps v4 workshop identity, requires a hangar-aware bridge', () => {
  const profile = profileInfo(build.id,build);
  const state = {hangar:{rotors:[{},{},{},{}], issues:[]}};
  assert.deepEqual(profileIssues(build,profile),[]);
  assert.equal(profile.cols,30);
  assert.equal(profile.rows,16);
  assert.equal(hangarBootMatches(cfg,{profile,state}),true);
  assert.equal(hangarBootMatches(cfg,{profile:{...profile,hangarSeed:0},state}),false);
  assert.equal(hangarBootMatches(cfg,{profile,state:{}}),false);
  assert.equal(hangarBootMatches(undefined,{}),true);
  const ctx = {quad:{spec:{...build,workshop:{}}},fail:m=>{ctx.rejected=m;}};
  FlightLink.prototype.receive.call(ctx,'ready',{profile,workshopProtocol,state:{}});
  assert.match(ctx.rejected,/SITL/);
});

test('Sparse cumulative damage stays visible during pause and after crash, reset stays locked', () => {
  const ctx = {ready:true,quad:{crashed:true},state:{timeS:9}};
  for (const fire of ['smoke','fire','spent']) {
    FlightLink.prototype.receive.call(ctx,'state',{timeS:9, running:false, hangar:{grounded:true,fire}});
    FlightLink.prototype.receive.call(ctx,'state',{timeS:10, running:true});
    assert.equal(ctx.quad.hangar.fire,fire);
  }
  FlightLink.prototype.reset.call(ctx);
  assert.equal(ctx.ready,true);
  const quad = {battery:{empty:false},armed:true,time:9};
  const radio = new Radio(quad);
  radio.ready = true;
  assert.equal(radio.arm(), true);
  quad.hangar = {grounded:true};
  const input = {gamepad:{connected:false}};
  assert.equal(radio.sample(input,false).arm,true);
  quad.armed = false;
  assert.equal(radio.sample(input,false).arm,false);
  assert.equal(radio.arm(),false);
});

test('Virtual camera, OSD and transmitter failures affect different stages, even in clean mode', () => {
  const raw = structuredClone(picture);
  assert.equal(hangarVideo(raw).video,raw.video);
  const clean = {...cfg,lossV:false};
  const weak = {...raw, video:{...raw.video,snrDb:-15,sync:3,fieldValid:false}};
  const disconnected = hangarVideo(weak, clean, issues('V01'));
  assert.equal(disconnected.video.snrDb,32);
  assert.equal(disconnected.video.fieldValid,true);
  assert.equal(disconnected.cameraOff,true);
  assert.equal(disconnected.osdOff,false);
  const serial = hangarVideo(raw, cfg, issues('V15'));
  assert.equal(serial.cameraOff,false);
  assert.equal(serial.osdOff,true);
  for (const status of [issues('V18'),{powerOff:true},issues('D40')]) {
    const off = hangarVideo(weak,clean,status);
    assert.equal(off.cameraOff,true);
    assert.equal(off.osdOff,true);
    assert.equal(off.video.present,false);
  }
  assert.equal(hangarVideo(raw,{...clean,vtx:0}).video.present,false);
  assert(hangarVideo(raw,{...cfg,vtx:.1}).video.snrDb < 0);
  assert(hangarVideo(raw,cfg,issues('V17')).video.snrDb < raw.video.snrDb);
  assert.deepEqual(raw,picture);
  const ctx = {hangar:clean,digital:new DigitalReceiver(),facades:{},shadow:{}};
  FirmwareOsd.prototype.sample.call(ctx,weak,{},null);
  assert.deepEqual(ctx.link,{lost:false,damage:0});
});

test('OSD follows the physical camera rectangle in pillarbox and letterbox views', () => {
  assert.deepEqual(lensRect(1920,1080,0),{x:240,y:0,w:1440,h:1080});
  assert.deepEqual(lensRect(1280,960,1),{x:0,y:120,w:1280,h:720});
  assert.deepEqual(lensRect(1280,720,2),{x:0,y:0,w:1280,h:720});
});

test('Independent VTX and RC settings produce native OFS files and preserve the original library', async t => {
  const root = await mkdtemp(join(tmpdir(),'quadro-hangar-link-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  const ofs = join(root,'ofs'), dir = join(root,'model');
  const vtx = 'vtx/opendrone-smartaudio-1w.toml';
  const base = '[vtx]\npower_levels_mw = [25, 100]\npower_levels_dbm = [14, 20]';
  for (const rel of ['README.md','imus/opendrone-imu.toml','barometers/opendrone-baro.toml',vtx]) {
    const file = join(ofs,'library',rel);
    await mkdir(dirname(file),{recursive:true});
    await writeFile(file,rel === vtx ? base : rel);
  }
  const compile = async h => readFile(await prepareQuad({dir,ofs,droneId:build.id,build:{...build,hangar:h}}),'utf8');
  const a = await compile(cfg);
  assert.match(a,/kind = "sitl"/);
  assert.match(a,/kind = "fixed"/);
  assert.match(a,/tx_power_mw = 500/);
  const copy = () => readFile(join(dir,'library',vtx),'utf8');
  assert.match(await copy(),/power_levels_mw = \[600\]/);
  assert.match(await copy(),/power_levels_dbm = \[28\]/);
  const updated = {...cfg,lossR:true,rc:10,vtx:100};
  assert.equal(workshopStem(build.id,build), workshopStem(build.id,{...build,hangar:updated}));
  const b = await compile(updated);
  assert.match(b,/kind = "elrs"/);
  assert.match(b,/tx_power_mw = 10/);
  assert.match(await copy(),/power_levels_mw = \[100\]/);
  assert.equal(await readFile(join(ofs,'library',vtx),'utf8'),base);
  await assert.rejects(compile({...cfg,rc:43}));
  await assert.rejects(compile({...cfg,vtx:'5'}));
});

