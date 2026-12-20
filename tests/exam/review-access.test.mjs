import test from 'node:test';
import assert from 'node:assert/strict';
import {accountFixture} from './account-fixture.mjs';
import {testBank,testUsers} from './fixture.mjs';
const fixture=run=>accountFixture(run,{allowReviewRestart:true,reviewOpenEntry:true});
test('legacy review flags cannot enable name-only admission or anonymous account creation',async()=>fixture(async({db,call})=>{
  for(const config of [{},{review:false},{reviewOpenEntry:false}]){
    const r=await call('/enter',{method:'POST',body:{studentCode:'UNREGISTERED',name:'체험 학생',role:'admin'},config});assert.equal(r.status,410);
    const session=(await call('/session',{config})).body;assert.equal(session.authMode,'accounts');assert.equal(session.reviewAccess.openEntry,false);
  }assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM exam_users').first()).n,3);
}));
test('review restart closes an active attempt and preserves the account-owned answer snapshot',async()=>fixture(async({db,call,login})=>{
  const first=await login(),old=(await call('/attempts',{method:'POST',cookie:first.cookie})).body;
  await call(`/attempts/${old.id}/answers`,{method:'PUT',cookie:first.cookie,body:{answers:{'test-0':'option-0'},revision:0}});
  const second=await login();assert.equal((await call('/overview',{cookie:second.cookie})).body.current,old.id);
  assert.equal((await call('/review/restart',{method:'POST',cookie:second.cookie})).status,200);
  const fresh=(await call('/attempts',{method:'POST',cookie:second.cookie})).body;assert.notEqual(fresh.id,old.id);assert.equal(fresh.departureCount,0);assert.deepEqual(fresh.answers,{});
  assert.equal((await call(`/attempts/${old.id}/result`,{cookie:second.cookie})).body.correct,1);
  const retained=(await call(`/admin/attempts/${old.id}`,{cookie:(await login(2)).cookie})).body;assert.equal(retained.reason,'review_restart');assert.equal(retained.correct,1);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM exam_audit WHERE action='review_restart'").first()).n,1);
}));
test('review restart after submission preserves the previous result',async()=>fixture(async({call,login})=>{
  const {cookie}=await login(),old=(await call('/attempts',{method:'POST',cookie})).body;await call(`/attempts/${old.id}/submit`,{method:'POST',cookie});
  assert.equal((await call('/attempts',{method:'POST',cookie})).body.code,'ATTEMPT_LIMIT');await call('/review/restart',{method:'POST',cookie});
  assert.equal((await call('/attempts',{method:'POST',cookie})).status,201);assert.equal((await call(`/attempts/${old.id}/result`,{cookie})).body.status,'submitted');
}));
test('restart requires authentication, review mode, explicit permission and the server-selected class',async()=>fixture(async({call,login})=>{
  assert.equal((await call('/review/restart',{method:'POST'})).status,401);const {cookie}=await login();
  for(const config of [{review:false},{allowReviewRestart:false},{rosterClassId:'class-b'}]){assert.equal((await call('/review/restart',{method:'POST',cookie,config})).status,403);assert.equal((await call('/overview',{cookie,config})).body.reviewRestartAvailable,false);}
  for(const index of [1,2])assert.equal((await call('/review/restart',{method:'POST',cookie:(await login(index)).cookie})).status,403);
}));
test('students and password-only administrators cannot read answer keys',async()=>fixture(async({call,login})=>{
  assert.equal((await call('/admin/questions')).status,401);assert.equal((await call('/admin/questions',{cookie:(await login()).cookie})).status,403);
  const first=await call('/login',{method:'POST',body:{loginId:testUsers[2].loginId,password:testUsers[2].password,audience:'admin'}});assert.equal((await call('/admin/questions',{cookie:first.cookie})).body.code,'MFA_REQUIRED');
}));
test('a class-scoped MFA-authenticated administrator can review every question and explanation',async()=>fixture(async({call,login})=>{
  const response=await call('/admin/questions',{cookie:(await login(2)).cookie});assert.equal(response.status,200);assert.equal(response.body.questions.length,15);assert.equal(response.body.version,testBank.version);
  for(const [index,q]of response.body.questions.entries()){assert.equal(q.correctId,testBank.questions[index].correctId);assert.equal(q.explanation,testBank.questions[index].explanation);assert.equal(q.options.length,4);}
}));
test('student inventory reports fifteen real questions without prompts or answer keys',async()=>fixture(async({call,login})=>{
  const overview=(await call('/overview',{cookie:(await login()).cookie})).body;assert.equal(overview.ready,true);assert.equal(overview.exam.version,testBank.version);assert.equal(overview.exam.questionCount,15);assert.equal(overview.exam.beginner,10);assert.equal(overview.exam.intermediate,5);assert.deepEqual(overview.exam.themes.map(t=>t.count),[3,3,3,2,2,2]);assert.doesNotMatch(JSON.stringify(overview),/correctId|prompt|explanation|feedback|options/);
}));
test('a new password session resumes instead of granting an unauthenticated reset',async()=>fixture(async({call,login})=>{
  const first=await login(),old=(await call('/attempts',{method:'POST',cookie:first.cookie})).body;await call(`/attempts/${old.id}/departures`,{method:'POST',cookie:first.cookie,body:{episodeId:'review-away',kind:'hidden'}});
  const second=await login(),resumed=(await call('/attempts',{method:'POST',cookie:second.cookie})).body;assert.equal(resumed.id,old.id);assert.equal(resumed.departureCount,1);
}));
