// Standalone test server. No request logging or browser traces for email actions.
import { createServer } from 'node:http';
import next from 'next';

if (!process.send || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== 'demo-mindhaven' ||
    !process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL?.startsWith('http://127.0.0.1:')) process.exit(1);
process.once('disconnect', () => process.exit());
const app = next({ dev: true, hostname: '127.0.0.1', port: 4387 });
await app.prepare();
createServer(app.getRequestHandler()).listen(4387, '127.0.0.1', () => process.send('ready'));
