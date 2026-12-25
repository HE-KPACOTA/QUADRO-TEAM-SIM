import { createHash } from 'node:crypto';
import { accessSync, constants, existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep, win32, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

export const OFS_SHA = '38b97ac167a1b81b3b6ea9607e791e601a0a5c42';
export const BF_SHA = 'e0b7bb01b17b21351057e9ead2d1ab39dd44fa16';
export const BF_TAG = '2026.6.2';
export const PROTO_SHA256 = '8d21cb572585c5a0f97da32a073403b2a802b28f154681f34c536818c1c5a914';
const project = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const windows = process.platform === 'win32';
const build = [process.platform, process.arch, OFS_SHA.slice(0, 12), BF_SHA.slice(0, 12),
  windows ? 'drive4-vb1-ucrt2-static1' : 'drive4-vb1-ucrt2'].join('-');

// AM32 marks files as text=auto. With autocrlf=false Git can still use
// native CRLF on Windows. Set both knobs for these checkouts only.
export function sourceGitArgs(...args) {
  return ['-c', 'core.autocrlf=false', '-c', 'core.eol=lf', '-c', 'core.longpaths=true', ...args];
}

function canonical(dir, name) {
  if (!isAbsolute(dir) || /["\r\n\0]/.test(dir) || (windows && !/^[a-z]:[\\/]/i.test(dir))) {
    throw new Error(name + ' требует абсолютный локальный путь без двойных кавычек и переносов строк.');
  }
  const intended = resolve(dir);
  let parent = intended;
  while (parent !== dirname(parent) && !existsSync(parent)) parent = dirname(parent);
  const result = resolve(realpathSync(parent), relative(parent, intended));
  if (result === dirname(result)) throw new Error(name + ' не может быть корнем диска.');
  return result;
}

export function executables(runtime, win = windows) {
  const path = win ? win32 : posix;
  return {
    sim: path.join(runtime, 'bin', win ? 'ofs-sim.exe' : 'ofs-sim'),
    am32: path.join(runtime, 'bin', win ? 'am32-sitl.exe' : 'am32-sitl'),
    ...(!win ? {drivePort:path.join(runtime, 'bin', 'drive-port')} : {}),
    sitl: path.join(runtime, 'bin', win ? 'betaflight_SITL.exe' : 'betaflight_SITL.elf'),
  };
}

function contains(parent, child) {
  const part = relative(parent, child);
  return !isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep);
}

// Reading a bundled runtime must never create a file next to the executable.
// EEPROMs, profiles, runs and recordings always belong to the current user.
export function nativePaths(base = process.env.QUADRO_BF_HOME || join(homedir(), '.quadro-sim', 'betaflight')) {
  const root = canonical(base, 'QUADRO_BF_HOME');
  if (contains(project, root)) throw new Error('Выберите отдельный каталог QUADRO_BF_HOME вне проекта игры.');
  const explicit = process.env.QUADRO_BF_RUNTIME;
  const runtime = explicit === undefined ? join(root, build) : canonical(explicit, 'QUADRO_BF_RUNTIME');
  const data = join(root, 'data', BF_TAG);
  if (contains(runtime, data) || contains(join(root, 'data'), runtime)) {
    throw new Error('Ресурсы Betaflight и данные пилота должны храниться раздельно.');
  }
  const ofs = join(runtime, 'ofs');
  return {
    root, runtime, ofs, data,
    proto: join(ofs, 'proto/ofs/v1/sim.proto'),
    ...executables(runtime),
    manifest: join(runtime, 'installed.json'),
  };
}

// net::env_argv parses double-quoted argv without a shell. Override launch
// and cleanup so neither a quad nor a stale OFS_* variable chooses a program.
export function nativeEnv({ sitl }, win = windows) {
  if (!(win ? /^[a-z]:[\\/]/i.test(sitl) : posix.isAbsolute(sitl)) || /["\r\n\0]/.test(sitl)) {
    throw new Error('Некорректный путь к Betaflight SITL');
  }
  const system = process.env.SystemRoot || 'C:\\Windows';
  return {
    ...(win ? {
      PATH: win32.join(system, 'System32') + ';' + system,
      SystemRoot: system, WINDIR: system, USERPROFILE: homedir(), TEMP: tmpdir(), TMP: tmpdir(),
      QUADRO_CONTROLLER_PID: String(process.pid),
    } : { PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }),
    HOME: homedir(),
    OFS_SITL_LAUNCH: '"' + sitl + '"',
    // Non-empty to disable fallback by name. Windows OFS skips the command itself.
    OFS_SITL_CLEANUP: '/usr/bin/true',
    OFS_SITL_HOST: '127.0.0.1',
    OFS_SITL_REPLY_IP: '127.0.0.1',
    QUADRO_CHILD_ONLY: '1',
  };
}

export function digest(file) {
  if (!lstatSync(file).isFile()) throw new Error('Ожидался файл ' + file);
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

// Never resolve an arbitrary filename supplied by a manifest.
export function dllDigests(bin) {
  const files = readdirSync(bin).filter(x => /\.dll$/i.test(x)).sort();
  for (const required of ['msys-2.0.dll', 'msys-gcc_s-seh-1.dll']) {
    if (!files.includes(required)) throw new Error('Отсутствует ' + required);
  }
  return Object.fromEntries(files.map(x => {
    if (!/^msys-[\w.-]+\.dll$/i.test(x)) throw new Error('Посторонняя DLL в каталоге Betaflight');
    return [x, digest(join(bin, x))];
  }));
}

export function runtimeInfo(paths, win = windows) {
  if (digest(paths.proto) !== PROTO_SHA256) throw new Error('Изменился sim.proto');
  for (const id of ['sim', 'sitl', 'am32', ...(win ? [] : ['drivePort'])]) accessSync(paths[id], constants.X_OK);
  return {
    drive: 4, board: 1, am32:digest(paths.am32), ...(!win ? {drivePort:digest(paths.drivePort)} : {}), ofs: OFS_SHA, bf: BF_SHA, sim: digest(paths.sim), sitl: digest(paths.sitl),
    ...(win ? { dlls: dllDigests(dirname(paths.sitl)) } : {}),
  };
}

export function assertInstalled(paths = nativePaths()) {
  try {
    const meta = JSON.parse(readFileSync(paths.manifest, 'utf8'));
    const expected = runtimeInfo(paths);
    for (const key of Object.keys(expected)) {
      if (JSON.stringify(meta[key]) !== JSON.stringify(expected[key])) throw new Error('Изменился компонент ' + key);
    }
    return paths;
  } catch (error) {
    throw new Error(process.env.QUADRO_BF_RUNTIME
      ? 'Betaflight SITL недоступен. Проверьте комплект установки QUADRO.TEAM SIM.'
      : 'Betaflight SITL недоступен. Запустите node tools/betaflight/setup.mjs в корне игры.', { cause: error });
  }
}
