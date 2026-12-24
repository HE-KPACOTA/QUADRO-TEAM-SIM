"""Generate a standalone server folder from the built client and selected backend files."""
import hashlib
import io
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile

root = Path(__file__).resolve().parents[2]
dest = root / 'artifacts' / 'QUADRO-FirstVDS.tar.gz'
base = 'quadro-firstvds/'
members = {}
# Never copy private scratch files from a developer's checkout into the image.
tracked = None
if (root / '.git').exists():
    tracked = set(subprocess.check_output(['git', 'ls-files', '-z'], cwd=root).decode().split('\0'))


def add(name, data=None, mode=0o644):
    path = root / name
    if (path.resolve() != path or '..' in Path(name).parts or name.startswith('/')
            or name in members or '\n' in name or '\\' in name):
        raise SystemExit('Unsafe or duplicate path ' + name)
    obj = data if data is not None else path
    body = obj if isinstance(obj, bytes) else path.read_bytes()
    members[name] = (obj, hashlib.sha256(body).hexdigest(), len(body), mode)


def select(path, exts):
    for p in sorted((root / path).rglob('*')):
        name = p.relative_to(root)
        if 'node_modules' in name.parts or '__pycache__' in name.parts:
            continue
        if p.name in {'.gitignore', '.DS_Store'} or p.name.startswith('._'):
            continue
        if p.is_symlink() or any(part.startswith('.') for part in name.parts):
            raise SystemExit('Unexpected path ' + str(name))
        if tracked is not None and path != 'dist' and name.as_posix() not in tracked:
            continue
        if not p.is_file() or '.test.' in p.name:
            continue
        if p.suffix.lower() not in exts:
            if path == 'dist':
                raise SystemExit('Inspect new public asset before adding it to pack.py: ' + str(name))
            continue
        add(name.as_posix())


def build():
    if not (root / 'dist/index.html').is_file():
        raise SystemExit('Run npm run firstvds:pack in the repository.')
    for f in ('package.json', 'package-lock.json'):
        add(f)
    select('dist', {'.html','.js','.css','.wasm','.jpg','.webp','.avif','.png','.jpeg','.ico','.svg',
                    '.mp4','.wav','.webm','.woff','.woff2','.ttf','.otf','.ogg','.mp3','.bmp','.json',
                    '.glb','.gltf','.bin','.m4a','.opus','.hdr','.ktx2','.mcm'})
    select('src', {'.js','.mjs','.json'})
    select('map-editor/src',{'.js'})
    select('tools/betaflight',{'.mjs','.json','.rs'})
    select('tools/quadro-social-01/backend',{'.mjs','.json','.sql'})
    for f in ['Api.Dockerfile','Flight.Dockerfile','Caddyfile','compose.yml','tls-ip.caddy','tls-dns.caddy',
              'api.mjs','migrate.mjs','flight.mjs','proxy.mjs','health.mjs','mail-check.mjs','ops.sh',
              'configure.py','README.md','dockerignore']:
        add('server/firstvds/' + f)
    add('.dockerignore', (root / 'server/firstvds/dockerignore').read_bytes())
    add('qts', b'#!/usr/bin/env bash\nset -eu\ncd "$(dirname "$0")"\nexec bash server/firstvds/ops.sh "$@"\n', 0o755)
    def sums():
        return ''.join(f'{v[1]}  {name}\n' for name,v in sorted(members.items())).encode()
    add('RELEASE', (hashlib.sha256(sums()).hexdigest()[:16] + '\n').encode())
    add('SHA256SUMS', sums())
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=dest.parent) as tmp:
        with tarfile.open(fileobj=tmp, mode='w:gz', compresslevel=5) as tar:
            for name,(obj,digest,size,mode) in sorted(members.items()):
                body = obj if isinstance(obj,bytes) else obj.read_bytes()
                if hashlib.sha256(body).hexdigest()!=digest:
                    raise SystemExit('File changed during packaging: ' + name)
                t = tarfile.TarInfo(base + name)
                t.size, t.mode = size, mode
                tar.addfile(t,io.BytesIO(body))
        tmp.flush()
        with tarfile.open(tmp.name) as tar:
            if set(tar.getnames()) != {base + f for f in members}:
                raise SystemExit('Archive verification failed')
        with open(tmp.name,'rb') as src, open(str(dest)+'.new','wb') as out:
            h = hashlib.sha256()
            for chunk in iter(lambda: src.read(1048576), b''):
                h.update(chunk)
                out.write(chunk)
        os.replace(str(dest)+'.new',dest)
        Path(str(dest)+'.sha256').write_text(h.hexdigest() + '  ' + dest.name + '\n')
    print(f'{len(members)} files · {dest} · SHA-256 {h.hexdigest()}')


if __name__ == '__main__':
    build()
