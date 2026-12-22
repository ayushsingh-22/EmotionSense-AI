import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import config from '../next.config.mjs';
import pkg from '../package.json' with { type: 'json' };

test('production guard runs before packaging without depending on the postbuild layout', async t => {
  const distDir = mkdtempSync(resolve('.bundle-test-'));
  t.after(() => rmSync(distDir, { recursive: true, force: true }));
  const check = async () => config.compiler.runAfterProductionCompile({ distDir });
  assert.ok(!pkg.scripts.postbuild?.includes('productionBundle'));
  for (const side of ['server', 'static']) {
    const chunks = join(distDir, side, 'chunks');
    mkdirSync(chunks, { recursive: true });
    writeFileSync(join(chunks, 'app.js'), 'export default 1');
  }
  await check();
});

for (const side of ['static', 'server']) {
  test(side + ' guard rejects missing, empty and nested demo chunks', async t => {
    const distDir = mkdtempSync(resolve('.bundle-test-'));
    t.after(() => rmSync(distDir, { recursive: true, force: true }));
    const check = async () => config.compiler.runAfterProductionCompile({ distDir });
    const other = join(distDir, side === 'server' ? 'static' : 'server', 'chunks');
    mkdirSync(other, { recursive: true });
    writeFileSync(join(other, 'clean.js'), 'export default 1');
    await assert.rejects(check(), /ENOENT/);
    const nested = join(distDir, side, 'chunks', 'nested');
    mkdirSync(nested, { recursive: true });
    await assert.rejects(check(), /No JavaScript/);
    writeFileSync(join(nested, 'page.js'), 'export const demoAdapter = 1');
    await assert.rejects(check(), /Demo code/);
  });
}

test('static guard scans immutable client assets outside static/chunks', async t => {
  const distDir = mkdtempSync(resolve('.bundle-test-'));
  t.after(() => rmSync(distDir, { recursive: true, force: true }));
  const check = async () => config.compiler.runAfterProductionCompile({ distDir });
  const server = join(distDir, 'server', 'chunks');
  mkdirSync(server, { recursive: true });
  writeFileSync(join(server, 'clean.js'), 'export default 1');
  const immutable = join(distDir, 'static', 'immutable', 'abc123');
  mkdirSync(immutable, { recursive: true });
  writeFileSync(join(immutable, 'app.js'), 'export default 1');
  await check();
  for (const marker of ['FIREBASE_SERVICE_ACCOUNT_JSON', 'demo-mindhaven', '127.0.0.1:9099', 'BEGIN PRIVATE KEY']) {
    writeFileSync(join(immutable, 'page.js'), marker);
    await assert.rejects(check(), /Unsafe Firebase configuration/);
  }
  writeFileSync(join(immutable, 'page.js'), 'export const demoReply = 1');
  await assert.rejects(check(), /Demo code/);
});
