#!/usr/bin/env node
/**
 * Guarded migration runner for the DEVELOPMENT Neon branch only (reads backend/.env.test).
 *
 *   node scripts/dev-migrate.mjs --migration <name>                      preflight (read-only, default)
 *   node scripts/dev-migrate.mjs --migration <name> --verify-only        verification only (read-only)
 *   node scripts/dev-migrate.mjs --migration <name> --execute --confirm-branch br-flat-scene-b3f7jcb4
 *
 * Guarantees: production is refused by env pin, hostname and server-reported ids; the named
 * migration must be the ONLY pending one and no migration may be failed/rolled back; the only
 * database-changing command is `prisma migrate deploy` (fixed argv, no shell). Never prints credentials.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { strictPgConfig } from '../src/lib/pgStrictTls.js';

const DEV = { branch: 'br-flat-scene-b3f7jcb4', endpoint: 'ep-shiny-fire-b3nfje3k', project: 'fancy-union-28873755' };
const PROD = { branch: 'br-ancient-snow-b3si0kwz', endpoint: 'ep-cold-hill-b3lffx1r' };
const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, '..');
const migrationsDir = path.resolve(backendDir, '..', 'prisma', 'migrations');
const stop = message => { console.error(`STOP: ${message}`); process.exit(1); };

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(`--${name}`); return i > -1 ? args[i + 1] : undefined; };
const known = new Set(['--migration', '--execute', '--verify-only', '--confirm-branch']);
for (const [i, a] of args.entries()) if (a.startsWith('--') && !known.has(a)) stop(`unknown option ${a}`); else if (!a.startsWith('--') && !['--migration', '--confirm-branch'].includes(args[i - 1])) stop('unexpected argument');
const migration = opt('migration');
if (!migration || !/^\d{14}_[a-z0-9_]+$/.test(migration) || !fs.existsSync(path.join(migrationsDir, migration, 'migration.sql'))) stop('--migration <existing migration directory name> is required');
const execute = args.includes('--execute'), verifyOnly = args.includes('--verify-only');
if (execute && verifyOnly) stop('choose --execute or --verify-only');
if (execute && opt('confirm-branch') !== DEV.branch) stop(`--execute requires --confirm-branch ${DEV.branch}`);

// --- static target checks (before any connection) ---
let env;
try { env = dotenv.parse(fs.readFileSync(path.join(backendDir, '.env.test'))); } catch { stop('backend/.env.test is required'); }
if (env.EXPECTED_NEON_BRANCH_ID !== DEV.branch) stop('EXPECTED_NEON_BRANCH_ID is not the development branch');
const endpointOf = value => { let h; try { h = new URL(value).hostname; } catch { stop('invalid database URL'); } if (!h.endsWith('.aws.neon.tech')) stop('unapproved database host'); return h.split('.')[0].replace(/-pooler$/, ''); };
for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
  const ep = endpointOf(env[key]);
  if (ep === PROD.endpoint) stop(`${key} points at PRODUCTION; refusing`);
  if (ep !== DEV.endpoint) stop(`${key} is not the development endpoint`);
}
const sqlBytes = fs.readFileSync(path.join(migrationsDir, migration, 'migration.sql'));
if (sqlBytes.includes(13) || sqlBytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))) stop('migration.sql must be LF without BOM');

async function withClient(fn) {
  const client = new pg.Client(strictPgConfig(env.DIRECT_URL, { connectionTimeoutMillis: 15000 }));
  await client.connect();
  try {
    const id = (await client.query("select current_setting('neon.branch_id',true) b, current_setting('neon.endpoint_id',true) e, current_setting('neon.project_id',true) p")).rows[0];
    if (id.b === PROD.branch || id.e === PROD.endpoint) stop('server reports PRODUCTION identity; refusing');
    if (id.b !== DEV.branch || id.e !== DEV.endpoint || id.p !== DEV.project) stop('server identity is not the development branch');
    return await fn(client, id);
  } finally { await client.end(); }
}

async function migrationState(client) {
  const local = fs.readdirSync(migrationsDir).filter(x => /^\d{14}_/.test(x)).sort();
  const rows = (await client.query('select migration_name, checksum, finished_at, rolled_back_at from _prisma_migrations order by started_at')).rows;
  const applied = new Set(rows.filter(r => r.finished_at && !r.rolled_back_at).map(r => r.migration_name));
  // Blocking: a failed attempt never resolved (neither finished nor rolled back). A rolled-back
  // attempt followed by a successful one is normal history and does not block.
  const bad = [...new Set(rows.filter(r => !r.finished_at && !r.rolled_back_at).map(r => r.migration_name))];
  // Every applied migration must match the local file byte-for-byte (Prisma sha256 checksum).
  const sha = name => { const f = path.join(migrationsDir, name, 'migration.sql'); return fs.existsSync(f) ? createHash('sha256').update(fs.readFileSync(f)).digest('hex') : null; };
  const drift = rows.filter(r => r.finished_at && !r.rolled_back_at && sha(r.migration_name) !== r.checksum).map(r => r.migration_name);
  return { local, bad, drift, applied, pending: local.filter(n => !applied.has(n)) };
}

async function verify(client) {
  if (migration === '20261224010000_retire_neon_login') {
    const { rows: [state] } = await client.query(`
      SELECT to_regclass('public.auth_sessions') IS NULL
         AND to_regclass('public.auth_challenges') IS NULL
         AND NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid='public.users'::regclass
                         AND attname='password_hash' AND NOT attisdropped)
         AND EXISTS (SELECT FROM pg_attribute WHERE attrelid='public.users'::regclass
                     AND attname='firebase_uid' AND NOT attisdropped)
         AND to_regclass('public.users_firebase_uid_key') IS NOT NULL
         AND to_regclass('public.firebase_deletion_jobs') IS NOT NULL AS ok`);
    console.log((state.ok ? 'PASS' : 'FAIL') + '  Legacy login removed and Firebase mapping retained');
    return state.ok;
  }
  if (migration === '20261223010000_firebase_deletion_jobs') {
    const { rows } = await client.query(`
      SELECT column_name, udt_name, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema='public' AND table_name='firebase_deletion_jobs'
      ORDER BY ordinal_position`);
    const pk = await client.query(`
      SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
      WHERE conrelid='public.firebase_deletion_jobs'::regclass AND contype='p'`);
    const ok = rows.length === 4 && rows.every((row, i) =>
      row.column_name === ['firebase_uid', 'created_at', 'next_attempt_at', 'attempts'][i] &&
      row.udt_name === ['text', 'timestamptz', 'timestamptz', 'int4'][i] &&
      row.is_nullable === 'NO' &&
      row.column_default === [null, 'CURRENT_TIMESTAMP', 'CURRENT_TIMESTAMP', '0'][i]
    ) && pk.rows[0]?.definition === 'PRIMARY KEY (firebase_uid)';
    console.log(`${ok ? 'PASS' : 'FAIL'}  Firebase deletion job columns, defaults and primary key`);
    return ok;
  }
  if (migration === '20261222120000_firebase_uid') {
    const { rows: [result] } = await client.query(`
      SELECT EXISTS (
        SELECT 1 FROM pg_attribute a
        JOIN pg_index i ON i.indrelid = a.attrelid AND i.indkey[0] = a.attnum
        WHERE a.attrelid = 'public.users'::regclass AND a.attname = 'firebase_uid'
          AND a.atttypid = 'text'::regtype AND NOT a.attnotnull AND NOT a.attisdropped
          AND i.indexrelid = to_regclass('public.users_firebase_uid_key')
          AND i.indisunique AND i.indisvalid AND i.indisready
          AND i.indnatts = 1 AND i.indpred IS NULL AND i.indexprs IS NULL
      ) AS ok`);
    console.log(`${result.ok ? 'PASS' : 'FAIL'}  users.firebase_uid nullable text with unique index`);
    return result.ok;
  }
  const col = (await client.query(`select data_type, is_nullable from information_schema.columns where table_schema='public' and table_name='recommendation_items' and column_name='activity_session_id'`)).rows[0];
  const fk = (await client.query(`select rc.delete_rule, rc.update_rule, ccu.table_name as ref_table, ccu.column_name as ref_col
    from information_schema.referential_constraints rc join information_schema.constraint_column_usage ccu on ccu.constraint_name=rc.constraint_name
    where rc.constraint_name='recommendation_items_activity_session_id_fkey'`)).rows[0];
  const idx = (await client.query(`select indexdef from pg_indexes where schemaname='public' and indexname='recommendation_items_activity_session_id_key'`)).rows[0];
  const checks = [
    ['column activity_session_id text NULL', col?.data_type === 'text' && col?.is_nullable === 'YES'],
    ['FK -> activity_sessions(id) ON DELETE SET NULL ON UPDATE CASCADE', fk?.ref_table === 'activity_sessions' && fk?.ref_col === 'id' && fk?.delete_rule === 'SET NULL' && fk?.update_rule === 'CASCADE'],
    ['partial UNIQUE index WHERE activity_session_id IS NOT NULL', /CREATE UNIQUE INDEX/.test(idx?.indexdef || '') && /WHERE \(activity_session_id IS NOT NULL\)/.test(idx?.indexdef || '')]
  ];
  for (const [label, ok] of checks) console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  return checks.every(([, ok]) => ok);
}

await withClient(async (client, id) => {
  console.log(`Target verified: ${id.b} / ${id.e} / ${id.p}`);
  const state = await migrationState(client);
  console.log(`Applied: ${state.applied.size}; pending: ${state.pending.join(', ') || 'none'}; unresolved failures: ${state.bad.join(', ') || 'none'}; checksum drift: ${state.drift.join(', ') || 'none'}`);
  if (state.bad.length) stop('a migration has an unresolved failed attempt; resolve manually');
  if (state.drift.length) stop('an applied migration differs from its local file');
  if (verifyOnly) { if (!state.applied.has(migration)) stop(`${migration} is not applied`); process.exitCode = (await verify(client)) ? 0 : 1; return; }
  if (state.applied.has(migration)) { console.log(`${migration} is already applied.`); process.exitCode = (await verify(client)) ? 0 : 1; return; }
  if (state.pending.length !== 1 || state.pending[0] !== migration) stop(`expected ONLY ${migration} to be pending`);
  if (!execute) { console.log('Preflight OK. Re-run with --execute --confirm-branch to apply.'); return; }
});

if (execute && !process.exitCode) {
  const bin = path.join(backendDir, 'node_modules', '.bin', process.platform === 'win32' ? 'prisma.cmd' : 'prisma');
  const result = spawnSync(bin, ['migrate', 'deploy', '--schema=../prisma/schema.prisma'], {
    cwd: backendDir, shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: env.DATABASE_URL, DIRECT_URL: env.DIRECT_URL }
  });
  // Print only prisma's migration lines, never the datasource URL.
  const out = `${result.stdout || ''}\n${result.stderr || ''}`.split(/\r?\n/).filter(l => /migration|Applying|applied|Error|P\d{4}/i.test(l) && !/postgres(ql)?:\/\//.test(l));
  console.log(out.join('\n'));
  if (result.status !== 0) stop('prisma migrate deploy failed; nothing was retried or rolled back');
  await withClient(async client => {
    const state = await migrationState(client);
    if (!state.applied.has(migration) || state.bad.length || state.drift.length) stop('migration not recorded as finished');
    process.exitCode = (await verify(client)) ? 0 : 1;
  });
}
