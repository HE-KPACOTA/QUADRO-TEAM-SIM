"""Upgrade the existing QUADRO host from a verified package. No bootstrap or DB restore."""
import fcntl
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shlex
import shutil
import signal
import stat
import subprocess as sp
import sys
import tarfile
import tempfile

# The operator can supply the known IPv4 host key name privately on the Mac.
HOST = 'root@sim.quadro.team'
ORIGIN = 'https://sim.quadro.team'
ARCHIVE = 'QUADRO-FirstVDS.tar.gz'
PROJECT = 'quadro-firstvds'
CONFIG = Path('/etc/quadro-firstvds/runtime.env')
HISTORY = Path('/var/lib/quadro-firstvds-upgrades')
LOCK = Path('/run/lock/quadro-firstvds-upgrade.lock')
DB = 'tools/quadro-social-01/backend/'
MODES = ('preflight', 'deploy', 'check', 'rollback')


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def sha(path):
    digest = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def contract(manifest):
    # Automatic rollback is only safe within the same schema and compose topology.
    paths = {'server/firstvds/compose.yml', 'server/firstvds/migrate.mjs', DB + 'db.mjs'}
    migrations = {name for name in manifest if name.startswith(DB + 'migrations/') and name.endswith('.sql')}
    require(migrations and paths <= manifest.keys(), 'Отсутствуют файлы схемы или Compose.')
    return hashlib.sha256(json.dumps({n: manifest[n] for n in sorted(paths | migrations)}).encode()).hexdigest()


def metadata(read):
    lines = read('SHA256SUMS').decode('utf8').splitlines(keepends=True)
    records = {}
    for line in lines:
        h, name = line.rstrip('\n').split('  ', 1)
        require(re.fullmatch('[a-f0-9]{64}', h) and name not in records
                and not PurePosixPath(name).is_absolute() and '..' not in PurePosixPath(name).parts,
                'Ошибка описи пакета.')
        records[name] = h
    require({'RELEASE', 'qts', 'dist/index.html', 'server/firstvds/ops.sh'} <= records.keys(),
            'Опись поставки неполная.')
    tag = read('RELEASE').decode().strip()
    content = ''.join(s for s in lines if s[66:] != 'RELEASE\n').encode()
    require(hashlib.sha256(content).hexdigest()[:16] == tag, 'Ошибка идентификатора пакета.')
    return tag, contract(records), records['dist/index.html']


def local(mode, archive):
    require(archive.is_absolute() and archive.name == ARCHIVE and archive.is_file()
            and not archive.is_symlink(), 'Нужен абсолютный путь к ' + ARCHIVE)
    digest = sha(archive)
    require(Path(str(archive) + '.sha256').read_text().strip() == digest + '  ' + ARCHIVE,
            'Контрольная сумма архива расходится с .sha256.')
    with tarfile.open(archive, 'r:gz') as package:
        info = metadata(lambda n: package.extractfile(PROJECT + '/' + n).read())
    options = ['ssh', '-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes',
               '-o', 'ControlMaster=no', '-o', 'ConnectTimeout=15',
               '-o', 'ServerAliveInterval=20', '-o', 'ServerAliveCountMax=6']
    using_ip = os.environ.get('QUADRO_SSH_IPV4')
    if using_ip:
        import ipaddress
        require(str(ipaddress.IPv4Address(using_ip)) == using_ip, 'Неверный IPv4.')
    target = 'root@' + using_ip if using_ip else HOST
    socket = os.environ.get('QUADRO_SSH_CONTROL_PATH')
    if socket:
        p = Path(socket)
        require(p.is_absolute() and p.is_socket() and not p.is_symlink()
                and p.stat().st_uid == os.getuid() and p.stat().st_mode & 0o077 == 0
                and not any(c in socket for c in '%$\r\n'), 'Ожидается личный сокет SSH с закрытым доступом.')
        options += ['-S', socket]
    # One authenticated channel. Only deploy streams bytes, never passwords.
    cmd = shlex.join(['python3', '-c', Path(__file__).read_text(), 'remote', mode, digest, *info])
    with archive.open('rb') as payload:
        result = sp.run([*options, target, cmd], stdin=payload if mode == 'deploy' else sp.DEVNULL)
    if result.returncode == 255:
        raise RuntimeError('Проверьте доступ по SSH. При разрыве связи сначала выполните check.')
    require(result.returncode == 0, 'Операция на FirstVDS не подтверждена.')


def read_command(*args):
    return sp.check_output(args, text=True, stdin=sp.DEVNULL).strip()


def container(service, running=False):
    args = ['docker', 'ps', '-q']
    if not running:
        args.append('-a')
    rows = read_command(*args, '--filter', 'label=com.docker.compose.project=' + PROJECT,
                        '--filter', 'label=com.docker.compose.service=' + service,
                        '--format', '{{.ID}} {{.Label "com.docker.compose.oneoff"}}')
    ids = [row.split()[0] for row in rows.splitlines() if row and not row.lower().endswith(' true')]
    require(len(ids) <= 1, 'Найдено несколько контейнеров ' + service)
    return ids[0] if ids else None


def current():
    cid = container('caddy')
    require(cid, 'Работающая установка QUADRO не найдена. Установка с нуля отключена.')
    mount = read_command('docker', 'inspect', '-f',
                         '{{range .Mounts}}{{if eq .Destination "/srv/game"}}{{.Source}}{{end}}{{end}}', cid)
    require(Path(mount).name == 'dist', 'Неизвестная точка монтирования игры.')
    return Path(mount).parent


def validate(root, expected_contract):
    require(re.fullmatch(r'/opt/quadro-release\.[A-Za-z0-9_-]+/quadro-firstvds', str(root))
            and root.resolve() == root and root.is_dir() and root.stat().st_uid == 0,
            'Проверьте путь к активной поставке в /opt.')
    for p in root.rglob('*'):
        require(not p.is_symlink() and (p.is_dir() or p.is_file()) and p.stat().st_uid == 0
                and not (p.stat().st_mode & 0o022), 'Проверьте владение и права в папке поставки.')
    tag, schema, index = metadata(lambda name: (root / name).read_bytes())
    sp.run(['sha256sum', '--quiet', '--strict', '-c', 'SHA256SUMS'], cwd=root, check=True, stdin=sp.DEVNULL)
    require(schema == expected_contract, 'Контракт БД или Compose изменился. Нужен отдельный план миграции.')
    return tag, index


def idle(allow_stopped=False):
    cid = container('flight', running=True)
    if cid:
        answer = read_command('docker', 'exec', cid, 'node', 'server/firstvds/health.mjs', 'flight', 'idle')
        require(not answer, 'Сеанс SITL занят. Повторите после посадки пилота.')
    else:
        require(allow_stopped, 'Не удалось проверить сеанс SITL.')


def qts(root, action, log=None):
    if log is None:
        sp.run(['bash', 'qts', action], check=True, cwd=root, stdin=sp.DEVNULL)
    else:
        with log.open('ab') as out:
            sp.run(['bash', 'qts', action], cwd=root, check=True,
                   stdin=sp.DEVNULL, stdout=out, stderr=sp.STDOUT)


def verify(root, new_maps=False, log=None):
    require(current() == root, 'Caddy подключён к другому выпуску.')
    tag = (root / 'RELEASE').read_text().strip()
    for service in ('api', 'flight'):
        cid = container(service, running=True)
        require(cid and read_command('docker', 'inspect', '-f', '{{.Config.Image}}', cid)
                == PROJECT + '-' + service + ':' + tag, 'Не совпадает образ ' + service)
    qts(root, 'check', log)
    www = root / 'dist'
    pages = [www / 'index.html']
    if new_maps:
        pages.append(www / 'quadro-hangar-v8.html')
        drive = [f for f in (www / 'assets').glob('*.js') if b'QUADRO_DRIVE_LAB_4' in f.read_bytes()]
        require(len(drive) >= 1, 'Нет интерфейса Drive Lab v4 в клиенте.')
        pages.extend(drive)
        energy = [f for f in (www / 'assets').glob('*.js') if b'quadro.energy.v1' in f.read_bytes()]
        require(energy and (root / 'tools/betaflight/energy.mjs').is_file(),
                'Нет Energy Lab в клиенте или в службе полёта.')
        pages.extend(energy)
        binding = [f for f in (www / 'assets').glob('*.js') if b'energyD35ByPack' in f.read_bytes()]
        require(binding and (root / 'src/hangar/energy/d35.js').is_file(),
                'Нет привязки D35 к серийному номеру АКБ.')
        pages.extend(binding)
        board = [f for f in (www / 'assets').glob('*.js') if b'QUADRO_VIRTUAL_BOARD_1' in f.read_bytes()]
        require(board and all((root / p).is_file() for p in (
            'tools/betaflight/drive-wire.mjs', 'tools/betaflight/drive-kiss.mjs',
            'src/hangar/virtual/index.js', 'src/hangar/virtual/view.js')),
            'В поставке отсутствуют модули Virtual Board.')
        pages.extend(board)
        for pattern in ('mill-*.js', 'drift-*.js', 'game-*.js', 'hangar-*.js',
                        'bfgear-*.png', 'bfport-*.png', 'bfpid-*.png',
                        'bfmanual3-*.png', 'bfselect-*.png', 'bfconnected-*.png'):
            files = list((www / 'assets').glob(pattern))
            require(len(files) == 1, 'Ожидается один ресурс ' + pattern)
            pages.extend(files)
    for page in dict.fromkeys(pages):
        path = '' if page == pages[0] else page.relative_to(www).as_posix()
        data = sp.check_output(['curl', '--fail', '--silent', '--show-error', '--max-time', '25',
                                '--connect-timeout', '8', ORIGIN + '/' + path], stdin=sp.DEVNULL)
        require(hashlib.sha256(data).hexdigest() == sha(page), 'HTTPS вернул другое содержимое ' + path)


def extract(archive):
    with tarfile.open(archive, 'r:gz') as package:
        seen = set()
        for item in package:
            p = PurePosixPath(item.name)
            require(item.isfile() and not p.is_absolute() and '..' not in p.parts
                    and len(p.parts) > 1 and p.parts[0] == PROJECT and p not in seen,
                    'Недопустимый путь или тип файла в поставке.')
            seen.add(p)
        dest = Path(tempfile.mkdtemp(prefix='quadro-release.', dir='/opt'))
        # The private outer directory stays 0700. Inner directories must be
        # traversable by the unprivileged node user after Docker COPY.
        prior = os.umask(0o022)
        try:
            package.extractall(dest, filter='data')
        finally:
            os.umask(prior)
    return dest / PROJECT


def backup_proof(path):
    side = path.with_suffix('.dump.sha256')
    require(path.is_file() and not path.is_symlink() and path.stat().st_size > 0
            and side.is_file() and not side.is_symlink(), 'Нет файла резервной копии или его суммы.')
    digest = sha(path)
    require(side.read_text().strip() == digest + '  ' + str(path), 'Не совпадает SHA-256 копии базы.')
    return dict(path=str(path), size=path.stat().st_size, sha256=digest)


def report_backup(proof):
    print('BACKUP OK', proof['path'], proof['size'], 'bytes SHA-256', proof['sha256'], flush=True)


def activate(mode, expected, digest, archive):
    tag, schema, index = expected
    state = HISTORY / (tag + '.json')
    log = HISTORY / (tag + '.log')
    record = json.loads(state.read_text()) if state.exists() else None
    if mode == 'rollback':
        require(record, 'Для этого выпуска нет записи о предыдущей версии.')
    try:
        active = current()
    except RuntimeError:
        if not record or mode != 'rollback' or record.get('phase') != 'pending' or container('caddy'):
            raise
        active = None
    if active:
        live = validate(active, schema)
    if mode == 'preflight':
        verify(active)
        idle()
        require(shutil.disk_usage('/opt').free >= 4 * 1024**3, 'Нужно 4 ГБ свободного места для выпуска.')
        print('Проверено', active, live[0], '→', tag)
        return
    if mode == 'check':
        require(live == (tag, index), 'Активна другая поставка.')
        verify(active, True)
        if record and record.get('backup'):
            proof = backup_proof(Path(record['backup']['path']))
            require(proof == record['backup'], 'Изменилась резервная копия из журнала.')
            report_backup(proof)
        print('Проверена поставка', active, tag)
        return
    HISTORY.mkdir(mode=0o700, exist_ok=True)
    require(not HISTORY.is_symlink() and HISTORY.stat().st_uid == 0 and not HISTORY.stat().st_mode & 0o077,
            'Проверьте права на каталог истории.')
    print('Журнал операции на VDS', log, flush=True)

    def save(phase):
        record['phase'] = phase
        temp = state.with_suffix('.tmp')
        temp.write_text(json.dumps(record))
        temp.replace(state)

    def restore():
        before = Path(record['before'])
        previous = validate(before, schema)
        require(previous[0] == record['previous'], 'Старый выпуск изменён.')
        fresh = current() if container('caddy') else None
        require(fresh in (before, Path(record['after']), None), 'На сервере уже сменился выпуск.')
        if fresh == before:
            try:
                verify(before, log=log)
                save('restored')
                return
            except (RuntimeError, sp.CalledProcessError):
                pass
        idle(allow_stopped=True)
        qts(before, 'start', log)
        verify(before, log=log)
        save('restored')
        print('Восстановлены прежние сервисы', before, 'без замены данных PostgreSQL.')

    if mode == 'rollback':
        require(active in (Path(record['after']), Path(record['before']), None),
                'Откат запрещён, текущая установка уже другая.')
        restore()
        return
    if live == (tag, index):
        verify(active, True)
        if record and record['after'] == str(active):
            save('complete')
        print('Выпуск уже работает', active)
        return
    if record:
        require(record['before'] == str(active), 'История изменилась. Исключите откат поверх нового выпуска.')
    verify(active)
    idle()
    require(shutil.disk_usage('/opt').free >= 4 * 1024**3, 'Недостаточно места в /opt.')
    after = extract(archive)
    require(validate(after, schema) == (tag, index), 'Передан другой выпуск.')
    backups = Path('/var/backups/quadro-firstvds')
    pattern = 'quadro-*-' + live[0] + '.dump'
    previous_files = set(backups.glob(pattern))
    qts(active, 'backup', log)
    created = set(backups.glob(pattern)) - previous_files
    require(len(created) == 1, 'Нужна ровно одна новая копия PostgreSQL текущей версии.')
    proof = backup_proof(created.pop())
    report_backup(proof)
    idle()
    require(current() == active, 'Активная поставка изменилась.')
    record = dict(before=str(active), after=str(after), previous=live[0], digest=digest, backup=proof)
    save('pending')
    try:
        qts(after, 'update', log)
        verify(after, True, log)
    except Exception:
        try:
            print('Обновление не подтверждено. Проверяется возможность возврата прежних сервисов.', file=sys.stderr)
        except BrokenPipeError:
            pass
        restore()
        raise
    save('complete')
    print('Обновление подтверждено', after, tag)


def remote(mode, digest, *expected):
    require(os.geteuid() == 0 and sys.platform == 'linux', 'Нужен выделенный сервер Ubuntu.')
    os.umask(0o077)
    require(CONFIG.is_file() and not CONFIG.is_symlink() and CONFIG.stat().st_uid == 0
            and stat.S_IMODE(CONFIG.stat().st_mode) == 0o600
            and "PUBLIC_ORIGIN='" + ORIGIN + "'" in CONFIG.read_text().splitlines(),
            'Проверьте адрес и права существующей конфигурации QUADRO.')
    sp.run(['docker', 'volume', 'inspect', PROJECT + '_pg18'], stdout=sp.DEVNULL, stdin=sp.DEVNULL, check=True)
    with LOCK.open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if mode == 'deploy':
            with tempfile.TemporaryDirectory(prefix='.quadro-upload.', dir='/opt') as tmp:
                archive = Path(tmp) / 'bundle'
                with archive.open('wb') as target:
                    shutil.copyfileobj(sys.stdin.buffer, target, 1024 * 1024)
                require(sha(archive) == digest, 'Повреждение при передаче.')
                # Finish the guarded update even if the SSH terminal disconnects.
                signal.signal(signal.SIGHUP, signal.SIG_IGN)
                signal.signal(signal.SIGPIPE, signal.SIG_IGN)
                activate(mode, expected, digest, archive)
        else:
            if mode == 'rollback':
                signal.signal(signal.SIGHUP, signal.SIG_IGN)
            activate(mode, expected, digest, None)


if __name__ == '__main__':
    try:
        if sys.argv[0] == '-c' and len(sys.argv) == 7 and sys.argv[1] == 'remote':
            require(sys.argv[2] in MODES, 'Неизвестная команда.')
            remote(*sys.argv[2:])
        else:
            require(len(sys.argv) == 3 and sys.argv[1] in MODES,
                    'Нужны preflight|deploy|check|rollback и абсолютный путь к архиву FirstVDS.')
            local(sys.argv[1], Path(sys.argv[2]))
    except (OSError, RuntimeError, ValueError, tarfile.TarError, sp.CalledProcessError) as err:
        print('FirstVDS ·', err, file=sys.stderr)
        sys.exit(1)
