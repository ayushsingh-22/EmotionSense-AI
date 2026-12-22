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
const additions = paths.filter(p => p.endsWith("auth-login.png")).map(p => p.replace(/auth-login.png$/, "auth-action.png"));
assert.equal(additions.length, 8);
assert.deepEqual(files(final), [...paths, ...additions].sort());
const auth = new Set(["/auth/login", "/auth/signup", "/auth/forgot-password", "/auth/reset-password", "/auth/change-password", "/auth/verify-email"]);
for (const path of files(final)) {
  const record = JSON.parse(readFileSync(join(final, path.replace(/png$/, "json")), "utf8"));
  assert.ok(record.overflow <= 0 && !record.serious.length && !record.errors.length, path);
  if (additions.includes(path)) assert.equal(record.path, "/auth/action");
}
const counts = new Map();
for (const path of paths) {
  const a = readFileSync(join(baseline, path));
  const b = readFileSync(join(final, path));
  const result = compare(b, a, { threshold: 0.1, maxDiffPixels: 0 });
  const route = JSON.parse(readFileSync(join(baseline, path.replace(/png$/, "json")), "utf8")).path;
  if (result && !auth.has(route)) {
    console.error(path, result.errorMessage);
    process.exitCode = 1;
  }
  counts.set(route, (counts.get(route) || 0) + Number(!result));
}
assert.equal(counts.size, 26);
for (const [route, count] of counts) {
  console.log(route, count + "/8");
  if (count !== 8 && !auth.has(route)) process.exitCode = 1;
}
