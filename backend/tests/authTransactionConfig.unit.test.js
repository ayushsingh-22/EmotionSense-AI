import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAuthConfig, validateCursorKey } from '../src/auth/authConfig.js';

test('interactive transaction limits default to ten and fifteen seconds',()=>{
  assert.deepEqual(readAuthConfig({}).transactionOptions,{maxWait:10000,timeout:15000});
});
test('interactive transaction limits accept configured values and reject invalid ones',()=>{
  assert.deepEqual(readAuthConfig({AUTH_TRANSACTION_MAX_WAIT_MS:'8000',AUTH_TRANSACTION_TIMEOUT_MS:'20000'}).transactionOptions,{maxWait:8000,timeout:20000});
  assert.throws(()=>readAuthConfig({AUTH_TRANSACTION_MAX_WAIT_MS:'0'}));
  assert.throws(()=>readAuthConfig({AUTH_TRANSACTION_TIMEOUT_MS:'invalid'}));
});

test('cursor signing retains the previous minimum key length without legacy auth keys', () => {
  assert.throws(() => validateCursorKey({}));
  assert.throws(() => validateCursorKey({ API_JWT_SECRET: 'x'.repeat(31) }));
  assert.doesNotThrow(() => validateCursorKey({ API_JWT_SECRET: 'x'.repeat(32) }));
});
