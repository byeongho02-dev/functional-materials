const {test,expect}=require('@playwright/test');
const student={id:'student-test',password:'StudentTest!2026'},professor={id:'professor-test',password:'TeacherTest!2026'};
let recoveryIndex=0,studentIndex=0;
const recoveryCode=index=>'BROWSERX'+index.toString(16).toUpperCase().padStart(12,'0');
async function passwordLogin(page,user){await page.goto('/exam/?view='+ (user.id===professor.id||user.admin?'admin':'student'));await page.locator('#loginId').fill(user.id);await page.locator('#loginPassword').fill(user.password);await page.getByRole('button',{name:'로그인',exact:true}).click();}
async function login(page,user){await passwordLogin(page,user);if(user.id===professor.id){await expect(page.locator('#mfaView')).toBeVisible();await page.locator('#mfaChallenge details summary').click();await page.locator('#mfaRecoveryCode').fill(recoveryCode(recoveryIndex++));await page.locator('#mfaRecoveryForm button').click();await expect(page.locator('#adminView')).toBeVisible();}}
async function registered(browser,name='브라우저 응시자'){
  const context=await browser.newContext(),p=await context.newPage();try{await login(p,professor);const id='BROW-'+(++studentIndex),r=await api(p,'/admin/students','POST',{studentCode:id,name});expect(r.status).toBe(201);return {id,password:r.body.temporaryPassword,name};}finally{await context.close();}
}
async function changeInitial(page,user){await expect(page.locator('#passwordView')).toBeVisible();await page.locator('#currentPassword').fill(user.password);await page.locator('#newPassword').fill('BrowserChanged!2026');await page.locator('#confirmPassword').fill('BrowserChanged!2026');await page.locator('#passwordForm button').click();await expect(page.locator('#overviewView')).toBeVisible();user.password='BrowserChanged!2026';}
async function api(page,path,method='GET',body){return page.evaluate(async({path,method,body})=>{const r=await fetch('/api/exam'+path,{method,headers:{'X-Exam-Client':'1','Content-Type':'application/json'},...(method!=='GET'?{body:JSON.stringify(body??{})}:{})});return {status:r.status,body:await r.json()};},{path,method,body});}
async function grant(browser){const c=await browser.newContext();const p=await c.newPage();await login(p,professor);await expect(p.locator('#adminView')).toBeVisible();const data=(await api(p,'/admin/overview')).body;await api(p,`/admin/students/${data.students.find(s=>s.login_id===student.id).id}/retake`,'POST');await c.close();}
async function closeCurrent(browser){const c=await browser.newContext();const p=await c.newPage();await login(p,student);await expect(p.locator('#overviewView')).toBeVisible();const data=(await api(p,'/overview')).body;if(data.current)await api(p,`/attempts/${data.current}/submit`,'POST');await c.close();}
const noOverflow=async p=>expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);

test('home keeps exactly six themes and opens the exam entrance at upper left',async({page})=>{
  await page.goto('/index.html#learning');await expect(page.locator('#themeGrid .theme')).toHaveCount(6);
  const link=page.getByRole('link',{name:'시험 보기',exact:true});await expect(link).toBeVisible();
  const a=await link.boundingBox(),b=await page.locator('#themeGrid').boundingBox();expect(a.y).toBeLessThan(b.y);expect(a.x).toBeLessThan(200);
  await link.click();await expect(page.locator('#loginView')).toBeVisible();await noOverflow(page);
});
test('GitHub Pages opens the existing exam server without requesting an unavailable Pages API',async({page})=>{
  const pages='https://byeongho02-dev.github.io/functional-materials',host='https://materials-six-themes-review-bh02.elatedbroth4.chatgpt.site';let pagesApiCalls=0;
  await page.route('https://byeongho02-dev.github.io/**',async route=>{
    const pathname=new URL(route.request().url()).pathname;
    if(pathname.startsWith('/api/exam'))pagesApiCalls++;
    const path=pathname.startsWith('/functional-materials/')?pathname.slice('/functional-materials'.length):pathname;
    const response=await page.request.get('http://127.0.0.1:4182'+path);await route.fulfill({response});
  });
  await page.route(host+'/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="ko"><title>시험 서버 연결 확인</title><h1>소유자 전용 시험 서버</h1></html>'}));
  await page.goto(pages+'/index.html#learning');await page.getByRole('link',{name:'시험 보기',exact:true}).click();await expect(page).toHaveURL(host+'/exam/?view=student');
  await page.goto(pages+'/exam/?view=admin&setup=google&redirect=https://example.test');await expect(page).toHaveURL(host+'/exam/?view=admin&setup=google');
  expect(pagesApiCalls).toBe(0);
});
test('login handles wrong password, toggle, keyboard and real student session',async({page})=>{
  await page.goto('/exam/');await page.locator('#loginId').fill(student.id);await page.getByLabel('비밀번호',{exact:true}).fill('wrong');
  await page.getByRole('button',{name:'비밀번호 표시'}).click();await expect(page.locator('#loginPassword')).toHaveAttribute('type','text');
  await page.getByRole('button',{name:'로그인',exact:true}).click();await expect(page.locator('#loginError')).toContainText('확인');
  await page.locator('#loginPassword').fill(student.password);await page.locator('#loginPassword').press('Enter');await expect(page.locator('#overviewView')).toBeVisible();await expect(page.locator('#themeList span')).toHaveCount(6);
  expect((await api(page,'/admin/overview')).status).toBe(403);
});
test('all 15 questions, option keyboard selection, navigation, autosave and reload recovery work',async({page,browser})=>{
  await login(page,student);await page.locator('#startButton').click();await expect(page.locator('#attemptView')).toBeVisible();
  await expect(page.locator('#questionNav button')).toHaveCount(15);await expect(page.locator('#optionList input')).toHaveCount(4);
  await page.locator('#optionList input').first().focus();await page.keyboard.press('Space');await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  for(let i=1;i<15;i++){await page.locator(`#questionNav button[data-index="${i}"]`).click();await page.locator('#optionList input').nth(i%4).check();}
  await expect(page.locator('#answerCount')).toHaveText('15 / 15문항 선택 완료');await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  const data=(await api(page,'/overview')).body;const row=(await api(page,`/attempts/${data.current}`)).body;expect(Object.keys(row.answers)).toHaveLength(15);expect(JSON.stringify(row)).not.toMatch(/correctId|explanation|feedback/);
  await page.reload();await expect(page.locator('#overviewView')).toBeVisible();await page.locator('#startButton').click();await expect(page.locator('#answerCount')).toContainText('15 / 15');
  await page.locator('#submitButton').click();await expect(page.locator('#examDialog')).toBeVisible();await page.locator('#dialogCancel').click();await expect(page.locator('#attemptView')).toBeVisible();
  await page.locator('#submitButton').click();await expect(page.locator('#examDialog')).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#examDialog')).not.toBeVisible();await expect(page.locator('#attemptView')).toBeVisible();
  let releaseSubmit,hitSubmit;
  const reached=new Promise(resolve=>{hitSubmit=resolve;});
  await page.route('**/api/exam/attempts/*/submit',async route=>{hitSubmit();await new Promise(resolve=>{releaseSubmit=resolve;});await route.continue();});
  await page.locator('#submitButton').click();await page.locator('#dialogConfirm').click();await reached;
  try { await expect(page.locator('#optionList input').first()).toBeDisabled(); } finally { releaseSubmit(); }
  await expect(page.locator('#resultView')).toBeVisible();await expect(page.locator('#themeResults .theme-result')).toHaveCount(6);
  await page.locator('#allAnswers').click();await expect(page.locator('.review-question')).toHaveCount(15);await expect(page.locator('.review-question .feedback').first()).toBeVisible();await expect(page.locator('#answerReview a')).toHaveCount(0);await noOverflow(page);
});
test('administrator can view results, departure records and allow a retake',async({page})=>{
  await login(page,professor);await expect(page.locator('#adminView')).toBeVisible();await expect(page.locator('.admin-record')).toHaveCount(1);
  await page.locator('.admin-record').first().click();await expect(page.locator('#resultHeading')).toContainText('검증 학생');await expect(page.locator('#departureDetails')).toBeVisible();
  await page.locator('#resultBack').click();await page.locator('.retake-panel summary').click();await page.locator('#retakeForm button').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#globalNotice')).toContainText('1회');
});
test('registered visibility and blur listeners deduplicate episodes and terminate with saved answers',async({page})=>{
  await login(page,student);await page.locator('#startButton').click();await expect(page.locator('#attemptView')).toBeVisible();await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  // Inject platform signals into the registered listeners; OS/window switching is a separate manual check.
  for(let i=1;i<=3;i++){
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('blur'));});
    await expect(page.locator('#departureCounter')).toContainText(`${i} / 3`);
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));});
    if(i<3){await expect(page.locator('#examDialog')).toBeVisible();await page.locator('#dialogConfirm').click();
      await page.locator('#submitButton').click();await expect(page.locator('#examDialog')).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#examDialog')).not.toBeVisible();await expect(page.locator('#attemptView')).toBeVisible();}
  }
  await expect(page.locator('#resultView')).toBeVisible();await expect(page.locator('#terminationNotice')).toContainText('자동 종료');await expect(page.locator('#scoreSummary')).toContainText('14');
  await page.reload();await expect(page.locator('#overviewView')).toBeVisible();await expect(page.locator('#startButton')).toBeEnabled();await expect(page.locator('#startButton')).toHaveText('새 검토 시험 시작');
});
test('answer transport failure is visible and manual retry stores the latest selection',async({page,browser})=>{
  await grant(browser);await login(page,student);await page.locator('#startButton').click();await expect(page.locator('#attemptView')).toBeVisible();
  await page.route('**/api/exam/attempts/*/answers',route=>route.abort('internetdisconnected'));await page.locator('#optionList input').first().check();await expect(page.locator('#retrySave')).toBeVisible();await expect(page.locator('#saveStatus')).toContainText('아직');
  await page.unroute('**/api/exam/attempts/*/answers');await page.locator('#retrySave').click();await expect(page.locator('#saveStatus')).toHaveText('저장됨');await expect(page.locator('#globalNotice')).toBeHidden();
  const data=(await api(page,'/overview')).body;const row=(await api(page,`/attempts/${data.current}`)).body;expect(Object.keys(row.answers)).toHaveLength(1);expect(row.departureCount).toBe(0);
  await api(page,`/attempts/${row.id}/submit`,'POST');
});
test('a stale answer revision offers explicit recovery without overwriting another window',async({page,browser})=>{
  await grant(browser);await login(page,student);await page.locator('#startButton').click();await expect(page.locator('#attemptView')).toBeVisible();
  const info=(await api(page,'/overview')).body;const row=(await api(page,`/attempts/${info.current}`)).body;
  const q=row.questions[0];await api(page,`/attempts/${row.id}/answers`,'PUT',{answers:{[q.id]:q.options[2].id},revision:row.revision});
  await page.locator('#optionList input').first().check();await expect(page.locator('#reloadAnswers')).toBeVisible();
  await page.locator('#reloadAnswers').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#optionList input').nth(2)).toBeChecked();await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  await api(page,`/attempts/${row.id}/submit`,'POST');
});
for(const width of [360,390,768,1440])test(`login, overview, questions and result fit ${width}px without overlap`,async({page,browser})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await grant(browser);await page.setViewportSize({width,height:1000});
  await page.goto('/exam/');await expect(page.locator('#loginView')).toBeVisible();await noOverflow(page);await login(page,student);await expect(page.locator('#overviewView')).toBeVisible();await noOverflow(page);
  await page.locator('#startButton').click();await expect(page.locator('#attemptView')).toBeVisible();await noOverflow(page);
  const option=await page.locator('#optionList .option').first().boundingBox();expect(option.height).toBeGreaterThanOrEqual(44);
  await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  await page.locator('#submitButton').click();await expect(page.locator('#examDialog')).toBeVisible();await expect(page.locator('#dialogMessage')).toContainText('14문항');await page.locator('#dialogConfirm').click();await expect(page.locator('#resultView')).toBeVisible();await noOverflow(page);expect(errors).toEqual([]);
});
for(const width of [360,1440])test(`registered account login is primary and the marked badge is absent at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:1000});await page.goto('/exam/?view=student');await expect(page.locator('#loginId')).toBeVisible();await expect(page.locator('#loginId')).toHaveAccessibleName('학번/응시자 ID');await expect(page.getByLabel('비밀번호',{exact:true})).toBeVisible();await expect(page.locator('#studentName')).toHaveCount(0);
  await expect(page.locator('.exam-facts>span')).toHaveCount(2);await expect(page.locator('.exam-facts')).not.toContainText('지선다');await noOverflow(page);
});
test('temporary credentials require a password change and the registered identity is shown before starting',async({page,browser})=>{
  const user=await registered(browser,'등록된 홍길동');await login(page,user);await expect(page.locator('#passwordView')).toBeVisible();expect((await api(page,'/attempts','POST')).body.code).toBe('PASSWORD_CHANGE');
  await changeInitial(page,user);await expect(page.locator('#studentProfile')).toHaveText('등록된 홍길동 · '+user.id);
  await page.locator('#startButton').click();await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');await page.reload();await expect(page.locator('#startButton')).toContainText('이어하기');await page.locator('#startButton').click();await expect(page.locator('#answerCount')).toContainText('1 / 15');
  await page.locator('#submitButton').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#resultView')).toBeVisible();
  const context=await browser.newContext(),other=await context.newPage();try{await login(other,user);await expect(other.locator('#pastResultList button')).toHaveCount(1);await other.locator('#pastResultList button').click();await expect(other.locator('#scoreSummary')).toContainText('14');}finally{await context.close();}
});
for(const width of [360,1440])test(`administrator MFA, fifteen-question review and logout clearing work at ${width}px`,async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width,height:1000});await passwordLogin(page,professor);
  await expect(page.locator('#mfaChallenge')).toBeVisible();expect((await api(page,'/admin/questions')).body.code).toBe('MFA_REQUIRED');await noOverflow(page);
  await page.locator('#mfaChallenge details summary').click();await page.locator('#mfaRecoveryCode').fill(recoveryCode(recoveryIndex++));await page.locator('#mfaRecoveryForm button').click();await expect(page.locator('#adminView')).toBeVisible();
  await page.locator('#openQuestionReview').click();await expect(page.locator('#questionReviewList .review-question')).toHaveCount(15);await expect(page.locator('#questionReviewList .feedback')).toHaveCount(0);
  await page.locator('#toggleQuestionAnswers').click();await expect(page.locator('#questionReviewList .feedback')).toHaveCount(15);await noOverflow(page);
  await page.locator('#logoutButton').click();await expect(page.locator('#loginView')).toBeVisible();await expect(page.locator('#questionReviewList')).toBeEmpty();await expect(page.locator('#credentialList')).toBeEmpty();expect((await api(page,'/admin/questions')).status).toBe(401);expect(errors).toEqual([]);
});
for(const width of [360,1440])test(`registered student can complete and explicitly restart the review exam at ${width}px`,async({page,browser})=>{
  await page.setViewportSize({width,height:1000});const user=await registered(browser);await login(page,user);await changeInitial(page,user);await expect(page.locator('#examReadyNote')).toHaveText('15문항 준비 완료 · 초급 10 · 중급 5');await page.locator('#startButton').click();await expect(page.locator('#questionNav button')).toHaveCount(15);
  await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');await page.locator('#submitButton').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#resultView')).toBeVisible();await page.locator('#resultBack').click();await expect(page.locator('#startButton')).toHaveText('새 검토 시험 시작');await page.locator('#startButton').click();await page.locator('#dialogCancel').click();await expect(page.locator('#overviewView')).toBeVisible();
  await page.locator('#startButton').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#answerCount')).toHaveText('0 / 15문항 선택 완료');await noOverflow(page);
});
test('administrator registers a roster, issues one-time temporary credentials and resets without losing results',async({page})=>{
  await login(page,professor);await page.locator('#accountManagement summary').first().click();await page.locator('#newStudentCode').fill('UI-REGISTER');await page.locator('#newStudentName').fill('UI 등록');await page.locator('#addStudentForm button').click();await expect(page.locator('#issuedCredentials')).toBeVisible();await expect(page.locator('#credentialList code')).toHaveCount(1);
  const initial=await page.locator('#credentialList code').textContent();expect(initial.length).toBeGreaterThanOrEqual(12);
  await page.locator('#accountManagement .csv-help summary').click();await page.locator('#rosterFile').setInputFiles({name:'roster.csv',mimeType:'text/csv',buffer:Buffer.from('학번,이름\nUI-CSV-1,가나다\nUI-CSV-2,라마바\n')});await page.locator('#importRosterForm button').click();await expect(page.locator('#credentialList code')).toHaveCount(3);
  const downloadPromise=page.waitForEvent('download');await page.locator('#downloadCredentials').click();const download=await downloadPromise;expect(download.suggestedFilename()).toMatch(/csv$/);
  const user=(await api(page,'/admin/overview')).body.students.find(s=>s.login_id==='UI-REGISTER');await page.locator(`[data-reset-password="${user.id}"]`).click();await page.locator('#dialogConfirm').click();await expect(page.locator('#credentialList code')).toHaveCount(4);expect(await page.locator('#credentialList code').last().textContent()).not.toBe(initial);
  await page.locator('#clearCredentials').click();await expect(page.locator('#credentialList')).toBeEmpty();await expect(page.locator('#issuedCredentials')).toBeHidden();
});
test('first administrator enrolls a real OTP factor with a local QR, then receives one-use recovery codes',async({page})=>{
  await passwordLogin(page,{id:'first-admin-test',password:'FirstAdminTest!2026',admin:true});await expect(page.locator('#mfaSetup')).toBeVisible();await page.locator('#beginMfaSetup').click();await expect(page.locator('#mfaQr')).toHaveAttribute('src',/^data:image\/svg\+xml;base64,/);
  const secret=await page.locator('#mfaSecret').textContent(),{TOTP}=await import('otpauth');await page.locator('#mfaSetupCode').fill(new TOTP({secret}).generate());await page.locator('#mfaConfirmForm button').click();await expect(page.locator('#mfaRecoveryList li')).toHaveCount(10);await page.locator('#finishMfaSetup').click();await expect(page.locator('#adminView')).toBeVisible();await expect(page.locator('#mfaSecret')).toBeEmpty();await expect(page.locator('#mfaRecoveryList')).toBeEmpty();
  await page.locator('#logoutButton').click();await expect(page.locator('#mfaQr')).not.toHaveAttribute('src');
});
test('administrator link selects the proper form with an existing student session',async({page})=>{
  await login(page,student);await page.goto('/exam/?view=admin');await expect(page.locator('#entryHeading')).toHaveText('관리자 로그인');await page.locator('#loginId').fill(professor.id);await page.locator('#loginId').press('Enter');await expect(page.locator('#loginPassword')).toBeFocused();await page.locator('#loginPassword').fill(professor.password);await page.locator('#loginPassword').press('Enter');await expect(page.locator('#mfaView')).toBeVisible();
});
test('an active review can be resumed or explicitly restarted from the same registered account',async({page,browser})=>{
  const user=await registered(browser,'이어하기 확인');await login(page,user);await changeInitial(page,user);await page.locator('#startButton').click();await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');await page.reload();await expect(page.locator('#startButton')).toHaveText('진행 중인 시험 이어하기');await expect(page.locator('#restartReview')).toBeVisible();await page.locator('#startButton').click();await expect(page.locator('#answerCount')).toContainText('1 / 15');await page.reload();await page.locator('#restartReview').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#answerCount')).toContainText('0 / 15');
});
test('an exhausted exam remains disabled when the server does not permit review restart',async({page,browser})=>{
  const user=await registered(browser,'횟수 제한 검증');await login(page,user);await changeInitial(page,user);const attempt=(await api(page,'/attempts','POST')).body;await api(page,`/attempts/${attempt.id}/submit`,'POST');
  await page.route('**/api/exam/overview',async route=>{const response=await route.fetch(),body=await response.json();expect(body.current).toBeNull();expect(body.remaining).toBe(0);body.reviewRestartAvailable=false;await route.fulfill({response,json:body});});await page.reload();await expect(page.locator('#overviewView')).toBeVisible();await expect(page.locator('#startButton')).toBeDisabled();await expect(page.locator('#restartReview')).toBeHidden();
});
