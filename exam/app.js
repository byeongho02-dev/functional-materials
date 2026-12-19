import { DepartureGuard } from './guard.js';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const API = document.querySelector('meta[name=exam-api-base]').content.replace(/\/$/, '');
const state = { user: null, session: null, view: 'loading', attempt: null, index: 0, result: null, wrongOnly: true, saveQueue: Promise.resolve(), editVersion: 0, savedVersion: 0, saveError: false, admin: null, inFlight: false };
const date = value => new Intl.DateTimeFormat('ko-KR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
const themeName = id => state.session?.themes.find(([key]) => key === id)?.[1] ?? id;

async function api(path, { method = 'GET', body, keepalive = false } = {}) {
  let response;
  try { response = await fetch(`${API}${path}`, { method, credentials: 'include', cache: 'no-store', keepalive,
    headers: { 'X-Exam-Client': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); }
  catch { throw Object.assign(new Error('연결이 끊겼습니다. 연결 후 저장을 다시 시도해 주세요.'), { code: 'NETWORK' }); }
  let data;
  try { data = await response.json(); } catch { throw new Error('시험 서버가 아직 연결되지 않았습니다. 검토용 서버 주소를 확인해 주세요.'); }
  if (!response.ok) throw Object.assign(new Error(data.message), { code: data.code, status: response.status });
  return data;
}
function notice(message) { $('globalNotice').textContent = message; $('globalNotice').hidden = !message; }
function show(view) {
  state.view = view; document.body.dataset.examView = view;
  for (const name of ['loading','login','password','overview','attempt','result','admin','questionReview']) $(`${name}View`).hidden = name !== view;
  const input = document.activeElement;
  if (input?.matches('input:not([type=radio]), select, textarea') && input.closest('[hidden]')) input.blur();
  $('accountName').textContent = state.user?.name ?? '';
  $('accountName').title = state.user?.name ?? '';
  $('accountName').hidden = !state.user;
  $('logoutButton').hidden = !state.user || view === 'attempt';
  $('manageButton').hidden = state.user?.role !== 'professor' || view === 'admin' || view === 'password';
  guard.setActive(view === 'attempt' && state.attempt?.status === 'active');
}
function scrollTop() { window.scrollTo({ top: 0, behavior: 'auto' }); }
function clearProtectedData() {
  state.attempt = null; state.result = null; state.admin = null; state.questionBank = null;
  for (const id of ['optionList','questionNav','answerReview','scoreSummary','themeResults','departureDetails','adminStats','adminAttempts','retakeStudent','pastResultList','questionReviewList']) $(id).replaceChildren();
  for (const id of ['studentProfile','resultContext','questionReviewContext','questionText']) $(id).textContent = '';
  $('resultHeading').textContent = '시험 결과';
}
function loginView() {
  const teacher = new URL(location.href).searchParams.get('view') === 'professor';
  const open = Boolean(state.session.reviewAccess?.openEntry);
  $('entryForm').hidden = teacher; $('entryHelp').hidden = teacher; $('entryPath').hidden = teacher;
  $('entryHeading').textContent = teacher ? '교수님 검토 로그인' : '시험 입장';
  $('entryLead').textContent = teacher ? '검토용 교수님 아이디와 비밀번호를 입력해 주세요.' : open ? '학번과 이름을 입력하면 검토용 시험에 입장합니다.' : '등록된 학번과 이름을 입력해 주세요.';
  $('passwordLoginDetails').open = teacher;
  $('demoEntry').hidden = teacher || !open;
  $('studentEntryLink').setAttribute('aria-current', teacher ? 'false' : 'page');
  $('professorEntryLink').setAttribute('aria-current', teacher ? 'page' : 'false');
  show('login');
  if (teacher) $('loginId').focus({preventScroll:true});
}
async function dialog(title, message, confirm = '확인', cancel = '계속 풀기') {
  const node = $('examDialog');
  if (node.open) node.close('cancel');
  $('dialogTitle').textContent = title; $('dialogMessage').textContent = message;
  $('dialogConfirm').textContent = confirm; $('dialogCancel').textContent = cancel; $('dialogCancel').hidden = !cancel;
  node.returnValue = 'cancel';
  node.showModal();
  return new Promise(resolve => node.addEventListener('close', () => resolve(node.returnValue === 'confirm'), { once: true }));
}

let warnedCount = 0;
const acceptGuardState = async row => {
  if (!state.attempt || state.attempt.id !== row.id) return;
  if (state.attempt.status !== 'active' && row.status === 'active') return;
  state.attempt.departureCount = Math.max(state.attempt.departureCount, row.departureCount);
  state.attempt.status = row.status;
  updateCounts();
  if (row.status !== 'active' && state.view === 'attempt') {
    if ($('examDialog').open) $('examDialog').close('cancel');
    await openResult(row.id);
  }
};
const guard = new DepartureGuard({
  onLeave: async (record, keepalive) => {
    const row = await api(`/attempts/${record.attemptId}/departures`, { method: 'POST', body: { episodeId: record.id, kind: record.kind }, keepalive });
    await acceptGuardState(row);
  },
  onReturn: async record => {
    const row = await api(`/attempts/${record.attemptId}/return`, { method: 'POST', body: { episodeId: record.id } });
    await acceptGuardState(row);
    if (state.view === 'attempt' && row.departureCount > warnedCount) {
      warnedCount = row.departureCount;
      await dialog('시험 화면 이탈이 기록됐습니다', `누적 ${row.departureCount}회 / 종료 기준 ${row.departureLimit}회입니다. ${row.departureCount === row.departureLimit - 1 ? '다음 이탈 시 저장된 답안으로 자동 제출됩니다.' : '계속 시험 화면에서 응시해 주세요.'}`, '확인하고 계속', '');
    }
  },
  onResume: async () => {
    if (state.view !== 'attempt' || !state.attempt) return;
    try { await acceptGuardState(await api(`/attempts/${state.attempt.id}`)); } catch { /* Existing unsaved/status message remains visible. */ }
  },
});

async function session() {
  state.session = await api('/session'); state.user = state.session.user;
  $('entryForm').querySelector('button[type=submit]').disabled = !state.session.rosterEnabled;
  $('reviewBanner').hidden = !state.session.review;
  $('reviewBanner').textContent = state.session.reviewAccess?.openEntry ? '검토용 시험 · 입력한 응시 정보와 답안을 검토용 기록으로 저장합니다. 정식 성적에 반영하지 않습니다.' : '검토용 시험 · 예시 계정으로 체험하며 정식 성적에 반영하지 않습니다.';
  $('themeList').innerHTML = state.session.themes.map(([, name]) => `<span>${esc(name)}</span>`).join('');
  const mode = new URL(location.href).searchParams.get('view');
  if (!state.user || (mode === 'professor' && state.user.role !== 'professor') || (mode === 'student' && state.user.role === 'professor')) { clearProtectedData(); loginView(); return; }
  if (state.user.mustChangePassword) { show('password'); return; }
  if (state.user.role === 'professor') await openAdmin(); else await overview();
}
async function overview() {
  const data = await api('/overview');
  state.overview = data;
  const needsRestart = data.reviewRestartAvailable && (data.blocked || (!data.current && data.remaining < 1));
  $('studentProfile').textContent = `${state.user.name}${state.user.studentCode ? ` · ${state.user.studentCode}` : ''}`;
  $('examReadyNote').textContent = data.exam ? `${data.exam.questionCount}문항 준비 완료 · 초급 ${data.exam.beginner} · 중급 ${data.exam.intermediate}` : '시험 문제를 준비 중입니다. 잠시 후 다시 확인해 주세요.';
  $('themeList').innerHTML = (data.exam?.themes ?? state.session.themes.map(([id,name]) => ({id,name}))).map(theme => `<span>${esc(theme.name)}${theme.count === undefined ? '' : `<small>${theme.count}문항</small>`}</span>`).join('');
  $('sessionNote').hidden = state.user.entryMethod !== 'roster';
  $('attemptAvailability').textContent = data.blocked ? data.reviewRestartAvailable ? '다른 브라우저의 검토 시험이 있습니다. 새 검토 시험으로 다시 시작할 수 있습니다.' : '다른 브라우저에 진행 중인 시험이 있습니다. 처음 응시한 브라우저를 사용하거나 교수님께 문의해 주세요.' : data.current ? '진행 중인 시험이 있습니다. 저장된 답안으로 이어갑니다.' : data.remaining > 0 ? `남은 응시 기회 ${data.remaining}회` : data.reviewRestartAvailable ? '이전 기록은 보존돼 있습니다. 새 검토 시험으로 다시 확인하세요.' : '응시 기회를 사용했습니다. 재응시는 교수님이 허용할 수 있습니다.';
  $('restartReview').hidden = !data.reviewRestartAvailable || !data.current; $('restartReview').disabled = !data.ready;
  $('startButton').textContent = needsRestart ? '새 검토 시험 시작' : data.current ? '진행 중인 시험 이어하기' : '시험 시작';
  $('startButton').disabled = !data.ready || (!needsRestart && (data.blocked || (!data.current && data.remaining < 1)));
  $('startRuleSummary').textContent = `시험 중 탭·앱·창을 벗어난 기록이 ${state.session.policy.departureLimit}회 누적되면 저장된 답안으로 자동 종료됩니다.`;
  $('departureRuleText').textContent = `탭 전환·창 이동 등으로 시험 화면을 벗어나면 경고합니다. ${state.session.policy.departureLimit}회 누적 시 저장된 답안으로 자동 제출하고 종료합니다.${state.session.review ? ' 현재 검토용 기준이며 정식 운영 전 조정할 수 있습니다.' : ''}`;
  $('pastResults').hidden = !data.results.length;
  $('pastResultList').innerHTML = data.results.map(r => `<button class="result-link" data-result="${esc(r.id)}"><span>${esc(date(r.closedAt))}${r.status === 'terminated' ? r.reason === 'departure_limit' ? ' · 이탈 기준에 의해 종료' : ' · 교수님 처리로 종료' : ''}</span><strong>${r.score}점 · 결과 보기</strong></button>`).join('');
  show('overview'); scrollTop();
}
async function openAttempt() {
  const row = await api('/attempts', { method: 'POST', body: {} });
  state.attempt = row; state.index = 0; state.editVersion = 0; state.savedVersion = 0; state.saveQueue = Promise.resolve(); warnedCount = row.departureCount;
  $('reloadAnswers').hidden = true; state.saveError = false;
  guard.setAttempt(row.id); show('attempt'); paintQuestion(); updateCounts(); saveStatus('저장됨'); scrollTop();
}
async function restartReview() {
  if (!await dialog('새 검토 시험을 시작할까요?', '진행 중인 검토 시험이 있으면 저장된 답안으로 종료하고 새 시험을 시작합니다. 이전 기록은 보존하며 정식 성적에는 반영하지 않습니다.', '새 검토 시험 시작', '취소')) return;
  await api('/review/restart', { method:'POST', body:{} }); await openAttempt();
}
function paintQuestion(focus = false) {
  const attempt = state.attempt, q = attempt.questions[state.index];
  $('questionPosition').textContent = `${String(state.index + 1).padStart(2, '0')} / ${attempt.questions.length}`;
  $('questionTheme').textContent = themeName(q.theme);
  $('questionLevel').textContent = q.level === 'beginner' ? '초급 · 기본 개념' : '중급 · 원리 연결';
  $('questionText').textContent = q.prompt;
  $('optionList').innerHTML = q.options.map((option, index) => `<label class="option"><input type="radio" name="answer" value="${esc(option.id)}" ${attempt.answers[q.id] === option.id ? 'checked' : ''}><span class="option-number" aria-hidden="true">${index + 1}</span><span>${esc(option.text)}</span></label>`).join('');
  $('previousButton').disabled = state.index === 0;
  $('nextButton').disabled = state.index === attempt.questions.length - 1;
  $('questionPage').textContent = `${state.index + 1} / ${attempt.questions.length}`;
  $('mobileQuestionPosition').textContent = `${state.index + 1} / ${attempt.questions.length}`;
  updateCounts();
  if (focus) { $('questionText').focus({ preventScroll: true }); $('attemptView').scrollIntoView({ block: 'start', behavior: 'auto' }); }
}
function updateCounts() {
  const row = state.attempt;
  if (!row) return;
  const count = Object.keys(row.answers).length;
  $('answerCount').textContent = `${count} / ${row.questions.length}문항 선택 완료`;
  $('questionOverviewButton').setAttribute('aria-label', `문항 현황과 제출로 이동, 현재 ${state.index + 1} / ${row.questions.length}번, ${count}문항 선택 완료`);
  $('answerProgressFill').style.width = `${count / row.questions.length * 100}%`;
  $('departureCounter').textContent = `화면 이탈 ${row.departureCount} / ${row.departureLimit}회`;
  $('questionNav').innerHTML = row.questions.map((q, i) => `<button data-index="${i}" data-answered="${Boolean(row.answers[q.id])}" ${i === state.index ? 'aria-current="step"' : ''} aria-label="${i + 1}번 문항, ${row.answers[q.id] ? '선택 완료' : '미응답'}">${i + 1}</button>`).join('');
}
function saveStatus(text, error = false) { $('saveStatus').textContent = text; $('saveStatus').dataset.state = error ? 'error' : 'ok'; $('retrySave').hidden = !error; }
async function saveLatest() {
  if (!state.attempt || state.attempt.status !== 'active' || state.editVersion === state.savedVersion) return;
  const version = state.editVersion, snapshot = { ...state.attempt.answers }, id = state.attempt.id;
  saveStatus('답안 저장 중…');
  try {
    const data = await api(`/attempts/${id}/answers`, { method: 'PUT', body: { answers: snapshot, revision: state.attempt.revision } });
    state.attempt.revision = data.revision; state.savedVersion = version;
    if (state.saveError) { state.saveError = false; notice(''); }
    saveStatus(state.editVersion === version ? '저장됨' : '답안 저장 중…');
  } catch (err) {
    saveStatus('아직 저장되지 않은 답안이 있습니다', true);
    state.saveError = true;
    $('reloadAnswers').hidden = err.code !== 'REVISION';
    notice(err.message);
    if (err.code === 'CLOSED') await openResult(id);
    throw err;
  }
}
function queueSave() {
  state.saveQueue = state.saveQueue.catch(() => {}).then(saveLatest);
  state.saveQueue.catch(() => {});
}
async function submit() {
  const row = state.attempt;
  const unanswered = row.questions.length - Object.keys(row.answers).length;
  const confirmed = await dialog('답안을 최종 제출할까요?', `${unanswered ? `미응답 ${unanswered}문항이 있습니다. ` : '모든 문항을 선택했습니다. '}제출한 뒤에는 답안을 수정할 수 없고 점수와 해설이 공개됩니다.`, '최종 제출');
  if (!confirmed || state.view !== 'attempt') return false;
  $('submitButton').disabled = true;
  $('submitButton').textContent = '제출 중…';
  $('answerForm').querySelector('fieldset').disabled = true;
  try {
    await state.saveQueue.catch(() => {});
    await saveLatest();
    if (state.attempt.status !== 'active') return false;
    const result = await api(`/attempts/${row.id}/submit`, { method: 'POST', body: {} });
    row.status = result.status; renderResult(result); return true;
  } catch (err) { notice(err.message); return false; }
  finally { $('submitButton').disabled = false; $('submitButton').textContent = '답안 제출'; $('answerForm').querySelector('fieldset').disabled = false; }
}
async function openResult(id, professor = false) {
  guard.setActive(false);
  const result = await api(professor ? `/admin/attempts/${id}` : `/attempts/${id}/result`);
  renderResult(result, professor);
}
function renderResult(result, professor = false) {
  state.result = result; state.wrongOnly = true; state.professorResult = professor;
  if (state.attempt?.id === result.id) state.attempt.status = result.status;
  $('resultHeading').textContent = professor ? `${result.student.name} · 시험 결과` : '시험 결과';
  $('resultContext').textContent = `${date(result.closedAt)} 제출 · 통합 ${result.total}문항 · 문항 버전 ${result.version}`;
  $('terminationNotice').hidden = result.status !== 'terminated';
  $('terminationNotice').textContent = result.reason === 'departure_limit' ? `화면 이탈 ${result.departureCount}회로 시험이 자동 종료됐습니다. 종료 전 서버에 저장된 답안을 채점했습니다.` : result.reason === 'review_restart' ? '새 검토 시험을 시작하면서 이전 검토 시험을 저장된 답안으로 종료했습니다.' : '교수님이 재응시를 허용하여 이전 시험이 종료됐습니다. 종료 전 서버에 저장된 답안을 채점했습니다.';
  $('scoreSummary').innerHTML = [['점수', result.score, '/ 100'], ['정답', result.correct, `/ ${result.total}`], ['오답', result.incorrect, '문항'], ['미응답', result.unanswered, '문항']].map(([label, value, unit]) => `<div class="score-item"><span>${label}</span><strong>${value}</strong><small>${unit}</small></div>`).join('');
  $('themeResults').innerHTML = result.themes.map(t => `<div class="theme-result"><h3>${esc(t.name)}</h3><p>${t.correct} / ${t.total}<small>${Math.round(t.correct / t.total * 100)}%</small></p></div>`).join('');
  $('departureDetails').hidden = !professor;
  if (professor) $('departureDetails').innerHTML = `<details><summary>화면 이탈 기록 · ${result.departures.length}회</summary>${result.departures.length ? `<ul>${result.departures.map(d => `<li>${esc(date(d.started_at))} · ${d.kind === 'hidden' ? '페이지 숨김' : d.kind === 'pagehide' ? '페이지 이동·종료' : '창 포커스 이탈'} · ${d.returned_at ? '복귀 ' + esc(date(d.returned_at)) : '복귀 미확인'}</li>`).join('')}</ul>` : '<p>기록된 화면 이탈이 없습니다.</p>'}<p class="form-help">이탈 신호는 부정행위를 확정하는 증거가 아닙니다.</p></details>`;
  $('resultBack').textContent = professor ? '시험 관리로' : '시험 안내로';
  paintReview(); show('result'); scrollTop(); $('resultHeading').focus({ preventScroll: true });
}
function paintReview() {
  $('wrongOnly').setAttribute('aria-pressed', String(state.wrongOnly)); $('allAnswers').setAttribute('aria-pressed', String(!state.wrongOnly));
  const items = state.result.questions.map((q, i) => ({ ...q, number: i + 1 })).filter(q => !state.wrongOnly || !q.correct);
  $('answerReview').innerHTML = items.length ? items.map(q => `<article class="review-question"><div class="review-meta">${q.number}번 · ${esc(themeName(q.theme))} · ${q.correct ? '정답' : q.selectedId === null ? '미응답' : '오답'}</div><h3>${esc(q.prompt)}</h3><ul class="review-options">${q.options.map((o, i) => `<li class="${o.id === q.correctId ? 'correct' : o.id === q.selectedId ? 'selected-wrong' : ''}">${i + 1}. ${esc(o.text)}${o.id === q.correctId ? '<span class="answer-badge">정답</span>' : ''}${o.id === q.selectedId ? `<span class="answer-badge ${q.correct ? '' : 'wrong'}">내 선택</span>` : ''}</li>`).join('')}</ul><div class="feedback"><p><strong>${esc(q.concept)}</strong></p><p>${esc(q.feedback)}</p><p>${esc(q.explanation)}</p></div></article>`).join('') : '<p class="notice">틀린 문항과 미응답이 없습니다. 전체 문항에서 해설을 확인할 수 있습니다.</p>';
}

async function openAdmin() {
  state.admin = await api('/admin/overview');
  const completed = state.admin.attempts.filter(a => a.status !== 'active');
  $('adminStats').innerHTML = [['등록 학생', state.admin.students.length], ['제출·종료', completed.length], ['진행 중', state.admin.attempts.length - completed.length]].map(([label, value]) => `<div class="panel"><span>${label}</span><strong>${value}</strong></div>`).join('');
  $('retakeStudent').innerHTML = state.admin.students.map(s => `<option value="${esc(s.id)}">${esc(s.display_name)}${s.student_code ? ` · ${esc(s.student_code)}` : ''}</option>`).join('');
  $('retakeForm').querySelector('button').disabled = !state.admin.students.length;
  paintAdmin(); show('admin');
}
function paintAdmin() {
  const query = $('studentSearch').value.trim().toLowerCase();
  const rows = state.admin.attempts.filter(a => `${a.name} ${a.studentCode}`.toLowerCase().includes(query));
  $('adminAttempts').innerHTML = rows.length ? rows.map(a => `<button class="admin-record" data-admin-result="${esc(a.id)}" ${a.status === 'active' ? 'disabled' : ''}><span><strong>${esc(a.name)}</strong><small>${esc(a.studentCode)}</small></span><span>${esc(date(a.startedAt))}<small>${a.status === 'active' ? '진행 중' : a.status === 'terminated' ? a.reason === 'departure_limit' ? '이탈 기준 종료' : '교수님 처리로 종료' : '제출 완료'}</small></span><span>${a.status === 'active' ? '채점 전' : `${a.score}점 · ${a.correct}/15`}<small>화면 이탈 ${a.departureCount}회</small></span><span>${a.status === 'active' ? '응시 중' : '상세 보기'}</span></button>`).join('') : '<p class="panel muted">표시할 응시 기록이 없습니다.</p>';
}
async function questionReview() {
  state.questionBank = await api('/admin/questions'); state.showQuestionAnswers = false;
  $('questionReviewContext').textContent = `${state.questionBank.questions.length}문항 · ${state.questionBank.version}`;
  paintQuestionReview(); show('questionReview'); scrollTop();
}
function paintQuestionReview() {
  const reveal = state.showQuestionAnswers;
  $('toggleQuestionAnswers').setAttribute('aria-pressed', String(reveal));
  $('toggleQuestionAnswers').textContent = reveal ? '정답·해설 숨기기' : '정답·해설 보기';
  $('questionReviewList').innerHTML = state.questionBank.questions.map((q,i) => `<article class="review-question"><div class="review-meta">${i+1}번 · ${esc(themeName(q.theme))} · ${q.level==='beginner'?'초급':'중급'}</div><h3>${esc(q.prompt)}</h3><ul class="review-options">${q.options.map((o,j)=>`<li class="${reveal&&o.id===q.correctId?'correct':''}">${j+1}. ${esc(o.text)}${reveal&&o.id===q.correctId?'<span class="answer-badge">정답</span>':''}</li>`).join('')}</ul>${reveal?`<div class="feedback"><p><strong>${esc(q.concept)}</strong></p><p>${esc(q.explanation)}</p></div>`:''}</article>`).join('');
}
async function run(action) {
  if (state.inFlight) return;
  state.inFlight = true; notice('');
  try { await action(); }
  catch (err) {
    notice(err.message);
    if (err.status === 401) { state.user = null; clearProtectedData(); loginView(); }
  } finally { state.inFlight = false; }
}
$('entryForm').addEventListener('submit', event => { event.preventDefault(); run(async () => {
  $('entryError').hidden = true; const button = $('entryForm').querySelector('button[type=submit]'); button.disabled = true;
  try { await api('/enter', { method: 'POST', body: { studentCode: $('studentCode').value.trim(), name: $('studentName').value.trim() } }); await session(); }
  catch (err) { $('entryError').textContent = err.message; $('entryError').hidden = false; }
  finally { button.disabled = false; }
}); });
$('loginForm').addEventListener('submit', event => { event.preventDefault(); run(async () => {
  $('loginError').hidden = true; const button = $('loginForm').querySelector('button[type=submit]'); button.disabled = true;
  try { await api('/login', { method: 'POST', body: { loginId: $('loginId').value.trim(), password: $('loginPassword').value } }); $('loginPassword').value = ''; await session(); }
  catch (err) { $('loginError').textContent = err.message; $('loginError').hidden = false; } finally { button.disabled = false; }
}); });
$('showPassword').addEventListener('click', () => { const show = $('loginPassword').type === 'password'; $('loginPassword').type = show ? 'text' : 'password'; $('showPassword').textContent = show ? '숨기기' : '보기'; $('showPassword').setAttribute('aria-pressed', String(show)); $('showPassword').setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 표시'); });
for (const [from,to] of [['studentCode','studentName'],['loginId','loginPassword']]) $(from).addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
  event.preventDefault(); $(to).focus();
});
$('passwordForm').addEventListener('submit', event => { event.preventDefault(); run(async () => {
  $('passwordError').hidden = true;
  if ($('newPassword').value !== $('confirmPassword').value) { $('passwordError').textContent = '새 비밀번호와 확인 입력이 다릅니다.'; $('passwordError').hidden = false; return; }
  try { await api('/password', { method: 'POST', body: { currentPassword: $('currentPassword').value, newPassword: $('newPassword').value } }); $('passwordForm').reset(); await session(); }
  catch (err) { $('passwordError').textContent = err.message; $('passwordError').hidden = false; }
}); });
$('logoutButton').addEventListener('click', () => run(async () => { await api('/logout', { method: 'POST', body: {} }); state.user = null; clearProtectedData(); loginView(); }));
$('demoEntry').addEventListener('click', () => { $('studentCode').value='20260001'; $('studentName').value='홍길동'; $('entryForm').requestSubmit(); });
$('restartReview').addEventListener('click', () => run(restartReview));
$('openQuestionReview').addEventListener('click', () => run(questionReview));
$('questionReviewBack').addEventListener('click', () => run(openAdmin));
$('toggleQuestionAnswers').addEventListener('click', () => { state.showQuestionAnswers = !state.showQuestionAnswers; paintQuestionReview(); });
$('startButton').addEventListener('click', () => run(() => state.overview.reviewRestartAvailable && (state.overview.blocked || (!state.overview.current && state.overview.remaining < 1)) ? restartReview() : openAttempt()));
$('previousButton').addEventListener('click', () => { state.index--; paintQuestion(true); });
$('nextButton').addEventListener('click', () => { state.index++; paintQuestion(true); });
$('questionOverviewButton').addEventListener('click', () => {
  $('questionNavigator').scrollIntoView({block:'start',behavior:'auto'});
  $('questionNav').querySelector('[aria-current=step]')?.focus({preventScroll:true});
});
$('questionNav').addEventListener('click', event => { const index = event.target.closest('[data-index]')?.dataset.index; if (index !== undefined) { state.index = Number(index); paintQuestion(true); } });
$('answerForm').addEventListener('submit', event => event.preventDefault());
$('answerForm').addEventListener('change', event => { if (event.target.name !== 'answer' || state.attempt.status !== 'active') return; state.attempt.answers[state.attempt.questions[state.index].id] = event.target.value; state.editVersion++; updateCounts(); queueSave(); });
$('retrySave').addEventListener('click', () => { guard.pump(); queueSave(); });
window.addEventListener('online', () => {
  // A revision conflict still requires the explicit "load saved answers" decision.
  if (state.view === 'attempt' && state.attempt?.status === 'active' && state.saveError && $('reloadAnswers').hidden) queueSave();
});
$('reloadAnswers').addEventListener('click', () => run(async () => {
  if (!await dialog('저장된 답안을 불러올까요?', '현재 화면의 저장되지 않은 변경을 버리고 서버에 저장된 최신 답안을 표시합니다.', '불러오기', '취소')) return;
  await state.saveQueue.catch(() => {});
  const row = await api(`/attempts/${state.attempt.id}`);
  if (row.status !== 'active') { await openResult(row.id); return; }
  state.attempt = row; state.editVersion = 0; state.savedVersion = 0; state.saveError = false;
  $('reloadAnswers').hidden = true; saveStatus('저장됨'); notice('저장된 최신 답안을 불러왔습니다.'); paintQuestion();
}));
$('submitButton').addEventListener('click', () => run(submit));
$('pastResultList').addEventListener('click', event => { const id = event.target.closest('[data-result]')?.dataset.result; if (id) run(() => openResult(id)); });
$('wrongOnly').addEventListener('click', () => { state.wrongOnly = true; paintReview(); });
$('allAnswers').addEventListener('click', () => { state.wrongOnly = false; paintReview(); });
$('resultBack').addEventListener('click', () => run(state.professorResult ? openAdmin : overview));
$('manageButton').addEventListener('click', () => run(openAdmin)); $('refreshAdmin').addEventListener('click', () => run(openAdmin));
$('studentSearch').addEventListener('input', paintAdmin);
$('adminAttempts').addEventListener('click', event => { const id = event.target.closest('[data-admin-result]')?.dataset.adminResult; if (id) run(() => openResult(id, true)); });
$('retakeForm').addEventListener('submit', event => { event.preventDefault(); run(async () => {
  const selected = $('retakeStudent').selectedOptions[0];
  if (!selected || !await dialog('새 응시 기회를 추가할까요?', `${selected.textContent} 학생의 진행 중인 시험은 저장된 답안으로 종료하고, 기록을 보존한 채 새 응시 1회를 허용합니다.`, '1회 허용', '취소')) return;
  await api(`/admin/students/${selected.value}/retake`, { method: 'POST', body: {} }); await openAdmin(); notice('새 응시 1회를 허용했습니다.');
}); });
document.querySelectorAll('[data-leave]').forEach(link => link.addEventListener('click', event => {
  if (state.view !== 'attempt') return;
  event.preventDefault(); run(async () => { if (await submit()) location.href = link.href; });
}));
await run(session);
