import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

// Use the same image comparator as the installed Playwright runner.
const { utils } = createRequire(import.meta.url)("playwright-core/lib/coreBundle");
const compare = utils.getComparator("image/png");
const [baseline, final] = process.argv.slice(2);
const files = dir => readdirSync(dir, { recursive: true }).filter(f => f.endsWith(".png")).sort();
const paths = files(baseline);
assert.equal(paths.length, 26 * 8);
assert.deepEqual(files(final), paths);
const counts = new Map();
for (const path of paths) {
  const a = readFileSync(join(baseline, path));
  const b = readFileSync(join(final, path));
  const result = compare(b, a, { threshold: 0.1, maxDiffPixels: 0 });
  const route = JSON.parse(readFileSync(join(baseline, path.replace(/png$/, "json")), "utf8")).path;
  if (result) {
    console.error(path, result.errorMessage);
    process.exitCode = 1;
  }
  counts.set(route, (counts.get(route) || 0) + Number(!result));
}
assert.equal(counts.size, 26);
for (const [route, count] of counts) {
  console.log(route, count + "/8");
  if (count !== 8) process.exitCode = 1;
}
