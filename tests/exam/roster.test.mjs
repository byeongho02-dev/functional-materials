import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../../server/exam/sqlite.mjs';
import { handleExam, provisionUser, importBank } from '../../server/exam/service.mjs';
import { testBank, testUsers } from './fixture.mjs';

async function fixture(run) {
  const db=openDatabase(':memory:');
  await importBank(db,testBank);
  for(const [i,u] of testUsers.entries())await provisionUser(db,{...u,...(i===2?{studentCode:'PROF-01'}:{}),mustChangePassword:i===0});
  const call=async(path,{method='GET',body,cookie,origin='https://exam.test'}={})=>{
    const r=await handleExam(new Request('https://exam.test/api/exam'+path,{method,headers:{Origin:origin,'X-Exam-Client':'1',...(cookie?{Cookie:cookie}:{})},...(!['GET','HEAD'].includes(method)?{body:JSON.stringify(body??{})}:{})}),{db,review:true,rosterClassId:'class-a'});
    return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
  };
  const enter=(cookie,extra={})=>call('/enter',{method:'POST',cookie,body:{studentCode:'TEST-01',name:'검증 학생',...extra}});
  const teacher=async()=>{const r=await call('/login',{method:'POST',body:{loginId:testUsers[2].loginId,password:testUsers[2].password}});assert.equal(r.status,200);return r.cookie;};
  try{await run({db,call,enter,teacher});}finally{db.close();}
}
test('roster entry checks server class and exact registered name, rejects professor identities and unknown data',async()=>fixture(async({call,enter})=>{
  for(const extra of [{name:'틀린 이름'},{studentCode:'UNKNOWN'},{studentCode:'TEST-02',name:'다른 학생',classId:'class-b'},{studentCode:'PROF-01',name:'검증 교수'}])assert.equal((await enter(undefined,extra)).status,401);
  assert.equal((await call('/enter',{method:'POST',origin:'https://evil.test',body:{studentCode:'TEST-01',name:'검증 학생'}})).status,403);
  const ok=await enter();assert.equal(ok.status,200);assert.equal(ok.body.user.entryMethod,'roster');assert.equal(ok.body.user.mustChangePassword,false);
  assert.equal((await call('/attempts',{method:'POST',cookie:ok.cookie})).status,201);
}));
test('same browser re-entry keeps the session, active attempt and departure count',async()=>fixture(async({call,enter})=>{
  const first=await enter(),cookie=first.cookie;
  const attempt=(await call('/attempts',{method:'POST',cookie})).body;
  await call(`/attempts/${attempt.id}/departures`,{method:'POST',cookie,body:{episodeId:'roster-away',kind:'hidden'}});
  const again=await enter(cookie);assert.equal(again.cookie,undefined);
  const resumed=(await call(`/attempts/${attempt.id}`,{cookie})).body;assert.equal(resumed.departureCount,1);
  assert.equal((await call('/overview',{cookie})).body.current,attempt.id);
}));
test('knowing the same student number and name never grants another browser old answers or results',async()=>fixture(async({call,enter})=>{
  const first=await enter(),a=(await call('/attempts',{method:'POST',cookie:first.cookie})).body;
  await call(`/attempts/${a.id}/answers`,{method:'PUT',cookie:first.cookie,body:{answers:{'test-0':'option-0'},revision:0}});
  const second=await enter();assert.notEqual(second.cookie,first.cookie);
  const overview=(await call('/overview',{cookie:second.cookie})).body;
  assert.equal(overview.current,null);assert.equal(overview.blocked,true);assert.deepEqual(overview.results,[]);assert.equal(overview.remaining,0);
  assert.equal((await call('/attempts',{method:'POST',cookie:second.cookie})).body.code,'SESSION_BOUND');
  for(const [suffix,method]of [['','GET'],['/answers','PUT'],['/submit','POST'],['/departures','POST']])assert.equal((await call(`/attempts/${a.id}${suffix}`,{method,cookie:second.cookie})).status,404);
  await call(`/attempts/${a.id}/submit`,{method:'POST',cookie:first.cookie});
  assert.equal((await call(`/attempts/${a.id}/result`,{cookie:first.cookie})).body.correct,1);
  assert.equal((await call(`/attempts/${a.id}/result`,{cookie:second.cookie})).status,404);
  assert.deepEqual((await call('/overview',{cookie:second.cookie})).body.results,[]);
  assert.equal((await call('/attempts',{method:'POST',cookie:second.cookie})).body.code,'ATTEMPT_LIMIT');
}));
test('roster sessions cannot change passwords or enter professor administration, even after role promotion',async()=>fixture(async({call,enter,db})=>{
  const r=await enter(undefined,{role:'professor',auth_method:'password'}),cookie=r.cookie;
  assert.equal(r.body.user.role,'student');
  assert.equal((await call('/password',{method:'POST',cookie,body:{currentPassword:testUsers[0].password,newPassword:'ChangedPass!2026'}})).status,403);
  assert.equal((await call('/admin/overview',{cookie})).status,403);
  await db.prepare("UPDATE exam_users SET role='professor',must_change=0 WHERE id=?").bind(r.body.user.id).run();
  assert.equal((await call('/admin/overview',{cookie})).status,403);
}));
test('professor retake closes a lost-browser attempt, retains records and permits a fresh session attempt',async()=>fixture(async({call,enter,teacher})=>{
  const first=await enter(),a=(await call('/attempts',{method:'POST',cookie:first.cookie})).body;
  await call(`/attempts/${a.id}/answers`,{method:'PUT',cookie:first.cookie,body:{answers:{'test-0':'option-0'},revision:0}});
  const second=await enter(),prof=await teacher();
  assert.equal((await call(`/admin/students/${first.body.user.id}/retake`,{method:'POST',cookie:prof})).status,200);
  const old=(await call(`/admin/attempts/${a.id}`,{cookie:prof})).body;assert.equal(old.reason,'professor_retake');assert.equal(old.correct,1);
  const next=await call('/attempts',{method:'POST',cookie:second.cookie});assert.equal(next.status,201);assert.notEqual(next.body.id,a.id);
  assert.equal((await call(`/attempts/${a.id}/result`,{cookie:second.cookie})).status,404);
}));
test('failed roster attempts are limited without revealing which name is registered',async()=>fixture(async({enter})=>{
  for(let i=0;i<6;i++)assert.equal((await enter(undefined,{name:'wrong'})).status,401);
  assert.equal((await enter()).status,429);
}));
test('fresh entry cannot reset a roster attempt terminated by repeated departures',async()=>fixture(async({call,enter})=>{
  const first=await enter(),a=(await call('/attempts',{method:'POST',cookie:first.cookie})).body;
  for(let i=1;i<=3;i++)await call(`/attempts/${a.id}/departures`,{method:'POST',cookie:first.cookie,body:{episodeId:'away-'+i,kind:'hidden'}});
  const result=(await call(`/attempts/${a.id}/result`,{cookie:first.cookie})).body;assert.equal(result.departureCount,3);assert.equal(result.status,'terminated');
  const next=await enter();assert.equal((await call('/attempts',{method:'POST',cookie:next.cookie})).body.code,'ATTEMPT_LIMIT');assert.deepEqual((await call('/overview',{cookie:next.cookie})).body.results,[]);
}));
test('roster migration preserves pre-existing password sessions and grades and applies only once',()=>{
  const dir=mkdtempSync(join(tmpdir(),'exam-old-schema-')),path=join(dir,'old.sqlite');
  const raw=new DatabaseSync(path);
  raw.exec(readFileSync(new URL('../../server/exam/schema.sql',import.meta.url),'utf8'));
  raw.prepare('INSERT INTO exam_users(id,login_id,display_name,class_id,role,salt,password_hash,password_iterations) VALUES(?,?,?,?,?,?,?,?)').run('old-user','old-login','기존 학생','class-a','student','salt','hash',600000);
  raw.prepare('INSERT INTO exam_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run('old-token','old-user',Date.now()+100000);
  raw.prepare("INSERT INTO exam_attempts(id,user_id,version,bank_json,started_at,status,closed_at,departure_count) VALUES(?,?,?,?,?,'submitted',?,2)").run('old-attempt','old-user',testBank.version,JSON.stringify(testBank),1,2);
  raw.close();let db;
  try{
    db=openDatabase(path);db.close();db=openDatabase(path);
    // Read via the underlying SQLite API in a second handle after migration.
    const read=new DatabaseSync(path);try{assert.equal(read.prepare('SELECT auth_method FROM exam_sessions').get().auth_method,'password');const a=read.prepare('SELECT * FROM exam_attempts').get();assert.equal(a.access_session_hash,null);assert.equal(a.status,'submitted');assert.equal(a.departure_count,2);assert.equal(a.bank_json,JSON.stringify(testBank));assert.equal(read.prepare('SELECT COUNT(*) AS n FROM exam_schema_migrations').get().n,1);}finally{read.close();}
  }finally{db?.close();rmSync(dir,{recursive:true,force:true});}
});
