import {randomToken,digest} from './domain.mjs';
import {prepareUser,cleanId,cleanName,cookieToken} from './accounts.mjs';
import {registrationOpen} from './registration-policy.mjs';
import {fail,json} from './http.mjs';

export async function registrationRoute({path,request,env,db,now,body,user,cookie}){
 if(path!=='/register')return null;
 if(!registrationOpen(env))fail(404,'NOT_FOUND','요청을 찾을 수 없습니다.');
 if(request.method!=='POST')fail(405,'METHOD','지원하지 않는 요청입니다.');
 if(user)fail(409,'ALREADY_SIGNED_IN','이미 로그인돼 있습니다. 현재 계정으로 시험을 진행해 주세요.');
 if(!cleanId(env.rosterClassId))fail(503,'REGISTRATION_UNAVAILABLE','응시자 등록을 준비하고 있습니다. 잠시 후 다시 시도해 주세요.');
 // Reserve attempts atomically, including successful registrations. This budget is
 // per platform-observed address, not a caller-supplied identity or student code.
 const key=await digest('self-register:'+String(env.clientAddress??'unknown'));
 const budget=await db.prepare('INSERT INTO exam_login_limits(key_hash,failures,reset_at) VALUES(?,1,?) ON CONFLICT(key_hash) DO UPDATE SET failures=CASE WHEN reset_at<=? THEN 1 ELSE failures+1 END,reset_at=CASE WHEN reset_at<=? THEN ? ELSE reset_at END WHERE reset_at<=? OR failures<100').bind(key,now+600000,now,now,now+600000,now).run();
 if(!budget.meta.changes)fail(429,'RATE_LIMIT','등록 요청이 많습니다. 잠시 후 다시 시도해 주세요.');
 const input=await body(),name=typeof input.name==='string'?input.name.normalize('NFC').trim():'',studentCode=typeof input.studentCode==='string'?input.studentCode.trim().toUpperCase():'';
 if(!cleanName(name)||!cleanId(studentCode))fail(400,'REGISTRATION','이름과 학번/응시자 ID를 확인하세요. ID에는 영문·숫자·하이픈·밑줄을 사용할 수 있습니다.');
 if(typeof input.password!=='string'||input.password.length<12||input.password.length>128)fail(400,'PASSWORD','비밀번호를 12~128자로 입력해 주세요.');
 if(input.password!==input.confirmPassword)fail(400,'PASSWORD_CONFIRM','두 비밀번호가 일치하지 않습니다.');
 if(input.confirmIdentity!==true)fail(400,'IDENTITY_CONFIRM','입력한 이름과 학번/응시자 ID가 본인 정보인지 확인해 주세요.');
 const duplicate=await db.prepare('SELECT id FROM exam_users WHERE login_id=? COLLATE NOCASE OR (class_id=? AND student_code=? COLLATE NOCASE) LIMIT 1').bind(studentCode,env.rosterClassId,studentCode).first();
 if(duplicate)fail(409,'DUPLICATE','이미 등록된 학번/응시자 ID입니다. 기존 계정으로 로그인하거나 관리자에게 문의해 주세요.');
 const prepared=await prepareUser(db,{loginId:studentCode,name,studentCode,classId:env.rosterClassId,role:'student',password:input.password,mustChangePassword:false},{iterations:env.passwordIterations??600000,onlyIfUnregistered:true});
 const token=randomToken(),prior=cookieToken(request),expiresAt=now+8*60*60*1000;
 const statements=[prepared.statement,db.prepare('UPDATE exam_users SET self_registered_at=? WHERE id=?').bind(now,prepared.id),db.prepare("INSERT INTO exam_sessions(token_hash,user_id,expires_at,auth_method) SELECT ?,?,?,'password' WHERE EXISTS (SELECT 1 FROM exam_users WHERE id=?)").bind(await digest(token),prepared.id,expiresAt,prepared.id),db.prepare("INSERT INTO exam_audit(id,actor_id,subject_id,action,created_at) SELECT ?,?,?,'student_self_registered',? WHERE EXISTS (SELECT 1 FROM exam_users WHERE id=?)").bind(crypto.randomUUID(),prepared.id,prepared.id,now,prepared.id)];
 if(prior)statements.push(db.prepare('DELETE FROM exam_sessions WHERE token_hash=?').bind(await digest(prior)));
 let result;
 try{result=await db.batch(statements);}catch(error){if(/unique|constraint/i.test(String(error?.message)))fail(409,'DUPLICATE','이미 등록된 학번/응시자 ID입니다. 기존 계정으로 로그인해 주세요.');throw error;}
 if(!result[0].meta.changes)fail(409,'DUPLICATE','이미 등록된 학번/응시자 ID입니다. 기존 계정으로 로그인해 주세요.');
 return json({registered:true},201,{'Set-Cookie':cookie(token,8*60*60)});
}
