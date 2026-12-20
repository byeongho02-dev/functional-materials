import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../../server/exam/sqlite.mjs';
import { handleExam, provisionUser, importBank } from '../../server/exam/service.mjs';
import { validateBank, publicAttempt } from '../../server/exam/domain.mjs';
import { publicPath } from '../../server/exam/server.mjs';
import { testBank, testUsers } from './fixture.mjs';
import {seedTestMfa,testMfaKey,testRecoveryCode} from './mfa-fixture.mjs';

const temp = mkdtempSync(join(tmpdir(), 'materials-exam-')), dbPath = join(temp, 'exam.sqlite');
let db, student, other, professor, attempt;
async function call(path, { method = 'GET', body, cookie, origin = 'https://exam.test', headers = {} } = {}) {
  const response = await handleExam(new Request(`https://exam.test/api/exam${path}`, { method,
    headers: { Origin: origin, 'X-Exam-Client': '1', ...(cookie ? { Cookie: cookie } : {}), ...headers },
    ...(!['GET','HEAD'].includes(method) ? { body: JSON.stringify(body ?? {}) } : {}) }), { db, review: true, rosterClassId: 'class-a',mfaEncryptionKey:testMfaKey,studentAuthMode:'accounts' });
  return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie') };
}
async function login(index) { const user = testUsers[index]; const r = await call('/login', { method:'POST', body:{ loginId:user.loginId, password:user.password } }); assert.equal(r.status,200); const cookie=r.cookie.split(';')[0];if(index===2)assert.equal((await call('/mfa/recover',{method:'POST',cookie,body:{recoveryCode:testRecoveryCode('UNIT',0)}})).status,200);return cookie; }
before(async () => {
  db = openDatabase(dbPath); await importBank(db, testBank);
  for (const user of testUsers){const id=await provisionUser(db,user);if(user.role==='professor')await seedTestMfa(db,id);}
  student = await login(0); other = await login(1); professor = await login(2);
});
after(() => { db.close(); rmSync(temp,{recursive:true,force:true}); });

test('a real password hash, server session cookie and session ownership are used', async () => {
  const row=await db.prepare('SELECT * FROM exam_users WHERE login_id=?').bind(testUsers[0].loginId).first();
  assert.equal(row.password_hash.length,64); assert.notEqual(row.password_hash,testUsers[0].password);
  const r=await call('/login',{method:'POST',body:{loginId:testUsers[0].loginId,password:testUsers[0].password}});
  assert.match(r.cookie,/HttpOnly/);assert.match(r.cookie,/Secure/);assert.match(r.cookie,/SameSite=Strict/);
  assert.equal((await call('/session',{cookie:student})).body.user.name,'검증 학생');
  assert.equal((await call('/session')).body.user,null);
});
test('anonymous access, role forgery and cross-origin writes are rejected', async () => {
  assert.equal((await call('/overview')).status,401);
  assert.equal((await call('/admin/overview',{cookie:student})).status,403);
  assert.equal((await call('/attempts',{method:'POST',cookie:professor,body:{role:'student'}})).status,403);
  assert.equal((await call('/logout',{method:'POST',cookie:student,origin:'https://evil.test'})).status,403);
  assert.equal((await call('/logout',{method:'POST',cookie:student,headers:{'X-Exam-Client':''}})).status,403);
});
test('concurrent starts create one active 15-question attempt with no answers leaked', async () => {
  const results=await Promise.all(Array.from({length:3},()=>call('/attempts',{method:'POST',cookie:student})));
  assert.equal(new Set(results.map(r=>r.body.id)).size,1);attempt=results[0].body;
  assert.equal(attempt.questions.length,15);assert.equal(new Set(attempt.questions.map(q=>q.theme)).size,6);
  const serialized=JSON.stringify(attempt);assert.doesNotMatch(serialized,/correctId|explanation|feedback|password_hash/);
  assert.equal((await call(`/attempts/${attempt.id}/result`,{cookie:student})).status,409);
});
test('other students cannot read, change, submit or record departures for the attempt', async () => {
  for(const [suffix,method] of [['','GET'],['/answers','PUT'],['/submit','POST'],['/departures','POST'],['/result','GET']]) assert.equal((await call(`/attempts/${attempt.id}${suffix}`,{method,cookie:other})).status,404);
});
test('answer validation rejects unknown question IDs, option IDs and malformed revisions', async () => {
  for(const body of [{answers:{unknown:'option-0'},revision:0},{answers:{'test-0':'not-an-option'},revision:0},{answers:{},revision:'0'},{answers:[],revision:0}]) assert.equal((await call(`/attempts/${attempt.id}/answers`,{method:'PUT',cookie:student,body})).status,400);
});
test('concurrent answer writes use revisions and cannot silently overwrite each other', async () => {
  const results=await Promise.all([0,1].map(n=>call(`/attempts/${attempt.id}/answers`,{method:'PUT',cookie:student,body:{answers:{'test-0':`option-${n}`},revision:0}})));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const saved=await call(`/attempts/${attempt.id}`,{cookie:student});assert.equal(saved.body.revision,1);
});
test('grade is server-side, keyed by option ID, correct after shuffling and idempotent', async () => {
  const answers=Object.fromEntries(testBank.questions.slice(0,11).map(q=>[q.id,q.correctId]));
  answers['test-11']='option-0'; // correct is option-3; one wrong and three unanswered
  assert.equal((await call(`/attempts/${attempt.id}/answers`,{method:'PUT',cookie:student,body:{answers,revision:1}})).status,200);
  const results=await Promise.all([1,2].map(()=>call(`/attempts/${attempt.id}/submit`,{method:'POST',cookie:student,body:{score:100,correct:15}})));
  for(const r of results){assert.equal(r.status,200);assert.equal(r.body.correct,11);assert.equal(r.body.incorrect,1);assert.equal(r.body.unanswered,3);assert.equal(r.body.score,73.3);assert.equal(r.body.themes.reduce((n,t)=>n+t.total,0),15);}
  assert.deepEqual(results[0].body,results[1].body);
  assert.equal((await call(`/attempts/${attempt.id}/answers`,{method:'PUT',cookie:student,body:{answers:{},revision:2}})).status,423);
  assert.equal((await call('/attempts',{method:'POST',cookie:student})).body.code,'ATTEMPT_LIMIT');
});
test('professor sees only the assigned class and can inspect exact submitted answers', async () => {
  const list=(await call('/admin/overview',{cookie:professor})).body;
  assert.equal(list.students.length,1);assert.equal(list.students[0].display_name,'검증 학생');assert.equal(list.attempts.length,1);
  const r=await call(`/admin/attempts/${attempt.id}`,{cookie:professor});assert.equal(r.body.score,73.3);assert.equal(r.body.questions.length,15);
  assert.doesNotMatch(JSON.stringify(list),/password_hash|temporaryPassword|salt|token_hash/);
  const otherId=(await db.prepare('SELECT id FROM exam_users WHERE login_id=?').bind(testUsers[1].loginId).first()).id;
  assert.equal((await call(`/admin/students/${otherId}/retake`,{method:'POST',cookie:professor})).status,404);
});
test('retake grant preserves prior results and opens one new attempt', async () => {
  const id=(await call('/session',{cookie:student})).body.user.id;
  assert.equal((await call(`/admin/students/${id}/retake`,{method:'POST',cookie:professor})).status,200);
  const r=await call('/attempts',{method:'POST',cookie:student});assert.notEqual(r.body.id,attempt.id);attempt=r.body;
  assert.equal((await call('/overview',{cookie:student})).body.results.length,1);
});
test('duplicate hidden/blur/transport retries count once, and return never increments', async () => {
  const path=`/attempts/${attempt.id}`;
  const responses=await Promise.all(['hidden','blur','hidden'].map(kind=>call(path+'/departures',{method:'POST',cookie:student,body:{episodeId:'same-episode',kind}})));
  assert.ok(responses.every(r=>r.body.departureCount===1));
  const r=await call(path+'/return',{method:'POST',cookie:student,body:{episodeId:'same-episode'}});assert.equal(r.body.departureCount,1);
});
test('third distinct departure atomically terminates with saved answers; relogin cannot reset it', async () => {
  const path=`/attempts/${attempt.id}`;
  await call(path+'/answers',{method:'PUT',cookie:student,body:{answers:{'test-0':'option-0'},revision:0}});
  await call(path+'/departures',{method:'POST',cookie:student,body:{episodeId:'second',kind:'hidden'}});
  const results=await Promise.all([1,2].map(()=>call(path+'/departures',{method:'POST',cookie:student,body:{episodeId:'third',kind:'hidden'}})));
  assert.ok(results.every(r=>r.body.status==='terminated'&&r.body.departureCount===3));
  student=await login(0);
  const result=await call(path+'/result',{cookie:student});assert.equal(result.body.correct,1);assert.equal(result.body.unanswered,14);assert.equal(result.body.reason,'departure_limit');
  assert.equal((await call(path+'/answers',{method:'PUT',cookie:student,body:{answers:{},revision:1}})).status,423);
  assert.equal((await call('/attempts',{method:'POST',cookie:student})).body.code,'ATTEMPT_LIMIT');
  const admin=await call(`/admin/attempts/${attempt.id}`,{cookie:professor});assert.equal(admin.body.departures.length,3);assert.ok(admin.body.departures[0].returned_at);
});
test('database restart preserves sessions, results and departure enforcement', async () => {
  db.close();db=openDatabase(dbPath);
  assert.equal((await call(`/attempts/${attempt.id}/result`,{cookie:student})).body.departureCount,3);
  assert.equal((await call('/overview',{cookie:student})).body.remaining,0);
});
test('password change is required for initial-password accounts and invalidates other sessions', async () => {
  await provisionUser(db,{loginId:'initial',password:'InitialPass!2026',name:'초기 사용자',classId:'class-a'});
  const log=()=>call('/login',{method:'POST',body:{loginId:'initial',password:'InitialPass!2026'}});
  const first=(await log()).cookie.split(';')[0],second=(await log()).cookie.split(';')[0];
  assert.equal((await call('/attempts',{method:'POST',cookie:first})).body.code,'PASSWORD_CHANGE');
  assert.equal((await call('/password',{method:'POST',cookie:first,body:{currentPassword:'InitialPass!2026',newPassword:'ChangedPass!2026'}})).status,200);
  assert.equal((await call('/session',{cookie:second})).body.user,null);
  assert.equal((await call('/session',{cookie:first})).body.user.mustChangePassword,false);
});
test('login errors do not enumerate accounts and repeated failures are limited', async () => {
  const wrong=await call('/login',{method:'POST',body:{loginId:'student-test',password:'wrong'}});
  const missing=await call('/login',{method:'POST',body:{loginId:'nonexistent',password:'wrong'}});assert.equal(wrong.body.message,missing.body.message);
  for(let i=0;i<5;i++)await call('/login',{method:'POST',body:{loginId:'nonexistent',password:'wrong'}});
  assert.equal((await call('/login',{method:'POST',body:{loginId:'nonexistent',password:'wrong'}})).status,429);
});
test('bank schema rejects duplicate questions, missing themes and ambiguous answer IDs', () => {
  assert.equal(validateBank(testBank),testBank);
  for(const mutate of [b=>b.questions.pop(),b=>b.questions[0].id=b.questions[1].id,b=>b.questions.forEach(q=>q.theme='mof'),b=>b.questions[0].correctId='unknown',b=>b.questions[0].id=1,b=>b.questions[0].id='__proto__',b=>{b.questions[0].options[0].id=1;b.questions[0].correctId=1;},b=>b.questions[0].sources=[null]]){const b=structuredClone(testBank);mutate(b);assert.throws(()=>validateBank(b));}
});
test('public static allowlist excludes code, DBs, secrets and traversal', () => {
  for(const path of ['/server/exam/service.mjs','/.git/config','/docs/exam/private.json','/exam/.env','/exam/../../server/exam/admin.mjs','/work/exam.sqlite','/package.json'])assert.equal(publicPath(path),false,path);
  for(const path of ['/exam/index.html','/exam/app.js','/index.html','/learning-lecture1.html','/assets/materials-lab.css'])assert.equal(publicPath(path),true,path);
});
test('private bootstrap validates all users before writing and becomes unavailable after initialization', async()=>{
  const fresh=openDatabase(':memory:');
  const invoke=async users=>{
    const r=await handleExam(new Request('https://exam.test/api/exam/setup',{method:'POST',headers:{Origin:'https://exam.test','X-Exam-Client':'1','X-Exam-Setup':'test-bootstrap-secret'},body:JSON.stringify({users,bank:testBank})}),{db:fresh,setupToken:'test-bootstrap-secret'});
    return {status:r.status,body:await r.json()};
  };
  try{
    assert.equal((await invoke([testUsers[2],{...testUsers[0],password:'short'}])).status,400);
    assert.equal((await fresh.prepare('SELECT COUNT(*) AS n FROM exam_users').first()).n,0);
    assert.equal((await invoke([testUsers[2],testUsers[0]])).status,201);
    assert.equal((await invoke([testUsers[2],testUsers[0]])).body.code,'INITIALIZED');
  }finally{fresh.close();}
});
