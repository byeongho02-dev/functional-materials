// Public Google client IDs identify the app; they are not client secrets.
export const googleConfigured=env=>typeof env.googleClientId==='string'&&env.googleClientId.length<=250&&/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(env.googleClientId);
export const studentAuthMode=env=>env.studentAuthMode==='accounts'?'accounts':'google';
export const googlePublicSettings=env=>({configured:googleConfigured(env),clientId:googleConfigured(env)?env.googleClientId:null});
export async function resolveGoogleEnvironment(env){
  if(env.googleClientId)return {...env,googleConfigSource:'runtime'};
  const saved=await env.db.prepare('SELECT google_client_id FROM exam_google_settings WHERE class_id=?').bind(env.rosterClassId??'').first();
  return saved?{...env,googleClientId:saved.google_client_id,googleConfigSource:'admin',studentAuthMode:env.allowSelfRegistration?'accounts':'google'}:{...env,googleConfigSource:'none'};
}
