import { pathToFileURL } from 'node:url';
import { provisionCompose } from '../../tools/quadro-social-01/backend/db.mjs';

// Check effective permissions, including individual columns and grants via PUBLIC.
// The two restricted UPDATE grants must never become table-wide write access.
async function checkGrants(client) {
  const { rows } = await client.query(`
    WITH expected(tbl, permissions, updates) AS (VALUES
      ('quadro_meta.schema_migrations', ARRAY['SELECT'], ARRAY[]::text[]),
      ('social.installation', ARRAY['SELECT'], ARRAY[]::text[]),
      ('social.pilot_accounts', ARRAY['SELECT','INSERT'], ARRAY['password_record']),
      ('social.pilot_sessions', ARRAY['SELECT','INSERT','DELETE'], ARRAY[]::text[]),
      ('social.pilot_challenges', ARRAY['SELECT','INSERT','UPDATE','DELETE'], ARRAY[]::text[]),
      ('social.pilot_graph', ARRAY['SELECT'], ARRAY['body','revision'])
    )
    SELECT tbl FROM expected WHERE
      has_database_privilege(current_database(), 'CONNECT WITH GRANT OPTION')
      OR has_schema_privilege('quadro_meta', 'USAGE WITH GRANT OPTION')
      OR has_schema_privilege('social', 'USAGE WITH GRANT OPTION')
      OR EXISTS (SELECT FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE',
                                        'REFERENCES','TRIGGER','MAINTAIN']) p
        WHERE has_table_privilege(tbl,p) <> (p = ANY(permissions))
           OR has_table_privilege(tbl,p || ' WITH GRANT OPTION'))
      OR EXISTS (SELECT FROM pg_attribute a
        CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) p
        WHERE a.attrelid=tbl::regclass AND a.attnum>0 AND NOT a.attisdropped AND (
          has_column_privilege(tbl,a.attname,p) <>
            (p = ANY(permissions) OR (p='UPDATE' AND a.attname = ANY(updates)))
          OR has_column_privilege(tbl,a.attname,p || ' WITH GRANT OPTION')))
      OR EXISTS (SELECT FROM unnest(updates) col WHERE NOT has_column_privilege(tbl,col,'UPDATE'))
  `);
  if (rows.length) throw Error('Проверьте права quadro_app на таблицы и столбцы.');
}

export function migrateHosted(env) {
  return provisionCompose({
    adminPassword: env.DB_ADMIN_PASSWORD,
    appPassword: env.DB_APP_PASSWORD,
    backupConfirmed: env.DB_BACKUP_CONFIRMED === '1',
    checkGrants
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { version } = await migrateHosted(process.env);
    console.log('QUADRO · PostgreSQL 18 · схема ' + version + ' · права quadro_app проверены.');
  } catch (error) {
    // PostgreSQL diagnostics can contain SQL, bind parameters and connection details.
    console.error(error.code === 'BACKUP_REQUIRED'
      ? 'Нужна свежая резервная копия. Запустите обновление с созданием копии БД.'
      : 'Миграция QUADRO остановлена. Проверьте подключение, роли, права и историю миграций.');
    process.exitCode = 1;
  }
}
