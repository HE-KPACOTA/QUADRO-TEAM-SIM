// Проверка и установка только исполняемых файлов. Кластеры и службы здесь не запускаются.
import { accessSync, constants, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, isAbsolute, dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const pgTools = ['postgres', 'initdb', 'pg_ctl', 'psql', 'pg_isready', 'pg_dump', 'pg_restore'];
const brewOptions = {
  HOMEBREW_NO_AUTO_UPDATE: '1',
  HOMEBREW_NO_INSTALL_UPGRADE: '1',
  HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK: '1',
  HOMEBREW_NO_INSTALL_CLEANUP: '1',
  HOMEBREW_NO_ANALYTICS: '1',
  HOMEBREW_NO_SUDO: '1',
};

const system = {
  platform: process.platform, arch: process.arch, node: process.versions.node,
  uid: process.getuid?.(), home: homedir(), path: process.env.PATH || '',
  executable(file) {
    try {
      accessSync(file, constants.X_OK);
      return statSync(file).isFile();
    } catch { return false; }
  },
  probe(file, args) {
    try {
      return execFileSync(file, args, {
        encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'],
        env: { ...process.env, ...brewOptions, LC_ALL: 'C' },
      }).trim();
    } catch { return ''; }
  },
  install(brew, args, options) {
    execFileSync(brew, args, { stdio: 'inherit', env: { ...process.env, ...options } });
  }
};

function discover(os, dirs) {
  const pgBin = dirs.find(d => pgTools.every(name => os.executable(join(d, name))) &&
    pgTools.every(name => /\(PostgreSQL\)\s+18(?:\.\d+)?(?:\s|$)/.test(os.probe(join(d, name), ['--version']))));
  // "mailpit version" checks for updates online by default. Help is offline.
  const mailpit = dirs.map(d => join(d, 'mailpit')).find(file => {
    if (!os.executable(file)) return false;
    const help = os.probe(file, ['--help']);
    return ['--listen', '--smtp', '--database', '--disable-version-check'].every(s => help.includes(s));
  });
  return { pgBin, mailpit };
}

// Injection of a fake operating system is used only by the offline tests.
export async function toolsForMac({ install = false } = {}, os = system) {
  if (os.platform !== 'darwin' || os.arch !== 'arm64') {
    throw new Error('Требуется macOS Apple Silicon и нативный Node.js arm64. Откройте терминал без Rosetta.');
  }
  if (os.uid === 0) throw new Error('Запустите установку от обычного пользователя без sudo.');
  const [major, minor] = os.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 12)) throw new Error('Требуется Node.js 22.12 или новее.');

  const path = os.path.split(':').filter(isAbsolute).map(p => resolve(p));
  const brew = ['/opt/homebrew/bin', ...path].map(d => join(d, 'brew')).find(os.executable);
  const prefixes = new Set(['/opt/homebrew', '/usr/local']);
  if (brew) prefixes.add(dirname(dirname(brew)));
  const locations = () => [...new Set([
    ...[...prefixes].flatMap(p => [join(p, 'opt/postgresql@18/bin'), join(p, 'opt/mailpit/bin'), join(p, 'bin')]),
    ...path,
    '/Library/PostgreSQL/18/bin',
    ...['/Applications', join(os.home, 'Applications')].flatMap(d =>
      ['18', 'latest'].map(v => join(d, 'Postgres.app/Contents/Versions', v, 'bin')))
  ])];

  const ready = t => t.pgBin && t.mailpit;
  const missing = t => [...(!t.pgBin ? ['postgresql@18'] : []), ...(!t.mailpit ? ['mailpit'] : [])];
  let found = discover(os, locations());
  if (ready(found)) return found;
  if (!install) throw new Error('Не найдены подходящие утилиты: ' + missing(found).join(', ') +
    '. Запустите social:setup для установки.');

  const prefix = brew && os.probe(brew, ['--prefix']);
  if (!prefix || !isAbsolute(prefix) || prefix === '/usr/local') {
    throw new Error('Для установки ' + missing(found).join(', ') +
      ' нужен работающий Homebrew для Apple Silicon. Установите его с https://brew.sh и повторите social:setup.');
  }
  if (!prefixes.has(prefix)) {
    prefixes.add(prefix);
    found = discover(os, locations());
    if (ready(found)) return found;
  }
  const packages = missing(found);
  console.log('Homebrew: brew install ' + packages.join(' '));
  try {
    os.install(brew, ['install', ...packages], brewOptions);
  } catch {
    throw new Error('Homebrew не установил все нужные пакеты. Проверьте вывод brew выше и повторите social:setup.');
  }
  const result = discover(os, locations());
  if (!ready(result)) {
    throw new Error('После установки не найдены подходящие утилиты: ' + missing(result).join(', ') +
      '. Проверьте brew info и PATH, затем повторите social:setup.');
  }
  return result;
}
