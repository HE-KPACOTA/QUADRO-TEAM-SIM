import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toolsForMac } from '../brew.mjs';

const PG = '/opt/homebrew/opt/postgresql@18/bin';
const MAIL = '/opt/homebrew/opt/mailpit/bin/mailpit';
const BREW = '/opt/homebrew/bin/brew';
function fake() {
  const versions = new Map(), calls = [];
  function pg(dir, major = 18) {
    for (const name of ['postgres', 'initdb', 'pg_ctl', 'psql', 'pg_dump', 'pg_restore', 'pg_isready']) {
      versions.set(dir + '/' + name, name + ' (PostgreSQL) ' + major + '.2 (Homebrew)');
    }
  }
  const mail = file => versions.set(file, 'Flags: --listen --smtp --database --disable-version-check');
  return {
    platform: 'darwin', arch: 'arm64', node: '22.12.0', home: '/Users/Test User', uid: 501,
    path: ':/usr/bin:broken/path:/custom/with space', versions, pg, mail, calls,
    executable: file => versions.has(file),
    probe(file, args) {
      assert.deepEqual(args, [file === BREW ? '--prefix' : file.endsWith('/mailpit') ? '--help' : '--version']);
      return versions.get(file) || '';
    },
    install(brew, args, env) {
      calls.push(args);
      assert.equal(brew, BREW);
      assert.equal(args[0], 'install');
      assert.equal(env.HOMEBREW_NO_INSTALL_UPGRADE, '1');
      assert.equal(env.HOMEBREW_NO_AUTO_UPDATE, '1');
      if (args.includes('postgresql@18')) pg(PG);
      if (args.includes('mailpit')) mail(MAIL);
    }
  };
}

test('existing tools in PG.app, installer and PATH, no Homebrew required', async () => {
  for (const pgBin of ['/Applications/Postgres.app/Contents/Versions/18/bin',
    '/Library/PostgreSQL/18/bin','/custom/with space', '/Users/Test User/Applications/Postgres.app/Contents/Versions/latest/bin']) {
    const os = fake(), mailpit = '/custom/with space/mailpit';
    os.pg(pgBin);
    os.mail(mailpit);
    assert.deepEqual(await toolsForMac({install:true},os), {pgBin, mailpit});
    assert.equal(os.calls.length, 0);
  }
});
test('probe never installs, setup installs missing formulae once and rechecks', async () => {
  for (const missing of [['postgresql@18'],['mailpit'],['postgresql@18', 'mailpit']]) {
    const os = fake();
    os.versions.set(BREW, '/opt/homebrew');
    if (!missing.includes('postgresql@18')) os.pg(PG);
    if (!missing.includes('mailpit')) os.mail(MAIL);
    await assert.rejects(toolsForMac({},os), /social:setup/);
    assert.equal(os.calls.length, 0);
    for(let i=0;i<2;i++)assert.deepEqual(await toolsForMac({install:true},os),{pgBin:PG,mailpit:MAIL});
    assert.deepEqual(os.calls,[['install',...missing]]);
  }
});
test('rejects mixed or incomplete postgres and does not upgrade existing major', async () => {
  const os = fake(), bin = '/custom/with space';
  os.pg('/usr/bin',17); os.pg(bin); os.mail(MAIL);
  os.versions.set(bin+'/pg_restore','pg_restore (PostgreSQL) 19.0');
  await assert.rejects(toolsForMac({install:true},os),/brew.sh/);
  os.versions.delete(bin+'/pg_restore');
  os.versions.set(BREW,'/opt/homebrew');
  assert.equal((await toolsForMac({install:true},os)).pgBin,PG);
  assert.deepEqual(os.calls,[['install','postgresql@18']]);
});
test('native Apple Silicon and compatible Node required before install',async()=>{
  for(const off of [{platform:'linux'},{arch:'x64'},{node:'22.11.0'},{uid:0}]) {
    const os = Object.assign(fake(),off);
    os.versions.set(BREW,'/opt/homebrew');
    await assert.rejects(toolsForMac({install:true},os));
    assert.equal(os.calls.length,0);
  }
});
test('failed or incomplete installation cannot be reported as ready',async()=>{
  const os=fake();
  os.versions.set(BREW,'/opt/homebrew');
  os.install=()=>{throw Error('offline')};
  await assert.rejects(toolsForMac({install:true},os),/Homebrew/);
  os.install=()=>{};
  await assert.rejects(toolsForMac({install:true},os),/После установки/);
});
