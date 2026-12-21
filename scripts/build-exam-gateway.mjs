import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';

// Public frontend deployment only: no D1, migrations, banks, accounts or secrets.
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const [output,projectId]=process.argv.slice(2);
if(!output||!projectId||!/^appgprj_[a-zA-Z0-9_]+$/.test(projectId))throw Error('Usage: node scripts/build-exam-gateway.mjs <output-directory> <native-site-project-id>');
if(execFileSync('git',['status','--porcelain','--','exam','server/exam','scripts/build-exam-gateway.mjs'],{cwd:repo,encoding:'utf8'}).trim())throw Error('Commit exam runtime and gateway builder before packaging');
const source=execFileSync('git',['rev-parse','HEAD'],{cwd:repo,encoding:'utf8'}).trim(),site=resolve(output);
if(site===repo||site.startsWith(repo+'/'))throw Error('Gateway output must be a separate checkout');
for(const folder of ['.openai','source','dist/server'])await mkdir(site+'/'+folder,{recursive:true});
const files=['exam/index.html','exam/bootstrap.js','exam/app.js','exam/guard.js','exam/roster.js','exam/google-signin.js','exam/styles.css','exam/entry.css','assets/materials-lab.css','assets/materials-favicon.svg'];
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',svg:'image/svg+xml'},assets={};
for(const file of files)assets['/'+file]=[types[file.split('.').pop()],(await readFile(repo+'/'+file)).toString('base64')];
await writeFile(site+'/.openai/hosting.json',JSON.stringify({project_id:projectId,d1:null,r2:null},null,2)+'\n');
await writeFile(site+'/source/assets.json',JSON.stringify(assets)+'\n');
for(const file of ['gateway.mjs','security-headers.mjs'])await copyFile(repo+'/server/exam/'+file,site+'/source/'+file);
await writeFile(site+'/source/worker.mjs',`import assets from './assets.json';
import {proxyExam} from './gateway.mjs';
import {examSecurityHeaders} from './security-headers.mjs';
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.pathname.startsWith('/api/exam'))return proxyExam(request,env);
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
 if(url.pathname==='/')return Response.redirect(url.origin+'/exam/',302);
 const path=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname,entry=assets[path];
 if(entry){const bytes=Uint8Array.from(atob(entry[1]),c=>c.charCodeAt(0));return new Response(request.method==='HEAD'?null:bytes,{headers:{...examSecurityHeaders,'Content-Type':entry[0],'X-Materials-Source':${JSON.stringify(source)}}});}
 if(path==='/index.html'||/^\\/learning[-/]/.test(path))return Response.redirect('https://byeongho02-dev.github.io/functional-materials'+url.pathname+url.search,302);
 return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
}};
`);
await writeFile(site+'/build.mjs',"import {build} from 'esbuild';\nawait build({entryPoints:['source/worker.mjs'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:'dist/server/index.js',minify:true});\n");
await writeFile(site+'/package.json',JSON.stringify({name:'materials-public-exam-entry',private:true,type:'module',scripts:{build:'node build.mjs'},devDependencies:{esbuild:'0.28.2'}},null,2)+'\n');
await writeFile(site+'/README.md',`# Materials Learning exam entry\n\nPublic frontend and narrow exam API transport. Source: byeongho02-dev/functional-materials @ ${source}.\n\nConfigure server-only native secret EXAM_BACKEND_BEARER for the fixed private exam service. Never add its value to this source or browser assets. The backend independently checks Google identity, owner credentials and MFA. No banks, answers, users, results, SQL history or storage bindings are present here.\n\nRun npm install and npm run build. The Site manifest identity is retained.\n`);
await build({entryPoints:[site+'/source/worker.mjs'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:site+'/dist/server/index.js',minify:true});
await writeFile(site+'/SOURCE.json',JSON.stringify({repository:'byeongho02-dev/functional-materials',commit:source,assets:files.length,kind:'public-frontend-gateway',storageBindings:false,questionBanks:false,credentials:false},null,2)+'\n');
console.log(JSON.stringify({source,output:site,assets:files.length,projectId,privateDataCopied:false}));
