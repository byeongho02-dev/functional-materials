import assert from 'node:assert/strict';
import {openDatabase} from '../../server/exam/sqlite.mjs';
import {handleExam,importBank,provisionUser} from '../../server/exam/service.mjs';
import {testBank,testUsers} from './fixture.mjs';
import {seedTestMfa,testMfaKey,testRecoveryCode} from './mfa-fixture.mjs';
export async function accountFixture(run,options={}){
  const db=openDatabase(':memory:');await importBank(db,testBank);
  for(const user of testUsers){const id=await provisionUser(db,user);if(user.role==='professor')await seedTestMfa(db,id);}
  const call=async(path,{method='GET',body,cookie,origin='https://exam.test',config={}}={})=>{
    const response=await handleExam(new Request('https://exam.test/api/exam'+path,{method,headers:{Origin:origin,'X-Exam-Client':'1',...(cookie?{Cookie:cookie}:{})},...(method==='GET'?{}:{body:JSON.stringify(body??{})})}),{db,review:true,rosterClassId:'class-a',mfaEncryptionKey:testMfaKey,studentAuthMode:'accounts',...options,...config});
    return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
  };
  let counter=0;
  const login=async(index=0,extra={})=>{const user=testUsers[index],result=await call('/login',{method:'POST',body:{loginId:user.loginId,password:user.password},...extra});assert.equal(result.status,200);if(index===2){const checked=await call('/mfa/recover',{method:'POST',cookie:result.cookie,body:{recoveryCode:testRecoveryCode('UNIT',counter++)}});assert.equal(checked.status,200);}return result;};
  try{await run({db,call,login});}finally{db.close();}
}
