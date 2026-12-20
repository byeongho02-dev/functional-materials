import {fail} from './http.mjs';
// Authority is configured by the server operator, never by a URL, form or Google claim.
export const ownerOnlyEnabled=env=>env.restrictAdministrator===true||Boolean(env.ownerAdminId);
export function mayAdminister(user,env){
  if(!['professor','admin'].includes(user?.role))return false;
  if(!ownerOnlyEnabled(env))return true; // Explicit legacy service/fixture compatibility.
  return typeof env.ownerAdminId==='string'&&env.ownerAdminId.length>0&&user.id===env.ownerAdminId;
}
export function requireOwnerAdministrator(user,env){
  if(!mayAdminister(user,env))fail(403,'OWNER_ONLY','지정된 본인 관리자 계정으로만 이용할 수 있습니다.');
}
