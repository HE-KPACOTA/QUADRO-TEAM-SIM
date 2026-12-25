"""Verify the exact GitHub artifacts, deploy FirstVDS, then release both installers."""
import hashlib
import json
from pathlib import Path
import re
import subprocess as sp
import sys
import tarfile
import tempfile
import time

REPO = 'HE-KPACOTA/QUADRO-TEAM-SIM'
ROOT = Path(__file__).resolve().parents[1]
ASSETS = ('QUADRO-SIM-arm64.dmg', 'QUADRO-SIM-Setup-x64.exe')
SOURCES = ('QUADRO-sources-mac.tar.gz', 'QUADRO-sources-win.tar.gz')
RECIPES = ('setup.mjs', 'paths.mjs', 'drive-am32-build.mjs', 'drive-wire.mjs', 'drive-kiss.mjs', 'drive-ofs.rs', 'drive-ofs.mjs', 'windows-build.mjs', 'windows-job.rs')
UI = {'QUADRO-UI.json', 'QUADRO-UI.bin'}
COMMIT = 'QUADRO-COMMIT.txt'
SUMS = 'SHA256SUMS'
SERVER = 'QUADRO-FirstVDS.tar.gz'


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def api(endpoint, *args):
    return json.loads(sp.check_output(['gh', 'api', 'repos/' + REPO + '/' + endpoint, *args]))


def sha(path):
    h = hashlib.sha256()
    with path.open('rb') as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def release(tag):
    rows = [r for r in api('releases?per_page=100') if r['tag_name'] == tag]
    require(len(rows) == 1 and not rows[0]['prerelease'], 'Нужен один выпуск ' + tag)
    return rows[0]


def validate_refs(commit, tag):
    require(api('commits/main')['sha'] == commit and api('commits/' + tag)['sha'] == commit,
            'Сменился коммит main или тега. Проверьте репозиторий.')


def assets(row):
    items = {a['name']: a for a in row['assets']}
    expected = {*ASSETS, *SOURCES, *(f + '.sha256' for f in ASSETS), COMMIT, SUMS}
    require(set(items) in (expected, expected | UI) and len(items) == len(row['assets']),
            'Состав GitHub Release неполный или неизвестный.')
    for item in items.values():
        require(item['state'] == 'uploaded' and item['size'] > 0 and
                isinstance(item['id'], int), 'Вложение ещё не загружено.')
    return items


def verify_files(root, items, commit):
    for name, item in items.items():
        path = root / name
        require(path.is_file() and not path.is_symlink() and path.stat().st_size == item['size'],
                'Неверный размер ' + name)
        if item.get('digest'):
            require('sha256:' + sha(path) == item['digest'], 'GitHub digest ' + name)
    require((root / COMMIT).read_text().strip() == commit, 'Другой коммит клиентов.')
    lines = (root / SUMS).read_text().splitlines()
    expected = [sha(root / n) + '  ' + n for n in items if n != SUMS]
    require(sorted(lines) == sorted(expected), 'Контрольные суммы выпуска не совпали.')
    for name in ASSETS:
        path = root / name
        require((root / (name + '.sha256')).read_text().strip() == sha(path) + '  ' + name,
                'Неверная сумма ' + name)
        require(path.stat().st_size > 1024 * 1024, 'Слишком короткий установщик ' + name)
        with path.open('rb') as binary:
            if name.endswith('.dmg'):
                binary.seek(-512, 2)
                require(binary.read(4) == b'koly', 'Неверный образ DMG.')
            else:
                require(binary.read(2) == b'MZ', 'Неверный Setup.exe.')
    for name in SOURCES:
        with tarfile.open(root / name, 'r:gz') as archive:
            files = [(m.name.removeprefix('./'), m) for m in archive if m.isfile()]
            require(any(n == 'metadata.json' for n, _ in files)
                    and any(n == 'am32/LICENSE' for n, _ in files)
                    and all(any(n.startswith(k) for n, _ in files) for k in ('bf/', 'ofs/')),
                    'Неверная поставка исходников ' + name)
            for path in RECIPES:
                entries = [m for n, m in files if n == 'build/' + path]
                local = (ROOT / 'tools/betaflight' / path).read_bytes()
                require(len(entries) == 1 and entries[0].size == len(local)
                        and archive.extractfile(entries[0]).read() == local,
                        'Расхождение с коммитом в ' + name + ' · build/' + path)


def download(row, dest, commit):
    items = assets(row)
    dest.mkdir(parents=True, exist_ok=True)
    for name, item in items.items():
        target = dest / name
        if target.is_file() and not target.is_symlink() and item.get('digest') == 'sha256:' + sha(target):
            continue
        print('Загрузка GitHub ·', name, flush=True)
        with tempfile.TemporaryDirectory(dir=dest) as folder:
            temp = Path(folder) / name
            with temp.open('xb') as f:
                sp.run(['gh', 'api', '-H', 'Accept: application/octet-stream',
                        'repos/' + REPO + '/releases/assets/' + str(item['id'])], stdout=f, check=True)
            require(temp.stat().st_size == item['size'], 'Неполная загрузка ' + name)
            temp.replace(target)
    verify_files(dest, items, commit)


def verify_bundle(folder):
    archive = folder / SERVER
    checksum = folder / (SERVER + '.sha256')
    require(archive.is_file() and not archive.is_symlink() and not checksum.is_symlink() and
            checksum.read_text().strip() == sha(archive) + '  ' + SERVER, 'SHA-256 FirstVDS')
    with tarfile.open(archive, 'r:gz') as tar:
        manifest = tar.extractfile('quadro-firstvds/SHA256SUMS').read().decode().splitlines()
        for path in ('src/atlas/mill.js', 'src/atlas/drift.js', 'src/atlas/cars.js',
                     'server/firstvds/compose.yml', 'server/firstvds/ops.sh',
                     'server/firstvds/Flight.Dockerfile','src/hangar/driveConfig.js',
                     'src/hangar/energyFlight.js','src/hangar/energy/index.js','src/hangar/energy/model.js',
                     'src/hangar/energy/store.js','src/hangar/energy/d35.js','src/hangar/record.js',
                     'tools/betaflight/energy.mjs','tools/betaflight/bridge.mjs',
                     'src/hangar/driveLab.js','tools/betaflight/engine.mjs','tools/betaflight/drive-ofs.rs',
                     'tools/betaflight/setup.mjs','tools/betaflight/paths.mjs',
                     'tools/betaflight/drive-wire.mjs','tools/betaflight/drive-kiss.mjs',
                     'src/hangar/virtual/index.js','src/hangar/virtual/view.js','src/hangar/virtual/engine.js',
                     'src/hangar/virtual/wire.js','src/hangar/virtual/rig.js','tools/betaflight/drive-closed.mjs',
                     'tools/betaflight/drive-am32-build.mjs','tools/betaflight/drive-aero.mjs'):
            require(sha(ROOT / path) + '  ' + path in manifest, 'В поставке изменён ' + path)
    return archive


def get_server(run_id, folder, commit):
    run = api('actions/runs/' + run_id)
    require((run['head_sha'], run['head_branch'], run['event'], run['conclusion'], run['path'],
             run['head_repository']['full_name']) ==
            (commit, 'main', 'push', 'success', '.github/workflows/deploy.yml', REPO),
            'Нужен успешный Ubuntu CI именно этого коммита.')
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        sp.run(['gh', 'run', 'download', run_id, '-R', REPO, '--name', 'QUADRO-FirstVDS-' + commit,
                '--dir', temp], check=True)
        archive = verify_bundle(Path(temp))
        old = folder / SERVER
        require(not old.exists() or sha(old) == sha(archive),
                'Архив CI был заменён. Сохраните прежний архив для отката и проверьте смену сборки.')
        for name in (SERVER, SERVER + '.sha256'):
            (Path(temp) / name).replace(folder / name)
    return verify_bundle(folder)


def server(op, path):
    sp.run(['bash', str(ROOT / 'server/firstvds/deploy-release.sh'), op, str(path)], check=True)


def same_release(before, current):
    def identity(row):
        return row['id'], row['tag_name'], {
            (name, obj['id'], obj['size'], obj.get('digest'))
            for name, obj in assets(row).items()
        }
    require(identity(before) == identity(current),
            'Набор вложений изменился, выпуск остановлен.')


def main(commit, tag, run_id, mode):
    require(re.fullmatch('[a-f0-9]{40}', commit) and re.fullmatch(r'desktop-v\d+\.\d+\.\d+', tag)
            and run_id.isdecimal() and mode in ('stage', 'publish'), 'Неверные параметры выпуска.')
    validate_refs(commit, tag)
    row = release(tag)
    dest = ROOT / 'artifacts' / tag
    download(row, dest / 'clients', commit)
    archive = get_server(run_id, dest / 'server', commit)
    print('Проверены установщики, исходники и поставка Ubuntu', dest, flush=True)
    if mode == 'stage':
        return
    if row['draft']:
        validate_refs(commit, tag)
        active = release(tag)
        same_release(row, active)
        require(active['draft'], 'Черновик был опубликован вручную во время проверки.')
        server('preflight', archive)
        server('deploy', archive)
    server('check', archive)
    validate_refs(commit, tag)
    current = release(tag)
    same_release(row, current)
    if current['draft']:
        require(row['draft'], 'Статус изменён вручную.')
        result = api('releases/' + str(row['id']), '--method', 'PATCH',
                     '-F', 'draft=false', '-f', 'make_latest=true')
        require(not result['draft'], 'Релиз остался в черновиках.')
    for i in range(10):
        latest = api('releases/latest')
        if latest['id'] == row['id']:
            break
        time.sleep(3)
    require(latest['tag_name'] == tag and not latest['draft'], 'Проверьте Latest в Releases.')
    same_release(row, latest)
    for name in ASSETS:
        print(assets(latest)[name]['browser_download_url'])
    print(latest['html_url'], commit, 'https://sim.quadro.team/', sep='\n')


if __name__ == '__main__':
    try:
        main(*sys.argv[1:])
    except (OSError, KeyError, ValueError, RuntimeError, tarfile.TarError, sp.CalledProcessError) as err:
        sys.exit('Публикация остановлена. ' + str(err))
