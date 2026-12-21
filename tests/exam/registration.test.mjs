import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../../server/exam/sqlite.mjs';
import {handleExam,provisionUser,importBank} from '../../server/exam/service.mjs';
import {operatingExamOptions} from '../../server/exam/operating-policy.mjs';
import {digest} from '../../server/exam/domain.mjs';
import {testBank} from './fixture.mjs';
import {seedTestMfa,testMfaKey,testRecoveryCode} from './mfa-fixture.mjs';

const password='RegisteredStudent!2026';
const entry=(studentCode='SELF-001',extra={})=>({name:'직접 가입 응시자',studentCode,password,confirmPassword:password,confirmIdentity:true,...extra});
async function fixture(run){
 const db=openDatabase(':memory:');await importBank(db,testBank);const ids={};let now=Date.now();
 for(const [loginId,role]of [['owner','admin'],['other-admin','admin'],['legacy','student']]){ids[loginId]=await provisionUser(db,{loginId,name:loginId,classId:'class-a',studentCode:loginId,role,password,mustChangePassword:false});if(role==='admin')await seedTestMfa(db,ids[loginId]);}
 const base={db,rosterClassId:'class-a',ownerAdminId:ids.owner,mfaEncryptionKey:testMfaKey,clock:()=>now,clientAddress:'192.0.2.10'};
 const call=async(path,{method='GET',body,cookie,headers={},options={},raw=false}={})=>{const opts={...base,...options},response=await handleExam(new Request('https://exam.test/api/exam'+path,{method,headers:{Origin:'https://exam.test','X-Exam-Client':'1',...(cookie?{Cookie:cookie}:{}),...headers},...(method==='GET'?{}:{body:JSON.stringify(body??{})})}),raw?opts:operatingExamOptions(opts,{attempts:'limited'}));return {status:response.status,body:await response.json(),cookie:response.headers.get('Set-Cookie')?.split(';')[0],headers:response.headers};};
 const register=async(code,extra={})=>call('/register',{method:'POST',body:entry(code,extra)});
 const login=async(loginId,pw=password,audience='student')=>call('/login',{method:'POST',body:{loginId,password:pw,audience}});
 const owner=async()=>{const result=await login('owner',password,'admin');assert.equal(result.status,200);assert.equal((await call('/mfa/recover',{method:'POST',cookie:result.cookie,body:{recoveryCode:testRecoveryCode('UNIT',0)}})).status,200);return result;};
 try{await run({db,ids,call,register,login,owner,clock:()=>now,advance:()=>{now+=600001;}});}finally{db.close();}
}

test('registration opens without Google setup, hashes a personal password and immediately establishes a student session',async()=>fixture(async({db,call,register})=>{
 const settings=await call('/session',{options:{review:true,allowReviewRestart:true,allowSelfRegistration:false,studentAuthMode:'google'}});assert.equal(settings.body.authMode,'accounts');assert.equal(settings.body.registration.open,true);assert.equal(settings.body.google.configured,false);assert.equal(settings.body.review,false);assert.equal(settings.body.reviewAccess.restart,false);
 const registered=await register('self-001',{role:'admin',classId:'attacker',allowance:99,mustChangePassword:false});assert.equal(registered.status,201);assert.equal(registered.body.registered,true);assert.match(registered.headers.get('Set-Cookie'),/HttpOnly; SameSite=Strict.*Secure/);
 const session=await call('/session',{cookie:registered.cookie});assert.equal(session.body.user.role,'student');assert.equal(session.body.user.classId,'class-a');assert.equal(session.body.user.studentCode,'SELF-001');assert.equal(session.body.user.canManage,false);assert.equal(session.body.user.mustChangePassword,false);
 const stored=await db.prepare('SELECT * FROM exam_users WHERE id=?').bind(session.body.user.id).first();assert.notEqual(stored.password_hash,password);assert.ok(stored.salt);assert.ok(stored.self_registered_at>0);assert.equal(stored.allowance,1);assert.equal(stored.password_iterations,600000);assert.equal((await call('/overview',{cookie:registered.cookie})).body.remaining,1);assert.equal((await call('/admin/overview',{cookie:registered.cookie})).status,403);
}));

test('duplicate codes including concurrent case variants cannot overwrite or multiply an account',async()=>fixture(async({db,call,register})=>{
 const results=await Promise.all([register('same-id'),register('SAME-ID',{name:'다른 이름',password:'DifferentPersonal!2026',confirmPassword:'DifferentPersonal!2026'})]);assert.deepEqual(results.map(r=>r.status).sort(),[201,409]);
 const rows=await db.prepare("SELECT * FROM exam_users WHERE login_id='same-id' COLLATE NOCASE").all();assert.equal(rows.results.length,1);assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM exam_audit WHERE action='student_self_registered'").first()).n,1);
 const winner=results.find(r=>r.status===201);assert.equal((await call('/session',{cookie:winner.cookie})).body.user.id,rows.results[0].id);assert.equal((await register('legacy')).status,409);
 assert.equal((await call('/register',{method:'POST',cookie:winner.cookie,body:entry('another')})).body.code,'ALREADY_SIGNED_IN');
}));

test('personal details, confirmation, password and origin are validated before creating any account',async()=>fixture(async({db,call})=>{
 for(const [change,code]of [[{name:''},'REGISTRATION'],[{studentCode:'잘못된 ID'},'REGISTRATION'],[{password:'short',confirmPassword:'short'},'PASSWORD'],[{confirmPassword:'Different!2026'},'PASSWORD_CONFIRM'],[{confirmIdentity:false},'IDENTITY_CONFIRM']])assert.equal((await call('/register',{method:'POST',body:entry('INVALID',change)})).body.code,code);
 assert.equal((await call('/register',{method:'POST',headers:{Origin:'https://evil.test'},body:entry()})).status,403);assert.equal((await call('/register')).status,405);
 assert.equal((await call('/register',{method:'POST',raw:true,options:{studentAuthMode:'accounts'},body:entry()})).status,404);assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM exam_users').first()).n,3);
}));

test('enabling registration does not reactivate old review passwords, saved sessions or other administrators',async()=>fixture(async({db,call,login,ids})=>{
 const old=await call('/login',{method:'POST',raw:true,options:{studentAuthMode:'accounts'},body:{loginId:'legacy',password,audience:'student'}});assert.equal(old.status,200);
 const before=await db.prepare('SELECT * FROM exam_users WHERE id=?').bind(ids.legacy).first();assert.equal((await call('/session',{cookie:old.cookie})).body.user,null);assert.equal((await login('legacy')).status,401);assert.equal((await login('other-admin',password,'admin')).body.code,'OWNER_ONLY');
 const owner=await login('owner',password,'admin');assert.equal(owner.status,200);assert.equal((await call('/admin/overview',{cookie:owner.cookie})).body.code,'MFA_REQUIRED');const after=await db.prepare('SELECT * FROM exam_users WHERE id=?').bind(ids.legacy).first();assert.deepEqual(after,before);
}));

test('one attempt and saved results survive logout, a new login and a spoofed review restart',async()=>fixture(async({call,register,login,owner})=>{
 const registered=await register(),cookie=registered.cookie,who=(await call('/session',{cookie})).body.user;
 const first=(await call('/attempts',{method:'POST',cookie,body:{allowance:99}})).body;assert.equal(first.questions.length,15);assert.ok(!JSON.stringify(first).includes('correctId'));
 const answers={[first.questions[0].id]:first.questions[0].options[0].id};await call(`/attempts/${first.id}/answers`,{method:'PUT',cookie,body:{answers,revision:0}});const result=await call(`/attempts/${first.id}/submit`,{method:'POST',cookie});assert.equal(result.status,200);
 await call('/logout',{method:'POST',cookie});const again=await login('self-001');assert.equal(again.status,200);assert.equal((await call('/overview',{cookie:again.cookie})).body.remaining,0);assert.equal((await call('/attempts',{method:'POST',cookie:again.cookie})).body.code,'ATTEMPT_LIMIT');assert.equal((await call('/review/restart',{method:'POST',cookie:again.cookie,body:{review:true}})).status,403);assert.equal((await call(`/attempts/${first.id}/result`,{cookie:again.cookie})).status,200);
 const other=await register('SELF-002');assert.equal((await call(`/attempts/${first.id}/result`,{cookie:other.cookie})).status,404);
 const manager=await owner(),path=`/admin/students/${who.id}/retake`,approvals=await Promise.all([call(path,{method:'POST',cookie:manager.cookie}),call(path,{method:'POST',cookie:manager.cookie})]);assert.equal(approvals.filter(r=>r.body.granted).length,1);assert.equal((await call('/overview',{cookie:again.cookie})).body.remaining,1);assert.equal((await call(`/attempts/${first.id}/result`,{cookie:again.cookie})).status,200);
}));

test('only an MFA-authenticated owner may issue a replacement password while preserving the account and its records',async()=>fixture(async({call,register,login,owner})=>{
 const registered=await register(),cookie=registered.cookie,who=(await call('/session',{cookie})).body.user,path=`/admin/students/${who.id}/password`;assert.equal((await call(path,{method:'POST',cookie})).status,403);
 const manager=await owner(),reset=await call(path,{method:'POST',cookie:manager.cookie});assert.equal(reset.status,200);assert.equal((await call('/session',{cookie})).body.user,null);assert.equal((await login('SELF-001')).status,401);const replacement=await login('SELF-001',reset.body.temporaryPassword);assert.equal(replacement.status,200);assert.equal(replacement.body.user.mustChangePassword,true);assert.equal((await call('/overview',{cookie:replacement.cookie})).body.code,'PASSWORD_CHANGE');
}));

test('registration request budgets are address-scoped, atomic and expire without granting unlimited creation',async()=>fixture(async({db,call,advance,clock})=>{
 const key=await digest('self-register:192.0.2.10');await db.prepare('INSERT INTO exam_login_limits(key_hash,failures,reset_at) VALUES(?,99,?)').bind(key,clock()+600000).run();
 const attempts=await Promise.all([call('/register',{method:'POST',body:{}}),call('/register',{method:'POST',body:{}})]);assert.deepEqual(attempts.map(r=>r.status).sort(),[400,429]);assert.equal((await call('/register',{method:'POST',body:{},options:{clientAddress:'192.0.2.11'}})).status,400);advance();assert.equal((await call('/register',{method:'POST',body:{}})).status,400);
}));
