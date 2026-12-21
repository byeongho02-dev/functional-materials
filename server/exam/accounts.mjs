import {THEMES,randomToken,digest,passwordHash,equalHash} from './domain.mjs';
import {googlePublicSettings,studentAuthMode} from './google-settings.mjs';
import {mayAdminister,ownerOnlyEnabled,requireOwnerAdministrator} from './owner-access.mjs';
import {fail,json} from './http.mjs';
import {mfaConfigured,sealSecret,openSecret,newFactor,verifyFactor,newRecoveryCodes,normalizeRecovery} from './mfa.mjs';
import {registrationOpen,registeredStudentAllowed} from './registration-policy.mjs';

const SESSION_MS=8*60*60*1000,MFA_SESSION_MS=30*60*1000;
export const cleanId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(value);
export const cleanName=value=>typeof value==='string'&&value.normalize('NFC').trim().length>0&&value.length<=80&&!/[\u0000-\u001f\u007f]/.test(value);
export const isAdmin=user=>user?.role==='professor'||user?.role==='admin';
export const cookieToken=request=>request.headers.get('cookie')?.match(/(?:^|;\s*)exam_session=([a-f0-9]{64})(?:;|$)/)?.[1];
export const safeUser=user=>user&&({id:user.id,loginId:user.login_id,name:user.display_name,studentCode:user.student_code,classId:user.class_id,role:isAdmin(user)?'admin':'student',canManage:Boolean(user.admin_authorized),entryMethod:user.auth_method==='google'?'google':'password',email:user.google_email??null,mustChangePassword:Boolean(user.must_change),mfa:isAdmin(user)?{required:true,enabled:Boolean(user.mfa_enabled),verified:Boolean(user.mfa_verified),configured:Boolean(user.mfa_configured)}:null});

export async function prepareUser(db,values,{iterations=600000,expiresAt=null,onlyIfUnregistered=false}={}){
  const {loginId,name,studentCode='',classId,role='student',password,mustChangePassword=true}=values;
  if(!cleanId(loginId)||!cleanId(classId)||!['student','professor','admin'].includes(role)||!cleanName(name)||typeof studentCode!=='string'||studentCode.length>80||typeof password!=='string'||password.length<12||password.length>128)throw new Error('계정 정보와 12~128자 비밀번호를 확인하세요.');
  const salt=randomToken(),id=crypto.randomUUID(),hash=await passwordHash(password,salt,iterations);
  const fields=[id,loginId,name.normalize('NFC').trim(),studentCode,classId,role==='admin'?'professor':role,salt,hash,iterations,Number(mustChangePassword),expiresAt];
  const insertion=onlyIfUnregistered?'SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM exam_users WHERE login_id=? COLLATE NOCASE OR (class_id=? AND student_code=? COLLATE NOCASE))':'VALUES(?,?,?,?,?,?,?,?,?,?,?)';
  if(onlyIfUnregistered)fields.push(loginId,classId,studentCode);
  return {id,statement:db.prepare('INSERT INTO exam_users(id,login_id,display_name,student_code,class_id,role,salt,password_hash,password_iterations,must_change,password_expires_at) '+insertion).bind(...fields)};
}
export async function annotate(user,db,env,now){
  if(!user)return null;
  if(isAdmin(user)){
    user.admin_authorized=mayAdminister(user,env);
    const factor=await db.prepare('SELECT enabled_at FROM exam_admin_mfa WHERE user_id=?').bind(user.id).first();
    user.mfa_enabled=Boolean(factor?.enabled_at);user.mfa_configured=mfaConfigured(env);
    user.mfa_verified=Boolean(mfaConfigured(env)&&user.admin_verified_at&&now-user.admin_verified_at<MFA_SESSION_MS&&user.admin_verified_at<=now&&factor?.enabled_at);
  }
  return user;
}
export async function authenticate(request,env,now){
  const token=cookieToken(request),tokenHash=token?await digest(token):null;
  const user=tokenHash?await env.db.prepare("SELECT u.*,s.auth_method,s.admin_verified_at,g.email AS google_email FROM exam_sessions s JOIN exam_users u ON u.id=s.user_id LEFT JOIN exam_google_identities g ON g.user_id=u.id WHERE s.token_hash=? AND s.expires_at>? AND s.auth_method IN ('password','google') AND u.is_active=1").bind(tokenHash,now).first():null;
  if(isAdmin(user)&&!mayAdminister(user,env))return {user:null,tokenHash};
  if(user?.role==='student'&&user.auth_method==='password'&&studentAuthMode(env)==='google')return {user:null,tokenHash};
  if(!registeredStudentAllowed(user,env))return {user:null,tokenHash};
  if(user?.must_change&&user.password_expires_at&&user.password_expires_at<=now)return {user:null,tokenHash};
  return {user:await annotate(user,env.db,env,now),tokenHash};
}
export async function checkLimit(db,key,now){
  const row=await db.prepare('SELECT * FROM exam_login_limits WHERE key_hash=?').bind(key).first();
  if(row&&row.reset_at>now&&row.failures>=6)fail(429,'RATE_LIMIT','확인 시도가 많습니다. 잠시 후 다시 시도해 주세요.');
}
export async function failedAttempt(db,key,now){
  await db.prepare('INSERT INTO exam_login_limits(key_hash,failures,reset_at) VALUES(?,1,?) ON CONFLICT(key_hash) DO UPDATE SET failures=CASE WHEN reset_at<=? THEN 1 ELSE failures+1 END,reset_at=CASE WHEN reset_at<=? THEN ? ELSE reset_at END').bind(key,now+600000,now,now,now+600000).run();
}
export async function audit(db,user,subject,action,now){await db.prepare('INSERT INTO exam_audit(id,actor_id,subject_id,action,created_at) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),user.id,subject,action,now).run();}

export async function authenticationRoute(ctx){
  const {request,path,env,db,now,body,user,tokenHash,cookie}=ctx;
  if(path==='/enter'&&request.method==='POST')fail(410,'PASSWORD_REQUIRED','입장 방식이 변경되었습니다. 현재 로그인 화면을 이용해 주세요.');
  if(path==='/login'&&request.method==='POST'){
    const {loginId,password,audience='auto'}=await body();
    if(!cleanId(loginId)||typeof password!=='string'||password.length>128||!['student','admin','auto'].includes(audience))fail(401,'LOGIN','아이디 또는 비밀번호를 확인해 주세요.');
    if(studentAuthMode(env)==='google'&&audience!=='admin')fail(403,'GOOGLE_ONLY','응시자는 구글 계정으로 로그인해 주세요.');
    const key=await digest(loginId.toLowerCase());await checkLimit(db,key,now);
    let matches;
    if(audience==='student')({results:matches}=await db.prepare("SELECT * FROM exam_users WHERE role='student' AND class_id=? AND is_active=1 AND (login_id=? COLLATE NOCASE OR student_code=? COLLATE NOCASE) LIMIT 2").bind(env.rosterClassId??'',loginId,loginId).all());
    else if(audience==='admin')({results:matches}=await db.prepare("SELECT * FROM exam_users WHERE role='professor' AND is_active=1 AND login_id=? COLLATE NOCASE LIMIT 2").bind(loginId).all());
    else({results:matches}=await db.prepare('SELECT * FROM exam_users WHERE is_active=1 AND login_id=? COLLATE NOCASE LIMIT 2').bind(loginId).all());
    const found=matches.length===1?matches[0]:null;
    const hash=await passwordHash(password,found?.salt??'0'.repeat(64),found?.password_iterations??env.passwordIterations??600000);
    if(!found||!equalHash(hash,found.password_hash)||!registeredStudentAllowed(found,env)){await failedAttempt(db,key,now);fail(401,'LOGIN','아이디 또는 비밀번호를 확인해 주세요.');}
    if(isAdmin(found))requireOwnerAdministrator(found,env);
    if(found.must_change&&found.password_expires_at&&found.password_expires_at<=now)fail(401,'PASSWORD_EXPIRED','임시 비밀번호가 만료되었습니다. 관리자에게 재발급을 요청해 주세요.');
    const token=randomToken(),prior=cookieToken(request);
    const statements=[db.prepare('DELETE FROM exam_login_limits WHERE key_hash=? OR reset_at<?').bind(key,now),db.prepare('DELETE FROM exam_sessions WHERE expires_at<?').bind(now)];
    if(prior)statements.push(db.prepare('DELETE FROM exam_sessions WHERE token_hash=?').bind(await digest(prior)));
    statements.push(db.prepare("INSERT INTO exam_sessions(token_hash,user_id,expires_at,auth_method) VALUES(?,?,?,'password')").bind(await digest(token),found.id,now+SESSION_MS));await db.batch(statements);
    return json({user:safeUser(await annotate(found,db,env,now))},200,{'Set-Cookie':cookie(token,SESSION_MS/1000)});
  }
  if(path==='/session'&&request.method==='GET')return json({user:safeUser(user),review:Boolean(env.review),themes:THEMES,adminPolicy:{ownerOnly:ownerOnlyEnabled(env)},authMode:studentAuthMode(env),registration:{open:registrationOpen(env),registeredAccountsOnly:Boolean(env.requireSelfRegistration)},google:googlePublicSettings(env),reviewAccess:{openEntry:false,restart:Boolean(env.review&&env.allowReviewRestart)},policy:{departureLimit:env.departureLimit??3,timeLimit:null,unlimitedAttempts:Boolean(env.unlimitedAttempts)}});
  if(!user)return null;
  if(path==='/logout'&&request.method==='POST'){
    await db.prepare('DELETE FROM exam_sessions WHERE token_hash=?').bind(tokenHash).run();return json({loggedOut:true},200,{'Set-Cookie':cookie('',0)});
  }
  if(path==='/password'&&request.method==='POST'){
    if(user.auth_method==='google')fail(403,'GOOGLE_ACCOUNT','구글 계정 비밀번호는 구글에서 관리합니다.');
    if(isAdmin(user)&&!user.must_change&&!user.mfa_verified)fail(403,'MFA_REQUIRED','관리자 2단계 인증을 완료해 주세요.');
    const key=await digest('password:'+user.id);await checkLimit(db,key,now);
    const {currentPassword,newPassword}=await body();
    if(typeof currentPassword!=='string'||currentPassword.length>128||typeof newPassword!=='string'||newPassword.length<12||newPassword.length>128||newPassword===currentPassword)fail(400,'PASSWORD','서로 다른 새 비밀번호를 12~128자로 입력하세요.');
    if(!equalHash(await passwordHash(currentPassword,user.salt,user.password_iterations),user.password_hash)){await failedAttempt(db,key,now);fail(400,'PASSWORD','현재 비밀번호를 확인해 주세요.');}
    const salt=randomToken(),iterations=env.passwordIterations??600000;
    await db.batch([db.prepare('UPDATE exam_users SET salt=?,password_hash=?,password_iterations=?,must_change=0,password_expires_at=NULL WHERE id=?').bind(salt,await passwordHash(newPassword,salt,iterations),iterations,user.id),db.prepare('DELETE FROM exam_sessions WHERE user_id=? AND token_hash<>?').bind(user.id,tokenHash),db.prepare('DELETE FROM exam_login_limits WHERE key_hash=?').bind(key)]);
    await audit(db,user,user.id,'password_changed',now);return json({changed:true});
  }
  if(!path.startsWith('/mfa/'))return null;
  if(!isAdmin(user))fail(403,'FORBIDDEN','관리자만 2단계 인증을 설정할 수 있습니다.');
  requireOwnerAdministrator(user,env);
  if(user.must_change)fail(403,'PASSWORD_CHANGE','초기 비밀번호를 먼저 변경해 주세요.');
  if(!mfaConfigured(env))fail(503,'MFA_CONFIG','관리자 인증 보호 키를 준비 중입니다. 운영자에게 문의해 주세요.');
  const key=await digest('mfa:'+user.id);await checkLimit(db,key,now);
  const factor=await db.prepare('SELECT * FROM exam_admin_mfa WHERE user_id=?').bind(user.id).first();
  if(path==='/mfa/enroll'&&request.method==='POST'){
    if(factor?.enabled_at){
      if(!user.mfa_verified)fail(403,'MFA_REQUIRED','현재 2단계 인증을 먼저 완료해 주세요.');
      const {password}=await body();
      if(typeof password!=='string'||password.length>128||!equalHash(await passwordHash(password,user.salt,user.password_iterations),user.password_hash)){await failedAttempt(db,key,now);fail(400,'PASSWORD','현재 비밀번호를 확인해 주세요.');}
    }
    const setup=newFactor(user.login_id),cipher=await sealSecret(setup.secret,user.id,env);
    await db.prepare('INSERT INTO exam_admin_mfa(user_id,pending_cipher,pending_created_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET pending_cipher=excluded.pending_cipher,pending_created_at=excluded.pending_created_at').bind(user.id,cipher,now).run();
    return json({secret:setup.secret,qrDataUrl:setup.qrDataUrl,expiresAt:now+600000});
  }
  if(path==='/mfa/confirm'&&request.method==='POST'){
    if(factor?.enabled_at&&!user.mfa_verified)fail(403,'MFA_REQUIRED','현재 2단계 인증을 먼저 완료해 주세요.');
    if(!factor?.pending_cipher||factor.pending_created_at+600000<=now)fail(400,'MFA_PENDING','설정 키가 만료되었습니다. 새 설정 키를 받아 주세요.');
    const {code}=await body(),secret=await openSecret(factor.pending_cipher,user.id,env),counter=verifyFactor(secret,code,now);
    if(counter===null){await failedAttempt(db,key,now);fail(400,'MFA_CODE','인증 앱의 6자리 코드를 확인해 주세요.');}
    const recovery=await newRecoveryCodes();
    const result=await db.prepare('UPDATE exam_admin_mfa SET secret_cipher=pending_cipher,pending_cipher=NULL,pending_created_at=NULL,enabled_at=?,last_counter=?,recovery_hashes_json=? WHERE user_id=? AND pending_cipher=?').bind(now,counter,JSON.stringify(recovery.hashes),user.id,factor.pending_cipher).run();
    if(!result.meta.changes)fail(409,'MFA_PENDING','다른 설정 요청이 있습니다. 최신 설정 키로 다시 확인해 주세요.');
    await db.batch([db.prepare('UPDATE exam_sessions SET admin_verified_at=? WHERE token_hash=?').bind(now,tokenHash),db.prepare('DELETE FROM exam_sessions WHERE user_id=? AND token_hash<>?').bind(user.id,tokenHash),db.prepare('DELETE FROM exam_login_limits WHERE key_hash=?').bind(key)]);
    await audit(db,user,user.id,'mfa_enabled',now);return json({enabled:true,recoveryCodes:recovery.codes});
  }
  if((path==='/mfa/verify'||path==='/mfa/recover')&&request.method==='POST'){
    if(!factor?.enabled_at||!factor.secret_cipher)fail(400,'MFA_SETUP','2단계 인증 설정을 먼저 완료해 주세요.');
    const input=await body();let accepted=false;
    if(path==='/mfa/verify'){
      const secret=await openSecret(factor.secret_cipher,user.id,env),counter=verifyFactor(secret,input.code,now,factor.last_counter);
      if(counter!==null){const claim=await db.prepare('UPDATE exam_admin_mfa SET last_counter=? WHERE user_id=? AND (last_counter IS NULL OR last_counter<?)').bind(counter,user.id,counter).run();accepted=Boolean(claim.meta.changes);}
    }else{
      const code=normalizeRecovery(input.recoveryCode),hash=code.length===20?await digest(code):'',hashes=JSON.parse(factor.recovery_hashes_json);
      const index=hashes.findIndex(value=>equalHash(value,hash));
      if(index>=0){const remaining=hashes.filter((_,i)=>i!==index);const claim=await db.prepare('UPDATE exam_admin_mfa SET recovery_hashes_json=? WHERE user_id=? AND recovery_hashes_json=?').bind(JSON.stringify(remaining),user.id,factor.recovery_hashes_json).run();accepted=Boolean(claim.meta.changes);}
    }
    if(!accepted){await failedAttempt(db,key,now);fail(400,'MFA_CODE','인증 코드를 확인해 주세요. 이미 사용한 코드는 다시 사용할 수 없습니다.');}
    await db.batch([db.prepare('UPDATE exam_sessions SET admin_verified_at=? WHERE token_hash=?').bind(now,tokenHash),db.prepare('DELETE FROM exam_login_limits WHERE key_hash=?').bind(key)]);
    await audit(db,user,user.id,path==='/mfa/recover'?'mfa_recovery_used':'mfa_verified',now);return json({verified:true});
  }
  fail(404,'NOT_FOUND','요청을 찾을 수 없습니다.');
}

export async function administratorAccountRoute(ctx){
  const {request,path,user,db,env,now,body}=ctx;
  if(path==='/admin/students'&&request.method==='POST'){
    const input=await body(),studentCode=typeof input.studentCode==='string'?input.studentCode.trim():'',name=typeof input.name==='string'?input.name.normalize('NFC').trim():'';
    if(!cleanId(studentCode)||!cleanName(name))fail(400,'STUDENT','학번/응시자 ID와 이름을 확인해 주세요. ID는 영문·숫자·하이픈·밑줄을 사용할 수 있습니다.');
    const exists=await db.prepare('SELECT id FROM exam_users WHERE login_id=? COLLATE NOCASE OR (class_id=? AND student_code=? COLLATE NOCASE) LIMIT 1').bind(studentCode,user.class_id,studentCode).first();
    if(exists)fail(409,'DUPLICATE','이미 등록된 ID입니다. 기존 계정을 확인하고 필요하면 임시 비밀번호를 재발급해 주세요.');
    const password=randomToken().slice(0,20),expiresAt=now+7*24*60*60*1000;
    const prepared=await prepareUser(db,{loginId:studentCode,studentCode,name,classId:user.class_id,password,mustChangePassword:true},{iterations:env.passwordIterations??600000,expiresAt});
    try{await db.batch([prepared.statement,...(env.requireSelfRegistration?[db.prepare('UPDATE exam_users SET self_registered_at=? WHERE id=?').bind(now,prepared.id)]:[])]);}catch{fail(409,'DUPLICATE','이미 등록된 ID입니다. 기존 계정을 확인해 주세요.');}
    await audit(db,user,prepared.id,'student_created',now);return json({id:prepared.id,loginId:studentCode,name,studentCode,temporaryPassword:password,expiresAt},201);
  }
  const reset=path.match(/^\/admin\/students\/([a-f0-9-]+)\/password$/);
  if(reset&&request.method==='POST'){
    const student=await db.prepare("SELECT id,login_id,display_name,student_code FROM exam_users WHERE id=? AND class_id=? AND role='student'").bind(reset[1],user.class_id).first();
    if(!student)fail(404,'NOT_FOUND','응시자를 찾을 수 없습니다.');
    if(await db.prepare('SELECT subject FROM exam_google_identities WHERE user_id=?').bind(student.id).first())fail(400,'GOOGLE_ACCOUNT','구글 로그인 계정에는 임시 비밀번호를 발급하지 않습니다.');
    const password=randomToken().slice(0,20),salt=randomToken(),iterations=env.passwordIterations??600000,expiresAt=now+7*24*60*60*1000;
    await db.batch([db.prepare('UPDATE exam_users SET salt=?,password_hash=?,password_iterations=?,must_change=1,password_expires_at=?,is_active=1,self_registered_at=CASE WHEN ? THEN COALESCE(self_registered_at,?) ELSE self_registered_at END WHERE id=?').bind(salt,await passwordHash(password,salt,iterations),iterations,expiresAt,Number(Boolean(env.requireSelfRegistration)),now,student.id),db.prepare('DELETE FROM exam_sessions WHERE user_id=?').bind(student.id)]);
    await audit(db,user,student.id,'temporary_password_issued',now);
    return json({id:student.id,loginId:student.login_id,name:student.display_name,studentCode:student.student_code,temporaryPassword:password,expiresAt});
  }
  return null;
}
