import {GoogleSignIn} from './google-signin.js';
import { DepartureGuard } from './guard.js';
import {parseRosterCSV,credentialsCSV} from './roster.js';

const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
const API = document.querySelector('meta[name=exam-api-base]').content.replace(/\/$/, '');
const state = { user: null, session: null, view: 'loading', registrationMode:'register',attempt: null, index: 0, result: null, wrongOnly: true, saveQueue: Promise.resolve(), editVersion: 0, savedVersion: 0, saveError: false, admin: null, inFlight: false };
const date = value => new Intl.DateTimeFormat('ko-KR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
const themeName = id => state.session?.themes.find(([key]) => key === id)?.[1] ?? id;
let credentialsTimer;
function clearMfaSecrets(){state.mfaSetup=null;state.recoveryCodes=[];$('mfaSecret').textContent='';$('mfaQr').removeAttribute('src');$('mfaRecoveryList').replaceChildren();$('mfaError').hidden=true;for(const id of ['mfaCode','mfaSetupCode','mfaRecoveryCode','mfaChangePassword']){$(id).value='';$(id).removeAttribute('aria-invalid');}}
function clearIssued(){state.issued=[];clearTimeout(credentialsTimer);$('credentialList').replaceChildren();$('issuedCredentials').hidden=true;}
function clearAccountSecrets(){clearMfaSecrets();clearIssued();}
function downloadText(name,text,type='text/plain;charset=utf-8'){
  const url=URL.createObjectURL(new Blob([text],{type})),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function copyText(text){try{await navigator.clipboard.writeText(text);notice('복사했습니다. 안전한 곳에 보관해 주세요.');}catch{notice('자동 복사를 사용할 수 없습니다. 표시된 값을 직접 복사해 주세요.');}}
function showMfa(){
  clearMfaSecrets();$('mfaError').hidden=true;$('mfaEnrollment').hidden=true;$('mfaBackup').hidden=true;
  const enabled=state.user.mfa?.enabled;$('mfaSetup').hidden=enabled;$('mfaChallenge').hidden=!enabled;$('cancelMfaSetup').hidden=true;$('beginMfaSetup').hidden=false;$('beginMfaSetup').textContent='설정 키 받기';$('beginMfaSetup').disabled=!state.user.mfa?.configured;
  $('mfaHeading').textContent=enabled?'관리자 2단계 인증':'관리자 인증 앱 등록';$('mfaLead').textContent=enabled?'등록한 인증 앱의 코드로 관리 화면에 입장합니다.':'처음 한 번 인증 앱을 등록합니다. 이후에는 비밀번호와 앱 코드로 로그인합니다.';
  if(!state.user.mfa?.configured){$('mfaError').textContent='인증 보호 키를 준비 중입니다. 운영자에게 문의해 주세요.';$('mfaError').hidden=false;}
  show('mfa');scrollTop();
}
function showEnrollment(data,replace=false){
  state.mfaSetup=data;$('mfaSetup').hidden=false;$('mfaChallenge').hidden=true;$('mfaBackup').hidden=true;$('mfaEnrollment').hidden=false;$('beginMfaSetup').hidden=replace;$('beginMfaSetup').textContent='새 설정 키 받기';
  $('mfaQr').src=data.qrDataUrl;$('mfaSecret').textContent=data.secret;$('mfaSetupCode').value='';$('mfaError').hidden=true;$('cancelMfaSetup').hidden=!replace;
  $('mfaHeading').textContent=replace?'새 인증 앱 등록':'관리자 인증 앱 등록';$('mfaLead').textContent='설정 키를 인증 앱에 등록한 뒤 표시되는 6자리 코드를 입력해 주세요. 설정 키는 10분 동안 유효합니다.';show('mfa');scrollTop();
}
function appendCredential(record){
  state.issued??=[];state.issued.push(record);$('issuedCredentials').hidden=false;
  $('credentialList').innerHTML=state.issued.map((item,index)=>`<article class="credential-card"><strong>${esc(item.name)} · ${esc(item.studentCode||item.loginId)}</strong><span>임시 비밀번호 <code>${esc(item.temporaryPassword)}</code></span><small>만료 ${esc(date(item.expiresAt))} · 첫 로그인 후 변경</small><button data-copy-credential="${index}">이 응시자 비밀번호 복사</button></article>`).join('');
  clearTimeout(credentialsTimer);credentialsTimer=setTimeout(clearIssued,300000);
}

async function api(path, { method = 'GET', body, keepalive = false } = {}) {
  let response;
  try { response = await fetch(`${API}${path}`, { method, credentials: 'include', cache: 'no-store', keepalive,
    headers: { 'X-Exam-Client': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); }
  catch { throw Object.assign(new Error('연결이 끊겼습니다. 연결 후 저장을 다시 시도해 주세요.'), { code: 'NETWORK' }); }
  let data;
  try { data = await response.json(); } catch { throw new Error('시험 서버가 아직 연결되지 않았습니다. 검토용 서버 주소를 확인해 주세요.'); }
  if(!response.ok){
    if(response.status===401&&state.user&&!['/login','/google/login','/google/challenge'].includes(path)){state.user=null;clearProtectedData();loginView();}
    throw Object.assign(new Error(data.message),{code:data.code,status:response.status});
  }
  return data;
}
function notice(message) { $('globalNotice').textContent = message; $('globalNotice').hidden = !message; }
function formError(id,error,inputId){
  const message=$(id);message.textContent=error.message;message.hidden=false;$(inputId).setAttribute('aria-invalid','true');
  // Move away from the on-screen keyboard and expose the server error even in short landscape.
  if(!message.closest('[hidden]')){message.focus({preventScroll:true});message.scrollIntoView({block:'center',behavior:'auto'});}
}
for(const [inputId,errorId]of [['mfaCode','mfaError'],['mfaSetupCode','mfaError'],['mfaRecoveryCode','mfaError'],['googleClientId','googleSettingsError']])$(inputId).addEventListener('input',()=>{$(inputId).removeAttribute('aria-invalid');$(errorId).hidden=true;});
function show(view) {
  state.view = view; document.body.dataset.examView = view;
  for (const name of ['loading','login','password','mfa','overview','attempt','result','admin','questionReview']) $(`${name}View`).hidden = name !== view;
  const input = document.activeElement;
  if (input?.matches('input:not([type=radio]), select, textarea') && input.closest('[hidden]')) input.blur();
  $('accountName').textContent = state.user?.name ?? '';
  $('accountName').title = state.user?.name ?? '';
  $('accountName').hidden = !state.user;
  $('logoutButton').hidden = !state.user || view === 'attempt';
  $('adminEntryLink').hidden=Boolean(state.session?.adminPolicy?.ownerOnly)&&!adminEntry()&&!state.user?.canManage;
  $('manageButton').hidden = !state.user?.canManage || state.user?.role !== 'admin' || !state.user?.mfa?.verified || ['admin','password','mfa'].includes(view);
  guard.setActive(view === 'attempt' && state.attempt?.status === 'active');
}
function scrollTop() { window.scrollTo({ top: 0, behavior: 'auto' }); }
function clearProtectedData() {
  state.attempt = null; state.result = null; state.admin = null; state.questionBank = null; state.overview=null; clearAccountSecrets();
  for (const id of ['studentAccounts','optionList','questionNav','answerReview','scoreSummary','themeResults','departureDetails','adminStats','adminAttempts','retakeStudent','pastResultList','questionReviewList']) $(id).replaceChildren();
  $('googleSettingsForm').reset();$('googleClientId').removeAttribute('aria-invalid');$('googleSettingsError').hidden=true;$('googleConnectionStatus').textContent='';
  for (const id of ['studentProfile','resultContext','questionReviewContext','questionText']) $(id).textContent = '';
  $('resultHeading').textContent = '시험 결과';
}
function adminEntry(){return ['admin','professor'].includes(new URL(location.href).searchParams.get('view'));}
const googleSignIn=new GoogleSignIn({root:$('googleButton'),status:$('googleLoginStatus'),error:$('googleLoginError'),retry:$('retryGoogleLogin'),api,onAuthenticated:session});
function loginView(){
  const admin=adminEntry(),selfRegistration=!admin&&Boolean(state.session?.registration?.open),google=!admin&&(state.session?.authMode==='google'||new URL(location.href).searchParams.get('view')==='google'&&(!selfRegistration||state.session?.google?.configured));
  const registering=selfRegistration&&!google&&state.registrationMode==='register';
  $('entryHeading').textContent=admin?'관리자 로그인':registering?'가입하고 시험 보기':'응시자 로그인';
  $('entryLead').textContent=admin?'관리자 ID와 비밀번호로 로그인한 뒤 2단계 인증을 진행합니다.':google?'구글 계정으로 로그인하고 개념 이해 시험을 시작하세요.':registering?'아래 정보를 등록하면 바로 시험 안내 화면으로 이동합니다.':selfRegistration?'가입할 때 입력한 학번/응시자 ID와 비밀번호로 로그인하세요.':'등록된 학번/응시자 ID와 개인 비밀번호를 입력해 주세요.';
  $('loginIdLabel').textContent=admin?'관리자 ID':'학번/응시자 ID';$('entryPath').hidden=admin;
  $('entryPath').textContent=google?'구글 계정 확인 → 시험 시작 → 결과 확인':registering?'이름·학번 등록 → 응시 정보 확인 → 시험 시작':'로그인 → 이름·ID 확인 → 시험 시작 → 결과 확인';
  $('loginForm').hidden=google||registering;$('googleLoginPanel').hidden=!google;$('registrationForm').hidden=!registering;$('registrationActions').hidden=!selfRegistration||google;
  $('chooseRegistration').setAttribute('aria-pressed',String(registering));$('chooseAccountLogin').setAttribute('aria-pressed',String(!registering));
  $('loginHelp').textContent=admin?'최초 로그인에는 무료 OTP 인증 앱을 등록합니다. 관리 화면은 인증을 마친 계정만 열 수 있습니다.':google?'구글 계정으로 확인한 이름과 이메일을 응시 기록에 연결합니다. 학번이나 실제 응시자의 신원까지 자동으로 확인하는 기능은 아닙니다.':selfRegistration?'입력한 이름과 학번/ID로 응시 기록을 남깁니다. 학교 명단과 자동 대조하는 본인 인증은 아닙니다. 비밀번호를 잊었다면 관리자에게 재발급을 요청하세요.':'첫 로그인에는 관리자가 발급한 임시 비밀번호를 사용합니다. 이름은 등록 명단에서 불러오며, 비밀번호 분실 시 관리자에게 재발급을 요청해 주세요.';
  $('studentEntryLink').setAttribute('aria-current',admin?'false':'page');$('adminEntryLink').setAttribute('aria-current',admin?'page':'false');show('login');
  if(google)googleSignIn.show(state.session.google);else googleSignIn.hide();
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

async function session(){
  const previous=state.user?.id;
  state.session=await api('/session');state.user=state.session.user;
  if(state.user)googleSignIn.hide();
  if(previous&&previous!==state.user?.id)clearProtectedData();
  $('reviewBanner').hidden=!state.session.review;$('reviewBanner').textContent='개인 검토용 시험 · 등록 계정으로 기능을 확인하며 정식 성적에 반영하지 않습니다.';
  $('themeList').innerHTML=state.session.themes.map(([,name])=>`<span>${esc(name)}</span>`).join('');
  const mode=new URL(location.href).searchParams.get('view');
  if(!state.user||(mode==='google'&&(!state.session.registration?.open||state.session.google?.configured)&&state.user.entryMethod!=='google')||(adminEntry()&&state.user.role!=='admin')||(['student','google'].includes(mode)&&state.user.role==='admin')){clearProtectedData();loginView();return;}
  if(state.user.mustChangePassword){show('password');scrollTop();return;}
  if(state.user.role==='admin'){
    if(!state.user.mfa?.verified){showMfa();return;}
    await openAdmin();
  }else await overview();
}
async function overview() {
  const data = await api('/overview');
  state.overview = data;
  const needsRestart = !data.unlimited&&data.reviewRestartAvailable && (data.blocked || (!data.current && data.remaining < 1));
  $('studentProfile').textContent = `${state.user.name} · ${state.user.email||state.user.studentCode||state.user.loginId}`;
  $('examReadyNote').textContent = data.exam ? `${data.exam.questionCount}문항 준비 완료 · 초급 ${data.exam.beginner} · 중급 ${data.exam.intermediate}${data.exam.poolSize>data.exam.questionCount?` · 문제은행 ${data.exam.poolSize}문항 중 추첨`:''}` : '시험 문제를 준비 중입니다. 잠시 후 다시 확인해 주세요.';
  $('themeList').innerHTML = (data.exam?.themes ?? state.session.themes.map(([id,name]) => ({id,name}))).map(theme => `<span>${esc(theme.name)}${theme.countMin===undefined?(theme.count===undefined?'':`<small>${theme.count}문항</small>`):`<small>${theme.countMin}~${theme.countMax}문항</small>`}</span>`).join('');
  $('sessionNote').hidden = false;
  $('questionPoolRule').hidden=!(data.exam?.poolSize>data.exam?.questionCount);
  $('questionPoolText').textContent=data.exam?`문제은행 ${data.exam.poolSize}문항에서 6개 테마를 고르게 뽑습니다. 직전 시험 문항을 우선 제외하며, 예전에 풀었던 문항은 나중에 다시 나올 수 있습니다.`:'';
  $('attemptPolicyRule').hidden=Boolean(state.session.review);
  $('attemptPolicyRule').querySelector('strong').textContent=data.unlimited?'응시 횟수 제한 없음 · 매회 15문항':'계정당 기본 1회 응시 · 재응시는 관리자 승인';
  $('attemptPolicyRule').querySelector('span').textContent=data.unlimited?'제출한 시험의 답안·점수는 남기고, 새 문제 조합으로 다시 응시할 수 있습니다.':'재응시가 필요하면 관리자에게 요청하세요. 이전 답안과 점수는 보존합니다.';
  $('attemptAvailability').textContent = data.blocked ? data.reviewRestartAvailable ? '다른 브라우저의 검토 시험이 있습니다. 새 검토 시험으로 다시 시작할 수 있습니다.' : '다른 브라우저에 진행 중인 시험이 있습니다. 처음 응시한 브라우저를 사용하거나 관리자에게 문의해 주세요.' : data.current ? '진행 중인 시험이 있습니다. 저장된 답안으로 이어갑니다.' : data.unlimited?'응시 횟수 제한 없음 · 완료 후 새 15문항으로 다시 시작할 수 있습니다.':data.remaining > 0 ? `남은 응시 기회 ${data.remaining}회` : data.reviewRestartAvailable ? '이전 기록은 보존돼 있습니다. 새 검토 시험으로 다시 확인하세요.' : '응시 기회를 사용했습니다. 재응시는 관리자가 허용할 수 있습니다.';
  $('restartReview').hidden = !data.reviewRestartAvailable || !data.current; $('restartReview').disabled = !data.ready;
  $('startButton').textContent = needsRestart ? '새 검토 시험 시작' : data.current ? '진행 중인 시험 이어하기' :data.unlimited&&data.results.length?'새 문제로 다시 응시':'시험 시작';
  $('startButton').disabled = !data.ready || (!needsRestart && (data.blocked || (!data.current && !data.unlimited&&data.remaining < 1)));
  $('startRuleSummary').textContent = `시험 중 탭·앱·창을 벗어난 기록이 ${state.session.policy.departureLimit}회 누적되면 저장된 답안으로 자동 종료됩니다.`;
  $('departureRuleText').textContent = `탭 전환·창 이동 등으로 시험 화면을 벗어나면 경고합니다. ${state.session.policy.departureLimit}회 누적 시 저장된 답안으로 자동 제출하고 종료합니다.${state.session.review ? ' 현재 검토용 기준이며 정식 운영 전 조정할 수 있습니다.' : ''}`;
  $('pastResults').hidden = !data.results.length;
  $('pastResultList').innerHTML = data.results.map(r => `<button class="result-link" data-result="${esc(r.id)}"><span>${esc(date(r.closedAt))}${r.status === 'terminated' ? r.reason === 'departure_limit' ? ' · 이탈 기준에 의해 종료' : ' · 관리자 처리로 종료' : ''}</span><strong>${r.score}점 · 결과 보기</strong></button>`).join('');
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
  const resultIdentity=result.student??result.participant;
  $('resultContext').textContent = `${resultIdentity?.email?resultIdentity.email+' · ':''}${date(result.closedAt)} 제출 · 통합 ${result.total}문항 · 문항 버전 ${result.version}`;
  $('terminationNotice').hidden = result.status !== 'terminated';
  $('terminationNotice').textContent = result.reason === 'departure_limit' ? `화면 이탈 ${result.departureCount}회로 시험이 자동 종료됐습니다. 종료 전 서버에 저장된 답안을 채점했습니다.` : result.reason === 'review_restart' ? '새 검토 시험을 시작하면서 이전 검토 시험을 저장된 답안으로 종료했습니다.' : '관리자이 재응시를 허용하여 이전 시험이 종료됐습니다. 종료 전 서버에 저장된 답안을 채점했습니다.';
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
  const googleConnection=await api('/admin/google-settings');
  $('googleSettingsPanel').open=(!state.session.registration?.open&&!googleConnection.configured)||new URL(location.href).searchParams.get('setup')==='google';
  $('googleConnectionStatus').textContent=state.session.registration?.open?'현재 이 화면에서 가입하고 응시할 수 있습니다. Google 연결은 선택 사항이며 가입·응시에 필요하지 않습니다.':googleConnection.configured?'클라이언트 ID가 등록되어 있습니다. Google Cloud의 허용 사이트 설정을 마친 뒤 응시자 로그인에서 인증을 확인해 주세요.':'구글 클라이언트 ID를 등록하면 응시자 구글 로그인을 사용할 수 있습니다.';
  $('googleSiteOrigin').textContent=location.origin;$('googleClientId').value=googleConnection.clientId;
  $('googleClientId').disabled=!googleConnection.editable;$('googleSettingsForm').querySelector('button').disabled=!googleConnection.editable;
  if(!googleConnection.editable)$('googleConnectionStatus').textContent+=' 이 ID는 서버 운영 설정에서 관리합니다.';
  $('adminStats').innerHTML = [['등록', state.admin.students.length], ['종료', completed.length], ['진행', state.admin.attempts.length - completed.length]].map(([label, value]) => `<div class="panel"><span>${label}</span><strong>${value}</strong></div>`).join('');
  $('accountManagement').hidden=state.session.authMode==='google';
  document.querySelector('.retake-panel').hidden=Boolean(state.session.policy.unlimitedAttempts);
  const candidates=state.admin.students.filter(s=>s.is_active&&(state.session.authMode!=='google'||s.account_type==='google')&&(!state.session.registration?.registeredAccountsOnly||s.self_registered_at||s.account_type==='google'));
  $('retakeStudent').innerHTML = candidates.map(s => `<option value="${esc(s.id)}">${esc(s.display_name)}${s.google_email||s.student_code ? ` · ${esc(s.google_email||s.student_code)}` : ''}</option>`).join('');
  $('retakeForm').querySelector('button').disabled = !candidates.length;
  paintAdmin(); show('admin'); scrollTop();
}
function paintAdmin() {
  const accountQuery=$('studentSearch').value.trim().toLowerCase();
  const accounts=state.admin.students.filter(person=>`${person.display_name} ${person.student_code} ${person.google_email??''} ${person.login_id}`.toLowerCase().includes(accountQuery));
  const archived=person=>person.account_type!=='google'&&(state.session.authMode==='google'||state.session.registration?.registeredAccountsOnly&&!person.self_registered_at);
  const accountStatus=person=>!person.is_active?'사용 중지':person.account_type==='google'?'Google 로그인':archived(person)?'이전 검토 계정 · 비밀번호 입장 종료':person.password_expires_at&&person.password_expires_at<Date.now()&&person.must_change?'임시 비밀번호 만료':person.must_change?'첫 로그인 후 비밀번호 변경 필요':person.self_registered_at?'가입 완료 · 사용 중':'사용 중';
  $('studentAccounts').innerHTML=accounts.length?accounts.map(person=>`<article class="roster-row"><div><strong>${esc(person.display_name)}</strong><small>${esc(person.google_email||person.student_code||person.login_id)}</small><small>${accountStatus(person)}</small></div>${person.account_type==='google'?'<span class="google-account-label">구글에서 비밀번호 관리</span>':archived(person)?state.session.registration?.open?`<button data-reset-password="${esc(person.id)}">새 비밀번호로 활성화</button>`:'<span class="google-account-label">기존 검토 기록 보존</span>':`<button data-reset-password="${esc(person.id)}">임시 비밀번호 재발급</button>`}</article>`).join(''):'<p class="muted">등록된 응시자가 없습니다.</p>';
  const query = $('studentSearch').value.trim().toLowerCase();
  const rows = state.admin.attempts.filter(a => `${a.name} ${a.studentCode} ${a.email??''}`.toLowerCase().includes(query));
  $('adminAttempts').innerHTML = rows.length ? rows.map(a => `<button class="admin-record" data-admin-result="${esc(a.id)}" ${a.status === 'active' ? 'disabled' : ''}><span><strong>${esc(a.name)}</strong><small>${esc(a.email||a.studentCode)}</small></span><span>시작 ${esc(date(a.startedAt))}${a.closedAt?`<small>제출 ${esc(date(a.closedAt))}</small>`:''}<small>${a.status === 'active' ? '진행 중' : a.status === 'terminated' ? a.reason === 'departure_limit' ? '이탈 기준 종료' : '관리자 처리로 종료' : '제출 완료'}</small></span><span>${a.status === 'active' ? '채점 전' : `${a.score}점 · ${a.correct}/15`}<small>화면 이탈 ${a.departureCount}회</small></span><span>${a.status === 'active' ? '응시 중' : '상세 보기'}</span></button>`).join('') : '<p class="panel muted">표시할 응시 기록이 없습니다.</p>';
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
    else if(err.code==='MFA_REQUIRED'||err.code==='PASSWORD_CHANGE'){clearProtectedData();await session();}
  } finally { state.inFlight = false; }
}
$('loginForm').addEventListener('submit', event => { event.preventDefault(); run(async () => {
  $('loginError').hidden = true; const button = $('loginForm').querySelector('button[type=submit]'); button.disabled = true;
  try { await api('/login', { method: 'POST', body: { loginId: $('loginId').value.trim(), password: $('loginPassword').value, audience: adminEntry()?'admin':'student' } }); $('loginPassword').value = ''; await session(); }
  catch (err) { $('loginError').textContent = err.message; $('loginError').hidden = false; } finally { button.disabled = false; }
}); });
$('chooseRegistration').addEventListener('click',()=>{state.registrationMode='register';$('loginPassword').value='';loginView();$('registerName').focus();});
$('chooseAccountLogin').addEventListener('click',()=>{state.registrationMode='login';$('registerPassword').value='';$('registerPasswordConfirm').value='';loginView();$('loginId').focus();});
$('registrationForm').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
 const button=$('registrationForm').querySelector('button[type=submit]');button.disabled=true;$('registrationError').hidden=true;
 try{
  await api('/register',{method:'POST',body:{name:$('registerName').value.trim(),studentCode:$('registerStudentCode').value.trim(),password:$('registerPassword').value,confirmPassword:$('registerPasswordConfirm').value,confirmIdentity:$('registerIdentity').checked}});
  $('registrationForm').reset();state.registrationMode='login';await session();notice('가입이 완료됐습니다. 응시 정보와 시험 안내를 확인한 뒤 시작하세요.');
 }catch(error){const input=error.code==='PASSWORD_CONFIRM'?'registerPasswordConfirm':error.code==='PASSWORD'?'registerPassword':'registerStudentCode';formError('registrationError',error,input);}
 finally{button.disabled=false;}
});});
for(const id of ['registerName','registerStudentCode','registerPassword','registerPasswordConfirm'])$(id).addEventListener('input',()=>{$(id).removeAttribute('aria-invalid');$('registrationError').hidden=true;});
$('showPassword').addEventListener('click', () => { const show = $('loginPassword').type === 'password'; $('loginPassword').type = show ? 'text' : 'password'; $('showPassword').textContent = show ? '숨기기' : '보기'; $('showPassword').setAttribute('aria-pressed', String(show)); $('showPassword').setAttribute('aria-label', show ? '비밀번호 숨기기' : '비밀번호 표시'); });
for (const [from,to] of [['loginId','loginPassword'],['currentPassword','newPassword'],['newPassword','confirmPassword']]) $(from).addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
  event.preventDefault(); $(to).focus();
});
$('passwordForm').addEventListener('submit', event => { event.preventDefault(); run(async () => {
  $('passwordError').hidden = true;
  if ($('newPassword').value !== $('confirmPassword').value) { $('passwordError').textContent = '새 비밀번호와 확인 입력이 다릅니다.'; $('passwordError').hidden = false; return; }
  try { await api('/password', { method: 'POST', body: { currentPassword: $('currentPassword').value, newPassword: $('newPassword').value } }); $('passwordForm').reset(); await session(); }
  catch (err) { $('passwordError').textContent = err.message; $('passwordError').hidden = false; }
}); });
$('logoutButton').addEventListener('click', () => run(async () => { await api('/logout', { method: 'POST', body: {} }); state.user = null; googleSignIn.signedOut();clearProtectedData(); loginView(); }));
$('beginMfaSetup').addEventListener('click',()=>run(async()=>showEnrollment(await api('/mfa/enroll',{method:'POST',body:{}}))));
$('copyMfaSecret').addEventListener('click',()=>copyText(state.mfaSetup?.secret??''));
$('cancelMfaSetup').addEventListener('click',()=>run(async()=>{clearMfaSecrets();await session();}));
$('mfaConfirmForm').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
  try{
    const result=await api('/mfa/confirm',{method:'POST',body:{code:$('mfaSetupCode').value}});clearMfaSecrets();state.recoveryCodes=result.recoveryCodes;
    $('mfaSetup').hidden=true;$('mfaChallenge').hidden=true;$('mfaBackup').hidden=false;$('mfaRecoveryList').innerHTML=result.recoveryCodes.map(code=>`<li><code>${esc(code)}</code></li>`).join('');$('mfaHeading').textContent='2단계 인증 설정 완료';$('mfaLead').textContent='복구 코드를 안전한 곳에 보관한 뒤 관리 화면을 열어 주세요.';
  }catch(error){formError('mfaError',error,'mfaSetupCode');}
});});
for(const [form,path,input,field]of [['mfaVerifyForm','/mfa/verify','mfaCode','code'],['mfaRecoveryForm','/mfa/recover','mfaRecoveryCode','recoveryCode']])$(form).addEventListener('submit',event=>{event.preventDefault();run(async()=>{
  try{await api(path,{method:'POST',body:{[field]:$(input).value}});clearMfaSecrets();await session();}catch(error){formError('mfaError',error,input);}finally{$(input).value='';}
});});
$('copyRecoveryCodes').addEventListener('click',()=>copyText((state.recoveryCodes??[]).join('\n')));
$('downloadRecoveryCodes').addEventListener('click',()=>downloadText('materials-admin-recovery.txt',(state.recoveryCodes??[]).join('\n')));
$('finishMfaSetup').addEventListener('click',()=>run(async()=>{clearMfaSecrets();await session();}));
$('copyGoogleOrigin').addEventListener('click',()=>copyText(location.origin));
$('googleSettingsForm').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
  $('googleSettingsError').hidden=true;
  try{await api('/admin/google-settings',{method:'POST',body:{clientId:$('googleClientId').value.trim()}});await session();notice('클라이언트 ID를 저장했습니다. 응시자 로그인에서 구글 계정 인증을 확인해 주세요.');}
  catch(error){if(error.code==='MFA_REQUIRED'||error.status===401)throw error;formError('googleSettingsError',error,'googleClientId');}
});});
$('replaceMfaForm').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
  const password=$('mfaChangePassword').value;$('mfaChangePassword').value='';showEnrollment(await api('/mfa/enroll',{method:'POST',body:{password}}),true);
});});
$('addStudentForm').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
  const result=await api('/admin/students',{method:'POST',body:{studentCode:$('newStudentCode').value.trim(),name:$('newStudentName').value.trim()}});appendCredential(result);$('addStudentForm').reset();await openAdmin();$('accountManagement').open=true;notice('응시자를 등록했습니다. 임시 비밀번호를 개별 전달해 주세요.');
});});
$('studentAccounts').addEventListener('click',event=>{const id=event.target.closest('[data-reset-password]')?.dataset.resetPassword;if(!id)return;run(async()=>{
  const student=state.admin.students.find(item=>item.id===id);if(!student||!await dialog('임시 비밀번호를 재발급할까요?',`${student.display_name} · ${student.student_code||student.login_id}의 기존 로그인은 종료됩니다. 응시 기록은 보존하며 다음 로그인에서 비밀번호를 변경합니다.`,'재발급','취소'))return;
  appendCredential(await api(`/admin/students/${id}/password`,{method:'POST',body:{}}));await openAdmin();notice('임시 비밀번호를 재발급했습니다. 이 화면에서 한 번만 확인할 수 있습니다.');
});});
$('importRosterForm').addEventListener('submit',event=>{event.preventDefault();run(async()=>{
  const file=$('rosterFile').files[0];if(!file)return;const rows=parseRosterCSV(await file.text());let created=0,failed=0;const errors=[];
  for(const [index,row]of rows.entries()){
    try{appendCredential(await api('/admin/students',{method:'POST',body:row}));created++;}
    catch(error){if(error.status===401||error.code==='MFA_REQUIRED')throw error;failed++;errors.push(`${row.studentCode}: ${error.message}`);}
    $('rosterProgress').textContent=`${index+1} / ${rows.length}명 처리 · 등록 ${created} · 실패 ${failed}`;
  }
  await openAdmin();$('accountManagement').open=true;notice(`명단 등록 완료: ${created}명. ${errors.length?errors.join(' / '):'발급 정보를 저장하고 응시자에게 개별 전달해 주세요.'}`);
});});
$('downloadRosterTemplate').addEventListener('click',()=>downloadText('materials-roster-template.csv','\uFEFF학번,이름\r\nSAMPLE-01,홍길동\r\n','text/csv;charset=utf-8'));
$('downloadCredentials').addEventListener('click',()=>downloadText('materials-temporary-passwords.csv',credentialsCSV(state.issued??[]),'text/csv;charset=utf-8'));
$('clearCredentials').addEventListener('click',clearIssued);
$('credentialList').addEventListener('click',event=>{const index=event.target.closest('[data-copy-credential]')?.dataset.copyCredential;if(index!==undefined)copyText(state.issued[Number(index)]?.temporaryPassword??'');});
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
  const result=await api(`/admin/students/${selected.value}/retake`, { method: 'POST', body: {} }); await openAdmin(); notice(result.granted?'새 응시 1회를 허용했습니다.':'사용하지 않은 응시 기회가 있어 중복 추가하지 않았습니다.');
}); });
document.querySelectorAll('[data-leave]').forEach(link => link.addEventListener('click', event => {
  if (state.view !== 'attempt') return;
  event.preventDefault(); run(async () => { if (await submit()) location.href = link.href; });
}));
await run(session);
