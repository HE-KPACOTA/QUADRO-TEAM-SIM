import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkMatrix, decodeKiss } from '../../tools/betaflight/drive-kiss-check.mjs';
import { BF_TAG, BF_SHA, OFS_SHA } from '../../tools/betaflight/paths.mjs';

const cli = fileURLToPath(new URL('../../tools/betaflight/setup.mjs', import.meta.url));

test('Virtual Board · new binary cache, preserved EEPROM, no reseal of a previous Drive installation', t => {
  const root = mkdtempSync(join(tmpdir(), 'quadro-board-'));
  t.after(() => rmSync(root, {recursive:true, force:true, maxRetries:3}));
  const env = {...process.env, QUADRO_BF_HOME:root};
  delete env.QUADRO_BF_RUNTIME;
  const setup = option => spawnSync(process.execPath, [cli, option], {encoding:'utf8', env, timeout:10000});
  const result = setup('--paths');
  assert.equal(result.status, 0, result.stderr);
  const paths = JSON.parse(result.stdout);
  assert.match(paths.runtime, /-drive4-vb1-/);
  assert.equal(paths.data, join(paths.root, 'data', BF_TAG));
  const runtime = join(root, 'stale');
  mkdirSync(runtime);
  const manifest = join(runtime, 'installed.json');
  const prior = JSON.stringify({drive:4, ofs:OFS_SHA, bf:BF_SHA});
  writeFileSync(manifest, prior);
  env.QUADRO_BF_RUNTIME = runtime;
  const seal = setup('--seal');
  assert.equal(seal.status, 1);
  assert.match(seal.stderr, /Не та версия сборки/);
  assert.equal(readFileSync(manifest, 'utf8'), prior);
});

test('KISS · MSP 139 reads each 13-byte row separately and rejects broken frames', () => {
  const b = Buffer.alloc(53);
  b[0] = 4;
  for (let i=0; i<4; i++) {
    b.writeUInt16LE(2500+i, 8+13*i);
    b.writeUInt16LE(200*(i+1), 10+13*i);
  }
  assert.deepEqual(decodeKiss(b), [
    {volts:25, amps:2}, {volts:25.01, amps:4},
    {volts:25.02, amps:6}, {volts:25.03, amps:8},
  ]);
  assert.throws(() => decodeKiss(b.subarray(0,52)), /length/);
  b[0] = 3;
  assert.throws(() => decodeKiss(b), /motor count/);
});

const fixture = off => ({
  cmd:Array(4).fill(.25), rpm:Array(4).fill(10600),
  batteryA:.84 * (4-off.length),
  channels:Array.from({length:4}, (_,i)=>({volts:25, amps:off.includes(i+1)?0:.84})),
});

test('KISS · identities are the only permutation that passes all five cuts', () => {
  const masks = [[2,3],[1],[2],[3],[4]];
  let accepted = 0, permutations = 0;
  function walk(order, remaining) {
    if (remaining.length) {
      for (const n of remaining) walk([...order,n], remaining.filter(x=>x!==n));
      return;
    }
    permutations++;
    let valid = true;
    for (const off of masks) {
      const row = fixture(off);
      row.channels = order.map(i=>row.channels[i]);
      const check = () => checkMatrix(row,off);
      if (order.every((n,i)=>off.includes(n+1)===off.includes(i+1))) check();
      else {
        valid = false;
        assert.throws(check, /канал M/);
      }
    }
    if (valid) accepted++;
  }
  walk([], [0,1,2,3]);
  assert.equal(permutations,24);
  assert.equal(accepted,1);
});

test('KISS · stale, silent, duplicated and zero readings cannot mask an error on the stand', () => {
  const off = [2,3];
  checkMatrix(fixture(off),off);
  for (const corrupt of [
    r=>{r.channels.fill(r.channels[0]);},
    r=>{r.channels.forEach(c=>{c.amps=0;});},
    r=>{r.channels[1].volts=0;},
    r=>{r.cmd[3]=0;},
    r=>{r.rpm[0]=0;},
    r=>{r.batteryA=3.36;},
  ]) {
    const r=fixture(off);
    corrupt(r);
    assert.throws(() => checkMatrix(r,off), /Virtual Board/);
  }
  assert.throws(() => checkMatrix(fixture(off),[]), /канал M/);
  assert.throws(() => checkMatrix(fixture([]),off), /канал M/);
});
