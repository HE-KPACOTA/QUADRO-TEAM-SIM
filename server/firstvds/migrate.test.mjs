import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { promisify } from 'node:util';
import { migrateHosted } from './migrate.mjs';
import { migrate, prepare, verify } from '../../tools/quadro-social-01/backend/db.mjs';

const pg = createRequire(new URL('../../tools/quadro-social-01/backend/package.json', import.meta.url))('pg');
const password = () => randomBytes(32).toString('hex');
const env = { DB_ADMIN_PASSWORD: password(), DB_APP_PASSWORD: password() };

test('Compose credentials are separate and local tools do not accept db:5432', async () => {
  for (const bad of [undefined, '', password().slice(1), 'g'.repeat(64), env.DB_ADMIN_PASSWORD]) {
    await assert.rejects(migrateHosted({ ...env, DB_APP_PASSWORD: bad }), /параметры/);
  }
  const admin = { host: 'db', port: 5432, user: 'quadro_admin', database: 'postgres', password: password() };
  const db = { ...admin, user: 'quadro_app', database: 'quadro_sim', password: password() };
  for (const fn of [prepare, migrate, verify]) await assert.rejects(fn({ admin, db }), /локальные/);
});

// PG_BIN must point to a PostgreSQL 18 installation. No existing cluster is used.
// The temporary cluster listens only on loopback and both roles authenticate using SCRAM.
test('PostgreSQL 18 · bootstrap, update, permissions and integrity', {
  skip: !process.env.PG_BIN && 'Set PG_BIN to the PostgreSQL 18 bin directory'
}, async t => {
  const root = await mkdtemp('/tmp/quadro-firstvds-');
  const data = join(root, 'data');
  const pwfile = join(root, 'pwfile');
  const exec = promisify(execFile);
  const run = (bin, ...args) => exec(join(process.env.PG_BIN, bin), ['-D', data, ...args]);
  let started = false;
  t.after(async () => {
    if (started) await run('pg_ctl', '-m', 'fast', '-w', 'stop');
    await rm(root, { force: true, recursive: true });
  });
  await writeFile(pwfile, env.DB_ADMIN_PASSWORD + '\n', { mode: 0o600 });
  await run('initdb', '--no-sync', '--no-locale', '-E', 'UTF8', '--auth=scram-sha-256',
    '--pwfile', pwfile, '-U', 'quadro_admin');
  await rm(pwfile);
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  await run('pg_ctl', '-l', join(root, 'log'), '-o', "-h 127.0.0.1 -k '' -c log_statement=all -p " + port, '-w', 'start');
  started = true;

  const original = pg.Client.prototype.connect;
  t.mock.method(pg.Client.prototype, 'connect', function (...args) {
    assert.equal(this.host, 'db');
    assert.equal(this.port, 5432);
    this.host = '127.0.0.1';
    this.port = port;
    return original.apply(this, args);
  });
  async function sql(statement, database = 'quadro_sim') {
    const client = new pg.Client({ host: 'db', port: 5432, user: 'quadro_admin', database,
      password: env.DB_ADMIN_PASSWORD, ssl: false });
    try {
      await client.connect();
      return (await client.query(statement)).rows;
    } finally { await client.end(); }
  }

  const [proof, concurrent] = await Promise.all([migrateHosted(env), migrateHosted(env)]);
  assert.deepEqual(concurrent, proof);
  assert.equal(proof.version, '002');
  assert.equal(proof.count, 2);
  assert.deepEqual(await migrateHosted(env), proof);
  await assert.rejects(migrateHosted({ ...env, DB_APP_PASSWORD: password() }), { code: '28P01' });
  await sql('GRANT UPDATE (email) ON social.pilot_accounts TO quadro_app');
  await assert.rejects(migrateHosted(env), /права/);
  await sql('REVOKE UPDATE (email) ON social.pilot_accounts FROM quadro_app');
  await sql("UPDATE quadro_meta.schema_migrations SET sha256='bad' WHERE version='002'");
  await assert.rejects(migrateHosted({ ...env, DB_BACKUP_CONFIRMED: '1' }), /История БД/);

  // Recreate the 001-only state in this disposable cluster.
  await sql(`DROP TABLE social.pilot_sessions, social.pilot_accounts, social.pilot_graph,
      social.pilot_challenges;
    DELETE FROM quadro_meta.schema_migrations WHERE version='002'`);
  for (const flag of [undefined, '0', 'true']) {
    await assert.rejects(migrateHosted({ ...env, DB_BACKUP_CONFIRMED: flag }), { code: 'BACKUP_REQUIRED' });
  }
  assert.deepEqual(await sql('SELECT version FROM quadro_meta.schema_migrations'), [{ version: '001' }]);
  const confirmed = { ...env, DB_BACKUP_CONFIRMED: '1' };
  await sql('CREATE TABLE social.pilot_graph (unrelated int)');
  await assert.rejects(migrateHosted(confirmed), { code: '42P07' });
  assert.deepEqual(await sql("SELECT to_regclass('social.pilot_accounts') AS missing"), [{ missing: null }]);
  assert.deepEqual(await sql('SELECT version FROM quadro_meta.schema_migrations'), [{ version: '001' }]);
  await sql('DROP TABLE social.pilot_graph');
  assert.deepEqual(await migrateHosted(confirmed), proof);
  await sql('ALTER DATABASE quadro_sim RENAME TO previous', 'postgres');
  await sql('CREATE DATABASE quadro_sim', 'postgres');
  await assert.rejects(migrateHosted(env), /пустая база/);
  await sql('CREATE TABLE public.foreign_data AS SELECT 42 AS value');
  await assert.rejects(migrateHosted(env), /неизвестные объекты/);
  assert.deepEqual(await sql('SELECT value FROM public.foreign_data'), [{ value: 42 }]);
  await sql('CREATE SCHEMA quadro_meta; CREATE VIEW quadro_meta.schema_migrations AS SELECT 1');
  await assert.rejects(migrateHosted(confirmed), /служебных таблиц/);
  const log = await readFile(join(root, 'log'), 'utf8');
  assert.ok(log.includes('CREATE ROLE quadro_app'));
  for (const secret of Object.values(env)) assert.ok(!log.includes(secret));
});
