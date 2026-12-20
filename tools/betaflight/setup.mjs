import { spawnSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  realpathSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import {
  assertInstalled, BF_SHA, BF_TAG, digest, nativeEnv, nativePaths, OFS_SHA, PROTO_SHA256,
} from './paths.mjs';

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
    cwd, env, encoding: 'utf8', stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit',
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
  for (const cmd of ['git', 'make', 'cc', 'cargo', 'rustc']) {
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
  const git = (...args) => run('git', ['-c', 'core.autocrlf=false', ...args], dir);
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

function build(tmp, stage) {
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
  console.log('Betaflight SITL', BF_TAG, BF_SHA);
  checkout(bf, 'https://github.com/betaflight/betaflight.git', BF_SHA, 'refs/tags/' + BF_TAG);
  const apply = name => run('git', ['apply', join(ofs, 'third_party/betaflight', name)], bf);
  apply('ofs-sitl.patch');
  if (process.platform === 'darwin') apply('ofs-sitl-macos.patch');
  restrictFirmware(bf);
  run('git', ['submodule', 'update', '--init', '--recursive', '--depth', '1'], bf);
  run('make', [
    'TARGET=SITL', 'EXTRA_FLAGS=-DENABLE_GAZEBO_BRIDGE=0 -DENABLE_SIMULATOR_EXTERNAL_TIME=1 -DUSE_CRSF_LINK_STATISTICS', '-j' + jobs,
  ], bf);
  const target = join(tmp, 'target');
  run('cargo', ['build', '--locked', '--release', '--target-dir', target, '-j', jobs, '-p', 'ofs-sim'], ofs);

  const bin = join(stage, 'bin');
  mkdirSync(bin);
  for (const [from, name] of [
    [join(target, 'release/ofs-sim'), 'ofs-sim'],
    [join(bf, 'obj/main/betaflight_SITL.elf'), 'betaflight_SITL.elf'],
  ]) {
    copyFileSync(from, join(bin, name));
    chmodSync(join(bin, name), 0o700);
  }
  // Keep the OFS resources, source and license text outside the static build.
  cpSync(ofs, join(stage, 'ofs'), { recursive: true, filter: path => path !== join(ofs, '.git') });
  copyFileSync(join(bf, 'LICENSE'), join(stage, 'LICENSE-Betaflight'));
  const sim = join(bin, 'ofs-sim');
  const sitl = join(bin, 'betaflight_SITL.elf');
  checkBinaries({ runtime: stage, sim, sitl });
  writeFileSync(join(stage, 'installed.json'), JSON.stringify({
    ofs: OFS_SHA, bf: BF_SHA, sim: digest(sim), sitl: digest(sitl),
  }, null, 2) + '\n', { flag: 'wx' });
}

function install(paths) {
  // GNU make in Betaflight cannot reliably build under paths with spaces.
  // macOS and Linux have /tmp. Only remove the directories this run created.
  preflight('/tmp');
  mkdirSync(paths.root, { recursive: true, mode: 0o700 });
  const stage = mkdtempSync(join(paths.root, '.install-'));
  let tmp;
  try {
    tmp = mkdtempSync('/tmp/quadro-bf-');
    build(tmp, stage);
    if (existsSync(paths.runtime)) throw new Error('Уже существует ' + paths.runtime);
    renameSync(stage, paths.runtime);
  } finally {
    if (tmp) rmSync(tmp, { recursive: true, force: true });
    rmSync(stage, { recursive: true, force: true });
  }
}

function main(args) {
  if (args.length > 1 || (args[0] && !['--paths', '--doctor', '--preflight'].includes(args[0]))) {
    throw new Error('node tools/betaflight/setup.mjs [--paths|--doctor|--preflight]');
  }
  const paths = nativePaths();
  if (args[0] === '--paths') return console.log(JSON.stringify(paths, null, 2));
  if (!['darwin', 'linux'].includes(process.platform)) throw new Error('Установщик рассчитан на macOS и Linux.');
  if (args[0] === '--preflight') return preflight('/tmp');
  if (!args.length && !existsSync(paths.runtime)) install(paths);
  try {
    assertInstalled(paths);
  } catch (error) {
    if (existsSync(paths.runtime)) {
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
