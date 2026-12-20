import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../../server/exam/sqlite.mjs';
import {handleExam,provisionUser,importBank} from '../../server/exam/service.mjs';
import {testBank} from './fixture.mjs';
import {seedTestMfa,testMfaKey,testRecoveryCode} from './mfa-fixture.mjs';
async function fixture(run){
 const db=openDatabase(':memory:');await importBank(db,testBank);const ids={};
 for(const [loginId,role]of [['owner-admin','admin'],['other-admin','admin'],['student','student']]){ids[loginId]=await provisionUser(db,{loginId,role,name:loginId,classId:'class-a',password:'FixturePassword!2026',mustChangePassword:false});if(role==='admin')await seedTestMfa(db,ids[loginId]);}
 const call=async(path,{method='GET',cookie,body,config={}}={})=>{const r=await handleExam(new Request('https://exam.test/api/exam'+path,{method,headers:{Origin:'https://exam.test','X-Exam-Client':'1',...(cookie?{Cookie:cookie}:{})},...(method==='GET'?{}:{body:JSON.stringify(body??{})})}),{db,rosterClassId:'class-a',review:true,studentAuthMode:'accounts',mfaEncryptionKey:testMfaKey,ownerAdminId:ids['owner-admin'],restrictAdministrator:true,...config});return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};};
 const login=(loginId='owner-admin',config={})=>call('/login',{method:'POST',config,body:{loginId,password:'FixturePassword!2026',audience:loginId==='student'?'student':'admin'}});
 try{await run({db,ids,call,login});}finally{db.close();}
}
test('the pinned owner must still complete MFA before opening administrator settings',async()=>fixture(async({call,login})=>{
 const first=await login();assert.equal(first.status,200);assert.equal(first.body.user.canManage,true);
 assert.equal((await call('/admin/google-settings',{cookie:first.cookie})).body.code,'MFA_REQUIRED');
 assert.equal((await call('/mfa/recover',{method:'POST',cookie:first.cookie,body:{recoveryCode:testRecoveryCode('UNIT',0)}})).status,200);
 assert.equal((await call('/admin/google-settings',{cookie:first.cookie})).status,200);assert.equal((await call('/admin/overview',{cookie:first.cookie})).status,200);
}));
test('another administrator role is rejected even with its correct password and cannot mint a session',async()=>fixture(async({db,login})=>{
 const r=await login('other-admin');assert.equal(r.status,403);assert.equal(r.body.code,'OWNER_ONLY');assert.equal(r.cookie,undefined);
 assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM exam_sessions').first()).n,0);
}));
test('old non-owner sessions with completed MFA lose access when the owner restriction is enabled',async()=>fixture(async({call,login})=>{
 const legacy={restrictAdministrator:false,ownerAdminId:undefined},first=await login('other-admin',legacy);assert.equal(first.status,200);
 assert.equal((await call('/mfa/recover',{method:'POST',cookie:first.cookie,config:legacy,body:{recoveryCode:testRecoveryCode('UNIT',0)}})).status,200);
 assert.equal((await call('/admin/overview',{cookie:first.cookie,config:legacy})).status,200);
 for(const [path,method]of [['/admin/overview','GET'],['/admin/google-settings','GET'],['/admin/google-settings','POST'],['/admin/questions','GET'],['/mfa/enroll','POST'],['/password','POST']])assert.equal((await call(path,{method,cookie:first.cookie})).status,401);
 assert.equal((await call('/session',{cookie:first.cookie})).body.user,null);
}));
test('a student cannot choose the owner ID or role through request parameters',async()=>fixture(async({call,login,ids})=>{
 const r=await call('/login',{method:'POST',body:{loginId:'student',password:'FixturePassword!2026',audience:'student',role:'admin',ownerAdminId:ids['owner-admin'],id:ids['owner-admin']}});assert.equal(r.status,200);assert.equal(r.body.user.canManage,false);
 assert.equal((await call('/admin/google-settings',{method:'POST',cookie:r.cookie,body:{clientId:'1234-fixture.apps.googleusercontent.com',ownerAdminId:r.body.user.id}})).status,403);
 assert.equal((await call('/session',{cookie:r.cookie})).body.adminPolicy.ownerOnly,true);
 assert.equal((await call('/attempts',{method:'POST',cookie:r.cookie})).status,201);
}));
test('strict mode without an owner ID fails closed and never elects the first visitor as administrator',async()=>fixture(async({call,login})=>{
 const config={ownerAdminId:undefined};assert.equal((await login('owner-admin',config)).body.code,'OWNER_ONLY');assert.equal((await login('other-admin',config)).body.code,'OWNER_ONLY');
 const session=(await call('/session',{config})).body;assert.equal(session.adminPolicy.ownerOnly,true);assert.equal(session.user,null);assert.doesNotMatch(JSON.stringify(session),/ownerAdminId/);
}));
