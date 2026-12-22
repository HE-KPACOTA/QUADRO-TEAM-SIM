import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dllDigests, executables, nativeEnv } from './paths.mjs';
import { prepareWindowsOfs, prepareWindowsUart } from './windows-build.mjs';

function temporary(t) {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'quadro desktop-')));
  t.after(() => rmSync(temp, { recursive:true, force:true }));
  return temp;
}

test('Windows uses the pinned local pair and preserves spaces in launcher paths', () => {
  const dir = 'C:\\Program Files\\Пилот';
  const paths = executables(dir, true);
  assert.equal(paths.sitl, dir + '\\bin\\betaflight_SITL.exe');
  assert.equal(paths.sim, dir + '\\bin\\ofs-sim.exe');
  const env = nativeEnv(paths, true);
  assert.equal(env.OFS_SITL_LAUNCH, '"' + paths.sitl + '"');
  assert.equal(env.QUADRO_CONTROLLER_PID, String(process.pid));
  assert.equal(env.QUADRO_CHILD_ONLY, '1');
  assert.equal(env.OFS_SITL_HOST, '127.0.0.1');
  assert.equal(env.OFS_SITL_REPLY_IP, '127.0.0.1');
  assert.deepEqual(Object.keys(env).sort(), [
    'PATH', 'SystemRoot', 'WINDIR', 'USERPROFILE', 'HOME', 'TEMP', 'TMP',
    'QUADRO_CONTROLLER_PID', 'QUADRO_CHILD_ONLY',
    'OFS_SITL_LAUNCH', 'OFS_SITL_CLEANUP', 'OFS_SITL_HOST', 'OFS_SITL_REPLY_IP',
  ].sort());
  for (const sitl of ['relative.exe', '\\\\host\\share\\bf.exe', 'C:\\bad" --extra']) {
    assert.throws(() => nativeEnv({sitl}, true));
  }
});

test('Windows DLL inventory fails closed for missing, foreign or modified files', t => {
  const dir = temporary(t);
  const a = join(dir, 'msys-2.0.dll');
  writeFileSync(a, 'A');
  assert.throws(() => dllDigests(dir), /msys-gcc/);
  writeFileSync(join(dir, 'msys-gcc_s-seh-1.dll'), 'B');
  const stored = dllDigests(dir);
  writeFileSync(a, 'different');
  assert.notDeepEqual(dllDigests(dir), stored);
  writeFileSync(join(dir, 'other.DLL'), 'other');
  assert.throws(() => dllDigests(dir), /DLL/);
});

test('Immutable app uses external pilot data and never triggers setup or resealing implicitly', t => {
  const tmp = temporary(t);
  const root = join(tmp, 'Home');
  const runtime = join(tmp, 'Private Resources');
  const cli = fileURLToPath(new URL('./setup.mjs', import.meta.url));
  function run(override, ...args) {
    const env = { ...process.env, QUADRO_BF_HOME:root };
    delete env.QUADRO_EXPORT_SOURCES;
    if (override === undefined) delete env.QUADRO_BF_RUNTIME;
    else env.QUADRO_BF_RUNTIME = override;
    const r = spawnSync(process.execPath, [cli, ...args], {env, timeout:10000, encoding:'utf8'});
    assert.ifError(r.error);
    return r;
  }
  const paths = JSON.parse(run(runtime, '--paths').stdout);
  assert.equal(paths.runtime, runtime);
  assert.equal(paths.root, root);
  for (const input of ['relative', join(root, 'data'), root]) {
    assert.equal(run(input, '--paths').status, 1);
  }
  assert.equal(run(undefined, '--seal').status, 1);
  assert.equal(run(runtime).status, 1);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(runtime), false);
  mkdirSync(runtime);
  writeFileSync(paths.manifest, '{}');
  assert.equal(run(runtime, '--seal').status, 1);
  assert.equal(readFileSync(paths.manifest, 'utf8'), '{}');
});

test('Windows OFS starts a job scoped to the owner, skips global cleanup and hides SITL', t => {
  const root = temporary(t);
  const src = join(root, 'crates/ofs-sim/src');
  const fc = join(root, 'crates/ofs-fc/src/sitl');
  for (const dir of [src, fc]) mkdirSync(dir, {recursive:true});
  const main = join(src, 'main.rs');
  const proc = join(fc, 'process.rs');
  writeFileSync(main, '#[tokio::main]\nasync fn main() { let args = Args::parse(); }');
  writeFileSync(proc, 'pub fn run_cleanup(argv: &[String]) {}\nlet mut cmd = Command::new(program);');
  prepareWindowsOfs(root, (file, before, after) => {
    const source = readFileSync(file, 'utf8');
    assert.equal(source.split(before).length, 2);
    writeFileSync(file, source.replace(before, after));
  });
  assert.match(readFileSync(main, 'utf8'), /quadro_job::attach\(\)\?/);
  assert.match(readFileSync(proc, 'utf8'), /QUADRO_CHILD_ONLY/);
  assert.match(readFileSync(proc, 'utf8'), /creation_flags/);
  const job = readFileSync(join(src, 'quadro_job.rs'), 'utf8');
  assert.match(job, /JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE/);
  assert.match(job, /WaitForSingleObject\(parent/);
});

test('Windows UART resets only accepted sockets on reboot and keeps the listener exclusive', () => {
  let patched = false;
  prepareWindowsUart('bf', (file, before, replacement) => {
    assert.equal(file, join('bf', 'lib', 'main', 'dyad', 'dyad.c'));
    assert.ok(replacement.endsWith(before));
    assert.match(replacement, /setsockopt\(sockfd, SOL_SOCKET, SO_LINGER/);
    assert.doesNotMatch(replacement, /SO_REUSEADDR|INADDR_ANY/);
    patched = true;
  });
  assert.ok(patched);
});
