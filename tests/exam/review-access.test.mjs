import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../../server/exam/sqlite.mjs';
import { handleExam, provisionUser, importBank } from '../../server/exam/service.mjs';
import { testBank, testUsers } from './fixture.mjs';

async function fixture(run) {
  const db = openDatabase(':memory:');
  await importBank(db, testBank);
  for (const user of testUsers) await provisionUser(db, user);
  const call = async (path, { method = 'GET', body, cookie, config = {} } = {}) => {
    const response = await handleExam(new Request('https://exam.test/api/exam' + path, {
      method, headers: { Origin: 'https://exam.test', 'X-Exam-Client': '1', ...(cookie ? { Cookie: cookie } : {}) },
      ...(!['GET', 'HEAD'].includes(method) ? { body: JSON.stringify(body ?? {}) } : {}),
    }), { db, review: true, rosterClassId: 'class-a', reviewOpenEntry: true, allowReviewRestart: true, ...config });
    return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  const enter = (body = {}, extra = {}) => call('/enter', { method: 'POST', body: { studentCode: 'REVIEW-01', name: '체험 학생', ...body }, ...extra });
  const login = async index => {
    const response = await call('/login', { method: 'POST', body: { loginId: testUsers[index].loginId, password: testUsers[index].password } });
    assert.equal(response.status, 200); return response.cookie;
  };
  try { await run({ db, call, enter, login }); } finally { db.close(); }
}

test('explicit review entry creates only a student in the server-selected class, without a password credential', async () => fixture(async ({ db, call, enter }) => {
  const response = await enter({ classId: 'class-b', role: 'professor', auth_method: 'password' });
  assert.equal(response.status, 200); assert.equal(response.body.user.role, 'student');
  assert.equal(response.body.user.classId, 'class-a'); assert.equal(response.body.user.entryMethod, 'roster');
  const stored = await db.prepare('SELECT password_hash FROM exam_users WHERE id=?').bind(response.body.user.id).first();
  assert.equal(stored.password_hash, '!password-disabled');
  assert.equal((await call('/login', { method: 'POST', body: { loginId: response.body.user.loginId, password: 'AnyPassword!2026' } })).status, 401);
  assert.equal((await call('/admin/questions', { cookie: response.cookie })).status, 403);
  assert.doesNotMatch(JSON.stringify(response.body), /password_hash|salt|token_hash/);
}));

test('production mode and disabled review-entry flag retain pre-registration requirements', async () => fixture(async ({ call, enter }) => {
  for (const config of [{ review: false }, { reviewOpenEntry: false }]) {
    assert.equal((await enter({}, { config })).status, 401);
    const session = (await call('/session', { config })).body;
    assert.equal(session.reviewAccess.openEntry, false);
  }
}));

test('review entry cannot duplicate an existing code, change its name, or register a professor login as student data', async () => fixture(async ({ db, enter }) => {
  assert.equal((await enter()).status, 200);
  assert.equal((await enter({ name: '다른 이름' })).status, 401);
  assert.equal((await enter({ studentCode: 'TEST-01', name: '다른 이름' })).status, 401);
  for (const studentCode of ['professor-test', 'PROFESSOR-TEST']) {
    assert.equal((await enter({ studentCode, name: 'NotAStudentName!2026' })).status, 401);
  }
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM exam_users WHERE class_id='class-a' AND student_code='REVIEW-01'").first()).n, 1);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM exam_users WHERE display_name='NotAStudentName!2026'").first()).n, 0);
}));

test('review restart preserves saved answers, closes a lost-session attempt, and grants only a fresh attempt', async () => fixture(async ({ db, call, enter, login }) => {
  const first = await enter();
  const old = (await call('/attempts', { method: 'POST', cookie: first.cookie })).body;
  await call(`/attempts/${old.id}/answers`, { method: 'PUT', cookie: first.cookie, body: { answers: { 'test-0': 'option-0' }, revision: 0 } });
  const second = await enter();
  assert.equal((await call('/overview', { cookie: second.cookie })).body.blocked, true);
  assert.equal((await call('/review/restart', { method: 'POST', cookie: second.cookie })).status, 200);
  const fresh = await call('/attempts', { method: 'POST', cookie: second.cookie });
  assert.equal(fresh.status, 201); assert.notEqual(fresh.body.id, old.id);
  assert.equal(fresh.body.departureCount, 0); assert.deepEqual(fresh.body.answers, {});
  assert.equal((await call(`/attempts/${old.id}/result`, { cookie: second.cookie })).status, 404);
  assert.deepEqual((await call('/overview', { cookie: second.cookie })).body.results, []);
  const retained = (await call(`/admin/attempts/${old.id}`, { cookie: await login(2) })).body;
  assert.equal(retained.reason, 'review_restart'); assert.equal(retained.correct, 1);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM exam_audit WHERE action='review_restart'").first()).n, 1);
}));

test('review restart also works after submission while preserving the previous result', async () => fixture(async ({ call, enter }) => {
  const { cookie } = await enter();
  const old = (await call('/attempts', { method: 'POST', cookie })).body;
  await call(`/attempts/${old.id}/submit`, { method: 'POST', cookie });
  assert.equal((await call('/attempts', { method: 'POST', cookie })).body.code, 'ATTEMPT_LIMIT');
  await call('/review/restart', { method: 'POST', cookie });
  assert.equal((await call('/attempts', { method: 'POST', cookie })).status, 201);
  assert.equal((await call(`/attempts/${old.id}/result`, { cookie })).body.status, 'submitted');
}));

test('restart requires authentication, review mode, explicit permission, and the configured student class', async () => fixture(async ({ call, enter, login }) => {
  assert.equal((await call('/review/restart', { method: 'POST' })).status, 401);
  const { cookie } = await enter();
  for (const config of [{ review: false }, { allowReviewRestart: false }, { rosterClassId: 'class-b' }]) {
    assert.equal((await call('/review/restart', { method: 'POST', cookie, config })).status, 403);
    assert.equal((await call('/overview', { cookie, config })).body.reviewRestartAvailable, false);
  }
  assert.equal((await call('/review/restart', { method: 'POST', cookie: await login(1) })).status, 403);
  assert.equal((await call('/review/restart', { method: 'POST', cookie: await login(2) })).status, 403);
}));

test('only a password-authenticated professor can read all 15 questions with correct answers and explanations', async () => fixture(async ({ db, call, enter, login }) => {
  assert.equal((await call('/admin/questions')).status, 401);
  assert.equal((await call('/admin/questions', { cookie: await login(0) })).status, 403);
  const roster = await enter();
  await db.prepare("UPDATE exam_users SET role='professor' WHERE id=?").bind(roster.body.user.id).run();
  assert.equal((await call('/admin/questions', { cookie: roster.cookie })).status, 403);
  const response = await call('/admin/questions', { cookie: await login(2) });
  assert.equal(response.status, 200); assert.equal(response.body.questions.length, 15);
  assert.equal(response.body.version, testBank.version);
  for (const [index, question] of response.body.questions.entries()) {
    assert.equal(question.correctId, testBank.questions[index].correctId);
    assert.equal(question.explanation, testBank.questions[index].explanation);
    assert.equal(question.options.length, 4);
  }
}));

test('student overview reports the real active inventory without leaking questions or answer keys', async () => fixture(async ({ call, enter }) => {
  const {cookie} = await enter();
  const overview = (await call('/overview', {cookie})).body;
  assert.equal(overview.ready, true);
  assert.equal(overview.exam.version, testBank.version);
  assert.equal(overview.exam.questionCount, 15);
  assert.equal(overview.exam.beginner, 10); assert.equal(overview.exam.intermediate, 5);
  assert.deepEqual(overview.exam.themes.map(theme => theme.count), [3,3,3,2,2,2]);
  assert.doesNotMatch(JSON.stringify(overview), /correctId|prompt|explanation|feedback|options/);
}));
