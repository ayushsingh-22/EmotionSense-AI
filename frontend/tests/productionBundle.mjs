import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

for (const dir of ['.next/static/chunks', '.next/server/chunks']) {
  test(dir + ' excludes development demo code', () => {
    const files = readdirSync(dir, { recursive: true }).filter(file => file.endsWith('.js'));
    assert.ok(files.length, 'Run next build first');
    const forbidden = /demoApi|demoSession|DemoButton|mindhaven-demo-v1|demo-visitor|Try demo|demoAdapter|demoReply/i;
    for (const file of files) {
      const contents = readFileSync(join(dir, file), 'utf8');
      assert.ok(!forbidden.test(file + '\n' + contents), 'Demo code in ' + file);
    }
  });
}
