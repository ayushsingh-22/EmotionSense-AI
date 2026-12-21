import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { mountEntries } from '../src/wellbeing/entries.js';
for (const path of ['/mood-checkins', '/journals']) {
  test(path + ' ends at the next local midnight after a midnight DST jump', async () => {
    const f = app();
    f.db.userPreference.findUnique = async () => ({ timezone: 'America/Santiago' });
    let dates;
    f.db.$queryRaw = async query => {
      dates = query.values.filter(value => value instanceof Date).map(value => value.toISOString());
      return [];
    };
    const result = await request(f.app).get(path).query({ from: '2024-09-08', to: '2024-09-08' });
    assert.equal(result.status, 200);
    assert.deepEqual(dates, ['2024-09-08T04:00:00.000Z', '2024-09-09T03:00:00.000Z']);
  });
}
function app(){let calls=0;const db={$executeRaw:async()=>0,moodCheckin:{create:async({data})=>{calls++;return {id:'id',...data,createdAt:new Date()}}},journalEntry:{create:async({data})=>{calls++;return {id:'id',...data,createdAt:new Date(),updatedAt:new Date()}},findFirst:async()=>null,updateMany:async()=>({count:0}),deleteMany:async()=>({count:0})},userPreference:{findUnique:async()=>({timezone:'UTC'})}};const a=express(),r=express.Router();a.use(express.json({limit:'8kb'}));a.use((req,_res,next)=>{req.userId='test-user';next()});mountEntries(r,db,'synthetic-cursor-secret');a.use(r);return {app:a,db,calls:()=>calls}}
test('mood rejects invalid scores, labels and oversized notes before writing',async()=>{const f=app();for(const data of [{moodLabel:'unknown'},{moodLabel:'calm',moodScore:11},{moodLabel:'calm',note:'x'.repeat(2001)},{moodLabel:'calm',userId:'other'}])assert.equal((await request(f.app).post('/mood-checkins').send(data)).status,400);assert.equal(f.calls(),0);assert.equal((await request(f.app).post('/mood-checkins').send({moodLabel:'calm',energyScore:5})).status,201)});
test('journal validates size and denies absent or foreign entry',async()=>{const f=app();for(const data of [{body:''},{body:'x'.repeat(6001)},{body:'okay',origin:'ai_generated'},{title:'x'.repeat(201),body:'okay'}])assert.equal((await request(f.app).post('/journals').send(data)).status,400);assert.equal(f.calls(),0);assert.equal((await request(f.app).post('/journals').send({body:'private'})).status,201);assert.equal((await request(f.app).get('/journals/00000000-0000-4000-8000-000000000001')).status,404);assert.equal((await request(f.app).patch('/journals/00000000-0000-4000-8000-000000000001').send({body:'new'})).status,404);assert.equal((await request(f.app).delete('/journals/00000000-0000-4000-8000-000000000001')).status,404)});
test('date bounds and cursors fail closed before querying',async()=>{const f=app();assert.equal((await request(f.app).get('/mood-checkins').query({from:'invalid',to:'2026-01-01'})).status,400);assert.equal((await request(f.app).get('/journals').query({from:'2026-01-01',to:'2026-01-02',cursor:'bad'})).status,400);assert.equal((await request(f.app).get('/journals').query({from:'2020-01-01',to:'2026-01-01'})).status,400)});

test('database outage while resolving timezone is 503',async()=>{const f=app();f.db.userPreference.findUnique=async()=>{throw Error('unavailable')};const r=await request(f.app).get('/mood-checkins').query({from:'2026-01-01',to:'2026-01-02'});assert.equal(r.status,503);assert.equal(r.body.error.code,'SERVICE_UNAVAILABLE')});
