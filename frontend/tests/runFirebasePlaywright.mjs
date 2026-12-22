import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.NODE_ENV === 'production') {
  throw Error('An isolated development shell is required');
}
const requireBackend = createRequire(new URL('../../backend/package.json', import.meta.url));
const { createApp } = requireBackend('firebase-tools/lib/emulator/auth/server.js');
const project = 'demo-mindhaven';
const emulator = (await createApp(project)).listen(0, '127.0.0.1');
await once(emulator, 'listening');
const host = '127.0.0.1:' + emulator.address().port;
try {
  const cli = fileURLToPath(new URL('../node_modules/@playwright/test/cli.js', import.meta.url));
  const env = { ...process.env, FIREBASE_AUTH_EMULATOR_HOST: host, FIREBASE_PROJECT_ID: project,
    NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL: 'http://' + host, NEXT_TELEMETRY_DISABLED: '1' };
  delete env.FIREBASE_CONFIG;
  delete env.GOOGLE_APPLICATION_CREDENTIALS;
  const child = spawn(process.execPath, [cli, 'test', ...process.argv.slice(2)], { env, stdio: 'inherit' });
  const [status] = await once(child, 'exit');
  process.exitCode = status ?? 1;
} finally {
  emulator.close();
  emulator.closeAllConnections();
}
