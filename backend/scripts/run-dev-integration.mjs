import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import dotenv from 'dotenv';
import pg from 'pg';
import { strictPgConfig } from '../src/lib/pgStrictTls.js';

import { DEV } from '../tests/devDbGuard.js';
import { once } from 'node:events';
import { DEMO } from '../src/auth/firebase.js';

if (process.env.NODE_ENV?.trim().toLowerCase() === 'production' || process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  throw Error('Use an isolated test environment');
}
let settings;
try { settings = dotenv.parse(readFileSync('.env.test')); }
catch { console.error('Create backend/.env.test before running integration tests.'); process.exit(1); }
for (const key of ['DATABASE_URL', 'DIRECT_URL', 'EXPECTED_NEON_BRANCH_ID']) {
  if (!settings[key]) { console.error(`Missing required setting: ${key}`); process.exit(1); }
}
function approvedHost(value) {
  try {
    const { hostname } = new URL(value);
    return hostname.endsWith('.aws.neon.tech') && hostname.split('.')[0].replace(/-pooler$/, '') === DEV.endpoint;
  } catch { return false; }
}
if (settings.EXPECTED_NEON_BRANCH_ID !== DEV.branch || !approvedHost(settings.DATABASE_URL) ||
    !approvedHost(settings.DIRECT_URL)) throw Error('Integration tests require the approved development endpoint');

let ready = false;
const until = Date.now() + 30000;
while (Date.now() < until && !ready) {
  const client = new pg.Client(strictPgConfig(settings.DIRECT_URL, { connectionTimeoutMillis: 5000, query_timeout: 5000 }));
  let target;
  try {
    await client.connect();
    const result = await client.query("SELECT current_setting('neon.branch_id',true) AS branch, current_setting('neon.endpoint_id',true) AS endpoint, current_setting('neon.project_id',true) AS project");
    target = result.rows[0];
  } catch {
    // Retry cold starts without recording connection errors.
  } finally { await client.end().catch(() => {}); }
  if (target) {
    if (target.endpoint !== DEV.endpoint || target.project !== DEV.project || target.branch !== DEV.branch) {
      throw Error('Unexpected development database identity');
    }
    ready = true;
  } else await new Promise(resolve => setTimeout(resolve, 1000));
}
if (!ready) throw Error('Development database warm-up timed out');
console.log('Development database warm-up succeeded.');
const randomSecret = () => randomBytes(32).toString('hex');
const env = {
  ...process.env, DATABASE_URL: settings.DATABASE_URL, DIRECT_URL: settings.DIRECT_URL,
  EXPECTED_NEON_BRANCH_ID: settings.EXPECTED_NEON_BRANCH_ID,
  NODE_ENV: 'test', RUN_AUTH_DB_TESTS: '1',
  API_JWT_SECRET: randomSecret(), AUTH_CODE_HMAC_SECRET: randomSecret(), AUTH_REFRESH_REPLAY_KEY: randomSecret(),
  GEMINI_API_KEY: '', GEMINI_API_KEY1: '', GEMINI_API_KEY2: '', GROQ_API_KEY: '',
  GOOGLE_TTS_API_KEY: '', SARVAM_API_KEY: '', MURF_API_KEY: '', HUGGINGFACE_API_KEY: '',
  RESEND_API_KEY: '', GMAIL_REFRESH_TOKEN: '', ENABLE_EMERGENCY_ALERTS: 'false'
};
const suites = {
  '--firebase-only': ['firebase', 'emergencyContact', 'voiceIsolation'],
  '--recommendations-only': ['recommendations'],
  '--export-only': ['dataExport'],
  '--catalog-only': ['catalog'],
  '--consent-only': ['wellbeing'],
  '--nightly-only': ['nightlyLock'],
  '--wellbeing-only': ['api', 'wellbeing']
};
const option = process.argv[2];
const webOnly = option === '--web-only';
if (process.argv.length > 3 || (option && !webOnly && !Object.hasOwn(suites, option))) throw Error('Unknown test option');
const selected = webOnly ? ['firebaseWeb'] : option ? suites[option] : [...new Set([...Object.values(suites).flat(), 'backendAuth'])];
const files = selected.map(name => 'tests/' + name + '.integration.' + (['voiceIsolation', 'firebaseWeb'].includes(name) ? 'mjs' : 'test.js'));

// Bind an ephemeral loopback port in this process. The emulator and all of
// its accounts disappear on exit. Never inherit an external emulator target.
const { createApp } = await import('firebase-tools/lib/emulator/auth/server.js');
const emulator = await createApp(DEMO);
const server = emulator.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  Object.assign(env, { FIREBASE_PROJECT_ID: DEMO, GCLOUD_PROJECT: DEMO,
    FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:' + server.address().port });
  env.FIREBASE_SERVICE_ACCOUNT_JSON = '';
  delete env.GOOGLE_APPLICATION_CREDENTIALS;
  delete env.FIREBASE_CONFIG;
  const child = spawn(process.execPath, ['--experimental-test-module-mocks', '--test',
    '--test-reporter=./tests/safeReporter.mjs', '--test-concurrency=1', ...files],
    { env, stdio: ['ignore', 'inherit', 'ignore'] });
  const [status] = await once(child, 'exit');
  process.exitCode = status ?? 1;
} finally {
  server.close();
  server.closeAllConnections();
}
