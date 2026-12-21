import test from 'node:test';
import assert from 'node:assert/strict';
import {validateBank,snapshotBank,bankInventory,grade,THEMES} from '../../server/exam/domain.mjs';
import {openDatabase} from '../../server/exam/sqlite.mjs';
import {handleExam,importBank,provisionUser} from '../../server/exam/service.mjs';
import {operatingExamOptions} from '../../server/exam/operating-policy.mjs';
import {seedTestMfa,testMfaKey,testRecoveryCode} from './mfa-fixture.mjs';
import {poolBank} from './pool-fixture.mjs';
import {testBank} from './fixture.mjs';
const ids=bank=>bank.questions.map(q=>q.id),overlap=(a,b)=>a.filter(id=>b.includes(id));
function checkDraw(bank){
 assert.equal(bank.questions.length,15);assert.equal(new Set(ids(bank)).size,15);
 assert.equal(bank.questions.filter(q=>q.level==='beginner').length,10);assert.equal(bank.questions.filter(q=>q.level==='intermediate').length,5);
 for(const [theme]of THEMES){const n=bank.questions.filter(q=>q.theme===theme).length;assert.ok(n>=2&&n<=3,theme);}
}
async function fixture(run){
 const db=openDatabase(':memory:');await importBank(db,testBank);const ownerId=await provisionUser(db,{loginId:'pool-owner',name:'Owner',classId:'class-a',role:'admin',password:'PoolOwner!2026',mustChangePassword:false});await seedTestMfa(db,ownerId);
 const base={db,ownerAdminId:ownerId,rosterClassId:'class-a',mfaEncryptionKey:testMfaKey,clock:()=>1900000000000,questionBank:poolBank,clientAddress:'192.0.2.1'};
 const call=async(path,{method='GET',body,cookie,options={}}={})=>{const r=await handleExam(new Request('https://exam.test/api/exam'+path,{method,headers:{Origin:'https://exam.test','X-Exam-Client':'1',...(cookie?{Cookie:cookie}:{})},...(method==='GET'?{}:{body:JSON.stringify(body??{})})}),operatingExamOptions({...base,...options}));return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};};
 const register=async(studentCode='POOL-001')=>call('/register',{method:'POST',body:{name:'무제한 검증',studentCode,password:'PoolStudent!2026',confirmPassword:'PoolStudent!2026',confirmIdentity:true}});
 try{await run({db,ownerId,call,register});}finally{db.close();}
}
test('a larger private bank is accepted and reports fifteen drawn questions rather than its full size',()=>{
 assert.equal(validateBank(poolBank).questions.length,105);assert.equal(validateBank(testBank).questions.length,15);
 const inventory=bankInventory(poolBank);assert.equal(inventory.questionCount,15);assert.equal(inventory.poolSize,105);assert.equal(inventory.beginner,10);assert.equal(inventory.intermediate,5);assert.ok(inventory.themes.every(t=>t.countMin===2&&t.countMax===3&&t.count===undefined));
 for(const invalid of [{...poolBank,questions:poolBank.questions.slice(0,14)},{...poolBank,questions:[...poolBank.questions,poolBank.questions[0]]},{...poolBank,questions:poolBank.questions.map(q=>({...q,level:'beginner'}))}])assert.throws(()=>validateBank(invalid));
});
test('one hundred consecutive draws are unique within each exam, balanced, disjoint from the last and do not mutate the pool',()=>{
 const before=JSON.stringify(poolBank);let previous=[];
 for(let i=0;i<100;i++){const draw=snapshotBank(poolBank,{excludeQuestionIds:previous});checkDraw(draw);assert.equal(overlap(ids(draw),previous).length,0);assert.ok(ids(draw).every(id=>ids(poolBank).includes(id)));previous=ids(draw);}
 assert.equal(JSON.stringify(poolBank),before);
 const legacy=snapshotBank(testBank,{excludeQuestionIds:ids(testBank)});assert.deepEqual(ids(legacy).sort(),ids(testBank).sort());
});
test('unlimited is the server operating default, preserves a current exam, and allows further attempts after quota exhaustion',async()=>fixture(async({db,call,register})=>{
 const registration=await register(),cookie=registration.cookie,session=(await call('/session',{cookie,options:{unlimitedAttempts:false}})).body;assert.equal(session.policy.unlimitedAttempts,true);
 const overview=(await call('/overview',{cookie})).body;assert.equal(overview.remaining,null);assert.equal(overview.unlimited,true);assert.equal(overview.exam.poolSize,105);
 await db.prepare('UPDATE exam_users SET allowance=0 WHERE id=?').bind(session.user.id).run();let previous=[];
 for(let i=0;i<5;i++){
  const started=await call('/attempts',{method:'POST',cookie,body:{unlimitedAttempts:false}});assert.equal(started.status,201);const a=started.body;checkDraw({questions:a.questions});assert.equal(overlap(ids(a),previous).length,0);assert.doesNotMatch(JSON.stringify(a),/correctId|feedback|explanation/);
  const current=await call('/attempts',{method:'POST',cookie});assert.equal(current.body.id,a.id);assert.deepEqual(current.body.questions,a.questions);const saved=await call('/attempts/'+a.id+'/answers',{method:'PUT',cookie,body:{answers:{[a.questions[0].id]:a.questions[0].options[0].id},revision:0}});assert.equal(saved.status,200);
  assert.equal((await call('/attempts/'+a.id,{cookie})).body.answers[a.questions[0].id],a.questions[0].options[0].id);assert.equal((await call('/attempts/'+a.id+'/submit',{method:'POST',cookie})).status,200);assert.equal((await call('/attempts/'+a.id+'/result',{cookie})).body.total,15);previous=ids(a);
 }
 const after=(await call('/overview',{cookie})).body;assert.equal(after.results.length,5);assert.equal(after.remaining,null);assert.equal((await db.prepare('SELECT allowance FROM exam_users WHERE id=?').bind(session.user.id).first()).allowance,0);
 await call('/logout',{method:'POST',cookie});const again=await call('/login',{method:'POST',body:{loginId:'POOL-001',password:'PoolStudent!2026',audience:'student'}});assert.equal(again.status,200);assert.equal((await call('/attempts',{method:'POST',cookie:again.cookie})).status,201);
}));
test('concurrent starts still create exactly one stored question set',async()=>fixture(async({db,call,register})=>{
 const cookie=(await register()).cookie,responses=await Promise.all(Array.from({length:5},()=>call('/attempts',{method:'POST',cookie})));assert.ok(responses.every(r=>[200,201].includes(r.status)));assert.equal(new Set(responses.map(r=>r.body.id)).size,1);for(const r of responses)assert.deepEqual(r.body.questions,responses[0].body.questions);assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM exam_attempts WHERE status='active'").first()).n,1);
}));
test('a bank update does not rewrite a resumed legacy exam or change its old grade',async()=>fixture(async({db,call,register})=>{
 const cookie=(await register()).cookie,legacy=await call('/attempts',{method:'POST',cookie,options:{questionBank:undefined}}),id=legacy.body.id;
 const saved=await db.prepare('SELECT * FROM exam_attempts WHERE id=?').bind(id).first();const answers=Object.fromEntries(JSON.parse(saved.bank_json).questions.slice(0,12).map(q=>[q.id,q.correctId]));await call('/attempts/'+id+'/answers',{method:'PUT',cookie,body:{answers,revision:0}});
 const resumed=await call('/attempts',{method:'POST',cookie});assert.equal(resumed.body.id,id);assert.equal(resumed.body.version,testBank.version);assert.deepEqual(resumed.body.questions,legacy.body.questions);
 const submitted=await call('/attempts/'+id+'/submit',{method:'POST',cookie});assert.equal(submitted.body.score,80);const immutable=await db.prepare('SELECT * FROM exam_attempts WHERE id=?').bind(id).first();
 const next=await call('/attempts',{method:'POST',cookie});assert.equal(next.body.version,poolBank.version);assert.equal(next.body.questions.length,15);
 assert.equal((await db.prepare('SELECT bank_json FROM exam_attempts WHERE id=?').bind(id).first()).bank_json,immutable.bank_json);assert.equal((await call('/attempts/'+id+'/result',{cookie})).body.score,80);
 assert.equal(grade(immutable).score,80);
}));
test('departure enforcement ends the current exam but unlimited practice can start a fresh set with the saved result intact',async()=>fixture(async({call,register})=>{
 const cookie=(await register()).cookie,a=(await call('/attempts',{method:'POST',cookie})).body;
 for(let i=0;i<3;i++)assert.equal((await call('/attempts/'+a.id+'/departures',{method:'POST',cookie,body:{episodeId:'pool-departure-'+i,kind:'hidden'}})).status,200);
 const result=await call('/attempts/'+a.id+'/result',{cookie});assert.equal(result.body.status,'terminated');assert.equal(result.body.reason,'departure_limit');const next=(await call('/attempts',{method:'POST',cookie})).body;assert.notEqual(next.id,a.id);assert.equal(overlap(ids(a),ids(next)).length,0);
}));
test('the complete pool and keys remain owner-and-MFA protected while repeat approval is unnecessary',async()=>fixture(async({db,call,register})=>{
 const registered=await register(),cookie=registered.cookie;assert.equal((await call('/admin/questions',{cookie})).status,403);assert.equal((await call('/admin/questions')).status,401);
 const owner=await call('/login',{method:'POST',body:{loginId:'pool-owner',password:'PoolOwner!2026',audience:'admin'}});assert.equal((await call('/admin/questions',{cookie:owner.cookie})).body.code,'MFA_REQUIRED');assert.equal((await call('/mfa/recover',{method:'POST',cookie:owner.cookie,body:{recoveryCode:testRecoveryCode('UNIT',0)}})).status,200);
 const bank=await call('/admin/questions',{cookie:owner.cookie});assert.equal(bank.body.questions.length,105);assert.ok(bank.body.questions.every(q=>q.correctId&&q.explanation));
 const user=(await call('/session',{cookie})).body.user,before=await db.prepare('SELECT allowance FROM exam_users WHERE id=?').bind(user.id).first(),approval=await call('/admin/students/'+user.id+'/retake',{method:'POST',cookie:owner.cookie});assert.deepEqual(approval.body,{granted:false,unlimited:true});assert.deepEqual(await db.prepare('SELECT allowance FROM exam_users WHERE id=?').bind(user.id).first(),before);
}));
