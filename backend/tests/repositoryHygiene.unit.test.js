import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = path => readFileSync(root + path, 'utf8');
const files = ['backend/src','backend/scripts','frontend/app','frontend/lib','frontend/contexts','frontend/components']
  .flatMap(dir => readdirSync(root + dir, {recursive:true}).filter(file => /\.(?:[cm]?[jt]sx?|ps1)$/.test(file)).map(file => dir + '/' + file))
  .concat(readdirSync(root + 'backend').filter(f => f.endsWith('.js')).map(f => 'backend/' + f));

test('retired backend providers are absent and Groq compatibility paths remain valid', () => {
  const candidates = [...files.filter(f => f.startsWith('backend/')), 'backend/package.json'];
  assert.deepEqual(candidates.filter(f => /supabase|appwrite|nodemailer|smtp|openai|migrate-to-master-activity-new/i
    .test(read(f).replaceAll('https://api.groq.com/openai/v1/', ''))), []);
  assert.deepEqual(candidates.filter(f => /firebase-admin\/(?!app\b|auth\b)|firebase\/(firestore|database|storage)/i.test(read(f))), []);
});

test('deployment reference covers environment reads and rate limit settings', () => {
  const names = new Set();
  for (const file of [...files, 'frontend/playwright.config.ts', 'frontend/tests/auth-abuse.e2e.mjs']) {
    for (const match of read(file).matchAll(/\benv(?:\.|:|\[['"])([A-Z][A-Z_0-9]+)|(?:num|integer)\('([A-Z_0-9]+)'/g)) {
      names.add(match[1] || match[2]);
    }
  }
  const docs = read('docs/DEPLOYMENT_ENV.md');
  assert.deepEqual([...names].filter(key => !new RegExp('\\b' + key + '\\b').test(docs)), []);
});

test('local overrides, logs and backups are ignored', t => {
  if (!process.env.CI && !readdirSync(root).includes('.git')) return t.skip('requires checkout');
  const paths = ['backend/.env.test', 'frontend/.env.local', 'backend/example.log', 'sample.bak', 'sample.backup', '.neon'];
  const ignored = execFileSync('git', ['check-ignore','--no-index', ...paths], {cwd:root, encoding:'utf8'});
  assert.deepEqual(ignored.trim().split(/\r?\n/), paths);
});
