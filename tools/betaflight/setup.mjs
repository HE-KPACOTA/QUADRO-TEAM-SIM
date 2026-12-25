import { prepareWire } from './drive-wire.mjs';
import { prepareKiss } from './drive-kiss.mjs';
import { buildAM32 } from './drive-am32-build.mjs';
import { spawnSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertInstalled, BF_SHA, BF_TAG, digest, executables, nativeEnv, nativePaths, OFS_SHA, PROTO_SHA256, runtimeInfo, sourceGitArgs,
} from './paths.mjs';

import { prepareDriveOfs } from './drive-ofs.mjs';
const win = process.platform === 'win32' ? await import('./windows-build.mjs') : null;

// Never use an existing checkout or the upstream script's default ~/ofs tree.
// Build in fresh directories. User overrides cannot replace the pinned patches.
function buildEnv() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(OFS_|BF_|GIT_(DIR|CONFIG|INDEX|OBJECT|WORK_TREE|COMMON_DIR|ALTERNATE)|CARGO_(TARGET_DIR|BUILD_TARGET)|MAKEFLAGS|MFLAGS|EXTRA_FLAGS|TARGET$|RUSTC_WRAPPER)/.test(key)) delete env[key];
  }
  env.CARGO_NET_GIT_FETCH_WITH_CLI = 'true';
  env.GIT_TERMINAL_PROMPT = '0';
  return env;
}

function run(cmd, args, cwd, quiet = false, env = buildEnv()) {
  const result = spawnSync(cmd, args, {
    cwd, env, windowsHide:true, encoding: 'utf8', stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    timeout: quiet ? 30000 : undefined,
  });
  if (result.error || result.status !== 0) {
    throw new Error([cmd, ...args, result.error?.message || result.stderr || result.signal || result.status].join(' '));
  }
  return result.stdout?.trim();
}

function preflight(cwd) {
  console.log('Проверка инструментов', process.platform, process.arch);
  const versions = {};
  if (win) win.msys(run, buildEnv(), cwd);
  for (const cmd of (win ? ['git', 'cargo', 'rustc'] : ['git', 'make', 'cc', 'cargo', 'rustc'])) {
    try {
      versions[cmd] = run(cmd, ['--version'], cwd, true).split('\n')[0];
      console.log(versions[cmd]);
    } catch (error) {
      const hint = ['cargo', 'rustc'].includes(cmd)
        ? 'Нужен актуальный Rust stable с cargo, https://rustup.rs/'
        : 'Нужны Git, make и C-компилятор. На macOS установите Xcode Command Line Tools.';
      throw new Error(error.message + '\n' + hint);
    }
  }
  const rust = versions.rustc.match(/rustc (\d+)\.(\d+)/);
  if (!rust || (+rust[1] === 1 && +rust[2] < 85)) throw new Error('Для ofs-sim нужен Rust stable 1.85 или новее.');
}

function checkout(dir, url, sha, ref = sha) {
  mkdirSync(dir);
  const git = (...args) => run('git', sourceGitArgs(...args), dir);
  git('init', '--quiet');
  git('remote', 'add', 'origin', url);
  git('fetch', '--depth=1', '--no-tags', 'origin', ref);
  const head = run('git', ['rev-parse', 'FETCH_HEAD^{commit}'], dir, true);
  if (head !== sha) throw new Error('Git SHA не совпадает для ' + url + ' (' + head + ')');
  git('checkout', '--quiet', '--detach', sha);
}

function changeOnce(path, before, after) {
  const text = readFileSync(path, 'utf8');
  if (text.split(before).length !== 2) throw new Error('Непредвиденная версия исходника ' + path);
  writeFileSync(path, text.replace(before, after));
}

function restrictFirmware(bf) {
  // The upstream simulator listens on wildcard interfaces. The local client
  // only needs the UARTs, port probe and two UDP listeners on loopback.
  const tcp = join(bf, 'src/main/drivers/serial_tcp.c');
  changeOnce(tcp, 'getaddrinfo(NULL, service,', 'getaddrinfo("127.0.0.1", service,');
  changeOnce(tcp, 'dyad_listenEx(s->serv, NULL,', 'dyad_listenEx(s->serv, "127.0.0.1",');
  changeOnce(join(bf, 'src/platform/SIMULATOR/udplink.c'), 'htonl(INADDR_ANY)', 'htonl(INADDR_LOOPBACK)');
}

function checkBinaries(paths) {
  const env = nativeEnv(paths);
  for (const [file, flag] of [[paths.sim, '--port-file'], [paths.sitl, '--port-offset']]) {
    const help = run(file, ['--help'], paths.runtime, true, env);
    if (!help.includes(flag)) throw new Error('Нет параметра ' + flag + ' в ' + file);
  }
}


// Release CI asks explicitly for the source trees used in this build. Never
// export the user's checkout, git metadata, local caches or EEPROMs.
function exportRoot(value) {
  const name = 'QUADRO_EXPORT_SOURCES';
  if (!value || !isAbsolute(value) || existsSync(value)) {
    throw Error(name + ' должен указывать новый абсолютный путь.');
  }
  const project = realpathSync(fileURLToPath(new URL('../..', import.meta.url)));
  const dest = resolve(value);
  let ancestor = dest;
  while (!existsSync(ancestor)) {
    const next = resolve(ancestor, '..');
    if (next === ancestor) throw Error('Нет каталога для ' + name);
    ancestor = next;
  }
  const location = relative(project, join(realpathSync(ancestor), relative(ancestor, dest)));
  if (!isAbsolute(location) && location !== '..' && !location.startsWith('..' + sep)) {
    throw Error('Путь ' + name + ' должен быть вне проекта.');
  }
  mkdirSync(resolve(dest, '..'), {recursive:true});
  mkdirSync(dest, {mode:0o700});
  return dest;
}

function sourceCopy(root, destination) {
  cpSync(root, destination, {
    recursive:true, verbatimSymlinks:true, errorOnExist:true, force:false,
    filter:file => basename(file) !== '.git',
  });
}

function seal(paths) {
  if (!process.env.QUADRO_BF_RUNTIME || !lstatSync(paths.manifest).isFile()) {
    throw Error('Укажите копию сборки в QUADRO_BF_RUNTIME.');
  }
  // This operation belongs to the release builder, after platform code
  // signing and before the enclosing package is signed. It never runs in game.
  const prior = JSON.parse(readFileSync(paths.manifest, 'utf8'));
  if (prior.drive !== 4 || prior.board !== 1 || prior.ofs !== OFS_SHA || prior.bf !== BF_SHA) throw Error('Не та версия сборки.');
  const info = runtimeInfo(paths);
  const draft = paths.manifest + '.new';
  writeFileSync(draft, JSON.stringify(info, null, 2) + '\n', {flag:'wx'});
  try { renameSync(draft, paths.manifest); }
  finally { rmSync(draft, {force:true}); }
  assertInstalled(paths);
}

function build(tmp, stage, sources) {
  const ofs = join(tmp, 'ofs');
  const bf = join(tmp, 'bf');
  const jobs = String(Math.min(availableParallelism(), 6));
  console.log('Open FPV Sim', OFS_SHA);
  checkout(ofs, 'https://github.com/hugowis/open-fpv-sim.git', OFS_SHA);
  if (digest(join(ofs, 'proto/ofs/v1/sim.proto')) !== PROTO_SHA256) throw new Error('Изменился sim.proto');
  // Upstream also escalates to killing arbitrary processes with matching
  // names and slot numbers. Here only the spawned Child handle is owned.
  const signature = 'pub fn await_cleanup(launch: &[String]) -> AwaitCleanup {';
  changeOnce(join(ofs, 'crates/ofs-fc/src/sitl/process.rs'), signature,
    signature + '\n    if std::env::var_os("QUADRO_CHILD_ONLY").is_some() { return AwaitCleanup::NONE; }');
  if (win) win.prepareWindowsOfs(ofs, changeOnce);
  prepareDriveOfs(ofs, changeOnce);
  console.log('Betaflight SITL', BF_TAG, BF_SHA);
  checkout(bf, 'https://github.com/betaflight/betaflight.git', BF_SHA, 'refs/tags/' + BF_TAG);
  const apply = name => run('git', ['apply', join(ofs, 'third_party/betaflight', name)], bf);
  apply('ofs-sitl.patch');
  if (process.platform === 'darwin') apply('ofs-sitl-macos.patch');
  if (win) apply('ofs-sitl-windows.patch');
  restrictFirmware(bf);
  if (win) win.prepareWindowsUart(bf, changeOnce);
  prepareKiss(ofs, bf, changeOnce);
  prepareWire(ofs, bf, changeOnce);
  run('git', sourceGitArgs('submodule', 'update', '--init', '--recursive', '--depth', '1'), bf);
  if (sources) {
    sourceCopy(bf, join(sources, 'bf'));
    sourceCopy(ofs, join(sources, 'ofs'));
  }
  const bin = join(stage, 'bin');
  mkdirSync(bin);
  if (win) win.msys(run, buildEnv(), bf, stage, jobs);
  else run('make', [
    'TARGET=SITL', 'EXTRA_FLAGS=-DENABLE_GAZEBO_BRIDGE=0 -DENABLE_SIMULATOR_EXTERNAL_TIME=1 -DUSE_CRSF_LINK_STATISTICS', '-j' + jobs,
  ], bf);
  const target = join(tmp, 'target');
  // Keep the host procedural macros dynamic. Only the Windows target gets
  // a static CRT, so a clean client needs no separate VC++ redistributable.
  const triple = 'x86_64-pc-windows-msvc';
  const env = buildEnv();
  if (win) env.CARGO_ENCODED_RUSTFLAGS = '-Ctarget-feature=+crt-static';
  run('cargo', ['build', '--locked', '--release', ...(win ? ['--target', triple] : []),
    '--target-dir', target, '-j', jobs, '-p', 'ofs-sim'], ofs, false, env);

  run('cargo', ['test', '--locked', '--release', ...(win ? ['--target', triple] : []),
    '--target-dir', target, '-j', jobs, '-p', 'ofs-fc', '--test', 'quadro_kiss'], ofs, false, env);
  const native = executables(stage);
  const am32 = join(tmp, 'am32');
  const revision = '3863f9dfd9132cc0f6d42dce5dede49faa72c8ca';
  console.log('AM32 SITL 2.22', revision);
  checkout(am32, 'https://github.com/am32-firmware/AM32.git', revision, 'refs/tags/v2.22');
  const here = fileURLToPath(new URL('.',import.meta.url));
  if (sources) {
    for (const part of ['Inc','Src','Mcu/SITL','LICENSE']) {
      sourceCopy(join(am32,part),join(sources,'am32',part));
    }
    for (const file of ['drive-am32-build.mjs','drive-port.rs','setup.mjs','paths.mjs',
      'drive-wire.mjs','drive-kiss.mjs','drive-ofs.mjs','drive-ofs.rs','drive-aero.mjs','windows-build.mjs','windows-job.rs']) {
      sourceCopy(join(here,file),join(sources,'build',file));
    }
    writeFileSync(join(sources,'am32','QUADRO.txt'),
      'AM32 v2.22 · ' + revision + '\nGPL-3.0 · see LICENSE. To reproduce, from the project tag run npm run bf:setup.\n');
  }
  buildAM32({source:am32,output:native.am32,env:buildEnv()});
  copyFileSync(join(am32, 'LICENSE'), join(stage, 'LICENSE-AM32'));
  if (!win) {
    run('rustc', ['--edition','2021','-O', join(here, 'drive-port.rs'), '-o', native.drivePort], tmp);
    chmodSync(native.drivePort,0o700);
    chmodSync(native.am32,0o700);
  }
  for (const [from, dest] of [
    [join(target, win ? triple : '', 'release', basename(native.sim)), native.sim],
    [join(bf, 'obj/main', basename(native.sitl)), native.sitl],
  ]) {
    copyFileSync(from, dest);
    if (!win) chmodSync(dest, 0o700);
  }
  // Keep the OFS resources, source and license text outside the static build.
  cpSync(ofs, join(stage, 'ofs'), { recursive: true, filter: path => path !== join(ofs, '.git') });
  copyFileSync(join(bf, 'LICENSE'), join(stage, 'LICENSE-Betaflight'));
  const paths = {runtime:stage, ...native, proto:join(stage,'ofs/proto/ofs/v1/sim.proto')};
  checkBinaries(paths);
  const info = runtimeInfo(paths);
  writeFileSync(join(stage, 'installed.json'), JSON.stringify(info, null, 2) + '\n', {flag:'wx'});
  if (sources) {
    if (win) sourceCopy(join(stage, 'MSYS2-NOTICES'), join(sources,'MSYS2-NOTICES'));
    writeFileSync(join(sources, 'metadata.json'), JSON.stringify({
      ...info, platform:process.platform, arch:process.arch, betaflightTag:BF_TAG,
      sources:['https://github.com/hugowis/open-fpv-sim','https://github.com/betaflight/betaflight','https://github.com/am32-firmware/AM32'], am32Revision:revision,
    }, null, 2) + '\n', {flag:'wx'});
  }
}

function install(paths) {
  // GNU make in Betaflight cannot reliably build under paths with spaces.
  const temp = win ? win.preflightDir() : '/tmp';
  preflight(temp);
  const sources = process.env.QUADRO_EXPORT_SOURCES === undefined
    ? null : exportRoot(process.env.QUADRO_EXPORT_SOURCES);
  mkdirSync(paths.root, { recursive: true, mode: 0o700 });
  const stage = mkdtempSync(join(paths.root, '.install-'));
  let tmp;
  try {
    tmp = mkdtempSync(join(temp, 'quadro-bf-'));
    build(tmp, stage, sources);
    if (existsSync(paths.runtime)) throw new Error('Уже существует ' + paths.runtime);
    renameSync(stage, paths.runtime);
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
    rmSync(stage, { recursive: true, force: true });
  }
}

function main(args) {
  if (args.length > 1 || (args[0] && !['--paths', '--doctor', '--preflight', '--seal'].includes(args[0]))) {
    throw new Error('node tools/betaflight/setup.mjs [--paths|--doctor|--preflight|--seal]');
  }
  const paths = nativePaths();
  if (args[0] === '--paths') return console.log(JSON.stringify(paths, null, 2));
  if (!['darwin', 'linux', 'win32'].includes(process.platform) || (win && process.arch !== 'x64')) {
    throw new Error('Установщик рассчитан на macOS, Linux и Windows x64.');
  }
  if (args[0] === '--seal') return seal(paths);
  if (args[0] === '--preflight') return preflight(win ? win.preflightDir() : '/tmp');
  if (!args.length && process.env.QUADRO_EXPORT_SOURCES !== undefined &&
    (existsSync(paths.runtime) || process.env.QUADRO_BF_RUNTIME !== undefined)) {
    throw Error('Для экспорта исходников требуется новая сборка в свежем QUADRO_BF_HOME.');
  }
  if (!args.length && !existsSync(paths.runtime) && process.env.QUADRO_BF_RUNTIME === undefined) install(paths);
  try {
    assertInstalled(paths);
  } catch (error) {
    if (existsSync(paths.runtime) && process.env.QUADRO_BF_RUNTIME === undefined) {
      throw new Error('Проверка установки не прошла. Сохраните и перенесите в сторону только каталог ' + paths.runtime +
        ', затем повторите установку. Сохранения остаются в ' + paths.data, { cause: error.cause });
    }
    throw error;
  }
  checkBinaries(paths);
  if (!args.length) mkdirSync(paths.data, { recursive: true, mode: 0o700 });
  console.log('OK · Open FPV Sim ' + OFS_SHA.slice(0, 12) + ' · Betaflight SITL ' + BF_TAG);
  console.log('Бинарные файлы и ресурсы', realpathSync(paths.runtime));
  console.log('Данные симулятора', paths.data);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  if (error.cause) console.error(error.cause.message);
  process.exitCode = 1;
}
