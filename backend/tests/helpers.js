
export const TEST_SECRET = 'test-secret-test-secret-test-secret-0123456789';

export const setTestEnv = (extra = {}) => {
  process.env.NODE_ENV = 'test';
  process.env.API_JWT_SECRET = TEST_SECRET;
  process.env.CRON_SECRET = 'cron-secret-for-tests-only';
  process.env.CORS_ORIGIN = 'https://app.example.test,https://mantra-*-team.vercel.app';
  Object.assign(process.env, extra);
};

export const bearer = (t) => ({ Authorization: `Bearer ${t}` });
