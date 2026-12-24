import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEmergencySender, createGuardedEmergencySender, emergencyAlertText, emergencyAlertHtml } from '../src/utils/emergencyEmail.js';
import { redact } from '../src/utils/logRedaction.js';

test('an absent first name uses a natural fallback',()=>{
  const text=emergencyAlertText({},new Date('2026-01-01T00:00:00Z'));
  assert.match(text,/signs that someone you know may be struggling/);
  assert.match(text,/because they chose you as an emergency contact/);
});

test('emergency alert contains minimal information and escapes HTML',()=>{
  const u={full_name:'<script> Example'};
  const text=emergencyAlertText(u,new Date('2026-01-01T00:00:00Z'));
  assert.ok(text.includes('IST'));assert.ok(text.includes('14416'));assert.ok(text.includes('112'));
  assert.ok(!emergencyAlertHtml(u).includes('<script>'));
});
test('delivery retries and only records provider acceptance',async()=>{
  let calls=0;const pauses=[];const send=createEmergencySender({email:{send:async()=>{calls++;if(calls<3)throw Error('temporary');return {accepted:true}}},sleep:async ms=>pauses.push(ms)});
  assert.equal(await send({full_name:'Test'}, {contact_email:'fake'}),true);assert.equal(calls,3);assert.equal(pauses.length,2);
});
test('delivery failure exhausts retries',async()=>{
  let calls=0;const send=createEmergencySender({email:{send:async()=>{calls++;throw Error('temporary')}},sleep:async()=>{}});
  assert.equal(await send({full_name:'Test'},{contact_email:'fake'}),false);assert.equal(calls,3);
});
test('a hung adapter is bounded on each attempt',async()=>{
  let calls=0;const keepAlive=setTimeout(()=>{},1000);
  try {
    const send=createEmergencySender({email:{send:()=>{calls++;return new Promise(()=>{})}},sleep:async()=>{},timeoutMs:5});
    assert.equal(await send({full_name:'Test'},{contact_email:'fake'}),false);assert.equal(calls,3);
  } finally {clearTimeout(keepAlive)}
});
test('email addresses are removed from log output',()=>{
  const address='contact'+'@'+'example.invalid';
  assert.ok(!redact(`delivery to ${address}`).includes(address));
});

test('alert sender requires enabled current contact and latest consent before provider call',async()=>{
  let enabled=true,granted=false,calls=0;const db={emergencyContact:{findUnique:async()=>({notifyEnabled:enabled,contactEmail:'contact.invalid'})},userConsent:{findFirst:async()=>({granted})},alertLog:{create:async()=>({id:'event'}),updateMany:async()=>({count:1})},$queryRaw:async()=>[]};db.$transaction=async fn=>fn(db);
  const send=createGuardedEmergencySender({db,email:{send:async()=>{calls++;return {accepted:true}}}});const user={id:'u'},contact={contact_email:'contact.invalid'};
  assert.equal(await send(user,contact),false);assert.equal(calls,0);granted=true;enabled=false;assert.equal(await send(user,contact),false);assert.equal(calls,0);enabled=true;assert.equal(await send(user,contact),true);assert.equal(calls,1);
});

test('a retry cannot combine a stale recipient with a replacement consent', async () => {
  let attempts = 0, locked = false, locks = 0;
  const db = {
    $transaction: async fn => {
      locked = true;
      locks = 0;
      try { return await fn(db); } finally { locked = false; }
    },
    $queryRaw: async () => { locks++; return []; },
    emergencyContact: { findUnique: async () => ({
      notifyEnabled: true,
      // An unlocked read raced with the replacement. A locked reader sees the committed address.
      contactEmail: attempts && locked && locks === 2 ? 'new.invalid' : 'old.invalid'
    }) },
    userConsent: { findFirst: async () => ({ granted: true }) },
    alertLog: { create: async () => ({ id: 'event' }), updateMany: async () => ({ count: 1 }) }
  };
  const send = createGuardedEmergencySender({ db, sleep: async () => {}, email: {
    send: async () => {
      assert.equal(locked, false);
      if (++attempts === 1) throw new Error('temporary');
      return { accepted: true };
    }
  } });
  assert.equal(await send({ id: 'u' }, { contact_email: 'old.invalid' }), false);
  assert.equal(attempts, 1);
});

test('withdrawal between retries prevents additional provider calls',async()=>{let granted=true,calls=0;const db={emergencyContact:{findUnique:async()=>({notifyEnabled:true,contactEmail:'contact.invalid'})},userConsent:{findFirst:async()=>({granted})},alertLog:{create:async()=>({id:'event'}),updateMany:async()=>({count:1})},$queryRaw:async()=>[]};db.$transaction=async fn=>fn(db);const send=createGuardedEmergencySender({db,sleep:async()=>{},email:{send:async()=>{calls++;granted=false;throw Error('temporary')}}});assert.equal(await send({id:'u'},{contact_email:'contact.invalid'}),false);assert.equal(calls,1)});

test('provider call occurs after dispatch transaction ends',async()=>{let active=false;const db={emergencyContact:{findUnique:async()=>({notifyEnabled:true,contactEmail:'contact.invalid'})},userConsent:{findFirst:async()=>({granted:true})},alertLog:{create:async()=>({id:'event'}),updateMany:async()=>({count:1})},$queryRaw:async()=>[]};db.$transaction=async fn=>{active=true;try{return await fn(db)}finally{active=false}};const send=createGuardedEmergencySender({db,email:{send:async()=>{assert.equal(active,false);return {accepted:true}}}});assert.equal(await send({id:'u'},{contact_email:'contact.invalid'}),true)});

test('Talk checks both languages, ignores blank keywords and common negations, and separates support from dispatch', async () => {
  const { assessTalk, generatedFromRisk, datedTitle } = await import('../src/utils/talkRisk.js');
  const { shouldTriggerEmergencyAlert } = await import('../src/utils/safetyHelper.js');
  const { default: config } = await import('../src/config/index.js');
  const saved = config.safety;
  try {
    config.safety = { enableEmergencyAlerts: true, highRiskKeywords: ['want to die', '  '], mediumRiskKeywords: ['hopeless'] };
    const phrase = 'I WANT   TO DIE';
    assert.equal(assessTalk(phrase, 'other').riskLevel, 'high');
    assert.equal(assessTalk('other', phrase).riskLevel, 'high');
    for (const text of ["I don't want to die", 'want to diet', 'ordinary']) assert.equal(assessTalk(text).showSupport, false);
    assert.deepEqual(assessTalk('overwhelmed'), { showSupport: true, riskLevel: null });
    assert.deepEqual(assessTalk('hopeless'), { showSupport: true, riskLevel: 'medium' });
    assert.equal(shouldTriggerEmergencyAlert('neutral', 'medium'), false);
    assert.equal(shouldTriggerEmergencyAlert('sadness', 'medium'), true);
    assert.equal(shouldTriggerEmergencyAlert('neutral', 'high'), true);
    config.safety.enableEmergencyAlerts = false;
    assert.equal(shouldTriggerEmergencyAlert('sadness', 'high'), false);
    assert.equal(assessTalk(phrase).showSupport, true);
    const row = { role: 'user', content: 'x'.repeat(70) + ' ' + phrase };
    for (const n of [40, 50, 60]) assert.ok(generatedFromRisk('x'.repeat(n) + '...', [row]));
    assert.ok(!generatedFromRisk('Personal title', [row]));
    assert.ok(!generatedFromRisk(datedTitle(), [row]));
    assert.ok(!generatedFromRisk(phrase, [{ role: 'assistant', content: phrase }]));
    assert.ok(generatedFromRisk('translated', [{ role: 'user', content: 'translated', metadata: { translatedText: phrase } }]));
  } finally { config.safety = saved; }
});

test('skip diagnostics only emit fixed reason codes', async t => {
  const { skipped } = await import('../src/utils/emergencyEmail.js');
  const lines = [];
  t.mock.method(console, 'log', line => lines.push(JSON.parse(line)));
  skipped('CONTACT_CHANGED');
  skipped('untrusted payload');
  assert.deepEqual(lines, [
    { level: 'info', event: 'emergency alert skipped', code: 'CONTACT_CHANGED' },
    { level: 'info', event: 'emergency alert skipped' }
  ]);
});
