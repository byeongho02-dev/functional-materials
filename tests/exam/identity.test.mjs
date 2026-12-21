import test from 'node:test';
import assert from 'node:assert/strict';
import {TOTP} from 'otpauth';
import {openDatabase} from '../../server/exam/sqlite.mjs';
import {handleExam,provisionUser,importBank} from '../../server/exam/service.mjs';
import {testBank} from './fixture.mjs';
import {testMfaKey} from './mfa-fixture.mjs';
import {parseRosterCSV,credentialsCSV} from '../../exam/roster.js';
async function fixture(run){
  const db=openDatabase(':memory:');await importBank(db,testBank);let now=Date.now();
  const ids={};for(const [loginId,role,classId]of [['admin-one','admin','class-a'],['admin-other','admin','class-b'],['student-one','student','class-a']])ids[loginId]=await provisionUser(db,{loginId,role,classId,name:loginId,studentCode:role==='student'?'S-ONE':'',password:'FixturePassword!2026',mustChangePassword:false});
  const call=async(path,{method='GET',body,cookie,config={},origin='https://exam.test'}={})=>{
    const response=await handleExam(new Request('https://exam.test/api/exam'+path,{method,headers:{Origin:origin,'X-Exam-Client':'1',...(cookie?{Cookie:cookie}:{})},...(method==='GET'?{}:{body:JSON.stringify(body??{})})}),{db,rosterClassId:'class-a',review:true,allowReviewRestart:true,mfaEncryptionKey:testMfaKey,studentAuthMode:'accounts',clock:()=>now,...config});
    return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  };
  const login=(loginId='admin-one',audience='admin',password='FixturePassword!2026')=>call('/login',{method:'POST',body:{loginId,audience,password}});
  const admin=async(loginId='admin-one')=>{
    const logged=await login(loginId),cookie=logged.cookie,setup=await call('/mfa/enroll',{method:'POST',cookie});assert.equal(setup.status,200);
    const result=await call('/mfa/confirm',{method:'POST',cookie,body:{code:new TOTP({secret:setup.body.secret}).generate({timestamp:now})}});assert.equal(result.status,200);
    return {cookie,setup:setup.body,recoveryCodes:result.body.recoveryCodes};
  };
  try{await run({db,ids,call,login,admin,advance:ms=>{now+=ms;},time:()=>now});}finally{db.close();}
}
test('name-only entry is retired, signup/role forgery is unavailable, and login uses the registered identity',async()=>fixture(async({call,login})=>{
  assert.equal((await call('/enter',{method:'POST',body:{studentCode:'S-ONE',name:'student-one',role:'admin'}})).status,410);
  assert.equal((await call('/login',{method:'POST',body:{loginId:'S-ONE',audience:'student',name:'Someone Else'}})).status,401);
  assert.equal((await login('student-one','admin')).status,401);
  const ok=await login('S-ONE','student');assert.equal(ok.status,200);assert.equal(ok.body.user.name,'student-one');assert.equal(ok.body.user.role,'student');
  assert.equal((await call('/mfa/enroll',{method:'POST',cookie:ok.cookie})).status,403);
}));
test('administrator password alone cannot read results, questions, register users or issue passwords',async()=>fixture(async({call,login,ids})=>{
  const {cookie,body}=await login();assert.equal(body.user.role,'admin');assert.equal(body.user.mfa.verified,false);
  for(const [path,method]of [['/admin/overview','GET'],['/admin/questions','GET'],['/admin/students','POST'],[`/admin/students/${ids['student-one']}/password`,'POST']])assert.equal((await call(path,{method,cookie})).body.code,'MFA_REQUIRED');
}));
test('MFA secrets are encrypted, QR is generated locally, and enrollment needs the correct OTP',async()=>fixture(async({db,call,login,time})=>{
  const {cookie}=await login(),setup=await call('/mfa/enroll',{method:'POST',cookie});assert.equal(setup.status,200);assert.ok(setup.body.qrDataUrl.startsWith('data:image/svg+xml;base64,'));
  const row=await db.prepare('SELECT * FROM exam_admin_mfa').first();assert.ok(!row.pending_cipher.includes(setup.body.secret));assert.equal(row.secret_cipher,null);
  assert.equal((await call('/mfa/confirm',{method:'POST',cookie,body:{code:'invalid'}})).status,400);
  const confirmed=await call('/mfa/confirm',{method:'POST',cookie,body:{code:new TOTP({secret:setup.body.secret}).generate({timestamp:time()})}});assert.equal(confirmed.status,200);assert.equal(confirmed.body.recoveryCodes.length,10);
  assert.equal((await call('/admin/overview',{cookie})).status,200);
  const enabled=await db.prepare('SELECT * FROM exam_admin_mfa').first();assert.equal(enabled.pending_cipher,null);assert.ok(enabled.secret_cipher);assert.ok(!enabled.recovery_hashes_json.includes(confirmed.body.recoveryCodes[0]));
}));
test('OTP reuse, backup-code reuse and concurrent replay are rejected',async()=>fixture(async({call,login,admin,advance,time})=>{
  const first=await admin(),second=(await login()).cookie;
  const code=new TOTP({secret:first.setup.secret}).generate({timestamp:time()});assert.equal((await call('/mfa/verify',{method:'POST',cookie:second,body:{code}})).status,400);
  advance(30000);const fresh=new TOTP({secret:first.setup.secret}).generate({timestamp:time()});
  const replay=await Promise.all([1,2].map(()=>call('/mfa/verify',{method:'POST',cookie:second,body:{code:fresh}})));assert.deepEqual(replay.map(row=>row.status).sort(),[200,400]);
  const third=(await login()).cookie,recovery=first.recoveryCodes[0];assert.equal((await call('/mfa/recover',{method:'POST',cookie:third,body:{recoveryCode:recovery}})).status,200);
  assert.equal((await call('/mfa/recover',{method:'POST',cookie:third,body:{recoveryCode:recovery}})).status,400);
}));
test('MFA failures are throttled, pending enrollment expires, and key configuration fails closed',async()=>fixture(async({call,login,advance})=>{
  const {cookie}=await login();assert.equal((await call('/mfa/enroll',{method:'POST',cookie,config:{mfaEncryptionKey:null}})).status,503);
  await call('/mfa/enroll',{method:'POST',cookie});advance(600001);assert.equal((await call('/mfa/confirm',{method:'POST',cookie,body:{code:'000000'}})).body.code,'MFA_PENDING');
  await call('/mfa/enroll',{method:'POST',cookie});for(let index=0;index<6;index++)await call('/mfa/confirm',{method:'POST',cookie,body:{code:'invalid'}});
  assert.equal((await call('/mfa/confirm',{method:'POST',cookie,body:{code:'invalid'}})).status,429);
}));
test('administrator verification expires without deleting accounts or records',async()=>fixture(async({call,admin,advance})=>{
  const {cookie}=await admin();advance(30*60*1000+1);assert.equal((await call('/admin/overview',{cookie})).body.code,'MFA_REQUIRED');assert.equal((await call('/session',{cookie})).body.user.mfa.verified,false);
}));
test('registered users receive expiring temporary passwords, must change them and cannot choose their name',async()=>fixture(async({db,call,admin})=>{
  const {cookie}=await admin(),created=await call('/admin/students',{method:'POST',cookie,body:{studentCode:'20260002',name:'등록 이름',role:'admin',classId:'class-b'}});assert.equal(created.status,201);
  const row=await db.prepare('SELECT * FROM exam_users WHERE id=?').bind(created.body.id).first();assert.equal(row.role,'student');assert.equal(row.class_id,'class-a');assert.notEqual(row.password_hash,created.body.temporaryPassword);
  const logged=await call('/login',{method:'POST',body:{loginId:'20260002',password:created.body.temporaryPassword,audience:'student',name:'바꾼 이름'}});assert.equal(logged.body.user.name,'등록 이름');assert.equal(logged.body.user.mustChangePassword,true);
  assert.equal((await call('/attempts',{method:'POST',cookie:logged.cookie})).body.code,'PASSWORD_CHANGE');
  assert.equal((await call('/password',{method:'POST',cookie:logged.cookie,body:{currentPassword:created.body.temporaryPassword,newPassword:'StudentChanged!2026'}})).status,200);
  const started=await call('/attempts',{method:'POST',cookie:logged.cookie,body:{userId:'admin-one',name:'바꾼 이름'}});assert.equal(started.body.participant.name,'등록 이름');assert.equal(started.body.participant.studentCode,'20260002');assert.ok(started.body.identityConfirmedAt);
  await db.prepare("UPDATE exam_users SET display_name='정정된 이름' WHERE id=?").bind(created.body.id).run();
  const result=await call(`/attempts/${started.body.id}/submit`,{method:'POST',cookie:logged.cookie});assert.equal(result.body.participant.name,'등록 이름');
}));
test('password reset revokes old sessions, retains saved answers, and requires another first-login change',async()=>fixture(async({call,admin,login,ids})=>{
  const manager=await admin(),student=await login('S-ONE','student'),attempt=(await call('/attempts',{method:'POST',cookie:student.cookie})).body;
  await call(`/attempts/${attempt.id}/answers`,{method:'PUT',cookie:student.cookie,body:{answers:{'test-0':'option-0'},revision:0}});
  const reset=await call(`/admin/students/${ids['student-one']}/password`,{method:'POST',cookie:manager.cookie});assert.equal(reset.status,200);assert.equal((await call('/session',{cookie:student.cookie})).body.user,null);
  const next=await login('S-ONE','student',reset.body.temporaryPassword);await call('/password',{method:'POST',cookie:next.cookie,body:{currentPassword:reset.body.temporaryPassword,newPassword:'ChangedAgain!2026'}});
  const resumed=(await call('/attempts',{method:'POST',cookie:next.cookie})).body;assert.equal(resumed.id,attempt.id);assert.equal(Object.keys(resumed.answers).length,1);
}));
test('administrators are class-scoped and duplicate/case-colliding student creation is atomic',async()=>fixture(async({call,admin,ids})=>{
  const one=await admin(),other=await admin('admin-other');
  assert.equal((await call(`/admin/students/${ids['student-one']}/password`,{method:'POST',cookie:other.cookie})).status,404);
  const results=await Promise.all(['Case-01','CASE-01'].map(studentCode=>call('/admin/students',{method:'POST',cookie:one.cookie,body:{studentCode,name:'등록 대상'}})));
  assert.deepEqual(results.map(row=>row.status).sort(),[201,409]);
}));
test('temporary passwords expire and cross-origin state changes remain blocked',async()=>fixture(async({call,admin,advance})=>{
  const {cookie}=await admin(),created=await call('/admin/students',{method:'POST',cookie,body:{studentCode:'EXPIRE',name:'만료 확인'}});
  advance(7*24*60*60*1000+1);assert.equal((await call('/login',{method:'POST',body:{loginId:'EXPIRE',password:created.body.temporaryPassword,audience:'student'}})).body.code,'PASSWORD_EXPIRED');
  assert.equal((await call('/admin/students',{method:'POST',cookie,origin:'https://other.test',body:{studentCode:'OTHER',name:'대상'}})).status,403);
}));
test('CSV import validates all rows before registration and exports spreadsheet-safe cells',()=>{
  assert.deepEqual(parseRosterCSV('\uFEFF학번,이름\r\nS-1,"홍,길동"\r\nS-2,김학생'),[{studentCode:'S-1',name:'홍,길동'},{studentCode:'S-2',name:'김학생'}]);
  for(const text of ['학번,이름\nS1,홍\ns1,김','학번,이름\n=BAD,이름','학번,이름\nS1,"미완료','학번,이름,비밀번호\nS1,홍,123'])assert.throws(()=>parseRosterCSV(text));
  assert.ok(credentialsCSV([{studentCode:'S1',name:'=FORMULA()',temporaryPassword:'test-only',expiresAt:1}]).includes("'=FORMULA()"));
});
test('changing the authenticator requires the current password and MFA; old factors remain until confirmation',async()=>fixture(async({db,call,login,admin,advance,time})=>{
  const first=await admin(),second=(await login()).cookie;
  assert.equal((await call('/mfa/enroll',{method:'POST',cookie:second,body:{password:'FixturePassword!2026'}})).body.code,'MFA_REQUIRED');
  assert.equal((await call('/admin/overview',{cookie:first.cookie,config:{mfaEncryptionKey:null}})).body.code,'MFA_REQUIRED');
  assert.equal((await call('/mfa/enroll',{method:'POST',cookie:first.cookie,body:{password:'wrong'}})).status,400);
  const setup=await call('/mfa/enroll',{method:'POST',cookie:first.cookie,body:{password:'FixturePassword!2026'}});assert.equal(setup.status,200);
  assert.equal((await call('/mfa/recover',{method:'POST',cookie:second,body:{recoveryCode:first.recoveryCodes[0]}})).status,200);
  const pending=await db.prepare('SELECT * FROM exam_admin_mfa').first();assert.ok(pending.pending_cipher&&pending.secret_cipher);
  const done=await call('/mfa/confirm',{method:'POST',cookie:first.cookie,body:{code:new TOTP({secret:setup.body.secret}).generate({timestamp:time()})}});assert.equal(done.status,200);
  assert.equal((await call('/session',{cookie:second})).body.user,null);
  const next=(await login()).cookie;assert.equal((await call('/mfa/recover',{method:'POST',cookie:next,body:{recoveryCode:first.recoveryCodes[1]}})).status,400);
  assert.equal((await call('/mfa/recover',{method:'POST',cookie:next,body:{recoveryCode:done.body.recoveryCodes[0]}})).status,200);
}));
