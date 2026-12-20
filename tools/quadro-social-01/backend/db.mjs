import pg from 'pg';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const sqlDir = new URL('./migrations/', import.meta.url);

function validate({admin, db}) {
  if (admin.user !== 'quadro_admin' || admin.database !== 'postgres' ||
      db.user !== 'quadro_app' || db.database !== 'quadro_sim' ||
      db.host !== '127.0.0.1' || admin.host !== db.host ||
      !Number.isInteger(admin.port) || admin.port < 1 || admin.port > 65535 ||
      db.port !== admin.port || db.password === admin.password ||
      [admin, db].some(c => typeof c.password !== 'string' || !c.password ||
        /[\r\n\0]/.test(c.password) || c.connectionString)) {
    throw Error('Нужны отдельные локальные реквизиты администратора и приложения QUADRO.');
  }
}
async function connect(conf, fn) {
  const c = new pg.Client({...conf, ssl:false, application_name:'quadro-infra', connectionTimeoutMillis:5000});
  try {
    await c.connect();
    await c.query("SET lock_timeout = '10s'");
    return await fn(c);
  } finally { await c.end().catch(()=>{}); }
}
async function transaction(c, fn) {
  await c.query('BEGIN');
  try {
    await fn();
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(()=>{});
    throw e;
  }
}
const adminDb = cfg => ({...cfg.admin, database:cfg.db.database});
const lock = c => c.query('SELECT pg_advisory_lock(170216, 1)');

async function ensureSafeRole(c) {
  const {rows:[r]} = await c.query(`SELECT rolcanlogin AND NOT
    (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
    AND NOT EXISTS (SELECT FROM pg_auth_members m WHERE m.member=r.oid)
    AND shobj_description(r.oid,'pg_authid')='QUADRO social runtime 01' AS ok
    FROM pg_roles r WHERE rolname='quadro_app'`);
  if (r && !r.ok) throw Error('Роль quadro_app чужая или имеет лишние права. Изменения отменены.');
  return Boolean(r);
}
async function ensureKnownDb(c) {
  const {rows:[r]}=await c.query(`SELECT pg_get_userbyid(datdba)='quadro_admin' AS ok
    FROM pg_database WHERE datname='quadro_sim'`);
  if (r && !r.ok) throw Error('У quadro_sim другой владелец. Настройка остановлена.');
  return Boolean(r);
}
async function assertEmptyOrManaged(c) {
  const {rows:[r]} = await c.query(`SELECT
    to_regclass('quadro_meta.schema_migrations') IS NOT NULL AS known,
    EXISTS(SELECT FROM pg_namespace WHERE nspname !~ '^pg_' AND nspname NOT IN ('information_schema','public'))
    OR EXISTS(SELECT FROM pg_class WHERE relnamespace='public'::regnamespace)
    OR EXISTS(SELECT FROM pg_proc WHERE pronamespace='public'::regnamespace)
    OR EXISTS(SELECT FROM pg_type WHERE typnamespace='public'::regnamespace) AS occupied`);
  if (!r.known && r.occupied) throw Error('В quadro_sim уже есть неизвестные объекты. Они сохранены.');
  return r.known;
}

// Locks live for the duration of a dedicated connection. CREATE DATABASE runs outside BEGIN.
export async function prepare(cfg) {
  validate(cfg);
  return bootstrap(cfg);
}

async function bootstrap(cfg, hosted) {
  await connect(cfg.admin, async c => {
    await lock(c);
    if (hosted) {
      const {rows:[r]} = await c.query("SELECT current_setting('server_version_num')::int / 10000 AS major");
      if (r.major !== 18) throw Error('Для сервера нужен PostgreSQL 18.');
    }
    const exists = await ensureKnownDb(c);
    if (exists) await connect(adminDb(cfg), async d => {
      if (await assertEmptyOrManaged(d)) {
        if (hosted) {
          // A look-alike view must not run as the database administrator.
          const {rows:[r]} = await d.query(`SELECT count(*)=2 AS owned
            FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE c.oid IN (to_regclass('quadro_meta.schema_migrations'),to_regclass('social.installation'))
              AND c.relkind='r' AND c.relowner=n.nspowner AND c.relowner='quadro_admin'::regrole`);
          if (!r.owned) throw Error('Не удалось подтвердить владельца служебных таблиц.');
        }
        const files = await sources();
        const old = await state(d,files,true);
        if (hosted && old.count < files.length) hosted.beforeUpdate();
      } else if (hosted) {
        const {rows:[r]} = await d.query(`SELECT shobj_description(oid, 'pg_database') AS label
          FROM pg_database WHERE datname=current_database()`);
        if (r.label !== 'QUADRO social runtime 01') throw Error('Неизвестная пустая база quadro_sim.');
      }
    });
    if (!(await ensureSafeRole(c))) await transaction(c, async () => {
      if (hosted) await c.query('SET LOCAL log_parameter_max_length=0; SET LOCAL log_parameter_max_length_on_error=0');
      await c.query("SET LOCAL password_encryption='scram-sha-256'");
      await c.query('CREATE ROLE quadro_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS');
      await c.query("COMMENT ON ROLE quadro_app IS 'QUADRO social runtime 01'");
      // Never interpolate a password into SQL sent from the client or into command arguments.
      await c.query("SELECT set_config('quadro.bootstrap_pass', $1, true)",[cfg.db.password]);
      await c.query(`DO $bootstrap$ BEGIN
        EXECUTE format('ALTER ROLE quadro_app PASSWORD %L',current_setting('quadro.bootstrap_pass'));
      END $bootstrap$`);
    });
    if (!exists) {
      await c.query("CREATE DATABASE quadro_sim OWNER quadro_admin TEMPLATE template0 ENCODING 'UTF8'");
      if (hosted) await c.query("COMMENT ON DATABASE quadro_sim IS 'QUADRO social runtime 01'");
    }
    await c.query(`REVOKE ALL ON DATABASE quadro_sim FROM PUBLIC;
      GRANT CONNECT ON DATABASE quadro_sim TO quadro_app`);
  });
  await connect(cfg.db,c => c.query('SELECT 1'));
}

async function sources() {
  const names = (await readdir(sqlDir)).filter(n=>n.endsWith('.sql')).sort();
  if (!names.length) throw Error('Нет SQL-миграций.');
  return Promise.all(names.map(async (name,i) => {
    const version = String(i+1).padStart(3,'0');
    if (!/^\d{3}_[a-z0-9_]+\.sql$/.test(name) || name.slice(0,3)!==version) {
      throw Error('Проверьте последовательность файлов миграций.');
    }
    const sql = await readFile(new URL(name,sqlDir),'utf8');
    return {name,version,sql,sha256:createHash('sha256').update(sql).digest('hex')};
  }));
}

async function state(c, files, allowPending=false) {
  const {rows} = await c.query(`SELECT version,name,sha256 FROM quadro_meta.schema_migrations ORDER BY version`);
  if (!rows.length || rows.some((r,i) => r.version!==files[i]?.version ||
      r.sha256!==files[i].sha256 || r.name!==files[i].name)) {
    throw Error('История БД отличается от SQL-файлов. Проверьте версию пакета и контрольные суммы.');
  }
  if (!allowPending && rows.length!==files.length) throw Error('Есть неприменённые миграции. Повторите настройку модуля.');
  const {rows:[installation]} = await c.query('SELECT id FROM social.installation WHERE singleton');
  if (!installation?.id) throw Error('Нет идентификатора установки.');
  return {version:rows.at(-1).version,installationId:installation.id,count:rows.length};
}
export async function readiness(pool) {
  return (await state(pool,await sources())).version;
}
export async function migrate(cfg) {
  validate(cfg);
  return applyMigrations(cfg, old => dump(cfg,old));
}

async function applyMigrations(cfg, beforeUpdate) {
  const files = await sources();
  return connect(adminDb(cfg), async c => {
    await lock(c);
    const known = await assertEmptyOrManaged(c);
    const old = known ? await state(c,files,true) : {count:0};
    if (old.count === files.length) return old.version;
    if (known) await beforeUpdate(old);
    await transaction(c, async () => {
      if (!known) await c.query(`
        REVOKE CREATE ON SCHEMA public FROM PUBLIC;
        CREATE SCHEMA quadro_meta AUTHORIZATION quadro_admin;
        REVOKE ALL ON SCHEMA quadro_meta FROM PUBLIC;
        CREATE TABLE quadro_meta.schema_migrations (
          version text PRIMARY KEY, name text NOT NULL UNIQUE, sha256 text NOT NULL,
          installed_at timestamptz NOT NULL DEFAULT current_timestamp
        );
        GRANT USAGE ON SCHEMA quadro_meta TO quadro_app;
        GRANT SELECT ON quadro_meta.schema_migrations TO quadro_app;
      `);
      for (const f of files.slice(old.count)) {
        await c.query(f.sql);
        await c.query('INSERT INTO quadro_meta.schema_migrations(version,name,sha256) VALUES ($1,$2,$3)',
          [f.version,f.name,f.sha256]);
      }
      await state(c,files);
    });
    return files.at(-1).version;
  });
}
export async function verify(cfg) {
  validate(cfg);
  return verifyRuntime(cfg);
}

async function verifyRuntime(cfg, checkGrants) {
  return connect(cfg.db, async c => {
    if (!await ensureSafeRole(c) || !await ensureKnownDb(c)) throw Error('Неверные роли PostgreSQL.');
    const {rows:[r]}=await c.query(`SELECT current_user='quadro_app' AND current_database()='quadro_sim'
      AND NOT has_database_privilege(current_database(),'CREATE,TEMP')
      AND NOT has_schema_privilege('social','CREATE')
      AND NOT has_schema_privilege('public','CREATE')
      AND NOT has_schema_privilege('quadro_meta','CREATE')
      AND NOT has_table_privilege('quadro_meta.schema_migrations','INSERT,UPDATE,DELETE,TRUNCATE')
      AND NOT has_table_privilege('social.installation','INSERT,UPDATE,DELETE,TRUNCATE') AS ok`);
    if (!r.ok) throw Error('Неверные права прикладной роли PostgreSQL.');
    if (checkGrants) await checkGrants(c);
    return state(c,await sources());
  });
}

// Separate entry point. Local commands still validate loopback and take their own dumps.
// No connection strings, overrides, or environment-supplied host names are accepted.
export async function provisionCompose({adminPassword, appPassword, backupConfirmed, checkGrants}) {
  if ([adminPassword,appPassword].some(p=>typeof p !== 'string' || !/^[a-f0-9]{64}$/i.test(p)) ||
      appPassword === adminPassword || typeof checkGrants !== 'function') {
    throw Error('Проверьте параметры миграции PostgreSQL.');
  }
  const endpoint = {host:'db',port:5432,options:'-c search_path=pg_catalog'};
  const cfg = {
    admin:{...endpoint,user:'quadro_admin',database:'postgres',password:adminPassword},
    db:{...endpoint,user:'quadro_app',database:'quadro_sim',password:appPassword}
  };
  function beforeUpdate() {
    if (backupConfirmed !== true) {
      throw Object.assign(Error('Сначала создайте резервную копию БД.'), {code:'BACKUP_REQUIRED'});
    }
  }
  await bootstrap(cfg,{beforeUpdate});
  await applyMigrations(cfg,beforeUpdate);
  return verifyRuntime(cfg,checkGrants);
}

async function cli(cfg,tool,target,args) {
  if (!isAbsolute(cfg.pgBin)) throw Error('Укажите полный путь к PostgreSQL.');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));
  let dir;
  try {
    if (target) {
      dir = await mkdtemp(join(tmpdir(),'quadro-pg-'));
      env.PGPASSFILE=join(dir,'pgpass');
      env.PGCONNECT_TIMEOUT='5';
      const p=cfg.admin;
      const line=[p.host,p.port,target,p.user,p.password].map(v=>String(v).replace(/[\\:]/g,'\\$&')).join(':');
      await writeFile(env.PGPASSFILE,line+'\n',{mode:0o600,flag:'wx'});
      args=['-h',p.host,'-p',String(p.port),'-U',p.user,'-w','-d',target,...args];
    }
    await exec(join(cfg.pgBin,tool),args,{env,timeout:300000,maxBuffer:8*1024*1024});
  } catch (e) {
    throw Error(tool+' завершился с ошибкой ('+(e.code||e.signal||'I/O')+'). Проверьте полномочия, версию PostgreSQL и место на диске.');
  } finally {
    if (dir) await rm(dir,{recursive:true,force:true});
  }
}
async function digest(file) {
  const sha=createHash('sha256');
  for await (const chunk of createReadStream(file)) sha.update(chunk);
  return sha.digest('hex');
}
async function dump(cfg,proof) {
  if (!isAbsolute(cfg.backupDir)) throw Error('Укажите абсолютный путь к резервным копиям.');
  await mkdir(cfg.backupDir,{recursive:true,mode:0o700});
  const dir=await lstat(cfg.backupDir);
  if (!dir.isDirectory() || (dir.mode & 0o077)!==0) throw Error('Для резервных копий нужен личный каталог с правами 0700.');
  const file=join(cfg.backupDir,'quadro-'+new Date().toISOString().replaceAll(':','-')+'-'+randomUUID()+'.dump');
  const temp=await mkdtemp(join(cfg.backupDir,'.partial-'));
  const part=join(temp,'quadro.dump');
  try {
    await cli(cfg,'pg_dump',cfg.db.database,['--format=custom','--file',part]);
    await chmod(part,0o600);
    await cli(cfg,'pg_restore',null,['--list',part]);
    const receipt={...proof,file:basename(file),sha256:await digest(part),createdAt:new Date().toISOString()};
    await writeFile(part+'.json',JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});
    await rename(part,file);
    await rename(part+'.json',file+'.json');
    return file;
  } finally { await rm(temp,{recursive:true,force:true}); }
}
export async function backup(cfg) {
  validate(cfg);
  return connect(adminDb(cfg),async c=>{
    await lock(c);
    return dump(cfg,await state(c,await sources(),true));
  });
}
export async function rehearse(cfg,file) {
  validate(cfg);
  if (!isAbsolute(file)||dirname(file)!==resolve(cfg.backupDir)||!/^quadro-[\da-fTZ.\-]+\.dump$/.test(basename(file))) {
    throw Error('Проверять можно только локальные копии QUADRO.');
  }
  for(const path of [cfg.backupDir,file,file+'.json']) {
    const s=await lstat(path);
    if ((path===cfg.backupDir ? !s.isDirectory() : !s.isFile()) ||
        (s.mode & 0o077)!==0 || s.uid!==process.getuid()) throw Error('Недопустимый источник резервной копии.');
  }
  const proof=JSON.parse(await readFile(file+'.json','utf8'));
  if (proof.file!==basename(file)||proof.sha256!==await digest(file)) throw Error('Контрольная сумма резервной копии не совпадает.');
  const target='quadro_rehearsal_'+randomUUID().replaceAll('-','');
  return connect(cfg.admin,async c=>{
    await c.query('CREATE DATABASE '+target+' TEMPLATE template0');
    try {
      await c.query('REVOKE ALL ON DATABASE '+target+' FROM PUBLIC');
      await cli(cfg,'pg_restore',target,['--single-transaction','--exit-on-error',file]);
      const restored=await connect({...cfg.admin,database:target},async d=>state(d,await sources(),true));
      if (restored.version!==proof.version||restored.installationId!==proof.installationId) throw Error('Восстановленная схема не совпадает с исходной.');
      return restored;
    } finally {
      // Only after our CREATE succeeds. Never drop another database or force-disconnect users.
      await c.query('DROP DATABASE '+target);
    }
  });
}

