// Synthetic test factors only; never used by the private review or real accounts.
import {sealSecret,normalizeRecovery} from '../../server/exam/mfa.mjs';
import {digest} from '../../server/exam/domain.mjs';
export const testMfaKey='13'.repeat(32);
export const testMfaSecret='JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
export const testRecoveryCode=(scope,index)=>scope.toUpperCase().slice(0,8).padEnd(8,'X')+index.toString(16).toUpperCase().padStart(12,'0');
export async function seedTestMfa(db,userId,scopes=['UNIT']){
  const codes=scopes.flatMap(scope=>Array.from({length:100},(_,index)=>testRecoveryCode(scope,index)));
  const hashes=await Promise.all(codes.map(code=>digest(normalizeRecovery(code))));
  await db.prepare('INSERT INTO exam_admin_mfa(user_id,secret_cipher,enabled_at,recovery_hashes_json) VALUES(?,?,?,?)').bind(userId,await sealSecret(testMfaSecret,userId,{mfaEncryptionKey:testMfaKey}),Date.now(),JSON.stringify(hashes)).run();
}
