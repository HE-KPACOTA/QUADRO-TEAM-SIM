import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { FlightLink } from '../../src/betaflight/flight.js';
import { videoProfile } from '../../src/betaflight/videoProfile.js';
import { init } from '../../src/workshop/data.js';
import { sync } from '../../src/workshop/net.js';
import { packFlightBuild } from '../../src/workshop/contract.js';
import { workshopLoad } from '../../tools/betaflight/workshop-load.mjs';
import { prepareQuad, profileInfo, workshopStem } from '../../tools/betaflight/profiles.mjs';

function packet(drone = 'type-r', override = true) {
  const b = { ...init(drone), layout:{fcYaw:0} };
  if (override) b.p[5] = b.p[6] = 1;
  b.p[1] = b.p[4] = 1;
  b.custom = { cap:1550, d:6, label:'Test' };
  b.p[8] = 3;
  sync(b);
  return { drone, workshop:packFlightBuild(b, 'probe') };
}

test('SITL bridge checks every load and rejects a bad joint or a changed assembly before boot', () => {
  const p = packet();
  const first = workshopLoad(p);
  assert.deepEqual(workshopLoad(structuredClone(p), first), first);
  assert.equal(first.build.hd, true);
  assert.throws(() => workshopLoad({drone:p.drone}, first));
  assert.throws(() => workshopLoad({drone:'void', workshop:p.workshop}));
  assert.throws(() => workshopLoad({drone:p.drone, workshop:null}));
  assert.throws(() => workshopLoad({drone:'../void'}));
  p.workshop.harness.lines['rx.tx'].quality = 'cold';
  assert.throws(() => workshopLoad(p), /Непропай/);
  assert.throws(() => workshopLoad(p, first), /Непропай/);
  p.workshop.harness.lines['rx.tx'].quality = 'good';
  p.workshop.harness.lines['rx.tx'].target = 'RX1';
  assert.throws(() => workshopLoad(p), /UART/);
  const preset = workshopLoad({drone:'void'});
  assert.equal(preset.build, undefined);
  assert.deepEqual(workshopLoad({drone:'void'}, preset), preset);
});

test('FlightLink resends the loom on map reuse and declines an unconfirmed factory boot', t => {
  const prior = globalThis.document;
  globalThis.document = {documentElement:{lang:'ru'}};
  t.after(() => { if (prior === undefined) delete globalThis.document; else globalThis.document = prior; });
  const p = packet(), { build } = workshopLoad(p);
  const sent = [];
  const ctx = {
    gen:0, drone:p.drone, quad:{spec:{...build,workshop:p.workshop}},
    world:{colliders:[]}, banner:{}, radio:{reset(){}}, osd:{reset(){}},
    send:v=>sent.push(v), fail:msg=>{ctx.failure = msg;},
  };
  for (const x of [1,2]) {
    FlightLink.prototype.reset.call(ctx, {x,z:0}, {keyboard:{keys:new Set()}});
    clearTimeout(ctx.bootTimer);
  }
  assert.equal(sent.length, 2);
  assert.equal(sent[1].world.boxes, undefined);
  assert.deepEqual(sent[0].workshop, p.workshop);
  assert.deepEqual(sent[1].workshop, p.workshop);
  FlightLink.prototype.receive.call(ctx, 'ready', {profile:profileInfo(p.drone)});
  assert.match(ctx.failure, /SITL/);
  assert.equal(ctx.ready, false);
});

test('Custom EEPROM follows the saved build and firmware seed, never a wire colour or untrusted path', () => {
  const p = packet();
  const stem = p => workshopStem(p.drone, workshopLoad(p).build);
  const baseline = stem(p);
  assert.match(baseline, /^quadro-type-r-ws-[0-9a-f]{24}$/);
  p.workshop.harness.lines['rx.tx'].color = '#000000';
  assert.equal(stem(p), baseline);
  assert.notEqual(stem(packet('type-r', false)), baseline);
  p.workshop.custom.cap = 1600;
  assert.notEqual(stem(p), baseline);
  p.workshop.custom.cap = 1550;
  p.workshop.buildKey = 'another';
  assert.notEqual(stem(p), baseline);
  p.workshop.buildKey = '../outside';
  assert.throws(() => stem(p));
});

test('OFS accepts workshop mass, frame, KV, ESC, pack and the installed video pair', async t => {
  const root = await mkdtemp(join(tmpdir(), 'quadro-ws-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  const ofs = join(root, 'ofs');
  for (const part of ['README.md','imus/tdk-icm-42688p.toml','barometers/opendrone-baro.toml','vtx/opendrone-smartaudio-1w.toml']) {
    const file = join(ofs,'library',part);
    await mkdir(dirname(file),{recursive:true});
    await writeFile(file,part);
  }
  const value = (text,key) => JSON.parse(text.split('\n').find(row=>row.startsWith(key+' = ')).slice(key.length+3));
  for (const droneId of ['type-r','void']) {
    const { build } = workshopLoad(packet(droneId));
    const hd = droneId === 'type-r';
    assert.equal(build.hd, hd);
    const video = videoProfile(droneId, build.hd);
    assert.equal(video.hd, hd);
    const stem = workshopStem(droneId, build), dir = join(root,stem);
    const quad = await readFile(await prepareQuad({dir,ofs,droneId,build}), 'utf8');
    assert.match(quad, /\[fc\]\nkind = "sitl"/);
    assert.equal(value(quad,'cols'), hd ? 53 : 30);
    assert.equal(value(quad,'rows'), hd ? 20 : 16);
    const diff = await readFile(join(dir,'quads',value(quad,'betaflight_diff')), 'utf8');
    assert.equal(value(diff,'set bat_capacity'), 1550);
    assert.ok(diff.includes('set vcd_video_system = '+(hd?'HD':'PAL')));
    const read = kind => readFile(join(dir,'library',kind,stem+'.toml'), 'utf8');
    assert.equal(value(await read('frames'),'mass_kg'),build.massG/1000);
    assert.equal(value(await read('motors'),'kv_rpm_per_v'),build.kv);
    assert.equal(value(await read('escs'),'current_limit_a'),build.esc);
    assert.equal(value(await read('batteries'),'capacity_mah'),1550);
    assert.equal(value(await read('props'),'diameter_m'),build.propIn*.0254);
    for (const capacityMah of ['123\nset fake = 1',20001,3.2,0]) {
      assert.throws(() => profileInfo(droneId,{...build,capacityMah}));
    }
  }
});

test('Saved VADER PAL, preset HD and mismatched protocol remain distinct', async () => {
  const { profileIssues, workshopProtocol } = await import('../../src/betaflight/workshopProfile.js');
  const p = packet('vader');
  const { build } = workshopLoad({...p, workshopProtocol});
  const profile = profileInfo('vader',build);
  assert.deepEqual([profile.hd, profile.cols, profile.rows],[false,30,16]);
  assert.deepEqual(profileIssues(build,JSON.parse(JSON.stringify(profile))),[]);
  for (const field of ['hd','buildKey','cells','capacityMah','massG','cols','rows']) {
    const bad = {...profile};
    delete bad[field];
    assert.ok(profileIssues(build,bad).length>0,field);
  }
  assert.deepEqual(profileIssues(build,{...profile,hd:true,cols:53,rows:20}),['hd','OSD']);
  assert.throws(() => workshopLoad({...p,workshopProtocol:'old'}),/incompatible/);
  assert.equal(videoProfile('vader').hd,true);
  const preset = profileInfo('vader');
  assert.ok(profileIssues(build,preset).includes('buildKey'));
});
