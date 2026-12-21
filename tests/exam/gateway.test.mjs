import test from 'node:test';
import assert from 'node:assert/strict';
import {proxyExam,examBackendOrigin} from '../../server/exam/gateway.mjs';
import {examClientAddress} from '../../server/exam/gateway-address.mjs';
import {openDatabase} from '../../server/exam/sqlite.mjs';
import {handleExam,provisionUser,importBank} from '../../server/exam/service.mjs';
import {operatingExamOptions} from '../../server/exam/operating-policy.mjs';
import {testBank} from './fixture.mjs';
import {googleFixture,googleTestClientId} from './google-fixture.mjs';
import {seedTestMfa,testMfaKey,testRecoveryCode} from './mfa-fixture.mjs';

const origin='https://public-exam.test',secret='server-only-fixture-transport-credential',env={EXAM_BACKEND_BEARER:secret};
const request=(path='/session',{method='GET',headers={},body}={})=>new Request(origin+'/api/exam'+path,{method,headers:{Origin:origin,'X-Exam-Client':'1',...headers},...(method==='GET'?{}:{body:body??'{}'})});
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json',...headers}});

test('gateway uses only the fixed private origin and strips client identity and transport headers',async()=>{
 let upstream;const result=await proxyExam(request('/session?view=student',{headers:{Cookie:'other=platform-cookie; exam_session='+'a'.repeat(64)+'; exam_google='+'b'.repeat(64),Authorization:'Bearer attacker','OAI-Sites-Authorization':'Bearer attacker','oai-authenticated-user-id':'owner','X-Exam-Gateway-Key':'attacker','X-Exam-Visitor-Address':'198.51.100.8','CF-Connecting-IP':'192.0.2.1'}}),env,async r=>{upstream=r;return json({user:null});});
 assert.equal(result.status,200);assert.equal(upstream.url,examBackendOrigin+'/api/exam/session?view=student');assert.equal(upstream.redirect,'manual');
 assert.equal(upstream.headers.get('OAI-Sites-Authorization'),'Bearer '+secret);assert.equal(upstream.headers.get('Authorization'),null);assert.equal(upstream.headers.get('oai-authenticated-user-id'),null);
 assert.equal(upstream.headers.get('X-Exam-Visitor-Address'),'192.0.2.1');assert.equal(upstream.headers.get('X-Exam-Gateway-Key'),secret);assert.ok(!upstream.headers.get('Cookie').includes('platform-cookie'));
 assert.equal(result.headers.get('OAI-Sites-Authorization'),null);assert.equal(result.headers.get('Cache-Control'),'no-store');assert.ok(!(await result.text()).includes(secret));
});

test('gateway rejects cross-origin writes, missing client headers, setup, non-API and unsupported methods before forwarding',async()=>{
 let calls=0;const forward=async()=>{calls++;return json({});};
 for(const headers of [{Origin:'https://another.test'},{Origin:''},{'X-Exam-Client':''}])assert.equal((await proxyExam(request('/login',{method:'POST',headers}),env,forward)).status,403);
 for(const path of ['/setup','/../../index.html'])assert.equal((await proxyExam(request(path,{method:'POST'}),env,forward)).status,404);
 assert.equal((await proxyExam(request('/login',{method:'DELETE'}),env,forward)).status,405);assert.equal(calls,0);
 assert.equal((await proxyExam(request(),{},forward)).status,503);assert.equal(calls,0);
});

test('gateway validates public-origin CSRF first then supplies the backend origin and exact JSON payload',async()=>{
 const payload=JSON.stringify({credential:'fixture-proof'});let upstream;
 await proxyExam(request('/google/login',{method:'POST',body:payload}),env,async r=>{upstream=r;return json({});});
 assert.equal(upstream.headers.get('Origin'),examBackendOrigin);assert.equal(upstream.headers.get('X-Exam-Client'),'1');assert.equal(upstream.headers.get('Content-Type'),'application/json');assert.equal(await upstream.text(),payload);
});

test('gateway bounds actual streamed request bytes, not just the declared content length',async()=>{
 let calls=0;const forward=async()=>{calls++;return json({});};
 for(const options of [{headers:{'Content-Length':'150001'}},{body:'é'.repeat(76000)}])assert.equal((await proxyExam(request('/login',{method:'POST',...options}),env,forward)).status,413);
 assert.equal(calls,0);
});

test('gateway fails closed on network errors, authentication redirects and upstream HTML',async()=>{
 for(const fetcher of [async()=>{throw Error(secret);},async()=>new Response(null,{status:302,headers:{Location:'https://other.test/'+secret}}),async()=>new Response(secret,{status:403,headers:{'Content-Type':'text/html'}})]){
  const r=await proxyExam(request(),env,fetcher);assert.equal(r.status,503);assert.ok(!(await r.text()).includes(secret));assert.equal(r.headers.get('Location'),null);
 }
});

test('gateway preserves both application cookies with secure public-origin scope and excludes all other cookies',async()=>{
 const responseHeaders=new Headers({'Content-Type':'application/json'});
 for(const c of ['exam_session='+'c'.repeat(64)+'; Path=/; Domain=private.test; Max-Age=28800','exam_google=; Path=/; Max-Age=0','platform_cookie=bad; Path=/'])responseHeaders.append('Set-Cookie',c);
 const result=await proxyExam(request(),env,async()=>new Response('{}',{headers:responseHeaders})),cookies=result.headers.getSetCookie();
 assert.equal(cookies.length,2);for(const c of cookies){assert.match(c,/Path=\/api\/exam; HttpOnly; Secure; SameSite=Strict/);assert.ok(!c.includes('Domain='));}assert.match(cookies[0],/Max-Age=28800/);assert.match(cookies[1],/Max-Age=0/);
});

test('only an authenticated gateway can supply the visitor address used for rate budgets',async()=>{
 for(const [key,expected]of [[undefined,'192.0.2.5'],['wrong','192.0.2.5'],[secret,'203.0.113.4']]){
  const r=request('/session',{headers:{'CF-Connecting-IP':'192.0.2.5','X-Exam-Visitor-Address':'203.0.113.4','X-Exam-Gateway-Key':secret}});assert.equal(await examClientAddress(r,key),expected);
 }
 assert.equal(await examClientAddress(request('/session',{headers:{'X-Exam-Visitor-Address':'bad value','X-Exam-Gateway-Key':secret}}),secret),'unknown');
});

test('real exam service through the gateway retains Google, owner MFA, one attempt and result authorization',async()=>{
 const db=openDatabase(':memory:'),proof=await googleFixture();await importBank(db,testBank);
 const owner=await provisionUser(db,{loginId:'owner',name:'Owner',password:'GatewayFixture!2026',classId:'class-a',role:'admin',mustChangePassword:false});await seedTestMfa(db,owner);
 const options=operatingExamOptions({db,rosterClassId:'class-a',ownerAdminId:owner,mfaEncryptionKey:testMfaKey,googleClientId:googleTestClientId,googleVerifier:proof.verify},{attempts:'limited'});
 const forward=r=>handleExam(r,options);
 const call=async(path,{method='GET',cookie,body}={})=>{const r=await proxyExam(request(path,{method,headers:cookie?{Cookie:cookie}:{},body:JSON.stringify(body??{})}),env,forward);return {status:r.status,body:await r.json(),cookies:r.headers.getSetCookie()};};
 try{
  assert.equal((await call('/session')).body.review,false);assert.equal((await call('/admin/overview')).status,401);
  const challenge=await call('/google/challenge',{method:'POST'});assert.equal(challenge.status,200);
  const student=await call('/google/login',{method:'POST',cookie:challenge.cookies[0].split(';')[0],body:{credential:await proof.sign(challenge.body.nonce)}});assert.equal(student.status,200);
  const cookie=student.cookies.find(c=>c.startsWith('exam_session=')).split(';')[0];assert.equal((await call('/admin/overview',{cookie})).status,403);
  const attempt=await call('/attempts',{method:'POST',cookie});assert.equal(attempt.status,201);assert.equal((await call('/attempts/'+attempt.body.id+'/submit',{method:'POST',cookie})).status,200);
  assert.equal((await call('/attempts',{method:'POST',cookie})).body.code,'ATTEMPT_LIMIT');assert.equal((await call('/review/restart',{method:'POST',cookie})).body.code,'REVIEW_ONLY');assert.equal((await call('/attempts/'+attempt.body.id+'/result',{cookie})).status,200);
  const manager=await call('/login',{method:'POST',body:{loginId:'owner',password:'GatewayFixture!2026',audience:'admin'}}),ownerCookie=manager.cookies[0].split(';')[0];
  assert.equal((await call('/admin/overview',{cookie:ownerCookie})).body.code,'MFA_REQUIRED');assert.equal((await call('/mfa/recover',{method:'POST',cookie:ownerCookie,body:{recoveryCode:testRecoveryCode('UNIT',0)}})).status,200);assert.equal((await call('/admin/overview',{cookie:ownerCookie})).status,200);
 }finally{db.close();}
});
