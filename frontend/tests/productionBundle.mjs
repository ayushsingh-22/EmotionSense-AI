import { checkChunks } from './helpers/checkChunks.mjs';
import { test } from 'node:test';

for (const dir of ['.next/static/chunks', '.next/server/chunks']) {
  test(dir + ' excludes development demo code', () => {
    checkChunks(dir);
  });
}
