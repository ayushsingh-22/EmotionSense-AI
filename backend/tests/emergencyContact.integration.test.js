import { fixtureAuth, fixtureToken } from './firebaseFixture.js';
import { bindUserId } from '../src/middleware/auth.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import express from 'express';
import request from 'supertest';
import prisma from '../src/lib/prisma.js';
import emergencyRoutes from '../src/routes/emergencyRoutes.js';
import { currentConsent } from '../src/wellbeing/consents.js';
import { assertSafeTestDatabase } from './devDbGuard.js';

test('contact create and replacement apply alert choice atomically in the development database', async () => {
  const runTransaction = prisma.$transaction.bind(prisma);
  const userId = randomUUID();
  const rollback = new Error('Roll back the isolated test transaction');
  try {
    await assertSafeTestDatabase(prisma);
    await assert.rejects(runTransaction(async tx => {
      await tx.user.create({ data: { id: userId, email: randomUUID() + '@example.invalid', passwordHash: '!' } });
      const token = await fixtureToken(tx, userId);
      const app = express();
      app.use(express.json(), fixtureAuth(tx), bindUserId);
      app.use('/api/emergency', emergencyRoutes);
      const original = prisma.$transaction;
      prisma.$transaction = work => work(tx);
      const save = (path, address, notifyEnabled) => request(app).post('/api/emergency/' + path)
        .set('Authorization', 'Bearer ' + token).send({ contactName: 'Test contact', contactEmail: address, notifyEnabled });
      try {
        await save('save', 'first@example.invalid').expect(400);
        await save('save', 'first@example.invalid', false).expect(200);
        assert.equal((await tx.emergencyContact.findUnique({ where: { userId } })).notifyEnabled, false);
        assert.equal(await currentConsent(tx, userId, 'emergency_alert_sharing'), null);

        await save('update', 'first@example.invalid', true).expect(200);
        assert.equal((await currentConsent(tx, userId, 'emergency_alert_sharing')).granted, true);
        await save('update', 'replacement@example.invalid', false).expect(200);
        assert.equal((await tx.emergencyContact.findUnique({ where: { userId } })).notifyEnabled, false);
        assert.equal((await currentConsent(tx, userId, 'emergency_alert_sharing')).granted, false);
        assert.equal(await prisma.emergencyContact.findUnique({ where: { userId } }), null);
      } finally {
        prisma.$transaction = original;
      }
      throw rollback;
    }, { timeout: 30000 }), error => error === rollback);
    assert.equal(await prisma.user.findUnique({ where: { id: userId } }), null);
  } finally {
    await prisma.$disconnect();
  }
});
