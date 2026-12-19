const {test,expect}=require('@playwright/test');
const student={id:'student-test',password:'StudentTest!2026'},professor={id:'professor-test',password:'TeacherTest!2026'};
async function login(page,user){await page.goto('/exam/');await page.locator('#passwordLoginDetails summary').click();await page.getByLabel('아이디',{exact:true}).fill(user.id);await page.getByLabel('비밀번호',{exact:true}).fill(user.password);await page.getByRole('button',{name:'로그인',exact:true}).click();}
async function api(page,path,method='GET',body){return page.evaluate(async({path,method,body})=>{const r=await fetch('/api/exam'+path,{method,headers:{'X-Exam-Client':'1','Content-Type':'application/json'},...(method!=='GET'?{body:JSON.stringify(body??{})}:{})});return {status:r.status,body:await r.json()};},{path,method,body});}
async function grant(browser){const c=await browser.newContext();const p=await c.newPage();await login(p,professor);await expect(p.locator('#adminView')).toBeVisible();const data=(await api(p,'/admin/overview')).body;await api(p,`/admin/students/${data.students[0].id}/retake`,'POST');await c.close();}
async function closeCurrent(browser){const c=await browser.newContext();const p=await c.newPage();await login(p,student);await expect(p.locator('#overviewView')).toBeVisible();const data=(await api(p,'/overview')).body;if(data.current)await api(p,`/attempts/${data.current}/submit`,'POST');await c.close();}
const noOverflow=async p=>expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);

test('home keeps exactly six themes and opens the exam entrance at upper left',async({page})=>{
  await page.goto('/index.html#learning');await expect(page.locator('#themeGrid .theme')).toHaveCount(6);
  const link=page.getByRole('link',{name:'시험 보기',exact:true});await expect(link).toBeVisible();
  const a=await link.boundingBox(),b=await page.locator('#themeGrid').boundingBox();expect(a.y).toBeLessThan(b.y);expect(a.x).toBeLessThan(200);
  await link.click();await expect(page.locator('#loginView')).toBeVisible();await noOverflow(page);
});
test('login handles wrong password, toggle, keyboard and real student session',async({page})=>{
  await page.goto('/exam/');await page.locator('#passwordLoginDetails summary').click();await page.getByLabel('아이디',{exact:true}).fill(student.id);await page.getByLabel('비밀번호',{exact:true}).fill('wrong');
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
test('professor can view results, departure records and allow a retake',async({page})=>{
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
for(const width of [360,1440])test(`student-number entry is primary and the marked badge is absent at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:1000});await page.goto('/exam/');await expect(page.locator('#loginView')).toBeVisible();
  await expect(page.getByLabel('학번',{exact:true})).toBeVisible();await expect(page.getByLabel('이름',{exact:true})).toBeVisible();
  await expect(page.locator('.exam-facts>span')).toHaveCount(2);await expect(page.locator('.exam-facts')).not.toContainText('지선다');
  await expect(page.locator('#loginId')).not.toBeVisible();await noOverflow(page);
});
test('student-number entry, same-browser recovery and results work without a password',async({page})=>{
  await page.goto('/exam/');await page.getByLabel('학번',{exact:true}).fill('TEST-ROSTER');await page.getByLabel('이름',{exact:true}).fill('틀린 이름');await page.getByRole('button',{name:'시험 입장',exact:true}).click();await expect(page.locator('#entryError')).toBeVisible();
  await page.getByLabel('이름',{exact:true}).fill('홍길동');await page.getByLabel('이름',{exact:true}).press('Enter');await expect(page.locator('#overviewView')).toBeVisible();await expect(page.locator('#sessionNote')).toBeVisible();
  await page.locator('#startButton').click();await expect(page.locator('#optionList input')).toHaveCount(4);await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  await page.reload();await expect(page.locator('#overviewView')).toBeVisible();await page.locator('#startButton').click();await expect(page.locator('#answerCount')).toHaveText('1 / 15문항 선택 완료');
  await page.locator('#submitButton').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#resultView')).toBeVisible();await expect(page.locator('#scoreSummary')).toContainText('14');
});
test('same name and number in a new browser cannot reveal previous grades; teacher remains password-protected',async({page,browser})=>{
  await page.goto('/exam/');await page.getByLabel('학번',{exact:true}).fill('TEST-ROSTER');await page.getByLabel('이름',{exact:true}).fill('홍길동');await page.getByRole('button',{name:'시험 입장',exact:true}).click();await expect(page.locator('#overviewView')).toBeVisible();
  expect((await api(page,'/overview')).body.results).toEqual([]);await expect(page.locator('#startButton')).toBeEnabled();await expect(page.locator('#startButton')).toHaveText('새 검토 시험 시작');expect((await api(page,'/admin/overview')).status).toBe(403);
  await page.locator('#startButton').click();await page.locator('#dialogCancel').click();await expect(page.locator('#overviewView')).toBeVisible();
  const ctx=await browser.newContext(),prof=await ctx.newPage();try{await login(prof,professor);await expect(prof.locator('#adminView')).toBeVisible();await prof.locator('#studentSearch').fill('홍길동');await expect(prof.locator('.admin-record')).toHaveCount(1);await prof.locator('.admin-record').click();await expect(prof.locator('#resultHeading')).toContainText('홍길동');}finally{await ctx.close();}
});

for(const width of [360,1440])test(`professor direct entrance and 15-question review are accessible at ${width}px and cleared on logout`,async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width,height:1000});await page.goto('/exam/?view=professor');
  await expect(page.locator('#entryHeading')).toHaveText('교수님 검토 로그인');await expect(page.locator('#entryForm')).toBeHidden();
  await expect(page.locator('#loginId')).toBeVisible();await page.locator('#loginId').fill(professor.id);await page.locator('#loginPassword').fill(professor.password);await page.locator('#loginPassword').press('Enter');
  await expect(page.locator('#adminView')).toBeVisible();await page.locator('#openQuestionReview').click();
  await expect(page.locator('#questionReviewView')).toBeVisible();await expect(page.locator('#questionReviewList .review-question')).toHaveCount(15);
  await expect(page.locator('#questionReviewList .feedback')).toHaveCount(0);await noOverflow(page);
  await page.locator('#toggleQuestionAnswers').click();await expect(page.locator('#questionReviewList .feedback')).toHaveCount(15);await expect(page.locator('#questionReviewList .correct')).toHaveCount(15);await noOverflow(page);
  await page.locator('#toggleQuestionAnswers').click();await expect(page.locator('#questionReviewList .feedback')).toHaveCount(0);
  await page.locator('#toggleQuestionAnswers').click();await page.locator('#logoutButton').click();
  await expect(page.locator('#loginView')).toBeVisible();await expect(page.locator('#questionReviewList')).toBeEmpty();
  expect((await api(page,'/admin/questions')).status).toBe(401);expect(errors).toEqual([]);
});

for(const width of [360,1440])test(`demo student can complete and restart the review exam at ${width}px`,async({page})=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width,height:1000});await page.goto('/exam/?view=student');
  await expect(page.locator('#demoEntry')).toBeVisible();await page.locator('#demoEntry').click();await expect(page.locator('#overviewView')).toBeVisible();await noOverflow(page);
  await expect(page.locator('#examReadyNote')).toHaveText('15문항 준비 완료 · 초급 10 · 중급 5');await expect(page.locator('#themeList small')).toHaveCount(6);
  const restart=await page.locator('#startButton').textContent()==='새 검토 시험 시작';await page.locator('#startButton').click();if(restart)await page.locator('#dialogConfirm').click();
  await expect(page.locator('#attemptView')).toBeVisible();await expect(page.locator('#questionNav button')).toHaveCount(15);await expect(page.locator('#questionLevel')).toContainText(/초급|중급/);
  await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  await page.locator('#submitButton').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#resultView')).toBeVisible();
  await page.locator('#resultBack').click();await expect(page.locator('#restartReview')).toBeHidden();await expect(page.locator('#startButton')).toHaveText('새 검토 시험 시작');await page.locator('#startButton').click();await page.locator('#dialogCancel').click();await expect(page.locator('#overviewView')).toBeVisible();
  await page.locator('#startButton').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#attemptView')).toBeVisible();await expect(page.locator('#answerCount')).toHaveText('0 / 15문항 선택 완료');await noOverflow(page);
  const overview=(await api(page,'/overview')).body;await api(page,`/attempts/${overview.current}/submit`,'POST');expect(errors).toEqual([]);
});

test('review accepts new student details and the professor link opens the correct form even with a student session',async({page})=>{
  await page.goto('/exam/?view=student');await page.getByLabel('학번',{exact:true}).fill('BROWSER-REVIEW');await page.getByLabel('이름',{exact:true}).fill('직접 체험');await page.getByRole('button',{name:'시험 입장',exact:true}).click();
  await expect(page.locator('#overviewView')).toBeVisible();expect((await api(page,'/admin/questions')).status).toBe(403);
  await page.goto('/exam/?view=professor');await expect(page.locator('#loginId')).toBeVisible();await expect(page.locator('#studentCode')).toBeHidden();
  await page.locator('#loginId').fill(professor.id);await page.locator('#loginPassword').fill(professor.password);await page.getByRole('button',{name:'로그인',exact:true}).click();await expect(page.locator('#adminView')).toBeVisible();
});

test('an active review can be resumed or explicitly restarted from the same entrance',async({page})=>{
  await page.goto('/exam/?view=student');await page.getByLabel('학번',{exact:true}).fill('RESUME-REVIEW');await page.getByLabel('이름',{exact:true}).fill('이어하기 확인');await page.getByRole('button',{name:'시험 입장',exact:true}).click();
  await page.locator('#startButton').click();await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  await page.reload();await expect(page.locator('#startButton')).toHaveText('진행 중인 시험 이어하기');await expect(page.locator('#restartReview')).toBeVisible();
  await page.locator('#startButton').click();await expect(page.locator('#answerCount')).toHaveText('1 / 15문항 선택 완료');
  await page.reload();await page.locator('#restartReview').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#answerCount')).toHaveText('0 / 15문항 선택 완료');
});

test('an exhausted exam remains disabled in the UI when the server does not permit review restart',async({page})=>{
  await page.route('**/api/exam/overview',async route=>{const response=await route.fetch(),body=await response.json();expect(body.current).toBeNull();expect(body.remaining).toBe(0);body.reviewRestartAvailable=false;await route.fulfill({response,json:body});});
  await login(page,student);await expect(page.locator('#startButton')).toBeDisabled();await expect(page.locator('#restartReview')).toBeHidden();
});
