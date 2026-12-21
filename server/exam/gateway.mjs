import {examSecurityHeaders} from './security-headers.mjs';

// Only this fixed private Site receives the platform service credential. This proxy
// grants transport access, never an exam identity or an administrator role.
export const examBackendOrigin='https://materials-six-themes-review-bh02.elatedbroth4.chatgpt.site';
const names=new Set(['exam_session','exam_google']),maxBody=150000;
const response=(status,code,message)=>new Response(JSON.stringify({code,message}),{status,headers:{...examSecurityHeaders,'Content-Type':'application/json; charset=utf-8'}});
const appCookies=header=>(header??'').split(';').map(part=>part.trim()).filter(part=>/^(exam_session|exam_google)=[a-f0-9]{64}$/.test(part)).join('; ');
function copyCookies(source,target){
 const values=typeof source.getSetCookie==='function'?source.getSetCookie():typeof source.getAll==='function'?source.getAll('Set-Cookie'):[source.get('Set-Cookie')].filter(Boolean);
 for(const value of values){
  const parts=value.split(';'),match=parts[0].trim().match(/^(exam_session|exam_google)=([a-f0-9]{64}|)$/);
  if(!match||!names.has(match[1]))continue;
  const age=parts.map(p=>p.trim()).find(p=>/^Max-Age=-?\d+$/i.test(p));
  target.append('Set-Cookie',`${match[1]}=${match[2]}; Path=/api/exam; HttpOnly; Secure; SameSite=Strict${age?'; Max-Age='+Math.max(0,Math.min(86400,Number(age.split('=')[1]))):''}`);
 }
}
async function boundedBody(request){
 if(Number(request.headers.get('Content-Length')||0)>maxBody)throw new RangeError('BodySize');
 if(!request.body)return undefined;
 const reader=request.body.getReader(),chunks=[];let length=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>maxBody){await reader.cancel();throw new RangeError('BodySize');}chunks.push(value);}
 }finally{reader.releaseLock();}
 const result=new Uint8Array(length);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.byteLength;}return result;
}
export async function proxyExam(request,env,fetcher=fetch){
 const url=new URL(request.url);
 if(!url.pathname.startsWith('/api/exam/')||url.pathname==='/api/exam/setup')return response(404,'NOT_FOUND','요청을 찾을 수 없습니다.');
 if(!['GET','POST','PUT'].includes(request.method))return response(405,'METHOD','지원하지 않는 요청입니다.');
 if(request.method!=='GET'&&(request.headers.get('Origin')!==url.origin||request.headers.get('X-Exam-Client')!=='1'))return response(403,'ORIGIN','시험 화면에서 다시 요청해 주세요.');
 if(typeof env.EXAM_BACKEND_BEARER!=='string'||!env.EXAM_BACKEND_BEARER)return response(503,'EXAM_UNAVAILABLE','시험 서버 연결을 준비하고 있습니다. 잠시 후 다시 시도해 주세요.');
 let body;try{if(request.method!=='GET')body=await boundedBody(request);}catch(error){return error instanceof RangeError?response(413,'BODY_SIZE','요청이 너무 큽니다.'):response(400,'REQUEST','요청을 확인해 주세요.');}
 const headers=new Headers({'Accept':'application/json','OAI-Sites-Authorization':'Bearer '+env.EXAM_BACKEND_BEARER});
 if(request.method!=='GET'){headers.set('Origin',examBackendOrigin);headers.set('X-Exam-Client','1');headers.set('Content-Type','application/json');}
 const cookies=appCookies(request.headers.get('Cookie'));if(cookies)headers.set('Cookie',cookies);
 const address=request.headers.get('CF-Connecting-IP');
 if(address&&/^[0-9a-fA-F.:]{3,64}$/.test(address)){headers.set('X-Exam-Visitor-Address',address);headers.set('X-Exam-Gateway-Key',env.EXAM_BACKEND_BEARER);}
 let upstream;
 try{upstream=await fetcher(new Request(examBackendOrigin+url.pathname+url.search,{method:request.method,headers,body,redirect:'manual',signal:AbortSignal.timeout(15000)}));}
 catch{return response(503,'EXAM_UNAVAILABLE','시험 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');}
 if(upstream.status>=300&&upstream.status<400||!/^application\/json\b/i.test(upstream.headers.get('Content-Type')??''))return response(503,'EXAM_UNAVAILABLE','시험 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
 const resultHeaders=new Headers({...examSecurityHeaders,'Content-Type':'application/json; charset=utf-8'});copyCookies(upstream.headers,resultHeaders);
 return new Response(upstream.body,{status:upstream.status,headers:resultHeaders});
}
