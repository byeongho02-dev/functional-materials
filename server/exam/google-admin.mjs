import {fail,json} from './http.mjs';
import {googleConfigured,studentAuthMode} from './google-settings.mjs';
import {audit} from './accounts.mjs';
// Called only after the shared administrator role and MFA gate.
export async function googleAdministratorRoute({path,request,env,db,user,body,now}){
  if(path!=='/admin/google-settings')return null;
  if(user.class_id!==env.rosterClassId)fail(403,'FORBIDDEN','담당 시험 그룹의 구글 로그인 설정만 관리할 수 있습니다.');
  if(request.method==='GET')return json({configured:googleConfigured(env),clientId:googleConfigured(env)?env.googleClientId:'',source:env.googleConfigSource,editable:env.googleConfigSource!=='runtime',mode:studentAuthMode(env)});
  if(request.method!=='POST')fail(405,'METHOD','지원하지 않는 요청입니다.');
  if(env.googleConfigSource==='runtime')fail(409,'GOOGLE_RUNTIME','현재 클라이언트 ID는 서버 운영 설정에서 관리하고 있습니다.');
  const {clientId}=await body(),value=typeof clientId==='string'?clientId.trim():'';
  if(!googleConfigured({googleClientId:value}))fail(400,'GOOGLE_CLIENT_ID','웹 애플리케이션의 클라이언트 ID를 확인해 주세요. .apps.googleusercontent.com으로 끝나는 ID만 입력합니다.');
  const statements=[db.prepare('INSERT INTO exam_google_settings(class_id,google_client_id,updated_at,updated_by) VALUES(?,?,?,?) ON CONFLICT(class_id) DO UPDATE SET google_client_id=excluded.google_client_id,updated_at=excluded.updated_at,updated_by=excluded.updated_by').bind(user.class_id,value,now,user.id)];
  if(value!==env.googleClientId){
    statements.push(db.prepare('DELETE FROM exam_google_challenges'));
    statements.push(db.prepare("DELETE FROM exam_sessions WHERE auth_method='google' AND user_id IN(SELECT id FROM exam_users WHERE class_id=? AND role='student')").bind(user.class_id));
  }
  await db.batch(statements);await audit(db,user,user.id,'google_signin_configured',now);
  return json({saved:true,configured:true});
}
