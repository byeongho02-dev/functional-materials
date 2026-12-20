import {Secret,TOTP} from 'otpauth';
import qrcode from 'qrcode-generator';
import {randomToken,digest} from './domain.mjs';
import {fail} from './http.mjs';

const encoder=new TextEncoder();
const hex=bytes=>Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
const bytes=text=>Uint8Array.from(text.match(/../g)??[],pair=>parseInt(pair,16));
export const mfaConfigured=env=>typeof env.mfaEncryptionKey==='string'&&/^[a-f0-9]{64}$/i.test(env.mfaEncryptionKey);
async function key(env){
  if(!mfaConfigured(env))fail(503,'MFA_CONFIG','관리자 인증 보호 키를 준비 중입니다. 운영자에게 문의해 주세요.');
  return crypto.subtle.importKey('raw',bytes(env.mfaEncryptionKey),'AES-GCM',false,['encrypt','decrypt']);
}
export async function sealSecret(secret,userId,env){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(userId)},await key(env),encoder.encode(secret));
  return hex(iv)+'.'+hex(new Uint8Array(encrypted));
}
export async function openSecret(cipher,userId,env){
  const [iv,data]=String(cipher??'').split('.');
  if(!/^[a-f0-9]{24}$/i.test(iv??'')||!/^[a-f0-9]+$/i.test(data??''))fail(503,'MFA_CONFIG','인증 정보를 읽지 못했습니다. 운영자에게 문의해 주세요.');
  try{return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:encoder.encode(userId)},await key(env),bytes(data)));}
  catch{fail(503,'MFA_CONFIG','인증 보호 키를 확인해 주세요. 인증 정보는 변경하지 않았습니다.');}
}
export function newFactor(loginId){
  const secret=new Secret({size:20}).base32;
  const otp=new TOTP({issuer:'Materials Learning',label:loginId,secret});
  const uri=otp.toString(),qr=qrcode(0,'M');qr.addData(uri);qr.make();
  return {secret,uri,qrDataUrl:'data:image/svg+xml;base64,'+btoa(qr.createSvgTag({cellSize:4,margin:8,scalable:true}))};
}
export function verifyFactor(secret,token,now,lastCounter=null){
  if(typeof token!=='string'||!/^\d{6}$/.test(token.trim()))return null;
  const otp=new TOTP({issuer:'Materials Learning',secret});
  const delta=otp.validate({token:token.trim(),timestamp:now,window:1,afterCounter:lastCounter});
  return delta===null?null:otp.counter({timestamp:now})+delta;
}
export const normalizeRecovery=value=>typeof value==='string'?value.replace(/[\s-]/g,'').toUpperCase():'';
export async function newRecoveryCodes(){
  const codes=Array.from({length:10},()=>randomToken().slice(0,20).toUpperCase().match(/.{4}/g).join('-'));
  return {codes,hashes:await Promise.all(codes.map(code=>digest(normalizeRecovery(code))))};
}
