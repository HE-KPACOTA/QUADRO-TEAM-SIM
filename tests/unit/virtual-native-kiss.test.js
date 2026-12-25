import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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
