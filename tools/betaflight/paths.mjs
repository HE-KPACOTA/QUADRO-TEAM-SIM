import { createHash } from 'node:crypto';
import { accessSync, constants, existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const OFS_SHA = '38b97ac167a1b81b3b6ea9607e791e601a0a5c42';
export const BF_SHA = 'e0b7bb01b17b21351057e9ead2d1ab39dd44fa16';
export const BF_TAG = '2026.6.2';
export const PROTO_SHA256 = '8d21cb572585c5a0f97da32a073403b2a802b28f154681f34c536818c1c5a914';
const project = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const build = [process.platform, process.arch, OFS_SHA.slice(0, 12), BF_SHA.slice(0, 12), 'local2'].join('-');

// Kept outside the Vite project. Firmware state outlives disposable compiler
// workspaces, individual sessions and rebuilds of the same firmware version.
export function nativePaths(base = process.env.QUADRO_BF_HOME || join(homedir(), '.quadro-sim', 'betaflight')) {
  if (!isAbsolute(base) || /["\r\n\0]/.test(base)) throw new Error('QUADRO_BF_HOME требует абсолютный путь без двойных кавычек и переносов строк.');
  const intended = resolve(base);
  let parent = intended;
  while (parent !== dirname(parent) && !existsSync(parent)) parent = dirname(parent);
  const root = resolve(realpathSync(parent), relative(parent, intended));
  if (root === sep || root === project || root.startsWith(project + sep)) {
    throw new Error('Выберите отдельный каталог QUADRO_BF_HOME вне проекта игры.');
  }
  const runtime = join(root, build);
  const ofs = join(runtime, 'ofs');
  return {
    root, runtime, ofs,
    data: join(root, 'data', BF_TAG),
    proto: join(ofs, 'proto/ofs/v1/sim.proto'),
    sim: join(runtime, 'bin/ofs-sim'),
    sitl: join(runtime, 'bin/betaflight_SITL.elf'),
    manifest: join(runtime, 'installed.json'),
  };
}

// net::env_argv parses double-quoted argv without a shell. Override launch
// and cleanup so neither a quad nor a stale OFS_* variable chooses a program.
export function nativeEnv({ sitl }) {
  if (!isAbsolute(sitl) || /["\r\n\0]/.test(sitl)) throw new Error('Некорректный путь к Betaflight SITL');
  return {
    PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
    HOME: homedir(),
    OFS_SITL_LAUNCH: '"' + sitl + '"',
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

export function assertInstalled(paths = nativePaths()) {
  try {
    const meta = JSON.parse(readFileSync(paths.manifest, 'utf8'));
    if (meta.ofs !== OFS_SHA || meta.bf !== BF_SHA || digest(paths.proto) !== PROTO_SHA256) {
      throw new Error('Версия ядра или sim.proto не совпадает');
    }
    for (const id of ['sim', 'sitl']) {
      accessSync(paths[id], constants.X_OK);
      if (meta[id] !== digest(paths[id])) throw new Error('Изменился файл ' + paths[id]);
    }
    return paths;
  } catch (error) {
    throw new Error('Betaflight SITL недоступен. Запустите node tools/betaflight/setup.mjs в корне игры.', { cause: error });
  }
}
