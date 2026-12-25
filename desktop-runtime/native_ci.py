"""Bind a tag to the two tested products of a single push to main."""
from pathlib import Path
import re
import subprocess as sp
import sys
import tempfile

from publish import api, ASSETS, REPO, ROOT, SOURCES, require

PLATFORMS = ('macos-15', 'windows-2025')


def artifacts(commit, run_id):
    require(re.fullmatch('[a-f0-9]{40}', commit) and run_id.isdecimal(), 'Неверный SHA или номер Actions.')
    endpoint = 'actions/runs/' + run_id
    info = api(endpoint)
    require((info['head_sha'], info['head_branch'], info['event'], info['conclusion'],
             info['path'], info['head_repository']['full_name']) ==
            (commit, 'main', 'push', 'success', '.github/workflows/desktop.yml', REPO),
            'Ожидается успешная нативная сборка main этого же коммита.')
    expected = ['desktop-' + platform + '-' + commit for platform in PLATFORMS]
    result = api(endpoint + '/artifacts?per_page=100')
    files = result['artifacts']
    require(result['total_count'] == len(files) == len(expected) and
            sorted(f['name'] for f in files) == sorted(expected) and
            all(not f['expired'] and f['size_in_bytes'] > 0 for f in files),
            'Нужны оба действующих артефакта Mac и Windows для текущего коммита.')
    return expected


def collect(commit, run_id, names):
    # This runs only on the fresh tag runner, before creating the draft.
    dest = ROOT / 'artifacts'
    dest.mkdir(exist_ok=True)
    require(not dest.is_symlink() and not any(dest.iterdir()), 'Каталог выдачи не пуст.')
    with tempfile.TemporaryDirectory(dir=ROOT) as temp:
        for index, name in enumerate(names):
            directory = Path(temp) / PLATFORMS[index]
            sp.run(['gh','run','download',run_id,'-R',REPO,'--name',name,'--dir',str(directory)],check=True)
            installer = ASSETS[index]
            wanted = {installer, installer + '.sha256', SOURCES[index], 'build-commit.txt'}
            require({p.name for p in directory.iterdir()} == wanted and
                    all(p.is_file() and not p.is_symlink() and p.stat().st_size for p in directory.iterdir()),
                    'Неожиданный состав ' + name)
            require((directory / 'build-commit.txt').read_text().strip() == commit, 'Другой коммит ' + name)
            for filename in wanted - {'build-commit.txt'}:
                (directory / filename).rename(dest / filename)


def main(action, commit, run_id):
    require(action in ('check', 'collect'), 'Проверьте режим проверки клиентов.')
    names = artifacts(commit, run_id)
    if action == 'collect':
        collect(commit, run_id, names)
    print('Проверены артефакты macOS и Windows', commit, run_id, flush=True)


if __name__ == '__main__':
    try:
        main(*sys.argv[1:])
    except (OSError, KeyError, ValueError, RuntimeError, sp.CalledProcessError) as err:
        sys.exit('Остановка проверки клиентов. ' + str(err))
