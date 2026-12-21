import { createServer } from 'node:http';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { resolve, dirname, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './sqlite.mjs';
import { handleExam } from './service.mjs';
import {examSecurityHeaders} from './security-headers.mjs';
import {randomToken} from './domain.mjs';
import {operatingExamOptions} from './operating-policy.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export function privateDatabasePath() {
  const dir = resolve(process.env.EXAM_DATA_DIR || resolve(ROOT, '../materials-exam-private'));
  const rel = relative(ROOT, dir);
  if (!rel || (!rel.startsWith('..') && !rel.startsWith('/'))) throw new Error('EXAM_DATA_DIR은 웹 저장소 밖의 비공개 폴더여야 합니다.');
  return resolve(dir, 'exam.sqlite');
}
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
export function publicPath(path) {
  if (path.split('/').some(part => part.startsWith('.')) || path.includes('\\')) return false;
  if (/^\/(?:assets|vendor|learning-shared|learning-scenes|learning-electromagnetic|learning-hydrogen|learning-mof|data)\//.test(path)) return Boolean(types[extname(path)]);
  if (/^\/exam\/(?:index\.html|bootstrap\.js|app\.js|guard\.js|roster\.js|google-signin\.js|styles\.css|entry\.css)$/.test(path)) return true;
  return /^\/(?:index|ale(?:-v092-fab|-v092-fab-preview)?|learning-(?:lecture[123]|hcp))\.html$/.test(path) || /^\/(?:app|sim-model|chamber-view|surface-v041)\.js$/.test(path) || path === '/styles.css';
}
export function createExamServer(db, options = {}) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      if (url.pathname.startsWith('/api/exam')) {
        const chunks = []; let length = 0;
        for await (const chunk of req) { length += chunk.length; if (length > 150000) { res.writeHead(413); res.end(); return; } chunks.push(chunk); }
        const method = req.method || 'GET';
        const request = new Request(url, { method, headers: req.headers, ...(!['GET','HEAD'].includes(method) ? { body: Buffer.concat(chunks) } : {}) });
        const response = await handleExam(request, { db, review: options.review ?? true, secureCookies: options.secureCookies ?? false, departureLimit: options.departureLimit ?? 3, setupToken: options.setupToken, rosterClassId: options.rosterClassId ?? 'review', allowReviewRestart: Boolean(options.allowReviewRestart),allowSelfRegistration:options.allowSelfRegistration,requireSelfRegistration:options.requireSelfRegistration,unlimitedAttempts:options.unlimitedAttempts,questionBank:options.questionBank, mfaEncryptionKey:options.mfaEncryptionKey, passwordIterations:options.passwordIterations,googleClientId:options.googleClientId,studentAuthMode:options.studentAuthMode,googleVerifier:options.googleVerifier,ownerAdminId:options.ownerAdminId,restrictAdministrator:options.restrictAdministrator,clientAddress:req.socket.remoteAddress });
        res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer())); return;
      }
      if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return; }
      let path;
      try { path = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
      if (path.endsWith('/')) path += 'index.html';
      if (!publicPath(path)) { res.writeHead(404); res.end('Not found'); return; }
      const file = await realpath(resolve(ROOT, `.${path}`));
      if (!file.startsWith(`${ROOT}/`)) { res.writeHead(404); res.end(); return; }
      const bytes = await readFile(file);
      res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...(path.startsWith('/exam/') ? examSecurityHeaders : {}) });
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (err) { res.writeHead(err.code === 'ENOENT' ? 404 : 500); res.end('요청을 처리할 수 없습니다.'); }
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const db = openDatabase(privateDatabasePath());
  const port = Number(process.env.PORT || 3000), host = process.env.HOST || '0.0.0.0';
  let mfaEncryptionKey=process.env.EXAM_MFA_ENCRYPTION_KEY;
  if(!mfaEncryptionKey){
    const keyPath=resolve(dirname(privateDatabasePath()),'mfa.key');
    try{mfaEncryptionKey=(await readFile(keyPath,'utf8')).trim();}
    catch(error){if(error.code!=='ENOENT'||process.env.EXAM_MODE==='production')throw new Error('EXAM_MFA_ENCRYPTION_KEY 또는 비공개 mfa.key를 준비해 주세요.');mfaEncryptionKey=randomToken();await writeFile(keyPath,mfaEncryptionKey+'\n',{mode:0o600,flag:'wx'});}
  }
  const options={ review: process.env.EXAM_MODE !== 'production', secureCookies: process.env.EXAM_SECURE_COOKIES === '1', setupToken: process.env.EXAM_SETUP_TOKEN, rosterClassId: process.env.EXAM_CLASS_ID || process.env.EXAM_ROSTER_CLASS_ID || 'review', allowReviewRestart: process.env.EXAM_ALLOW_REVIEW_RESTART === '1', mfaEncryptionKey,googleClientId:process.env.EXAM_GOOGLE_CLIENT_ID,studentAuthMode:process.env.EXAM_STUDENT_AUTH_MODE,ownerAdminId:process.env.EXAM_OWNER_ADMIN_ID,restrictAdministrator:true };
  const server = createExamServer(db,process.env.EXAM_MODE==='production'?operatingExamOptions(options):options);
  server.listen(port, host, () => console.log(`Materials Learning exam server ready on ${host}:${port}`));
  const shutdown = () => server.close(() => { db.close(); process.exit(0); });
  process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
}
