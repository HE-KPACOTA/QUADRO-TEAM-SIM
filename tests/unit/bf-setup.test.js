import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, existsSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { assertInstalled, BF_TAG, nativeEnv, nativePaths } from '../../tools/betaflight/paths.mjs';

const cli = fileURLToPath(new URL('../../tools/betaflight/setup.mjs', import.meta.url));

function privateTree(t) {
  const temp = mkdtempSync(join(tmpdir(), 'quadro setup-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  return nativePaths(join(temp, 'QUADRO SIM'));
}

function run(paths, args) {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    env: { ...process.env, PATH: '', QUADRO_BF_HOME: paths.root },
    timeout: 5000,
  });
}

test('SITL paths isolate build, firmware data and Vite assets', t => {
  const paths = privateTree(t);
  assert.equal(paths.data, join(paths.root, 'data', BF_TAG));
  assert.ok(!paths.data.startsWith(paths.runtime));
  assert.throws(() => nativePaths('relative/path'));
  assert.throws(() => nativePaths(fileURLToPath(new URL('../../tools', import.meta.url))));
  if (process.platform !== 'win32') {
    symlinkSync(fileURLToPath(new URL('../../tools', import.meta.url)), paths.root);
    assert.throws(() => nativePaths(join(paths.root, 'build')));
  }
  assert.throws(() => nativePaths(paths.root + '" --whatever'));
  assert.throws(() => nativeEnv({ sitl: 'runner --extra' }));
});

test('SITL launch is pinned, quotes spaces and uses only loopback', t => {
  const paths = privateTree(t);
  const env = nativeEnv(paths);
  assert.equal(env.OFS_SITL_LAUNCH, '"' + paths.sitl + '"');
  assert.equal(env.OFS_SITL_CLEANUP, '/usr/bin/true');
  assert.ok(!('OFS_LIBRARY' in env));
  assert.equal(env.OFS_SITL_HOST, '127.0.0.1');
  assert.equal(env.OFS_SITL_REPLY_IP, '127.0.0.1');
  assert.equal(env.QUADRO_CHILD_ONLY, '1');
});

test('Native diagnostics do not install anything or open a network session', t => {
  const paths = privateTree(t);
  const info = run(paths, ['--paths']);
  assert.equal(info.status, 0, info.stderr);
  assert.deepEqual(JSON.parse(info.stdout), paths);
  assert.equal(run(paths, ['--doctor']).status, 1);
  assert.equal(run(paths, ['--unknown']).status, 1);
  assert.throws(() => assertInstalled(paths), /Betaflight SITL/);
  assert.equal(existsSync(paths.root), false);
});

test('Setup never overwrites an unknown runtime or a saved EEPROM', t => {
  const paths = privateTree(t);
  mkdirSync(paths.data, { recursive: true });
  mkdirSync(paths.runtime);
  const eeprom = join(paths.data, 'eeprom.bin');
  writeFileSync(eeprom, 'existing');
  writeFileSync(paths.manifest, '{}');
  const result = run(paths, []);
  assert.equal(result.status, 1);
  assert.equal(readFileSync(paths.manifest, 'utf8'), '{}');
  assert.equal(readFileSync(eeprom, 'utf8'), 'existing');
  assert.doesNotMatch(result.stdout, /git version/);
});
