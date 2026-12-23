// API_JWT_SECRET remains the signing key for application pagination cursors.
export function validateCursorKey(env = process.env) {
  if (typeof env.API_JWT_SECRET !== 'string' || Buffer.byteLength(env.API_JWT_SECRET) < 32) {
    throw new Error('API_JWT_SECRET must be at least 32 bytes');
  }
}

export function readAuthConfig(env = process.env) {
  const integer = (key, fallback, min, max) => {
    const value = env[key] === undefined ? fallback : Number(env[key]);
    if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Invalid ${key}`);
    return value;
  };
  return {
    transactionOptions: {
      maxWait: integer('AUTH_TRANSACTION_MAX_WAIT_MS', 10000, 1, 60000),
      timeout: integer('AUTH_TRANSACTION_TIMEOUT_MS', 15000, 1, 60000)
    }
  };
}
