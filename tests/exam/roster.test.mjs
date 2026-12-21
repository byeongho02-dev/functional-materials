import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../../server/exam/sqlite.mjs';
import {accountFixture as fixture} from './account-fixture.mjs';
import {testBank,testUsers} from './fixture.mjs';

test('name-only admission is retired; an academic ID and password resolve the registered identity',async()=>fixture(async({call,login})=>{
  for(const extra of [{},{role:'admin',auth_method:'password'},{studentCode:'UNKNOWN'},{name:'다른 이름'}])assert.equal((await call('/enter',{method:'POST',body:{studentCode:'TEST-01',name:'검증 학생',...extra}})).status,410);
  assert.equal((await call('/enter',{method:'POST',origin:'https://evil.test'})).status,403);
  const ok=await call('/login',{method:'POST',body:{loginId:'TEST-01',password:testUsers[0].password,audience:'student',name:'가짜 이름'}});
  assert.equal(ok.status,200);assert.equal(ok.body.user.entryMethod,'password');assert.equal(ok.body.user.name,'검증 학생');
  assert.equal((await call('/attempts',{method:'POST',cookie:ok.cookie})).status,201);
}));
test('password re-login rotates the browser cookie and preserves the active attempt and departure count',async()=>fixture(async({call,login})=>{
  const first=await login(),a=(await call('/attempts',{method:'POST',cookie:first.cookie})).body;
  await call(`/attempts/${a.id}/departures`,{method:'POST',cookie:first.cookie,body:{episodeId:'password-away',kind:'hidden'}});
  const again=await login(0,{cookie:first.cookie});assert.notEqual(again.cookie,first.cookie);
  assert.equal((await call('/session',{cookie:first.cookie})).body.user,null);
  assert.equal((await call(`/attempts/${a.id}`,{cookie:again.cookie})).body.departureCount,1);
  assert.equal((await call('/overview',{cookie:again.cookie})).body.current,a.id);
}));
test('a name and ID cannot read answers; a correct personal password resumes the same account on another device',async()=>fixture(async({call,login})=>{
  const first=await login(),a=(await call('/attempts',{method:'POST',cookie:first.cookie})).body;
  await call(`/attempts/${a.id}/answers`,{method:'PUT',cookie:first.cookie,body:{answers:{'test-0':'option-0'},revision:0}});
  assert.equal((await call('/login',{method:'POST',body:{loginId:'TEST-01',name:'검증 학생',audience:'student'}})).status,401);
  const second=await login(),other=await login(1);assert.notEqual(second.cookie,first.cookie);
  assert.equal((await call('/overview',{cookie:second.cookie})).body.current,a.id);
  assert.equal((await call(`/attempts/${a.id}`,{cookie:second.cookie})).body.answers['test-0'],'option-0');
  for(const [suffix,method]of [['','GET'],['/answers','PUT'],['/submit','POST'],['/departures','POST']])assert.equal((await call(`/attempts/${a.id}${suffix}`,{method,cookie:other.cookie})).status,404);
  await call(`/attempts/${a.id}/submit`,{method:'POST',cookie:first.cookie});
  assert.equal((await call(`/attempts/${a.id}/result`,{cookie:second.cookie})).body.correct,1);
  assert.equal((await call(`/attempts/${a.id}/result`,{cookie:other.cookie})).status,404);
}));
test('request role forgery never grants administration and a promoted password session still needs MFA',async()=>fixture(async({db,call,login})=>{
  const r=await login(0,{body:{loginId:testUsers[0].loginId,password:testUsers[0].password,role:'admin'}});assert.equal(r.body.user.role,'student');
  assert.equal((await call('/admin/overview',{cookie:r.cookie})).status,403);
  await db.prepare("UPDATE exam_users SET role='professor' WHERE id=?").bind(r.body.user.id).run();
  assert.equal((await call('/admin/overview',{cookie:r.cookie})).body.code,'MFA_REQUIRED');
}));
test('administrator retake keeps the original record and permits a new account-owned attempt',async()=>fixture(async({call,login})=>{
  const first=await login(),a=(await call('/attempts',{method:'POST',cookie:first.cookie})).body;
  await call(`/attempts/${a.id}/answers`,{method:'PUT',cookie:first.cookie,body:{answers:{'test-0':'option-0'},revision:0}});
  const second=await login(),admin=await login(2);
  assert.equal((await call(`/admin/students/${first.body.user.id}/retake`,{method:'POST',cookie:admin.cookie})).status,200);
  const old=(await call(`/admin/attempts/${a.id}`,{cookie:admin.cookie})).body;assert.equal(old.reason,'professor_retake');assert.equal(old.correct,1);
  const next=await call('/attempts',{method:'POST',cookie:second.cookie});assert.equal(next.status,201);assert.notEqual(next.body.id,a.id);
  assert.equal((await call(`/attempts/${a.id}/result`,{cookie:second.cookie})).body.correct,1);
}));
test('failed password attempts are limited without disclosing the registered name',async()=>fixture(async({call})=>{
  for(let i=0;i<6;i++){const r=await call('/login',{method:'POST',body:{loginId:'TEST-01',password:'wrong',audience:'student'}});assert.equal(r.status,401);assert.doesNotMatch(JSON.stringify(r.body),/검증 학생/);}
  assert.equal((await call('/login',{method:'POST',body:{loginId:'TEST-01',password:testUsers[0].password,audience:'student'}})).status,429);
}));
test('a new password session does not reset an attempt terminated by repeated departures',async()=>fixture(async({call,login})=>{
  const first=await login(),a=(await call('/attempts',{method:'POST',cookie:first.cookie})).body;
  for(let i=1;i<=3;i++)await call(`/attempts/${a.id}/departures`,{method:'POST',cookie:first.cookie,body:{episodeId:'away-'+i,kind:'hidden'}});
  const next=await login(),result=(await call(`/attempts/${a.id}/result`,{cookie:next.cookie})).body;assert.equal(result.departureCount,3);assert.equal(result.status,'terminated');
  assert.equal((await call('/attempts',{method:'POST',cookie:next.cookie})).body.code,'ATTEMPT_LIMIT');assert.equal((await call('/overview',{cookie:next.cookie})).body.results.length,1);
}));
test('ordered migrations preserve old records and password sessions, revoke weak sessions and apply exactly once',()=>{
  const dir=mkdtempSync(join(tmpdir(),'exam-old-schema-')),path=join(dir,'old.sqlite');const raw=new DatabaseSync(path);
  raw.exec(readFileSync(new URL('../../server/exam/schema.sql',import.meta.url),'utf8'));
  raw.prepare('INSERT INTO exam_users(id,login_id,display_name,class_id,role,salt,password_hash,password_iterations) VALUES(?,?,?,?,?,?,?,?)').run('old-user','old-login','기존 학생','class-a','student','salt','hash',600000);
  raw.prepare('INSERT INTO exam_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run('old-token','old-user',Date.now()+100000);
  raw.prepare("INSERT INTO exam_attempts(id,user_id,version,bank_json,started_at,status,closed_at,departure_count) VALUES(?,?,?,?,?,'submitted',?,2)").run('old-attempt','old-user',testBank.version,JSON.stringify(testBank),1,2);
  raw.exec(readFileSync(new URL('../../server/exam/migrations/0001_roster_entry.sql',import.meta.url),'utf8'));
  raw.exec("CREATE TABLE exam_schema_migrations(name TEXT PRIMARY KEY); INSERT INTO exam_schema_migrations(name) VALUES('0001_roster_entry.sql');");
  raw.prepare("INSERT INTO exam_sessions(token_hash,user_id,expires_at,auth_method) VALUES('weak','old-user',9999999999999,'roster')").run();
  raw.close();let db;
  try{
    db=openDatabase(path);db.close();db=openDatabase(path);
    const read=new DatabaseSync(path);try{
      assert.equal(read.prepare('SELECT COUNT(*) AS n FROM exam_schema_migrations').get().n,4);
      assert.equal(read.prepare("SELECT auth_method FROM exam_sessions WHERE token_hash='old-token'").get().auth_method,'password');
      assert.equal(read.prepare("SELECT COUNT(*) AS n FROM exam_sessions WHERE auth_method='roster'").get().n,0);
      const a=read.prepare('SELECT * FROM exam_attempts').get();assert.equal(a.participant_json,null);assert.equal(a.status,'submitted');assert.equal(a.departure_count,2);assert.equal(a.bank_json,JSON.stringify(testBank));
      assert.equal(read.prepare('SELECT is_active FROM exam_users').get().is_active,1);
    }finally{read.close();}
  }finally{db?.close();rmSync(dir,{recursive:true,force:true});}
});
