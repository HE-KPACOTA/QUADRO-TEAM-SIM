"""Offline publication checks. Run with python3 -B desktop-runtime/publish_test.py after firstvds:pack."""
from contextlib import ExitStack, redirect_stdout
from copy import deepcopy
from io import BytesIO, StringIO
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

import publish as pub

SHA = 'a' * 40
TAG = 'desktop-v1.4.1'
RUN = '2255'


def fixture(root, stale=False):
    """Minimal binary headers and source tree for the format checks, never executable."""
    dmg, exe = pub.ASSETS
    (root / dmg).write_bytes(bytes(1024 * 1024) + b'koly' + bytes(508))
    (root / exe).write_bytes(b'MZ' + bytes(1024 * 1024))
    for name in pub.SOURCES:
        with tarfile.open(root / name, 'w:gz') as archive:
            files = dict.fromkeys(('metadata.json', 'bf/file', 'ofs/file', 'am32/LICENSE'), b'{}')
            for path in pub.RECIPES:
                files['build/' + path] = (pub.ROOT / 'tools/betaflight' / path).read_bytes()
            if stale and name == 'QUADRO-sources-win.tar.gz':
                files['build/paths.mjs'] = files['build/paths.mjs'].replace(b'core.eol=lf', b'core.eol=xx')
            for path, data in files.items():
                info = tarfile.TarInfo('./' + path)
                info.size = len(data)
                archive.addfile(info, BytesIO(data))
    for name in pub.ASSETS:
        (root / (name + '.sha256')).write_text(pub.sha(root / name) + '  ' + name + '\n')
    (root / pub.COMMIT).write_text(SHA + '\n')
    (root / pub.SUMS).write_text(''.join(pub.sha(p) + '  ' + p.name + '\n' for p in root.iterdir()))
    return dict(id=19, tag_name=TAG, prerelease=False, draft=True, html_url='https://example.invalid/',
                assets=[dict(id=i, name=p.name, state='uploaded', size=p.stat().st_size,
                             digest='sha256:' + pub.sha(p), browser_download_url='https://example.invalid/' + p.name)
                        for i, p in enumerate(sorted(root.iterdir()), start=1)])


class OfflineCase(unittest.TestCase):
    def setUp(self):
        self.stack = ExitStack()
        self.addCleanup(self.stack.close)
        # Unexpected external commands must fail even if the script changes later.
        self.run_cmd = self.stack.enter_context(patch.object(pub.sp, 'run', side_effect=AssertionError))
        self.stack.enter_context(patch.object(pub.sp, 'check_output', side_effect=AssertionError))
        self.folder = Path(self.stack.enter_context(tempfile.TemporaryDirectory()))


class Checksums(OfflineCase):
    def test_server_archive(self):
        folder = pub.ROOT / 'artifacts'
        self.assertEqual(pub.verify_bundle(folder), folder / pub.SERVER)
        (self.folder / pub.SERVER).write_bytes(b'changed')
        (self.folder / (pub.SERVER + '.sha256')).write_text('0' * 64 + '  ' + pub.SERVER)
        with self.assertRaisesRegex(RuntimeError, 'SHA-256'):
            pub.verify_bundle(self.folder)

    def test_cache_and_tamper(self):
        row = fixture(self.folder)
        pub.download(row, self.folder, SHA)
        self.run_cmd.assert_not_called()
        items = pub.assets(row)
        with self.assertRaisesRegex(RuntimeError, 'коммит'):
            pub.verify_files(self.folder, items, 'b' * 40)
        exe = pub.ASSETS[1]
        with (self.folder / exe).open('r+b') as handle:
            handle.seek(10)
            handle.write(b'X')
        with self.assertRaisesRegex(RuntimeError, 'digest'):
            pub.verify_files(self.folder, items, SHA)
        del items[exe]['digest']
        with self.assertRaisesRegex(RuntimeError, 'суммы'):
            pub.verify_files(self.folder, items, SHA)

    def test_stale_windows_recipe_even_when_checksums_match(self):
        items = pub.assets(fixture(self.folder, stale=True))
        with self.assertRaisesRegex(RuntimeError, 'win.tar.gz.*paths.mjs'):
            pub.verify_files(self.folder, items, SHA)

    def test_duplicate_or_missing_asset(self):
        row = fixture(self.folder)
        item = row['assets'].pop()
        with self.assertRaises(RuntimeError):
            pub.assets(row)
        row['assets'].extend((item, item))
        with self.assertRaises(RuntimeError):
            pub.assets(row)

    def test_wrong_ci_commit(self):
        run = dict(head_sha='b' * 40, head_branch='main', event='push', conclusion='success',
                   path='.github/workflows/deploy.yml', head_repository={'full_name': pub.REPO})
        with patch.object(pub, 'api', return_value=run), self.assertRaisesRegex(RuntimeError, 'CI'):
            pub.get_server(RUN, self.folder, SHA)
        self.run_cmd.assert_not_called()


class Rollout(OfflineCase):
    def setUp(self):
        super().setUp()
        self.stack.enter_context(redirect_stdout(StringIO()))
        self.row = fixture(self.folder)
        self.ops = []
        self.failure = None
        self.stack.enter_context(patch.object(pub, 'api', self.api))
        self.stack.enter_context(patch.object(pub, 'server', self.server))
        self.download = self.stack.enter_context(patch.object(pub, 'download'))
        self.archive = self.folder / pub.SERVER
        self.get_server = self.stack.enter_context(patch.object(pub, 'get_server', return_value=self.archive))

    def api(self, endpoint, *args):
        if endpoint in ('commits/main', 'commits/' + TAG):
            return {'sha': SHA}
        if endpoint == 'releases?per_page=100':
            return [deepcopy(self.row)]
        if endpoint == 'releases/19':
            self.assertEqual(args, ('--method', 'PATCH', '-F', 'draft=false', '-f', 'make_latest=true'))
            self.ops.append('PATCH')
            self.row['draft'] = False
        elif endpoint != 'releases/latest':
            self.fail(endpoint)
        return deepcopy(self.row)

    def server(self, op, archive):
        self.assertEqual(archive, self.archive)
        self.ops.append(op)
        if op == self.failure:
            raise pub.sp.CalledProcessError(1, op)
        if op == 'check' and self.failure == 'replaced':
            self.row['assets'][0]['id'] += 100

    def test_stage_downloads_both_without_deploy_or_release(self):
        pub.main(SHA, TAG, RUN, 'stage')
        dest = pub.ROOT / 'artifacts' / TAG
        self.download.assert_called_once_with(self.row, dest / 'clients', SHA)
        self.get_server.assert_called_once_with(RUN, dest / 'server', SHA)
        self.assertEqual(self.ops, [])
        self.assertTrue(self.row['draft'])

    def test_publish_then_retry(self):
        pub.main(SHA, TAG, RUN, 'publish')
        self.assertEqual(self.ops, ['preflight', 'deploy', 'check', 'PATCH'])
        self.ops.clear()
        pub.main(SHA, TAG, RUN, 'publish')
        self.assertEqual(self.ops, ['check'])

    def test_server_failure_leaves_draft(self):
        steps = ['preflight', 'deploy', 'check']
        for index, step in enumerate(steps):
            with self.subTest(step=step):
                self.ops.clear()
                self.failure = step
                with self.assertRaises(pub.sp.CalledProcessError):
                    pub.main(SHA, TAG, RUN, 'publish')
                self.assertEqual(self.ops, steps[:index + 1])
                self.assertTrue(self.row['draft'])

    def test_replaced_attachment_stops_publish(self):
        self.failure = 'replaced'
        with self.assertRaisesRegex(RuntimeError, 'вложений'):
            pub.main(SHA, TAG, RUN, 'publish')
        self.assertTrue(self.row['draft'])
        self.assertNotIn('PATCH', self.ops)


if __name__ == '__main__':
    unittest.main()
