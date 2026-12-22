import { fixtureAuth, fixtureToken } from './firebaseFixture.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { DateTime } from 'luxon';
import request from 'supertest';
import prisma from '../src/lib/prisma.js';
import { assertSafeTestDatabase } from './devDbGuard.js';
import { cleanAndAssertNoLeftovers } from './syntheticCleanup.js';
import { createAuthServices } from '../src/auth/index.js';
import { createFakeEmail } from '../src/auth/emailService.js';
import { createBackendAuthRouter } from '../src/routes/backendAuthRoutes.js';
import { createWellbeingRouter, requireVoiceConsent } from '../src/routes/wellbeingRoutes.js';
import { createGuardedEmergencySender } from '../src/utils/emergencyEmail.js';
import { createOrUpdateEmergencyContact, setEmergencyContactNotifications, deleteEmergencyContact } from '../src/storage-service/index.js';
const prefix='wellbeing-test-', suffix='@example.invalid';let ready=false;let a,b,tokenA,tokenB;let uploadCalls=0;
const services=createAuthServices({prisma});services.email=createFakeEmail();const auth=createBackendAuthRouter({prisma,services});const app=express();app.use(express.json());app.use('/api/auth',auth.router);app.use('/api/me',fixtureAuth(prisma),createWellbeingRouter(prisma));app.post('/voice',fixtureAuth(prisma),requireVoiceConsent(prisma),(_req,_res,next)=>{uploadCalls++;next()},(_req,res)=>res.sendStatus(200));
const call=(method,path,token)=>request(app)[method](path).set('Authorization',`Bearer ${token}`);
before(async()=>{await assertSafeTestDatabase(prisma);ready=true;await prisma.user.deleteMany({where:{email:{startsWith:prefix,endsWith:suffix}}});a=await prisma.user.create({data:{email:prefix+randomUUID()+suffix,passwordHash:'!'}});b=await prisma.user.create({data:{email:prefix+randomUUID()+suffix,passwordHash:'!'}});tokenA=await fixtureToken(prisma, a.id);tokenB=await fixtureToken(prisma, b.id)});
after(async()=>{try{if(ready)await cleanAndAssertNoLeftovers(prisma,[prefix],'WELLBEING')}finally{await prisma.$disconnect()}});
test('preferences defaults and ownership',async()=>{const prefs={language:'en',timezone:'Asia/Kolkata',activityTypes:['audio'],supportModes:['self_guided'],accessibility:{reduceMotion:true}};let r=await call('get','/api/me/preferences',tokenA);assert.equal(r.body.data.timezone,'UTC');r=await call('put','/api/me/preferences',tokenA).send(prefs);assert.equal(r.status,200);r=await call('get','/api/me/preferences',tokenB);assert.equal(r.body.data.timezone,'UTC')});
test('activity ownership, transitions, feedback races and cascade',async()=>{
 const activityApp=express();activityApp.use(express.json());activityApp.use('/api/me',fixtureAuth(prisma),createWellbeingRouter(prisma));
 const call=(method,path,token)=>request(activityApp)[method](path).set('Authorization',`Bearer ${token}`);
 const published=randomUUID(),draft=randomUUID();let extraUser;
 try{
  await prisma.contentItem.createMany({data:[{id:published,title:'Fixture',contentType:'audio',language:'en',status:'published'},{id:draft,title:'Fixture',contentType:'audio',language:'en',status:'draft'}]});
  assert.equal((await call('post','/api/me/activity-sessions',tokenA).send({contentItemId:draft})).status,404);
  let r=await call('post','/api/me/activity-sessions',tokenA).send({contentItemId:published});assert.equal(r.status,201);const sid=r.body.data.id,base='/api/me/activity-sessions/'+sid;
  assert.equal((await call('get',base,tokenB)).status,404);assert.equal((await call('patch',base,tokenB).send({status:'completed'})).status,404);assert.equal((await call('post',base+'/feedback',tokenA).send({helpfulness:'better'})).status,409);
  r=await call('get','/api/me/activity-sessions',tokenA).query({limit:1});assert.equal(r.status,200);assert.equal(r.body.data[0].id,sid);
  assert.equal((await call('patch',base,tokenA).send({status:'completed'})).status,200);assert.equal((await call('patch',base,tokenA).send({status:'completed'})).status,200);assert.equal((await call('patch',base,tokenA).send({status:'abandoned'})).status,409);
  const payload={helpfulness:'better',beforeMoodScore:4,afterMoodScore:7};const results=await Promise.all([call('post',base+'/feedback',tokenA).send(payload),call('post',base+'/feedback',tokenA).send(payload)]);assert.deepEqual(results.map(x=>x.status).sort(),[200,201]);assert.equal((await call('post',base+'/feedback',tokenA).send({...payload,helpfulness:'same'})).status,409);assert.equal((await call('get',base+'/feedback',tokenB)).status,404);assert.equal((await call('get',base+'/feedback',tokenA)).status,200);
  extraUser=await prisma.user.create({data:{email:prefix+randomUUID()+suffix,passwordHash:'!'}});const extraToken=await fixtureToken(prisma, extraUser.id);r=await call('post','/api/me/activity-sessions',extraToken).send({contentItemId:published});const extraId=r.body.data.id;await call('patch','/api/me/activity-sessions/'+extraId,extraToken).send({status:'abandoned'});await call('post','/api/me/activity-sessions/'+extraId+'/feedback',extraToken).send({helpfulness:'skipped'});await prisma.user.delete({where:{id:extraUser.id}});assert.equal(await prisma.activitySession.count({where:{id:extraId}}),0);assert.equal(await prisma.activityFeedback.count({where:{activitySessionId:extraId}}),0);
 }finally{await prisma.activitySession.deleteMany({where:{contentItemId:{in:[published,draft]}}});await prisma.contentItem.deleteMany({where:{id:{in:[published,draft]}}});if(extraUser)await prisma.user.deleteMany({where:{id:extraUser.id}})}
});
test('voice blocked before upload; grant then withdraw',async()=>{let r=await call('post','/voice',tokenA).attach('audio',Buffer.from('x'),'test.webm');assert.equal(r.status,403);assert.equal(r.body.error.code,'CONSENT_REQUIRED');assert.equal(uploadCalls,0);let body={purpose:'voice_processing',granted:true,noticeVersion:'voice-processing-v1'};r=await call('post','/api/me/consents',tokenA).send(body);assert.equal(r.status,201);r=await call('post','/voice',tokenA);assert.equal(r.status,200);r=await call('post','/api/me/consents',tokenA).send({...body,granted:false});assert.equal(r.status,201);r=await call('post','/voice',tokenA);assert.equal(r.status,403)});
test('parallel consent updates have unique increasing DB timestamps',async()=>{const body={purpose:'personalized_recommendations',noticeVersion:'wellbeing-v1'};const results=await Promise.all(Array.from({length:8},(_,i)=>call('post','/api/me/consents',tokenA).send({...body,granted:i%2===0})));assert.ok(results.every(r=>r.status===200||r.status===201));const rows=await prisma.$queryRaw`SELECT recorded_at::text AS time FROM user_consents WHERE user_id=${a.id} AND purpose=${body.purpose} ORDER BY recorded_at`;assert.equal(new Set(rows.map(x=>x.time)).size,rows.length);assert.ok(rows.length>0);const latest=await prisma.userConsent.findFirst({where:{userId:a.id,purpose:body.purpose},orderBy:{recordedAt:'desc'}});const current=await call('get','/api/me/consents',tokenA);assert.equal(current.body.data.find(x=>x.purpose===body.purpose).granted,latest.granted);const other=await call('get','/api/me/consents',tokenB);assert.equal(other.body.data.find(x=>x.purpose===body.purpose).granted,false)});
test('emergency create, disable, enable and delete append corresponding events',async()=>{await createOrUpdateEmergencyContact(a.id,'Test','contact.invalid',null,true);await setEmergencyContactNotifications(a.id,false);await setEmergencyContactNotifications(a.id,true);await deleteEmergencyContact(a.id);const events=await prisma.userConsent.findMany({where:{userId:a.id,purpose:'emergency_alert_sharing'},orderBy:[{recordedAt:'asc'},{id:'asc'}],select:{granted:true}});assert.deepEqual(events.map(e=>e.granted),[true,false,true,false])});

test('account deletion succeeds while provider send is slow',async()=>{
  const password='synthetic-test-password';const passwordHash=await services.passwords.hash(password);
  const user=await prisma.user.create({data:{email:prefix+randomUUID()+suffix,passwordHash}});const token=await fixtureToken(prisma,user.id);const legacyToken=(await services.sessions.create({userId:user.id})).accessToken;
  await createOrUpdateEmergencyContact(user.id,'Test','contact.invalid',null,true);let started,release;const begun=new Promise(r=>{started=r});const barrier=new Promise(r=>{release=r});
  const send=createGuardedEmergencySender({db:prisma,email:{send:async()=>{started();await barrier;return {accepted:true}}}});
  const pending=send({id:user.id},{contact_email:'contact.invalid'});let timer;try{await Promise.race([begun,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('send did not start')),20000)})]);const response=await call('delete','/api/auth/account',legacyToken).send({password});assert.equal(response.status,200)}finally{clearTimeout(timer);release()}
  assert.equal(await pending,true);assert.equal(await prisma.user.count({where:{id:user.id}}),0);
});

test('account deletion still succeeds while coordinating consent locks',async()=>{
  const password='synthetic-test-password';const passwordHash=await services.passwords.hash(password);
  const user=await prisma.user.create({data:{email:prefix+randomUUID()+suffix,passwordHash}});const token=await fixtureToken(prisma,user.id);const legacyToken=(await services.sessions.create({userId:user.id})).accessToken;
  const mood=await call('post','/api/me/mood-checkins',token).send({moodLabel:'calm'});const journal=await call('post','/api/me/journals',token).send({body:'fixture'});assert.equal(mood.status,201);assert.equal(journal.status,201);const response=await call('delete','/api/auth/account',legacyToken).send({password});assert.equal(response.status,200);assert.equal(await prisma.user.count({where:{id:user.id}}),0);assert.equal(await prisma.moodCheckin.count({where:{userId:user.id}}),0);assert.equal(await prisma.journalEntry.count({where:{userId:user.id}}),0);
});

test('mood range handles DST and cursor ties; cross-user delete denied',async()=>{
 const pref={language:'en',timezone:'America/New_York',activityTypes:[],supportModes:[],accessibility:{}};assert.equal((await call('put','/api/me/preferences',tokenA).send(pref)).status,200);
 const ids=[];for(let i=0;i<3;i++){let r=await call('post','/api/me/mood-checkins',tokenA).send({moodLabel:'calm',moodScore:7});assert.equal(r.status,201);ids.push(r.body.data.id)}
 await prisma.moodCheckin.updateMany({where:{id:{in:ids}},data:{createdAt:new Date('2026-03-08T06:30:00Z')}});
 for (const when of ['2026-03-08T05:00:00Z','2026-03-09T03:59:59Z','2026-03-08T04:59:59Z','2026-03-09T04:00:00Z']) {const r=await call('post','/api/me/mood-checkins',tokenA).send({moodLabel:'calm'});assert.equal(r.status,201);await prisma.moodCheckin.update({where:{id:r.body.data.id},data:{createdAt:new Date(when)}})}
 await prisma.$executeRaw`UPDATE mood_checkins SET created_at=created_at + interval '1 microsecond' WHERE id=${ids[0]}`;
 const all=[];let cursor;do{const q={from:'2026-03-08',to:'2026-03-08',limit:1};if(cursor)q.cursor=cursor;const r=await call('get','/api/me/mood-checkins',tokenA).query(q);assert.equal(r.status,200);all.push(...r.body.data.map(x=>x.id));cursor=r.body.nextCursor}while(cursor);assert.equal(all.length,5);assert.equal(new Set(all).size,5);const other=await call('get','/api/me/mood-checkins',tokenB).query({from:'2026-03-08',to:'2026-03-08'});assert.equal(other.status,200);assert.equal(other.body.data.length,0);assert.equal((await call('delete','/api/me/mood-checkins/'+ids[0],tokenB)).status,404);assert.equal((await call('delete','/api/me/mood-checkins/'+ids[0],tokenA)).status,204);
});
test('user journal CRUD is scoped and validates limits',async()=>{let r=await call('post','/api/me/journals',tokenA).send({title:'Title',body:'Entry'});assert.equal(r.status,201);const id=r.body.data.id;const day=DateTime.fromISO(r.body.data.createdAt,{zone:'utc'}).setZone('America/New_York').toISODate();let listed=await call('get','/api/me/journals',tokenA).query({from:day,to:day});assert.equal(listed.status,200);assert.ok(listed.body.data.some(x=>x.id===id));assert.equal(r.body.data.origin,'user');assert.equal((await call('get','/api/me/journals/'+id,tokenB)).status,404);assert.equal((await call('delete','/api/me/journals/'+id,tokenB)).status,404);assert.equal((await call('patch','/api/me/journals/'+id,tokenB).send({body:'Change'})).status,404);assert.equal((await call('patch','/api/me/journals/'+id,tokenA).send({body:'Changed'})).status,200);r=await call('get','/api/me/journals',tokenA).query({from:'2020-01-01',to:'2020-12-31'});assert.equal(r.status,200);assert.equal((await call('post','/api/me/journals',tokenA).send({body:'x'.repeat(6001)})).status,400);assert.equal((await call('delete','/api/me/journals/'+id,tokenA)).status,204)});

test('clock skew: completion and journal edit timestamps come from the DB, never before their start', async () => {
 // Own router instance: the shared app's per-user write limit (30/min) is already used up by earlier tests.
 const skewApp=express();skewApp.use(express.json());skewApp.use('/api/me',fixtureAuth(prisma),createWellbeingRouter(prisma));
 const call=(method,path,token)=>request(skewApp)[method](path).set('Authorization',`Bearer ${token}`);
 const published=randomUUID();
 try{
  await prisma.contentItem.create({data:{id:published,title:'Skew fixture',contentType:'audio',language:'en',status:'published'}});
  let r=await call('post','/api/me/activity-sessions',tokenA).send({contentItemId:published});assert.equal(r.status,201);const sid=r.body.data.id;
  // Simulate the app clock running behind the DB: started_at is 5 s ahead of any JS Date.
  await prisma.$executeRaw`UPDATE activity_sessions SET started_at=clock_timestamp()+interval '5 seconds' WHERE id=${sid}`;
  r=await call('patch','/api/me/activity-sessions/'+sid,tokenA).send({status:'completed'});assert.equal(r.status,200);
  const [row]=await prisma.$queryRaw`SELECT completed_at>=started_at AS ok FROM activity_sessions WHERE id=${sid}`;assert.equal(row.ok,true);
  r=await call('post','/api/me/journals',tokenA).send({body:'skew fixture'});assert.equal(r.status,201);const jid=r.body.data.id;
  await prisma.$executeRaw`UPDATE journal_entries SET created_at=clock_timestamp()+interval '5 seconds' WHERE id=${jid}`;
  r=await call('patch','/api/me/journals/'+jid,tokenA).send({title:null});assert.equal(r.status,200);assert.equal(r.body.data.body,'skew fixture');assert.equal(r.body.data.title,null);
  const [j]=await prisma.$queryRaw`SELECT updated_at>=created_at AS ok FROM journal_entries WHERE id=${jid}`;assert.equal(j.ok,true);
  await call('delete','/api/me/journals/'+jid,tokenA);
 }finally{await prisma.activitySession.deleteMany({where:{contentItemId:published}});await prisma.contentItem.deleteMany({where:{id:published}})}
});
