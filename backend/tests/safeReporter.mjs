// Test errors can include provider payloads, SQL parameters and bearer headers.
// Output only local source positions, status and numeric totals.
export default async function* report(events) {
  let passed = 0, failed = 0, skipped = 0;
  for await (const { type, data } of events) {
    if (type === 'test:pass' && data.details?.type !== 'suite') data.skip ? skipped++ : passed++;
    if (type !== 'test:fail') continue;
    failed++;
    const file = data.file?.match(/[\w.-]+\.(?:mjs|js)$/)?.[0] ?? 'unknown';
    const err = data.details?.error?.cause;
    const frames = String(err?.stack).split('\n').filter(s => /^\s+at /.test(s))
      .map(s => s.match(/([\w.-]+\.(?:mjs|js):\d+:\d+)/)?.[1]).filter(Boolean).slice(0, 3);
    const status = [err?.expected, err?.actual].every(Number.isSafeInteger) ?
      ' expected ' + err.expected + ' received ' + err.actual : '';
    yield 'FAIL ' + file + ':' + data.line + ' ' + frames.join(' ') + status + '\n';
  }
  yield 'Passed ' + passed + ' failed ' + failed + ' skipped ' + skipped + '\n';
}
