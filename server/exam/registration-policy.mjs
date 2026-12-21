import {studentAuthMode} from './google-settings.mjs';
export const registrationOpen=env=>env.allowSelfRegistration===true&&studentAuthMode(env)==='accounts';
export function registeredStudentAllowed(user,env){
 return !env.requireSelfRegistration||user?.role!=='student'||user.auth_method==='google'||Number(user.self_registered_at)>0;
}
