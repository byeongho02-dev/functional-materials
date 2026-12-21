import { validateBank,bankInventory,snapshotBank,publicAttempt,grade,digest,equalHash } from './domain.mjs';
import {requireOwnerAdministrator} from './owner-access.mjs';
import {resolveGoogleEnvironment} from './google-settings.mjs';
import {googleAdministratorRoute} from './google-admin.mjs';
import {googleAuthenticationRoute} from './google-identity.mjs';
import {fail,json} from './http.mjs';
import {prepareUser,authenticate,authenticationRoute,administratorAccountRoute,isAdmin,cleanId} from './accounts.mjs';
import {registrationRoute} from './registration.mjs';

const API = '/api/exam';
const SESSION_MS = 8 * 60 * 60 * 1000;
async function publishedBank(env){
  // A host-supplied immutable bank stays in the private backend, never the client.
  if(env.questionBank)return validateBank(env.questionBank);
  const row=await env.db.prepare('SELECT bank_json FROM exam_banks WHERE active=1').first();
  return row?validateBank(JSON.parse(row.bank_json)):null;
}
export async function provisionUser(db,values){
  const prepared=await prepareUser(db,values);await prepared.statement.run();return prepared.id;
}
const identity=row=>{
  try{const value=JSON.parse(row.participant_json);if(value?.name&&value?.studentCode!==undefined)return value;}catch{}
  return {name:row.display_name??'',studentCode:row.student_code??''};
};

export async function importBank(db, bank) {
  validateBank(bank);
  // Published exam versions are immutable; existing attempts also retain their exact snapshot.
  if (await db.prepare('SELECT version FROM exam_banks WHERE version=?').bind(bank.version).first()) throw new Error('이미 등록된 문항 버전입니다. 새 버전을 사용하세요.');
  await db.batch([
    db.prepare('UPDATE exam_banks SET active=0 WHERE active=1'),
    db.prepare('INSERT INTO exam_banks(version,bank_json,active) VALUES(?,?,1)').bind(bank.version, JSON.stringify(bank)),
  ]);
}

export async function handleExam(request, env) {
  const db = env.db, url = new URL(request.url), path = url.pathname.slice(API.length), now = env.clock?.() ?? Date.now();
  const secure = env.secureCookies ?? url.protocol === 'https:';
  const cookie = (token, age) => `exam_session=${token}; Path=${API}; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
  let user = null, tokenHash = null;
  const rowFor = async (id, professor = false) => {
    const row = await db.prepare('SELECT a.*,u.class_id,u.display_name,u.student_code,g.email AS google_email FROM exam_attempts a JOIN exam_users u ON a.user_id=u.id LEFT JOIN exam_google_identities g ON g.user_id=u.id WHERE a.id=?').bind(id).first();
    if (!row || (professor ? row.class_id !== user.class_id : row.user_id !== user.id)) fail(404, 'NOT_FOUND', '응시 기록을 찾을 수 없습니다.');
    return row;
  };
  try {
    if (request.method !== 'GET') {
      if (request.headers.get('Origin') !== url.origin || request.headers.get('X-Exam-Client') !== '1') fail(403, 'ORIGIN', '시험 화면에서 다시 요청해 주세요.');
      const length = Number(request.headers.get('content-length') || 0);
      if (length > 150000) fail(413, 'BODY_SIZE', '요청이 너무 큽니다.');
    }
    env=await resolveGoogleEnvironment(env);
    let payload;
    const body = async () => {
      if (payload) return payload;
      const raw = await request.text();
      if (raw.length > 150000) fail(413, 'BODY_SIZE', '요청이 너무 큽니다.');
      try { payload = JSON.parse(raw || '{}'); } catch { fail(400, 'JSON', '입력 형식을 확인하세요.'); }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) fail(400, 'JSON', '입력 형식을 확인하세요.');
      return payload;
    };

    // Optional one-time bootstrap for a new private review Worker. Disabled without a runtime secret.
    if (path === '/setup' && request.method === 'POST') {
      const supplied = request.headers.get('X-Exam-Setup');
      if (!env.setupToken || !supplied || !equalHash(await digest(supplied), await digest(env.setupToken))) fail(404, 'NOT_FOUND', '요청을 찾을 수 없습니다.');
      const exists = await db.prepare('SELECT COUNT(*) AS n FROM exam_users').first();
      if (exists.n) fail(409, 'INITIALIZED', '이미 초기화된 시험 서버입니다.');
      const input = await body();
      try { validateBank(input.bank); } catch (err) { fail(400, 'SETUP', err.message); }
      if (!Array.isArray(input.users) || input.users.length < 1 || input.users.length > 10 || !input.users.some(u => isAdmin(u))) fail(400, 'SETUP', '초기 계정 구성을 확인하세요.');
      const prepared = [];
      try { for (const values of input.users) prepared.push(await prepareUser(db, values)); }
      catch (err) { fail(400, 'SETUP', err.message); }
      await db.batch([
        ...prepared.map(p => p.statement),
        db.prepare('UPDATE exam_banks SET active=0 WHERE active=1'),
        db.prepare('INSERT INTO exam_banks(version,bank_json,active) VALUES(?,?,1)').bind(input.bank.version, JSON.stringify(input.bank)),
      ]);
      return json({ ready: true }, 201);
    }

    const googleResponse=await googleAuthenticationRoute({request,path,env,db,now,body,cookie});
    if(googleResponse)return googleResponse;
    ({user,tokenHash}=await authenticate(request,env,now));
    const registrationResponse=await registrationRoute({request,path,env,db,now,body,user,cookie});
    if(registrationResponse)return registrationResponse;
    const accountResponse=await authenticationRoute({request,path,env,db,now,body,user,tokenHash,cookie});
    if(accountResponse)return accountResponse;
    if(!user)fail(401,'AUTH_REQUIRED','로그인이 필요합니다.');
    if(user.must_change)fail(403,'PASSWORD_CHANGE','초기 비밀번호를 먼저 변경해 주세요.');

    if (path.startsWith('/admin')) {
      if(!isAdmin(user))fail(403,'FORBIDDEN','관리자 계정에서만 볼 수 있습니다.');
      requireOwnerAdministrator(user,env);
      if(!user.mfa_verified)fail(403,'MFA_REQUIRED','관리자 2단계 인증을 완료해 주세요.');
      const googleAdminResponse=await googleAdministratorRoute({request,path,user,db,env,now,body});
      if(googleAdminResponse)return googleAdminResponse;
      const accountResponse=await administratorAccountRoute({request,path,user,db,env,now,body});
      if(accountResponse)return accountResponse;
      if (path === '/admin/questions' && request.method === 'GET') {
        const bank=await publishedBank(env);
        if (!bank) fail(503, 'NO_EXAM', '시험 문제를 준비 중입니다.');
        return json({ version: bank.version, questions: bank.questions.map(({id,theme,level,concept,prompt,options,correctId,explanation,feedback}) => ({id,theme,level,concept,prompt,options,correctId,explanation,feedback})) });
      }
      if (path === '/admin/overview' && request.method === 'GET') {
        const { results: students } = await db.prepare("SELECT u.id,u.login_id,u.display_name,u.student_code,u.allowance,u.must_change,u.password_expires_at,u.is_active,u.self_registered_at,g.email AS google_email,CASE WHEN g.subject IS NULL THEN 'password' ELSE 'google' END AS account_type FROM exam_users u LEFT JOIN exam_google_identities g ON g.user_id=u.id WHERE u.class_id=? AND u.role='student' ORDER BY u.display_name").bind(user.class_id).all();
        const { results: rows } = await db.prepare('SELECT a.*,u.display_name,u.student_code,g.email AS google_email FROM exam_attempts a JOIN exam_users u ON u.id=a.user_id LEFT JOIN exam_google_identities g ON g.user_id=u.id WHERE u.class_id=? ORDER BY a.started_at DESC').bind(user.class_id).all();
        return json({ students, attempts: rows.map(row => ({ id: row.id, userId: row.user_id, name: identity(row).name, studentCode: identity(row).studentCode, email:identity(row).email??row.google_email??null, startedAt: row.started_at, closedAt: row.closed_at, status: row.status, reason: row.reason, departureCount: row.departure_count,
          ...(row.status === 'active' ? {} : { score: grade(row).score, correct: grade(row).correct }) })) });
      }
      const resultMatch = path.match(/^\/admin\/attempts\/([a-f0-9-]+)$/);
      if (resultMatch && request.method === 'GET') {
        const row = await rowFor(resultMatch[1], true);
        if (row.status === 'active') fail(409, 'IN_PROGRESS', '진행 중인 시험입니다.');
        const { results: departures } = await db.prepare('SELECT kind,started_at,returned_at FROM exam_departures WHERE attempt_id=? ORDER BY started_at').bind(row.id).all();
        return json({ ...grade(row), student: { name: identity(row).name, studentCode: identity(row).studentCode,email:identity(row).email??row.google_email??null }, departures });
      }
      const retakeMatch = path.match(/^\/admin\/students\/([a-f0-9-]+)\/retake$/);
      if (retakeMatch && request.method === 'POST') {
        if(env.unlimitedAttempts)return json({granted:false,unlimited:true});
        const student = await db.prepare("SELECT id FROM exam_users WHERE id=? AND class_id=? AND role='student'").bind(retakeMatch[1], user.class_id).first();
        if (!student) fail(404, 'NOT_FOUND', '학생을 찾을 수 없습니다.');
        const changes=await db.batch([
          db.prepare("UPDATE exam_attempts SET status='terminated',reason='professor_retake',closed_at=? WHERE user_id=? AND status='active'").bind(now, student.id),
          db.prepare('UPDATE exam_users SET allowance=(SELECT COUNT(*)+1 FROM exam_attempts WHERE user_id=?) WHERE id=? AND allowance<=(SELECT COUNT(*) FROM exam_attempts WHERE user_id=?)').bind(student.id,student.id,student.id),
          db.prepare("INSERT INTO exam_audit(id,actor_id,subject_id,action,created_at) SELECT ?,?,?,'retake_granted',? WHERE changes()>0").bind(crypto.randomUUID(), user.id, student.id, now),
        ]);
        return json({ granted: Boolean(changes[1].meta.changes) });
      }
      fail(404, 'NOT_FOUND', '요청을 찾을 수 없습니다.');
    }
    if (user.role !== 'student') fail(403, 'STUDENT_ONLY', '응시자 계정에서 시험을 볼 수 있습니다.');
    if (path === '/review/restart' && request.method === 'POST') {
      if (!env.review || !env.allowReviewRestart || user.class_id !== env.rosterClassId) fail(403, 'REVIEW_ONLY', '검토 모드에서만 새 검토 시험을 시작할 수 있습니다.');
      await db.batch([
        db.prepare("UPDATE exam_attempts SET status='terminated',reason='review_restart',closed_at=? WHERE user_id=? AND status='active'").bind(now, user.id),
        db.prepare('UPDATE exam_users SET allowance=MAX(allowance,(SELECT COUNT(*)+1 FROM exam_attempts WHERE user_id=?)) WHERE id=?').bind(user.id,user.id),
        db.prepare("INSERT INTO exam_audit(id,actor_id,subject_id,action,created_at) VALUES(?,?,?,'review_restart',?)").bind(crypto.randomUUID(),user.id,user.id,now),
      ]);
      return json({ ready: true });
    }
    if (path === '/overview' && request.method === 'GET') {
      const { results: rows } = await db.prepare('SELECT * FROM exam_attempts WHERE user_id=? ORDER BY started_at DESC').bind(user.id).all();
      const bank=await publishedBank(env),exam=bank?bankInventory(bank):null;
      const visible = rows;
      return json({ ready: Boolean(bank), exam,unlimited:Boolean(env.unlimitedAttempts),remaining:env.unlimitedAttempts?null:Math.max(0, user.allowance - rows.length), reviewRestartAvailable: Boolean(env.review && env.allowReviewRestart && user.class_id === env.rosterClassId),
        current: visible.find(r => r.status === 'active')?.id ?? null,
        blocked: false,
        results: visible.filter(r => r.status !== 'active').map(r => ({ id: r.id, closedAt: r.closed_at, score: grade(r).score, status: r.status, reason: r.reason })) });
    }
    if (path === '/attempts' && request.method === 'POST') {
      const current = await db.prepare("SELECT * FROM exam_attempts WHERE user_id=? AND status='active'").bind(user.id).first();
      if (current) {
        return json(publicAttempt(current));
      }
      const source=await publishedBank(env);
      if (!source) fail(503, 'NO_EXAM', '시험 문제를 준비 중입니다.');
      const previous=await db.prepare("SELECT bank_json FROM exam_attempts WHERE user_id=? AND status<>'active' ORDER BY closed_at DESC,rowid DESC LIMIT 1").bind(user.id).first();
      const excluded=previous?JSON.parse(previous.bank_json).questions.map(q=>q.id):[];
      const bank = snapshotBank(source,{excludeQuestionIds:excluded}), id = crypto.randomUUID();
      // Conditional INSERT is atomic, including when two windows start at the same time.
      const inserted = await db.prepare("INSERT OR IGNORE INTO exam_attempts(id,user_id,version,bank_json,started_at,departure_limit,access_session_hash,participant_json,identity_confirmed_at) SELECT ?,?,?,?,?,?,?,?,? WHERE ?=1 OR (SELECT COUNT(*) FROM exam_attempts WHERE user_id=?) < (SELECT allowance FROM exam_users WHERE id=?)")
        .bind(id, user.id, bank.version, JSON.stringify(bank), now, env.departureLimit ?? 3, null, JSON.stringify({name:user.display_name,studentCode:user.student_code,email:user.google_email??null,entryMethod:user.auth_method,loginId:user.login_id,classId:user.class_id}), now, Number(Boolean(env.unlimitedAttempts)),user.id, user.id).run();
      const row = await db.prepare("SELECT * FROM exam_attempts WHERE user_id=? AND status='active'").bind(user.id).first();
      if (!inserted.meta.changes && !row) fail(409, 'ATTEMPT_LIMIT', '응시 가능 횟수를 사용했습니다. 관리자에게 재응시를 요청하세요.');
      return json(publicAttempt(row), 201);
    }
    const match = path.match(/^\/attempts\/([a-f0-9-]+)(?:\/(answers|submit|departures|return|result))?$/);
    if (!match) fail(404, 'NOT_FOUND', '요청을 찾을 수 없습니다.');
    let row = await rowFor(match[1]);
    const action = match[2];
    if (!action && request.method === 'GET') return json(publicAttempt(row));
    if (action === 'result' && request.method === 'GET') {
      if (row.status === 'active') fail(409, 'IN_PROGRESS', '제출한 뒤에 결과를 확인할 수 있습니다.');
      return json(grade(row));
    }
    if (action === 'answers' && request.method === 'PUT') {
      const { answers, revision } = await body();
      const bank = JSON.parse(row.bank_json);
      if (!answers || Array.isArray(answers) || typeof answers !== 'object' || !Number.isSafeInteger(revision) || Object.entries(answers).some(([id, option]) => !bank.questions.some(q => q.id === id && q.options.some(o => o.id === option)))) fail(400, 'ANSWERS', '문항과 답안 형식을 확인하세요.');
      const saved = await db.prepare("UPDATE exam_attempts SET answers_json=?,revision=revision+1 WHERE id=? AND status='active' AND revision=?").bind(JSON.stringify(answers), row.id, revision).run();
      row = await rowFor(row.id);
      if (!saved.meta.changes) fail(row.status === 'active' ? 409 : 423, row.status === 'active' ? 'REVISION' : 'CLOSED', row.status === 'active' ? '다른 창에서 답안이 변경됐습니다. 저장된 답안을 다시 불러오세요.' : '이미 종료된 시험입니다.');
      return json({ revision: row.revision, status: row.status });
    }
    if (action === 'submit' && request.method === 'POST') {
      await db.prepare("UPDATE exam_attempts SET status='submitted',reason='submitted',closed_at=? WHERE id=? AND status='active'").bind(now, row.id).run();
      return json(grade(await rowFor(row.id)));
    }
    if ((action === 'departures' || action === 'return') && request.method === 'POST') {
      const { episodeId, kind } = await body();
      if (!cleanId(episodeId)) fail(400, 'EPISODE', '이탈 구간을 확인하세요.');
      if (action === 'departures') {
        if (!['hidden', 'blur', 'pagehide'].includes(kind)) fail(400, 'EPISODE', '이탈 종류를 확인하세요.');
        await db.batch([
          db.prepare("INSERT OR IGNORE INTO exam_departures(attempt_id,episode_id,kind,started_at) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM exam_attempts WHERE id=? AND status='active')").bind(row.id, episodeId, kind, now, row.id),
          db.prepare('UPDATE exam_attempts SET departure_count=(SELECT COUNT(*) FROM exam_departures WHERE attempt_id=?) WHERE id=?').bind(row.id, row.id),
          db.prepare("UPDATE exam_attempts SET status='terminated',reason='departure_limit',closed_at=? WHERE id=? AND status='active' AND departure_count>=departure_limit").bind(now, row.id),
        ]);
      } else {
        await db.prepare('UPDATE exam_departures SET returned_at=COALESCE(returned_at,?) WHERE attempt_id=? AND episode_id=?').bind(now, row.id, episodeId).run();
      }
      return json(publicAttempt(await rowFor(row.id)));
    }
    fail(405, 'METHOD', '지원하지 않는 요청입니다.');
  } catch (err) {
    if (!err.status) console.error('Exam service failed:', err.name);
    return json({ code: err.code ?? 'SERVER', message: err.status ? err.message : '서버 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.' }, err.status ?? 500);
  }
}
