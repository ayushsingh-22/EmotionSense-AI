import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const forbidden = /demoApi|demoSession|DemoButton|mindhaven-demo-v1|demo-visitor|Try demo|demoAdapter|demoReply/i;

export function checkChunks(dir) {
  const files = readdirSync(dir, { recursive: true }).filter(file => file.endsWith('.js'));
  if (!files.length) throw new Error('No JavaScript chunks in ' + dir);
  for (const file of files) {
    const contents = readFileSync(join(dir, file), 'utf8');
    if (/FIREBASE_SERVICE_ACCOUNT_JSON|BEGIN (?:RSA )?PRIVATE KEY|demo-mindhaven|127\.0\.0\.1:9099/.test(contents)) {
      throw new Error('Unsafe Firebase configuration in ' + file);
    }
    if (forbidden.test(file + '\n' + contents)) throw new Error('Demo code in ' + file);
  }
  return files.length;
}
