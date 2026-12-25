const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

// Test the real shell function with no access to hdiutil or mounted volumes.
test('DMG · retry only busy detach of our own mount, never force', () => {
  const script = readFileSync(join(__dirname,'../desktop-mac/scripts/package-mac.sh'),'utf8');
  const fn = script.match(/^detach_owned\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(fn);
  const probe = [
    'set -eu', 'work="/test dir"', 'mountpoint="$work/mounted"', 'attached=1',
    'code="$1"', 'busy="$2"', 'count=0', 'sleep() { echo "wait $1"; }',
    'hdiutil() { [[ $# == 2 && "$1" == detach && "$2" == "/test dir/mounted" ]] || exit 99; count=$((count+1)); if ((count<=busy)); then return "$code"; fi; return 0; }',
    fn, 'if [[ "$3" == other ]]; then mountpoint=/Volumes/Other; fi',
    'if detach_owned; then rc=0; else rc=$?; fi', 'echo "$rc $count $attached"',
  ].join('\n');
  for (const [err, busy, which, expected] of [
    [16,0,'own','0 1 0'], [16,1,'own','wait 1\n0 2 0'],
    [16,8,'own','wait 1\nwait 2\nwait 4\n16 4 1'],
    [31,1,'own','31 1 1'], [16,1,'other','1 0 1'],
  ]) {
    const result = spawnSync('bash',['-c',probe,'test',String(err),String(busy),which],
      {encoding:'utf8',windowsHide:true});
    assert.ifError(result.error);
    assert.equal(result.status,0,result.stderr);
    assert.equal(result.stdout.trim().replaceAll('\r\n','\n'),expected);
  }
});
