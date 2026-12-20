import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { readiness, prepare, rehearse } from './db.mjs';

const migration = '001_infrastructure.sql';
const sql = await readFile(new URL('./migrations/'+migration,import.meta.url));
const row = {name:migration,version:'001',sha256:createHash('sha256').update(sql).digest('hex')};
const second='002_pilot.sql';
const rowTwo={name:second,version:'002',sha256:createHash('sha256').update(await readFile(new URL('./migrations/'+second,import.meta.url))).digest('hex')};
const mockPool = (rows, installation=true) => ({
  async query(statement) {
    if (statement.includes('quadro_meta.schema_migrations')) return {rows};
    assert.match(statement,/FROM social.installation/);
    return {rows:installation ? [{id:'test'}]:[]};
  }
});

test('readiness requires both applied migration and installation row',async()=>{
  assert.equal(await readiness(mockPool([row,rowTwo])),'002');
  await assert.rejects(readiness(mockPool([row])),/миграции/);
  await assert.rejects(readiness(mockPool([row,rowTwo],false)),/идентификатора/);
});
test('migration ledger is checked against the local SQL including version, name and checksum', async () => {
  for (const bad of [[],[row,{...row,version:'002'}],[{...row,version:'003'}],
    [{...row,name:'000.sql'}],[{...row,sha256:'changed'}]]) {
    await assert.rejects(readiness(mockPool(bad)),/История БД/);
  }
});
const admin={host:'127.0.0.1',port:55432,database:'postgres',user:'quadro_admin',password:'admin-placeholder'};
const db={...admin,database:'quadro_sim',user:'quadro_app',password:'app-placeholder'};
test('never target remote, administrative or non-QUADRO database settings',async()=>{
  for (const patch of [{host:'192.0.2.1'},{port:5432},{database:'other'},{user:'quadro_admin'},
    {connectionString:'postgres://example.org'},{password:admin.password},{password:'unsafe\nvalue'}]) {
    await assert.rejects(prepare({db:{...db,...patch},admin}),/локальные реквизиты/);
  }
});
test('restore rehearsal refuses non-project paths before launching any process',async()=>{
  for (const file of ['quadro-01.dump','/tmp/other/quadro-02.dump','/tmp/quadro/stray.dump']) {
    await assert.rejects(rehearse({db,admin,backupDir:'/tmp/quadro'},file),/локальные копии/);
  }
});
