// Synthetic Google-like JWTs only; uses jose signing and real claim/signature verification.
import {generateKeyPair,exportJWK,createLocalJWKSet,SignJWT} from 'jose';
import {createGoogleVerifier} from '../../server/exam/google-identity.mjs';
export const googleTestClientId='1234567890-materials-test.apps.googleusercontent.com';
export async function googleFixture(){
  const keys=await generateKeyPair('RS256'),jwk=await exportJWK(keys.publicKey);jwk.kid='materials-fixture-key';jwk.alg='RS256';
  const make=async(nonce,claims={})=>{
    // Issuer/audience overrides are deliberately included for rejection tests.
    const {iss='https://accounts.google.com',aud=googleTestClientId,...rest}=claims;
    const now=Math.floor(Date.now()/1000);
    return new SignJWT({sub:'google-fixture-001',email:'sample@example.test',email_verified:true,name:'구글 예시 응시자',nonce,iat:now,exp:now+3600,...rest}).setProtectedHeader({alg:'RS256',kid:jwk.kid}).setIssuer(iss).setAudience(aud).sign(keys.privateKey);
  };
  return {verify:createGoogleVerifier(createLocalJWKSet({keys:[jwk]})),sign:make,jwk,keys};
}
