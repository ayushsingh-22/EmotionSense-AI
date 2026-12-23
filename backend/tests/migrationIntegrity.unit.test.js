import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const migrations=path.join(root,'prisma/migrations');
const original={
  '20260923032421_init':'99889bdb34d50b0de97a17e25d926b0947dc4c1c9e4d42297158e3640d47ef9f',
  '20261012181122_add_wellbeing_v2':'d4657ac71f55ab0b81e960ae645f0bbfedc0ab331cf022fbb4307d646f29bcc7',
  '20261014120000_add_auth_identities':'99c5fdb6c09edfc3add368fc3eb108bfd4dcf03407b464485f0280a5eaefb384',
  '20261016120000_add_auth_link_challenges':'475bce9c7ddea4a616c13e7d11fb74da1469db52f08916fb858b3cd1a5f8dd5f'
};
for(const [name,expected] of Object.entries(original))test(`applied migration checksum remains unchanged: ${name}`,()=>{
  assert.equal(createHash('sha256').update(fs.readFileSync(path.join(migrations,name,'migration.sql'))).digest('hex'),expected);
});
test('the original migrations retain their order and later migrations follow',()=>{
  const dirs=fs.readdirSync(migrations).filter(x=>/^\d{14}_/.test(x)).sort();assert.deepEqual(dirs.slice(0,4),Object.keys(original));
});
test('migration SQL files use LF line endings',()=>{
  for(const name of fs.readdirSync(migrations).filter(x=>/^\d{14}_/.test(x))){const bytes=fs.readFileSync(path.join(migrations,name,'migration.sql'));assert.ok(!bytes.includes(13));assert.ok(!bytes.subarray(0,3).equals(Buffer.from([0xef,0xbb,0xbf])))}
});
test('git attributes pin migration files to LF',()=>{
  const attributes=fs.readFileSync(path.join(root,'.gitattributes'),'utf8').split(/\r?\n/).map(s=>s.trim());assert.ok(attributes.includes('prisma/migrations/**/migration.sql text eol=lf'));assert.ok(attributes.includes('prisma/migrations/migration_lock.toml text eol=lf'));
});
test('case-insensitive user email uniqueness retains its guarded migration',()=>{
  const sql=fs.readFileSync(path.join(migrations,'20261014120000_add_auth_identities','migration.sql'),'utf8');assert.match(sql,/CREATE UNIQUE INDEX "users_email_lower_key" ON "users"\(lower\("email"\)\)/);assert.ok(sql.indexOf('RAISE EXCEPTION')<sql.indexOf('CREATE UNIQUE INDEX "users_email_lower_key"'));
});
test('session link migration matches the recorded development checksum', () => {
  const bytes = fs.readFileSync(path.join(migrations, '20261129120000_recommendation_item_session', 'migration.sql'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), 'e1b7cb29f018129dbbdd7f1e7fc567aa90d7f8e5565b7e2fd4c64762021a4a25');
});

test('recommendation session-link migration: nullable FK with SET NULL and a partial unique index, in one guarded transaction', () => {
  const sql = fs.readFileSync(path.join(migrations, '20261129120000_recommendation_item_session', 'migration.sql'), 'utf8');
  assert.match(sql, /ALTER TABLE "recommendation_items" ADD COLUMN "activity_session_id" TEXT;/);
  assert.match(sql, /REFERENCES "activity_sessions"\("id"\)\s+ON DELETE SET NULL ON UPDATE CASCADE/);
  assert.match(sql, /CREATE UNIQUE INDEX "recommendation_items_activity_session_id_key"\s+ON "recommendation_items"\("activity_session_id"\) WHERE "activity_session_id" IS NOT NULL;/);
  assert.ok(sql.indexOf("lock_timeout') <> '5s'") < sql.indexOf('ALTER TABLE'), 'transaction guard runs first');
  assert.doesNotMatch(sql, /\bDROP\b|DELETE FROM|TRUNCATE|TEXT NOT NULL|SET NOT NULL/, "no destructive statements or NOT NULL columns");
});
test('Firebase UID migration is guarded, nullable, uniquely indexed and additive only', () => {
  const bytes = fs.readFileSync(path.join(migrations, '20261222120000_firebase_uid', 'migration.sql'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), 'b8f80fe0ef404c177f12ca6deb9dcfb2cf82d349b1de8d372be4eb3740a081b0');
  const sql = bytes.toString('utf8');
  assert.match(sql, /SET LOCAL lock_timeout = '5s';[\s\S]+RAISE EXCEPTION[\s\S]+LOCK TABLE "users" IN ACCESS EXCLUSIVE MODE;[\s\S]+ALTER TABLE "users" ADD COLUMN "firebase_uid" TEXT;/);
  assert.match(sql, /CREATE UNIQUE INDEX "users_firebase_uid_key" ON "users" \("firebase_uid"\);/);
  assert.doesNotMatch(sql, /\b(DROP|TRUNCATE|UPDATE|DELETE|INSERT)\b|NOT NULL/i);
});
test('approved Firebase deletion queue is additive and independent of user cascades', () => {
  const bytes = fs.readFileSync(path.join(migrations, '20261223010000_firebase_deletion_jobs', 'migration.sql'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '4c8d7011998bea7b5f04608593d14a7ff78f704f9eda103c2905ac57d85224a6');
  assert.match(bytes.toString(), /RAISE EXCEPTION[\s\S]*CREATE TABLE "firebase_deletion_jobs" \(\s*"firebase_uid" TEXT PRIMARY KEY/);
  assert.doesNotMatch(bytes.toString(), /\b(DROP|TRUNCATE|ALTER|REFERENCES|DELETE|UPDATE)\b/i);
});

test('F5 removes only the two retired tables and password hash in the guarded transaction', () => {
  const file = path.join(migrations, '20261224010000_retire_neon_login', 'migration.sql');
  const bytes = fs.readFileSync(fs.existsSync(file) ? file : path.join(root, 'docs/verification/F5_PROPOSED.sql'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), 'bae297db58ce1d9d774b664948ac42a95ac5cedbfd84a6385fa027c25702ab2b');
  assert.ok(!bytes.includes(13) && !bytes.subarray(0, 3).equals(Buffer.from([239, 187, 191])));
  assert.doesNotMatch(bytes.toString(), /\b(CASCADE|TRUNCATE|DELETE|UPDATE)\b/i);
  assert.match(bytes.toString(), /LOCK TABLE public\.users, public\.auth_sessions, public\.auth_challenges/);
  assert.match(bytes.toString(), /DROP COLUMN password_hash RESTRICT;/);
});
