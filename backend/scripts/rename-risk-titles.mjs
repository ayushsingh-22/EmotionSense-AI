// Run from backend/. No production target. Never emit titles, content or identifiers.
import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import { assertSafeTestDatabase } from '../tests/devDbGuard.js';

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && args[0] !== '--apply') ||
      process.env.NODE_ENV?.trim().toLowerCase() === 'production') throw Error();
  const apply = args[0] === '--apply';
  const settings = dotenv.parse(readFileSync('.env.test'));
  for (const key of ['DATABASE_URL', 'DIRECT_URL', 'EXPECTED_NEON_BRANCH_ID']) {
    if (!settings[key]) throw Error();
    process.env[key] = settings[key];
  }
  process.env.NODE_ENV = 'test';
  const { default: db } = await import('../src/lib/prisma.js');
  try {
    await assertSafeTestDatabase(db);
    const { datedTitle, generatedFromRisk } = await import('../src/utils/talkRisk.js');
    let after, scanned = 0, matched = 0, updated = 0;
    for (;;) {
      const sessions = await db.chatSession.findMany({
        where: after ? { id: { gt: after } } : {},
        orderBy: { id: 'asc' }, take: 50,
        select: { id: true, userId: true, sessionTitle: true, createdAt: true }
      });
      if (!sessions.length) break;
      for (const { id, userId, sessionTitle, createdAt } of sessions) {
        after = id;
        scanned++;
        const title = datedTitle(createdAt);
        if (sessionTitle === title) continue;
        const messages = await db.message.findMany({
          where: { userId, sessionId: id, role: 'user' },
          select: { content: true, metadata: true, role: true }
        });
        if (!generatedFromRisk(sessionTitle, messages)) continue;
        matched++;
        if (apply) {
          const result = await db.chatSession.updateMany({
            where: { id, userId, sessionTitle }, data: { sessionTitle: title }
          });
          updated += result.count;
        }
      }
    }
    console.log(JSON.stringify({ dryRun: !apply, scanned, matched, updated }));
  } finally { await db.$disconnect(); }
}
main().catch(() => {
  console.error('Title cleanup stopped. Check development identity, settings and database availability.');
  process.exitCode = 1;
});
