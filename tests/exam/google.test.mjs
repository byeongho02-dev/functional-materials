import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../../server/exam/sqlite.mjs';
import {handleExam,provisionUser,importBank} from '../../server/exam/service.mjs';
import {testBank,testUsers} from './fixture.mjs';
import {seedTestMfa,testMfaKey,testRecoveryCode} from './mfa-fixture.mjs';
import {googleFixture,googleTestClientId} from './google-fixture.mjs';
import {examSecurityHeaders} from '../../server/exam/security-headers.mjs';
const proof=await googleFixture();
async function fixture(run){
  const db=openDatabase(':memory:');await importBank(db,testBank);for(const user of testUsers){const id=await provisionUser(db,user);if(user.role==='professor')await seedTestMfa(db,id);}
  let now=Date.now();
  const call=async(path,{method='GET',body,cookie,origin='https://exam.test',config={}}={})=>{
    const response=await handleExam(new Request('https://exam.test/api/exam'+path,{method,headers:{Origin:origin,'X-Exam-Client':'1',...(cookie?{Cookie:cookie}:{})},...(method==='GET'?{}:{body:JSON.stringify(body??{})})}),{db,review:true,rosterClassId:'class-a',mfaEncryptionKey:testMfaKey,googleClientId:googleTestClientId,googleVerifier:proof.verify,clock:()=>now,...config});
    return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0],setCookie:response.headers.get('set-cookie')};
  };
  const challenge=()=>call('/google/challenge',{method:'POST'});
  const login=async(claims={},extra={})=>{const ch=await challenge(),token=await proof.sign(ch.body.nonce,claims);return call('/google/login',{method:'POST',cookie:ch.cookie,body:{credential:token,role:'admin',classId:'class-b',studentCode:'TEST-01',...extra}});};
  try{await run({db,call,challenge,login,advance:ms=>now+=ms});}finally{db.close();}
}
test('Google mode is the default, exposes only a public client ID and fails closed without configuration',async()=>fixture(async({call})=>{
  const configured=(await call('/session')).body;assert.equal(configured.authMode,'google');assert.equal(configured.google.clientId,googleTestClientId);
  for(const googleClientId of [undefined,'bad-id','123.apps.googleusercontent.com','123-'+('a'.repeat(250))+'.apps.googleusercontent.com']){
    const session=(await call('/session',{config:{googleClientId}})).body;assert.equal(session.google.configured,false);assert.equal(session.google.clientId,null);
    for(const path of ['/google/challenge','/google/login'])assert.equal((await call(path,{method:'POST',config:{googleClientId}})).body.code,'GOOGLE_CONFIG');
  }
}));
test('student password entry and legacy sessions cannot bypass configured Google mode; admin password plus MFA remains',async()=>fixture(async({db,call})=>{
  assert.equal((await call('/login',{method:'POST',body:{loginId:testUsers[0].loginId,password:testUsers[0].password,audience:'student'}})).body.code,'GOOGLE_ONLY');
  const legacy=await call('/login',{method:'POST',body:{loginId:testUsers[0].loginId,password:testUsers[0].password},config:{studentAuthMode:'accounts'}});assert.equal(legacy.status,200);
  assert.equal((await call('/session',{cookie:legacy.cookie})).body.user,null);
  const admin=await call('/login',{method:'POST',body:{loginId:testUsers[2].loginId,password:testUsers[2].password,audience:'admin'}});assert.equal(admin.status,200);assert.equal((await call('/admin/overview',{cookie:admin.cookie})).body.code,'MFA_REQUIRED');
  assert.equal((await call('/mfa/recover',{method:'POST',cookie:admin.cookie,body:{recoveryCode:testRecoveryCode('UNIT',0)}})).status,200);assert.equal((await call('/admin/overview',{cookie:admin.cookie})).status,200);
}));
test('first Google login creates only a student and binds to Google sub, not requested role/name/email matches',async()=>fixture(async({db,call,login})=>{
  const logged=await login({email:'professor-test@example.test',name:'검증 교수'});assert.equal(logged.status,200);assert.equal(logged.body.user.role,'student');assert.equal(logged.body.user.classId,'class-a');assert.equal(logged.body.user.entryMethod,'google');assert.equal(logged.body.user.mustChangePassword,false);assert.equal(logged.body.user.email,'professor-test@example.test');
  assert.equal((await call('/admin/questions',{cookie:logged.cookie})).status,403);
  const row=await db.prepare('SELECT * FROM exam_users WHERE id=?').bind(logged.body.user.id).first();assert.equal(row.password_hash,'!google-only');
  const count=(await db.prepare('SELECT COUNT(*) AS n FROM exam_google_identities').first()).n;assert.equal(count,1);
  assert.doesNotMatch(JSON.stringify(logged.body),/credential|password_hash|secret_cipher|nonce_hash/);
}));
test('server nonce is cookie-bound, expires, and is consumed once even during concurrent replay',async()=>fixture(async({call,challenge,advance})=>{
  const a=await challenge(),b=await challenge(),token=await proof.sign(a.body.nonce);
  assert.match(a.setCookie,/HttpOnly/);assert.match(a.setCookie,/SameSite=Strict/);assert.match(a.setCookie,/Secure/);
  assert.equal((await call('/google/login',{method:'POST',body:{credential:token}})).status,401);
  assert.equal((await call('/google/login',{method:'POST',cookie:b.cookie,body:{credential:token}})).status,401);
  const race=await Promise.all([1,2].map(()=>call('/google/login',{method:'POST',cookie:a.cookie,body:{credential:token}})));assert.deepEqual(race.map(r=>r.status).sort(),[200,401]);
  assert.equal((await call('/google/login',{method:'POST',cookie:a.cookie,body:{credential:token}})).body.code,'GOOGLE_CHALLENGE');
  const expired=await challenge();advance(300001);assert.equal((await call('/google/login',{method:'POST',cookie:expired.cookie,body:{credential:await proof.sign(expired.body.nonce)}})).body.code,'GOOGLE_CHALLENGE');
}));
test('jose rejects wrong issuer/audience, expired/future tokens, invalid signatures and unverified identity claims',async()=>fixture(async({call,challenge})=>{
  for(const claims of [{iss:'https://evil.test'},{aud:'different-client'},{exp:Math.floor(Date.now()/1000)-60},{iat:Math.floor(Date.now()/1000)+120},{email_verified:false},{email:'bad'},{sub:''},{azp:'different-client'}]){
    const ch=await challenge(),token=await proof.sign(ch.body.nonce,claims);const r=await call('/google/login',{method:'POST',cookie:ch.cookie,body:{credential:token}});assert.equal(r.status,401,JSON.stringify(claims));
  }
  const ch=await challenge(),other=await googleFixture(),token=await other.sign(ch.body.nonce);assert.equal((await call('/google/login',{method:'POST',cookie:ch.cookie,body:{credential:token}})).status,401);
}));
test('invalid Google proofs are throttled and cross-origin challenges/logins are rejected',async()=>fixture(async({call,challenge})=>{
  const ch=await challenge();for(let n=0;n<6;n++)assert.equal((await call('/google/login',{method:'POST',cookie:ch.cookie,body:{credential:'invalid'}})).status,401);
  assert.equal((await call('/google/login',{method:'POST',cookie:ch.cookie,body:{credential:'invalid'}})).status,429);
  assert.equal((await call('/google/challenge',{method:'POST',cookie:ch.cookie})).status,429);
  for(const path of ['/google/challenge','/google/login'])assert.equal((await call(path,{method:'POST',origin:'https://evil.test'})).status,403);
}));
test('Google subject owns existing records across logins and email/name changes; equal emails never merge accounts',async()=>fixture(async({db,call,login})=>{
  const first=await login(),cookie=first.cookie,a=(await call('/attempts',{method:'POST',cookie})).body;
  await call(`/attempts/${a.id}/answers`,{method:'PUT',cookie,body:{answers:{'test-0':'option-0'},revision:0}});
  const next=await login({email:'changed@example.test',name:'변경 표시 이름'});assert.equal(next.body.user.id,first.body.user.id);assert.equal((await call('/overview',{cookie:next.cookie})).body.current,a.id);
  const sameEmail=await login({sub:'different-google-sub',email:'changed@example.test'});assert.notEqual(sameEmail.body.user.id,next.body.user.id);assert.equal((await call(`/attempts/${a.id}`,{cookie:sameEmail.cookie})).status,404);
  const done=(await call(`/attempts/${a.id}/submit`,{method:'POST',cookie:next.cookie})).body;assert.equal(done.correct,1);assert.equal(done.participant.email,'sample@example.test');assert.equal(done.participant.name,'구글 예시 응시자');assert.equal(done.participant.entryMethod,'google');
  assert.equal((await call('/password',{method:'POST',cookie:next.cookie})).body.code,'GOOGLE_ACCOUNT');
}));
test('concurrent Google logins for the same subject create one account; disabled or other-class accounts remain blocked',async()=>fixture(async({db,login,call})=>{
  const both=await Promise.all([login(),login()]);assert.ok(both.every(r=>r.status===200));assert.equal(both[0].body.user.id,both[1].body.user.id);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM exam_google_identities').first()).n,1);
  const id=both[0].body.user.id;await db.prepare('UPDATE exam_users SET is_active=0 WHERE id=?').bind(id).run();assert.equal((await login()).status,403);assert.equal((await call('/session',{cookie:both[0].cookie})).body.user,null);
  await db.prepare("UPDATE exam_users SET is_active=1,class_id='class-b' WHERE id=?").bind(id).run();assert.equal((await login()).status,403);
}));
test('administrator roster distinguishes Google identities and cannot issue a password for them',async()=>fixture(async({call,login})=>{
  const student=await login(),admin=await call('/login',{method:'POST',body:{loginId:testUsers[2].loginId,password:testUsers[2].password,audience:'admin'}});
  await call('/mfa/recover',{method:'POST',cookie:admin.cookie,body:{recoveryCode:testRecoveryCode('UNIT',0)}});
  const roster=(await call('/admin/overview',{cookie:admin.cookie})).body.students.find(u=>u.id===student.body.user.id);assert.equal(roster.account_type,'google');assert.equal(roster.google_email,'sample@example.test');
  assert.equal((await call(`/admin/students/${student.body.user.id}/password`,{method:'POST',cookie:admin.cookie})).body.code,'GOOGLE_ACCOUNT');
}));
test('Google iframe/script endpoints and popup policy are narrow and explicit',()=>{
  assert.match(examSecurityHeaders['Content-Security-Policy'],/script-src 'self' https:\/\/accounts\.google\.com\/gsi\/client;/);
  assert.match(examSecurityHeaders['Content-Security-Policy'],/frame-src https:\/\/accounts\.google\.com\/gsi\//);
  assert.equal(examSecurityHeaders['Cross-Origin-Opener-Policy'],'same-origin-allow-popups');assert.doesNotMatch(examSecurityHeaders['Content-Security-Policy'],/\*/);
});
test('only the configured-group administrator with MFA can save a Google client ID; runtime-managed settings remain protected',async()=>fixture(async({call,login})=>{
  const config={googleClientId:undefined,studentAuthMode:'accounts'},first=await call('/login',{method:'POST',config,body:{loginId:testUsers[2].loginId,password:testUsers[2].password,audience:'admin'}});
  assert.equal((await call('/admin/google-settings',{config})).status,401);
  assert.equal((await call('/admin/google-settings',{cookie:first.cookie,config})).body.code,'MFA_REQUIRED');
  await call('/mfa/recover',{method:'POST',cookie:first.cookie,config,body:{recoveryCode:testRecoveryCode('UNIT',0)}});
  assert.equal((await call('/admin/google-settings',{method:'POST',cookie:first.cookie,config,body:{clientId:'invalid'}})).status,400);
  assert.equal((await call('/admin/google-settings',{method:'POST',cookie:first.cookie,body:{clientId:googleTestClientId}})).body.code,'GOOGLE_RUNTIME');
  assert.equal((await call('/admin/google-settings',{method:'POST',cookie:first.cookie,config,body:{clientId:googleTestClientId}})).status,200);
  const studentSession=(await call('/session',{config})).body;assert.equal(studentSession.authMode,'google');assert.equal(studentSession.google.clientId,googleTestClientId);
  const settings=(await call('/admin/google-settings',{cookie:first.cookie,config})).body;assert.equal(settings.source,'admin');assert.equal(settings.editable,true);
  assert.equal((await call('/admin/google-settings',{cookie:first.cookie,config:{...config,rosterClassId:'class-b'}})).status,403);
}));
test('changing a saved client ID invalidates pending proofs and Google sessions while preserving answers and administrator access',async()=>fixture(async({db,call,login})=>{
  const admin=await call('/login',{method:'POST',body:{loginId:testUsers[2].loginId,password:testUsers[2].password,audience:'admin'}});await call('/mfa/recover',{method:'POST',cookie:admin.cookie,body:{recoveryCode:testRecoveryCode('UNIT',0)}});
  await db.prepare('INSERT INTO exam_google_settings(class_id,google_client_id,updated_at,updated_by) VALUES(?,?,?,?)').bind('class-a',googleTestClientId,Date.now(),(await call('/session',{cookie:admin.cookie})).body.user.id).run();
  const first=await login(),attempt=(await call('/attempts',{method:'POST',cookie:first.cookie})).body;
  await call(`/attempts/${attempt.id}/answers`,{method:'PUT',cookie:first.cookie,body:{answers:{'test-0':'option-0'},revision:0}});
  const pending=await call('/google/challenge',{method:'POST',config:{googleClientId:undefined}});
  const change=await call('/admin/google-settings',{method:'POST',cookie:admin.cookie,config:{googleClientId:undefined},body:{clientId:'9876543210-other-app.apps.googleusercontent.com'}});assert.equal(change.status,200);
  assert.equal((await call('/session',{cookie:first.cookie,config:{googleClientId:undefined}})).body.user,null);
  assert.equal((await call('/google/login',{method:'POST',cookie:pending.cookie,config:{googleClientId:undefined},body:{credential:await proof.sign(pending.body.nonce)}})).body.code,'GOOGLE_CHALLENGE');
  assert.equal((await call('/admin/overview',{cookie:admin.cookie,config:{googleClientId:undefined}})).status,200);
  assert.equal(JSON.parse((await db.prepare('SELECT answers_json FROM exam_attempts WHERE id=?').bind(attempt.id).first()).answers_json)['test-0'],'option-0');
}));
