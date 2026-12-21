import {createRemoteJWKSet,jwtVerify} from 'jose';
import {randomToken,digest,equalHash} from './domain.mjs';
import {json,fail} from './http.mjs';
import {annotate,safeUser,checkLimit,failedAttempt,audit} from './accounts.mjs';
import {googleConfigured} from './google-settings.mjs';

const CHALLENGE_MS=5*60*1000,SESSION_MS=8*60*60*1000;
const googleKeys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'),{timeoutDuration:5000});
// Tests use the same jose verification with their own signed fixtures/local key set.
// Runtime adapters use the fixed official Google key endpoint above.
export function createGoogleVerifier(keySet=googleKeys){
  return async(credential,clientId,now)=>{
    const {payload}=await jwtVerify(credential,keySet,{algorithms:['RS256'],issuer:['https://accounts.google.com','accounts.google.com'],audience:clientId,requiredClaims:['sub','iat','exp','email','email_verified','nonce'],currentDate:new Date(now),clockTolerance:30,maxTokenAge:'1h'});
    if(typeof payload.sub!=='string'||!payload.sub.trim()||payload.sub.length>255||/[\u0000-\u0020\u007f]/.test(payload.sub)||typeof payload.email!=='string'||payload.email.length>320||/[\u0000-\u001f\u007f]/.test(payload.email)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)||payload.email_verified!==true||typeof payload.nonce!=='string'||!/^[a-f0-9]{64}$/.test(payload.nonce)||payload.azp&&payload.azp!==clientId)throw new Error('GoogleIdentityClaims');
    return payload;
  };
}
const verifyGoogle=createGoogleVerifier();
const bindingToken=request=>request.headers.get('cookie')?.match(/(?:^|;\s*)exam_google=([a-f0-9]{64})(?:;|$)/)?.[1];
const bindingCookie=(request,env,value,seconds)=>`exam_google=${value}; Path=/api/exam; HttpOnly; SameSite=Strict; Max-Age=${seconds}${(env.secureCookies??new URL(request.url).protocol==='https:')?'; Secure':''}`;
const nameFrom=payload=>{
  const name=typeof payload.name==='string'?payload.name.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,80):'';
  return name||'Google 응시자';
};
export async function googleAuthenticationRoute(ctx){
  const {path,request,env,db,body,now,cookie}=ctx;
  if(!['/google/challenge','/google/login'].includes(path))return null;
  if(request.method!=='POST')fail(405,'METHOD','지원하지 않는 요청입니다.');
  if(!googleConfigured(env))fail(503,'GOOGLE_CONFIG','구글 로그인 연결을 준비하고 있습니다. 설정 완료 후 다시 이용해 주세요.');
  if(!env.rosterClassId)fail(503,'GOOGLE_CONFIG','시험 그룹을 준비하고 있습니다. 관리자에게 문의해 주세요.');
  let browserToken=bindingToken(request);
  if(path==='/google/challenge'){
    // Per-address request budget plus a per-browser failed-proof limit. No raw IP is stored.
    const budgetKey=await digest('google-challenge:'+String(env.clientAddress??'unknown'));
    const budget=await db.prepare('SELECT failures,reset_at FROM exam_login_limits WHERE key_hash=?').bind(budgetKey).first();
    if(budget&&budget.reset_at>now&&budget.failures>=300)fail(429,'RATE_LIMIT','로그인 요청이 많습니다. 잠시 후 다시 시도해 주세요.');
    await failedAttempt(db,budgetKey,now);
    browserToken??=randomToken();const browserHash=await digest(browserToken);await checkLimit(db,await digest('google-proof:'+browserHash),now);
    const nonce=randomToken();
    await db.batch([
      db.prepare('DELETE FROM exam_google_challenges WHERE expires_at<=?').bind(now),
      db.prepare('INSERT INTO exam_google_challenges(binding_hash,nonce_hash,expires_at) VALUES(?,?,?) ON CONFLICT(binding_hash) DO UPDATE SET nonce_hash=excluded.nonce_hash,expires_at=excluded.expires_at').bind(browserHash,await digest(nonce),now+CHALLENGE_MS),
    ]);
    return json({nonce,expiresAt:now+CHALLENGE_MS},200,{'Set-Cookie':bindingCookie(request,env,browserToken,CHALLENGE_MS/1000)});
  }
  if(!browserToken)fail(401,'GOOGLE_CHALLENGE','로그인 화면에서 다시 구글 로그인을 선택해 주세요.');
  const browserHash=await digest(browserToken),limitKey=await digest('google-proof:'+browserHash);await checkLimit(db,limitKey,now);
  const challenge=await db.prepare('SELECT * FROM exam_google_challenges WHERE binding_hash=? AND expires_at>?').bind(browserHash,now).first();
  if(!challenge)fail(401,'GOOGLE_CHALLENGE','로그인 요청이 만료되었습니다. 다시 구글 로그인을 선택해 주세요.');
  const {credential}=await body();let payload;
  try{
    if(typeof credential!=='string'||credential.length>16000)throw new Error('GoogleIdentityInput');
    payload=await (env.googleVerifier??verifyGoogle)(credential,env.googleClientId,now);
    if(!equalHash(await digest(payload.nonce),challenge.nonce_hash))throw new Error('GoogleIdentityNonce');
  }catch{
    await failedAttempt(db,limitKey,now);fail(401,'GOOGLE_IDENTITY','구글 로그인을 확인하지 못했습니다. 다시 로그인해 주세요.');
  }
  const consumed=await db.prepare('DELETE FROM exam_google_challenges WHERE binding_hash=? AND nonce_hash=? AND expires_at>?').bind(browserHash,challenge.nonce_hash,now).run();
  if(!consumed.meta.changes)fail(401,'GOOGLE_CHALLENGE','이미 처리된 로그인 요청입니다. 다시 로그인해 주세요.');
  const id=crypto.randomUUID(),loginId='g_'+randomToken();
  await db.batch([
    db.prepare("INSERT INTO exam_users(id,login_id,display_name,student_code,class_id,role,salt,password_hash,password_iterations,must_change) SELECT ?,?,?,'',?,'student',?,'!google-only',600000,0 WHERE NOT EXISTS(SELECT 1 FROM exam_google_identities WHERE subject=?)").bind(id,loginId,nameFrom(payload),env.rosterClassId,randomToken(),payload.sub),
    db.prepare('INSERT INTO exam_google_identities(subject,user_id,email,linked_at,last_login_at) SELECT ?,id,?,?,? FROM exam_users WHERE id=?').bind(payload.sub,payload.email,now,now,id),
  ]);
  const user=await db.prepare('SELECT u.*,g.email AS google_email FROM exam_google_identities g JOIN exam_users u ON u.id=g.user_id WHERE g.subject=?').bind(payload.sub).first();
  if(!user||!user.is_active||user.class_id!==env.rosterClassId||user.role!=='student')fail(403,'GOOGLE_ACCOUNT','현재 시험에 사용할 수 없는 계정입니다. 관리자에게 문의해 주세요.');
  const token=randomToken(),prior=request.headers.get('cookie')?.match(/(?:^|;\s*)exam_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  const statements=[
    db.prepare('UPDATE exam_google_identities SET email=?,last_login_at=? WHERE subject=?').bind(payload.email,now,payload.sub),
    db.prepare('UPDATE exam_users SET display_name=? WHERE id=?').bind(nameFrom(payload),user.id),
    db.prepare('DELETE FROM exam_sessions WHERE expires_at<=?').bind(now),
    db.prepare("INSERT INTO exam_sessions(token_hash,user_id,expires_at,auth_method) VALUES(?,?,?,'google')").bind(await digest(token),user.id,now+SESSION_MS),
    db.prepare('DELETE FROM exam_login_limits WHERE key_hash=? OR reset_at<=?').bind(limitKey,now),
  ];
  if(prior)statements.push(db.prepare('DELETE FROM exam_sessions WHERE token_hash=?').bind(await digest(prior)));
  await db.batch(statements);
  user.auth_method='google';user.display_name=nameFrom(payload);user.google_email=payload.email;
  await audit(db,user,user.id,user.id===id?'google_account_created':'google_login',now);
  return json({user:safeUser(await annotate(user,db,env,now))},200,{'Set-Cookie':cookie(token,SESSION_MS/1000)});
}
