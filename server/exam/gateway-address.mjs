import {digest,equalHash} from './domain.mjs';

// Only the trusted gateway can supply its platform-observed visitor address.
// This is for abuse limits; it never establishes an exam user or role.
export async function examClientAddress(request,gatewayKey){
 const supplied=request.headers.get('X-Exam-Gateway-Key'),address=request.headers.get('X-Exam-Visitor-Address');
 if(typeof gatewayKey==='string'&&gatewayKey&&supplied&&supplied.length<=2048&&address&&/^[0-9a-fA-F.:]{3,64}$/.test(address)&&equalHash(await digest(supplied),await digest(gatewayKey)))return address;
 return request.headers.get('CF-Connecting-IP')||'unknown';
}
