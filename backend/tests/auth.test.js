import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { setTestEnv, bearer } from './helpers.js';

setTestEnv();
const auth = await import('../src/middleware/auth.js');
const { bindUserId, requireSelfParam, requireCronSecret } = auth;
const requireAuth = (req, res, next) => { req.userId = 'user-a'; next(); };

const makeApp = () => {
  const app = express();
  app.use(express.json());
  const r = express.Router();
  r.param('userId', requireSelfParam);
  r.all('/echo', (req, res) => res.json({ userId: req.userId, body: req.body, query: req.query }));
  r.get('/u/:userId', (req, res) => res.json({ ok: true }));
  app.use('/p', requireAuth, bindUserId, r);
  app.get('/cron', requireCronSecret, (req, res) => res.json({ ok: true }));
  return app;
};

describe('bindUserId (identity only from the token)', () => {
  const app = makeApp();
  const token = 'fixture';

  test('fills userId into body and query when the client omits it', async () => {
    const res = await request(app).post('/p/echo?x=1').set(bearer(token)).send({ hello: 'w' }).expect(200);
    assert.equal(res.body.body.userId, 'user-a');
    assert.equal(res.body.query.userId, 'user-a');
    assert.equal(res.body.body.hello, 'w');
  });

  test('403 when body.userId differs from the token subject', async () => {
    const res = await request(app).post('/p/echo').set(bearer(token)).send({ userId: 'user-b' }).expect(403);
    assert.equal(res.body.code, 'USER_MISMATCH');
  });

  test('403 when query.userId / user_id differs', async () => {
    await request(app).get('/p/echo?userId=user-b').set(bearer(token)).expect(403);
    await request(app).post('/p/echo').set(bearer(token)).send({ user_id: 'user-b' }).expect(403);
  });

  test('allows a matching userId (existing frontend still sends it)', async () => {
    await request(app).post('/p/echo').set(bearer(token)).send({ userId: 'user-a' }).expect(200);
  });

  test(':userId path param must equal the caller', async () => {
    await request(app).get('/p/u/user-a').set(bearer(token)).expect(200);
    await request(app).get('/p/u/user-b').set(bearer(token)).expect(403);
  });
});

describe('requireCronSecret', () => {
  const app = makeApp();
  test('rejects missing/incorrect, accepts correct', async () => {
    await request(app).get('/cron').expect(401);
    await request(app).get('/cron').set(bearer('wrong')).expect(401);
    await request(app).get('/cron').set(bearer(process.env.CRON_SECRET)).expect(200);
  });
  test('a user JWT is not a cron secret', async () => {
    await request(app).get('/cron').set(bearer('unrelated')).expect(401);
  });
  test('404 (disabled) when CRON_SECRET is unset', async () => {
    const saved = process.env.CRON_SECRET;
    delete process.env.CRON_SECRET;
    await request(app).get('/cron').set(bearer('x')).expect(404);
    process.env.CRON_SECRET = saved;
  });
});

