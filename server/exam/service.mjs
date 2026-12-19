import { THEMES, validateBank, snapshotBank, publicAttempt, grade, randomToken, digest, passwordHash, equalHash } from './domain.mjs';

const API = '/api/exam';
const SESSION_MS = 8 * 60 * 60 * 1000;
const fail = (status, code, message) => { throw Object.assign(new Error(message), { status, code }); };
const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), { status, headers: {
  'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers,
} });
const safeUser = u => u && ({ id: u.id, loginId: u.login_id, name: u.display_name, studentCode: u.student_code, classId: u.class_id, role: u.role, entryMethod: u.auth_method ?? 'password', mustChangePassword: u.auth_method === 'roster' ? false : Boolean(u.must_change) });
const cleanId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value);
const cookieToken = request => request.headers.get('cookie')?.match(/(?:^|;\s*)exam_session=([a-f0-9]{64})(?:;|$)/)?.[1];

async function prepareUser(db, values) {
  const { loginId, name, studentCode = '', classId, role = 'student', password, mustChangePassword = true } = values;
  if (!cleanId(loginId) || !cleanId(classId) || !['student', 'professor'].includes(role) || typeof name !== 'string' || !name.trim() || name.length > 80 || typeof studentCode !== 'string' || studentCode.length > 80 || typeof password !== 'string' || password.length < 12 || password.length > 128) throw new Error('계정 정보와 12~128자 비밀번호를 확인하세요.');
  const salt = randomToken(), iterations = 600000, hash = await passwordHash(password, salt, iterations), id = crypto.randomUUID();
  const statement = db.prepare('INSERT INTO exam_users(id,login_id,display_name,student_code,class_id,role,salt,password_hash,password_iterations,must_change) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .bind(id, loginId, name.trim(), studentCode, classId, role, salt, hash, iterations, Number(mustChangePassword));
  return { id, statement };
}
export async function provisionUser(db, values) {
  const prepared = await prepareUser(db, values);
  await prepared.statement.run();
  return prepared.id;
}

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
  const db = env.db, url = new URL(request.url), path = url.pathname.slice(API.length), now = Date.now();
  const secure = env.secureCookies ?? url.protocol === 'https:';
  const cookie = (token, age) => `exam_session=${token}; Path=${API}; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`;
  let user = null, tokenHash = null;
  const rowFor = async (id, professor = false) => {
    const row = await db.prepare('SELECT a.*,u.class_id,u.display_name,u.student_code FROM exam_attempts a JOIN exam_users u ON a.user_id=u.id WHERE a.id=?').bind(id).first();
    if (!row || (professor ? row.class_id !== user.class_id : row.user_id !== user.id || (user.auth_method === 'roster' && row.access_session_hash !== tokenHash))) fail(404, 'NOT_FOUND', '응시 기록을 찾을 수 없습니다.');
    return row;
  };
  try {
    if (request.method !== 'GET') {
      if (request.headers.get('Origin') !== url.origin || request.headers.get('X-Exam-Client') !== '1') fail(403, 'ORIGIN', '시험 화면에서 다시 요청해 주세요.');
      const length = Number(request.headers.get('content-length') || 0);
      if (length > 150000) fail(413, 'BODY_SIZE', '요청이 너무 큽니다.');
    }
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
      if (!Array.isArray(input.users) || input.users.length < 1 || input.users.length > 10 || !input.users.some(u => u.role === 'professor')) fail(400, 'SETUP', '초기 계정 구성을 확인하세요.');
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

    if (path === '/enter' && request.method === 'POST') {
      if (!env.rosterClassId) fail(503, 'ROSTER_UNAVAILABLE', '응시자 확인을 준비 중입니다.');
      const input = await body();
      const studentCode = typeof input.studentCode === 'string' ? input.studentCode.trim() : '';
      const name = typeof input.name === 'string' ? input.name.normalize('NFC').trim() : '';
      if (!/^[a-zA-Z0-9_-]{1,80}$/.test(studentCode) || !name || name.length > 80) fail(401, 'ROSTER', '학번 또는 이름을 확인해 주세요.');
      const limitKey = await digest('roster:' + env.rosterClassId + ':' + studentCode);
      const limit = await db.prepare('SELECT * FROM exam_login_limits WHERE key_hash=?').bind(limitKey).first();
      if (limit && limit.reset_at > now && limit.failures >= 6) fail(429, 'RATE_LIMIT', '확인 시도가 많습니다. 잠시 후 다시 시도해 주세요.');
      let { results: matches } = await db.prepare("SELECT * FROM exam_users WHERE class_id=? AND student_code=? AND display_name=? AND role='student' AND student_code<>'' LIMIT 2").bind(env.rosterClassId, studentCode, name).all();
      if (matches.length === 0 && env.review && env.reviewOpenEntry) {
        // Owner-private review only. No password credential is created or exposed.
        const loginId = 'review_' + await digest(env.rosterClassId + ':' + studentCode);
        await db.prepare("INSERT OR IGNORE INTO exam_users(id,login_id,display_name,student_code,class_id,role,salt,password_hash,password_iterations,must_change) SELECT ?,?,?,?,?,'student',?,'!password-disabled',?,0 WHERE NOT EXISTS(SELECT 1 FROM exam_users WHERE (class_id=? AND student_code=?) OR login_id=? COLLATE NOCASE)")
          .bind(crypto.randomUUID(), loginId, name, studentCode, env.rosterClassId, randomToken(), env.passwordIterations ?? 600000, env.rosterClassId, studentCode, studentCode).run();
        ({ results: matches } = await db.prepare("SELECT * FROM exam_users WHERE class_id=? AND student_code=? AND display_name=? AND role='student' LIMIT 2").bind(env.rosterClassId, studentCode, name).all());
      }
      if (matches.length !== 1) {
        await db.prepare('INSERT INTO exam_login_limits(key_hash,failures,reset_at) VALUES(?,1,?) ON CONFLICT(key_hash) DO UPDATE SET failures=CASE WHEN reset_at<=? THEN 1 ELSE failures+1 END,reset_at=CASE WHEN reset_at<=? THEN ? ELSE reset_at END').bind(limitKey, now + 600000, now, now, now + 600000).run();
        fail(401, 'ROSTER', '학번 또는 이름을 확인해 주세요.');
      }
      const found = matches[0], priorToken = cookieToken(request);
      if (priorToken) {
        const prior = await db.prepare('SELECT * FROM exam_sessions WHERE token_hash=? AND user_id=? AND expires_at>?').bind(await digest(priorToken), found.id, now).first();
        if (prior) return json({ user: safeUser({ ...found, auth_method: prior.auth_method }) });
      }
      const token = randomToken();
      await db.batch([
        db.prepare('DELETE FROM exam_login_limits WHERE key_hash=? OR reset_at<?').bind(limitKey, now),
        db.prepare('DELETE FROM exam_sessions WHERE expires_at<?').bind(now),
        db.prepare("INSERT INTO exam_sessions(token_hash,user_id,expires_at,auth_method) VALUES(?,?,?,'roster')").bind(await digest(token), found.id, now + SESSION_MS),
      ]);
      return json({ user: safeUser({ ...found, auth_method: 'roster' }) }, 200, { 'Set-Cookie': cookie(token, SESSION_MS / 1000) });
    }
    if (path === '/login' && request.method === 'POST') {
      const { loginId, password } = await body();
      if (!cleanId(loginId) || typeof password !== 'string' || password.length > 128) fail(401, 'LOGIN', '아이디 또는 비밀번호를 확인하세요.');
      const limitKey = await digest(loginId.toLowerCase());
      const limit = await db.prepare('SELECT * FROM exam_login_limits WHERE key_hash=?').bind(limitKey).first();
      if (limit && limit.reset_at > now && limit.failures >= 6) fail(429, 'RATE_LIMIT', '로그인 시도가 많습니다. 잠시 후 다시 시도하세요.');
      const found = await db.prepare('SELECT * FROM exam_users WHERE login_id=?').bind(loginId).first();
      const hash = await passwordHash(password, found?.salt ?? '0'.repeat(64), found?.password_iterations ?? env.passwordIterations ?? 600000);
      if (!found || !equalHash(hash, found.password_hash)) {
        await db.prepare('INSERT INTO exam_login_limits(key_hash,failures,reset_at) VALUES(?,1,?) ON CONFLICT(key_hash) DO UPDATE SET failures=CASE WHEN reset_at<=? THEN 1 ELSE failures+1 END,reset_at=CASE WHEN reset_at<=? THEN ? ELSE reset_at END')
          .bind(limitKey, now + 600000, now, now, now + 600000).run();
        fail(401, 'LOGIN', '아이디 또는 비밀번호를 확인하세요.');
      }
      const token = randomToken();
      await db.batch([
        db.prepare('DELETE FROM exam_login_limits WHERE key_hash=? OR reset_at<?').bind(limitKey, now),
        db.prepare('DELETE FROM exam_sessions WHERE expires_at<?').bind(now),
        db.prepare('INSERT INTO exam_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(await digest(token), found.id, now + SESSION_MS),
      ]);
      return json({ user: safeUser(found) }, 200, { 'Set-Cookie': cookie(token, SESSION_MS / 1000) });
    }
    const token = cookieToken(request);
    if (token) {
      tokenHash = await digest(token);
      user = await db.prepare('SELECT u.*,s.auth_method FROM exam_sessions s JOIN exam_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?').bind(tokenHash, now).first();
    }
    if (path === '/session' && request.method === 'GET') {
      return json({ user: safeUser(user), review: Boolean(env.review), themes: THEMES, rosterEnabled: Boolean(env.rosterClassId),
        reviewAccess: { openEntry: Boolean(env.review && env.reviewOpenEntry), restart: Boolean(env.review && env.allowReviewRestart) },
        policy: { departureLimit: env.departureLimit ?? 3, timeLimit: null } });
    }
    if (!user) fail(401, 'AUTH_REQUIRED', '로그인이 필요합니다.');
    if (path === '/logout' && request.method === 'POST') {
      await db.prepare('DELETE FROM exam_sessions WHERE token_hash=?').bind(tokenHash).run();
      return json({ loggedOut: true }, 200, { 'Set-Cookie': cookie('', 0) });
    }
    if (path === '/password' && request.method === 'POST') {
      if (user.auth_method === 'roster') fail(403, 'PASSWORD_AUTH_REQUIRED', '비밀번호 인증 계정에서만 변경할 수 있습니다.');
      const { currentPassword, newPassword } = await body();
      if (typeof currentPassword !== 'string' || currentPassword.length > 128 || typeof newPassword !== 'string' || newPassword.length < 12 || newPassword.length > 128 || currentPassword === newPassword) fail(400, 'PASSWORD', '서로 다른 새 비밀번호를 12~128자로 입력하세요.');
      if (!equalHash(await passwordHash(currentPassword, user.salt, user.password_iterations), user.password_hash)) fail(400, 'PASSWORD', '현재 비밀번호를 확인하세요.');
      const salt = randomToken(), iterations = env.passwordIterations ?? 600000;
      await db.batch([
        db.prepare('UPDATE exam_users SET salt=?,password_hash=?,password_iterations=?,must_change=0 WHERE id=?').bind(salt, await passwordHash(newPassword, salt, iterations), iterations, user.id),
        db.prepare('DELETE FROM exam_sessions WHERE user_id=? AND token_hash<>?').bind(user.id, tokenHash),
      ]);
      return json({ changed: true });
    }
    if (user.must_change && user.auth_method !== 'roster') fail(403, 'PASSWORD_CHANGE', '초기 비밀번호를 변경해 주세요.');

    if (path.startsWith('/admin')) {
      if (user.role !== 'professor' || user.auth_method === 'roster') fail(403, 'FORBIDDEN', '비밀번호로 인증한 교수님 계정에서만 볼 수 있습니다.');
      if (path === '/admin/questions' && request.method === 'GET') {
        const row = await db.prepare('SELECT bank_json FROM exam_banks WHERE active=1').first();
        if (!row) fail(503, 'NO_EXAM', '시험 문제를 준비 중입니다.');
        const bank = validateBank(JSON.parse(row.bank_json));
        return json({ version: bank.version, questions: bank.questions.map(({id,theme,level,concept,prompt,options,correctId,explanation,feedback}) => ({id,theme,level,concept,prompt,options,correctId,explanation,feedback})) });
      }
      if (path === '/admin/overview' && request.method === 'GET') {
        const { results: students } = await db.prepare("SELECT id,login_id,display_name,student_code,allowance FROM exam_users WHERE class_id=? AND role='student' ORDER BY display_name").bind(user.class_id).all();
        const { results: rows } = await db.prepare('SELECT a.*,u.display_name,u.student_code FROM exam_attempts a JOIN exam_users u ON u.id=a.user_id WHERE u.class_id=? ORDER BY a.started_at DESC').bind(user.class_id).all();
        return json({ students, attempts: rows.map(row => ({ id: row.id, userId: row.user_id, name: row.display_name, studentCode: row.student_code, startedAt: row.started_at, closedAt: row.closed_at, status: row.status, reason: row.reason, departureCount: row.departure_count,
          ...(row.status === 'active' ? {} : { score: grade(row).score, correct: grade(row).correct }) })) });
      }
      const resultMatch = path.match(/^\/admin\/attempts\/([a-f0-9-]+)$/);
      if (resultMatch && request.method === 'GET') {
        const row = await rowFor(resultMatch[1], true);
        if (row.status === 'active') fail(409, 'IN_PROGRESS', '진행 중인 시험입니다.');
        const { results: departures } = await db.prepare('SELECT kind,started_at,returned_at FROM exam_departures WHERE attempt_id=? ORDER BY started_at').bind(row.id).all();
        return json({ ...grade(row), student: { name: row.display_name, studentCode: row.student_code }, departures });
      }
      const retakeMatch = path.match(/^\/admin\/students\/([a-f0-9-]+)\/retake$/);
      if (retakeMatch && request.method === 'POST') {
        const student = await db.prepare("SELECT id FROM exam_users WHERE id=? AND class_id=? AND role='student'").bind(retakeMatch[1], user.class_id).first();
        if (!student) fail(404, 'NOT_FOUND', '학생을 찾을 수 없습니다.');
        await db.batch([
          db.prepare("UPDATE exam_attempts SET status='terminated',reason='professor_retake',closed_at=? WHERE user_id=? AND status='active'").bind(now, student.id),
          db.prepare('UPDATE exam_users SET allowance=allowance+1 WHERE id=?').bind(student.id),
          db.prepare("INSERT INTO exam_audit(id,actor_id,subject_id,action,created_at) VALUES(?,?,?,'retake_granted',?)").bind(crypto.randomUUID(), user.id, student.id, now),
        ]);
        return json({ granted: true });
      }
      fail(404, 'NOT_FOUND', '요청을 찾을 수 없습니다.');
    }
    if (user.role !== 'student') fail(403, 'STUDENT_ONLY', '학생 계정에서 응시할 수 있습니다.');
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
      const active = await db.prepare('SELECT version,bank_json FROM exam_banks WHERE active=1').first();
      const bank = active ? validateBank(JSON.parse(active.bank_json)) : null;
      const exam = bank ? { version: bank.version, questionCount: bank.questions.length,
        beginner: bank.questions.filter(q => q.level === 'beginner').length,
        intermediate: bank.questions.filter(q => q.level === 'intermediate').length,
        themes: THEMES.map(([id,name]) => ({ id,name,count:bank.questions.filter(q => q.theme === id).length })) } : null;
      const visible = user.auth_method === 'roster' ? rows.filter(r => r.access_session_hash === tokenHash) : rows;
      return json({ ready: Boolean(bank), exam, remaining: Math.max(0, user.allowance - rows.length), reviewRestartAvailable: Boolean(env.review && env.allowReviewRestart && user.class_id === env.rosterClassId),
        current: visible.find(r => r.status === 'active')?.id ?? null,
        blocked: user.auth_method === 'roster' && rows.some(r => r.status === 'active' && r.access_session_hash !== tokenHash),
        results: visible.filter(r => r.status !== 'active').map(r => ({ id: r.id, closedAt: r.closed_at, score: grade(r).score, status: r.status, reason: r.reason })) });
    }
    if (path === '/attempts' && request.method === 'POST') {
      const current = await db.prepare("SELECT * FROM exam_attempts WHERE user_id=? AND status='active'").bind(user.id).first();
      if (current) {
        if (user.auth_method === 'roster' && current.access_session_hash !== tokenHash) fail(409, 'SESSION_BOUND', '다른 브라우저의 응시 기록입니다. 처음 응시한 브라우저를 사용하거나 교수님께 문의해 주세요.');
        return json(publicAttempt(current));
      }
      const bankRow = await db.prepare('SELECT * FROM exam_banks WHERE active=1').first();
      if (!bankRow) fail(503, 'NO_EXAM', '시험 문제를 준비 중입니다.');
      const bank = snapshotBank(validateBank(JSON.parse(bankRow.bank_json))), id = crypto.randomUUID();
      // Conditional INSERT is atomic, including when two windows start at the same time.
      const inserted = await db.prepare("INSERT OR IGNORE INTO exam_attempts(id,user_id,version,bank_json,started_at,departure_limit,access_session_hash) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM exam_attempts WHERE user_id=?) < (SELECT allowance FROM exam_users WHERE id=?)")
        .bind(id, user.id, bank.version, JSON.stringify(bank), now, env.departureLimit ?? 3, user.auth_method === 'roster' ? tokenHash : null, user.id, user.id).run();
      const row = await db.prepare("SELECT * FROM exam_attempts WHERE user_id=? AND status='active'").bind(user.id).first();
      if (!inserted.meta.changes && !row) fail(409, 'ATTEMPT_LIMIT', '응시 가능 횟수를 사용했습니다. 교수님께 재응시를 요청하세요.');
      if (user.auth_method === 'roster' && row.access_session_hash !== tokenHash) fail(409, 'SESSION_BOUND', '다른 브라우저의 응시 기록입니다. 처음 응시한 브라우저를 사용하거나 교수님께 문의해 주세요.');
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
