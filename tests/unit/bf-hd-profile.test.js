import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { firmware, osdLayout } from '../../tools/betaflight/profiles.mjs';
import { firmwareKey, hdPositions, videoStorage } from '../../tools/betaflight/hd-profile.mjs';

async function temp(t) {
  const data = await realpath(await mkdtemp(join(tmpdir(), 'quadro HD ')));
  t.after(() => rm(data, { force:true, recursive:true }));
  return data;
}

test('PAL seed for old pilots, HD positions and high X bit for new models', () => {
  for (const id of ['void', 'pyro', 'moth26', 'vader', 'type-r', 'solovey']) {
    const hd = !['type-r', 'solovey'].includes(id);
    const diff = firmware(id);
    assert.ok(diff.includes('set vcd_video_system = ' + (hd ? 'HD' : 'PAL')));
    assert.ok(diff.includes('set osd_vtx_channel_pos = ' + (hd ? 3116 : 2102)));
    assert.ok(diff.includes('set osd_tim_1_pos = ' + (hd ? 2647 : 2529)));
    assert.ok(firmware(id, false).includes('set osd_craft_name_pos = 2060'));
    for (const item of osdLayout(id)) {
      const n = hd ? item.hd : item.pal;
      const x = (n & 31) + ((n & 1024) ? 32 : 0), y = (n >> 5) & 31;
      assert.equal(n >> 11, 1);
      assert.ok(x < (hd ? 53 : 30) && y < (hd ? 20 : 16));
    }
  }
});

test('MSP migration preserves hidden items, edited positions and profile masks', () => {
  const cfg = Buffer.alloc(259);
  cfg[0] = 0x61;
  cfg[1] = 1;
  cfg[7] = 98;
  for (const item of osdLayout('void')) cfg.writeUInt16LE(item.pal, 10 + item.index * 2);
  assert.equal(hdPositions('void', cfg).length, 11);
  cfg.writeUInt16LE(0, 10 + 2 * 1);
  cfg.writeUInt16LE(2062, 10 + 2 * 8);
  cfg.writeUInt16LE(4096 | 2529, 10 + 2 * 5);
  const items = hdPositions('void', cfg);
  assert.equal(items.length, 8);
  assert.ok(items.every(item => ![1, 8, 5].includes(item.index)));
  assert.throws(() => hdPositions('void', cfg.subarray(0, 40)), /MSP/);
  cfg[0] = 1;
  assert.throws(() => hdPositions('void', cfg), /MSP/);
});

test('Temporary PAL boot of a stock HD layout is distinct from one moved edge item', () => {
  const cfg = Buffer.alloc(259);
  cfg[0] = 0x61;
  cfg[1] = 1;
  cfg[7] = 98;
  const items = osdLayout('void');
  const vtx = items.find(item => item.name === 'vtx_channel');
  cfg.writeUInt16LE(vtx.clamped, 10 + 2 * vtx.index);
  assert.deepEqual(hdPositions('void', cfg), []);
  for (const item of items) cfg.writeUInt16LE(item.clamped, 10 + item.index * 2);
  assert.deepEqual(hdPositions('void', cfg), items.filter(item => item.clamped !== item.hd));
});

test('HD clones each PAL slot once and never aliases its EEPROM', async t => {
  const data = await temp(t);
  const base = join(data, 'models', 'void');
  assert.deepEqual(await videoStorage(data, 'void'), { dir:base + '-hd', palSeed:false });
  const from = join(data, firmwareKey(base, 'void'));
  const to = join(data, firmwareKey(base + '-hd', 'void'));
  for (const [slot, value] of [['', 1], ['-s2', 2]]) {
    await mkdir(from + slot);
    await writeFile(join(from + slot, 'eeprom.bin'), Buffer.alloc(32768, value));
    await writeFile(join(from + slot, 'betaflight.diff'), firmware('void', false));
  }
  assert.deepEqual(await videoStorage(data, 'void'), { dir:base + '-hd', palSeed:true });
  assert.equal((await readFile(join(to + '-s2', 'eeprom.bin')))[0], 2);
  await writeFile(join(to, 'eeprom.bin'), Buffer.alloc(32768, 3));
  await videoStorage(data, 'void');
  assert.equal((await readFile(join(to, 'eeprom.bin')))[0], 3);
  assert.equal((await readFile(join(from, 'eeprom.bin')))[0], 1);
  assert.equal((await videoStorage(data, 'type-r')).dir, join(data, 'models', 'type-r'));
  await assert.rejects(videoStorage(data, '../void'), /Unknown/);
});

test('Unexpected diff or truncated EEPROM leaves PAL untouched and never publishes an HD slot', async t => {
  const data = await temp(t);
  const name = firmwareKey(join(data, 'models', 'moth26'), 'moth26');
  const source = join(data, name);
  await mkdir(source);
  await writeFile(join(source, 'betaflight.diff'), 'unknown');
  await writeFile(join(source, 'eeprom.bin'), 'old');
  await assert.rejects(videoStorage(data, 'moth26'), /PAL/);
  await writeFile(join(source, 'betaflight.diff'), firmware('moth26', false));
  await assert.rejects(videoStorage(data, 'moth26'), /EEPROM/);
  assert.equal(await readFile(join(source, 'eeprom.bin'), 'utf8'), 'old');
  assert.deepEqual(await readdir(data), [name]);
});
