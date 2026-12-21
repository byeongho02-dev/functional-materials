import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../../server/exam/sqlite.mjs';
import {handleExam,importBank,provisionUser} from '../../server/exam/service.mjs';
import {operatingExamOptions} from '../../server/exam/operating-policy.mjs';
import {testBank} from './fixture.mjs';
import {googleFixture,googleTestClientId} from './google-fixture.mjs';
import {seedTestMfa,testMfaKey,testRecoveryCode} from './mfa-fixture.mjs';

async function fixture(run){
 const db=openDatabase(':memory:'),proof=await googleFixture();await importBank(db,testBank);const ids={};
 for(const [loginId,role]of [['owner','admin'],['other-admin','admin'],['legacy','student']]){
  ids[loginId]=await provisionUser(db,{loginId,role,name:loginId,password:'OperatingFixture!2026',classId:'class-a',mustChangePassword:false});
  if(role==='admin')await seedTestMfa(db,ids[loginId]);
 }
 const base={db,rosterClassId:'class-a',ownerAdminId:ids.owner,mfaEncryptionKey:testMfaKey,googleClientId:googleTestClientId,googleVerifier:proof.verify};
 const call=async(path,{method='GET',cookie,body,options={},operating=true}={})=>{
  const env={...base,...options},r=await handleExam(new Request('https://exam.test/api/exam'+path,{method,headers:{Origin:'https://exam.test','X-Exam-Client':'1',...(cookie?{Cookie:cookie}:{})},...(method==='GET'?{}:{body:JSON.stringify(body??{})})}),operating?operatingExamOptions(env,{entry:'google',attempts:'limited'}):env);
  return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
 };
 const google=async(sub='operating-student')=>{const challenge=await call('/google/challenge',{method:'POST'});assert.equal(challenge.status,200);return call('/google/login',{method:'POST',cookie:challenge.cookie,body:{credential:await proof.sign(challenge.body.nonce,{sub})}});};
 const owner=async()=>{const r=await call('/login',{method:'POST',body:{loginId:'owner',password:'OperatingFixture!2026',audience:'admin'}});assert.equal(r.status,200);assert.equal((await call('/mfa/recover',{method:'POST',cookie:r.cookie,body:{recoveryCode:testRecoveryCode('UNIT',0)}})).status,200);return r;};
 try{await run({db,ids,call,google,owner});}finally{db.close();}
}

test('the public login service fails closed before Google setup and rejects legacy student passwords and sessions',async()=>fixture(async({call})=>{
 const legacy=await call('/login',{method:'POST',operating:false,options:{review:true,studentAuthMode:'accounts'},body:{loginId:'legacy',password:'OperatingFixture!2026',audience:'student'}});assert.equal(legacy.status,200);
 const options={googleClientId:undefined,review:true,allowReviewRestart:true,studentAuthMode:'accounts',restrictAdministrator:false};
 const session=await call('/session',{options,cookie:legacy.cookie});assert.equal(session.status,200);assert.equal(session.body.user,null);assert.equal(session.body.authMode,'google');assert.equal(session.body.google.configured,false);assert.equal(session.body.review,false);assert.equal(session.body.reviewAccess.restart,false);assert.equal(session.body.adminPolicy.ownerOnly,true);
 assert.equal((await call('/google/challenge',{method:'POST',options})).body.code,'GOOGLE_CONFIG');
 assert.equal((await call('/login',{method:'POST',options,body:{loginId:'legacy',password:'OperatingFixture!2026',audience:'student'}})).body.code,'GOOGLE_ONLY');
 assert.equal((await call('/login',{method:'POST',options,body:{loginId:'legacy',password:'OperatingFixture!2026',audience:'admin'}})).status,401);
 for(const path of ['/overview','/admin/overview','/admin/questions'])assert.equal((await call(path,{cookie:legacy.cookie,options})).status,401);
}));

test('a Google student gets one attempt across login sessions and cannot turn on review restart',async()=>fixture(async({db,call,google})=>{
 const student=await google(),cookie=student.cookie;assert.equal(student.status,200);assert.equal((await call('/overview',{cookie})).body.remaining,1);
 const first=(await call('/attempts',{method:'POST',cookie})).body;assert.equal((await call('/attempts',{method:'POST',cookie})).body.id,first.id);
 await call(`/attempts/${first.id}/submit`,{method:'POST',cookie});
 const spoof={review:true,allowReviewRestart:true,studentAuthMode:'accounts'};
 assert.equal((await call('/review/restart',{method:'POST',cookie,options:spoof,body:{review:true,allowance:100}})).body.code,'REVIEW_ONLY');
 const again=await google();assert.equal(again.body.user.id,student.body.user.id);assert.equal((await call('/attempts',{method:'POST',cookie:again.cookie})).body.code,'ATTEMPT_LIMIT');
 assert.equal((await call('/overview',{cookie:again.cookie})).body.reviewRestartAvailable,false);
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM exam_attempts WHERE user_id=?').bind(student.body.user.id).first()).n,1);
 assert.equal((await call(`/attempts/${first.id}/result`,{cookie:again.cookie})).status,200);
}));

test('only the owner with MFA can approve one pending retake and concurrent approvals do not multiply it',async()=>fixture(async({db,call,google,owner})=>{
 const student=await google(),cookie=student.cookie,first=(await call('/attempts',{method:'POST',cookie})).body;await call(`/attempts/${first.id}/submit`,{method:'POST',cookie});const path=`/admin/students/${student.body.user.id}/retake`;
 assert.equal((await call(path,{method:'POST'})).status,401);assert.equal((await call(path,{method:'POST',cookie})).status,403);
 assert.equal((await call('/login',{method:'POST',body:{loginId:'other-admin',password:'OperatingFixture!2026',audience:'admin'}})).body.code,'OWNER_ONLY');
 const passwordOnly=await call('/login',{method:'POST',body:{loginId:'owner',password:'OperatingFixture!2026',audience:'admin'}});assert.equal((await call(path,{method:'POST',cookie:passwordOnly.cookie})).body.code,'MFA_REQUIRED');
 const manager=await owner(),responses=await Promise.all([call(path,{method:'POST',cookie:manager.cookie}),call(path,{method:'POST',cookie:manager.cookie})]);assert.ok(responses.every(r=>r.status===200));assert.equal(responses.filter(r=>r.body.granted).length,1);
 assert.equal((await db.prepare('SELECT allowance FROM exam_users WHERE id=?').bind(student.body.user.id).first()).allowance,2);
 assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM exam_audit WHERE subject_id=? AND action='retake_granted'").bind(student.body.user.id).first()).n,1);
 const second=await call('/attempts',{method:'POST',cookie});assert.equal(second.status,201);assert.notEqual(second.body.id,first.id);await call(`/attempts/${second.body.id}/submit`,{method:'POST',cookie});assert.equal((await call('/attempts',{method:'POST',cookie})).body.code,'ATTEMPT_LIMIT');assert.equal((await call(`/attempts/${first.id}/result`,{cookie})).status,200);
}));

test('owner approval preserves the saved answer snapshot and does not add an unused first opportunity',async()=>fixture(async({db,call,google,owner})=>{
 const student=await google(),cookie=student.cookie,manager=await owner(),path=`/admin/students/${student.body.user.id}/retake`;
 assert.equal((await call(path,{method:'POST',cookie:manager.cookie})).body.granted,false);
 const first=(await call('/attempts',{method:'POST',cookie})).body,question=first.questions[0],answers={[question.id]:question.options[0].id};await call(`/attempts/${first.id}/answers`,{method:'PUT',cookie,body:{answers,revision:0}});
 assert.equal((await call(path,{method:'POST',cookie:manager.cookie})).body.granted,true);
 const stored=await db.prepare('SELECT * FROM exam_attempts WHERE id=?').bind(first.id).first();assert.equal(stored.status,'terminated');assert.equal(stored.reason,'professor_retake');assert.deepEqual(JSON.parse(stored.answers_json),answers);
 assert.equal((await call(path,{method:'POST',cookie:manager.cookie})).body.granted,false);assert.equal((await call('/overview',{cookie})).body.remaining,1);
}));
