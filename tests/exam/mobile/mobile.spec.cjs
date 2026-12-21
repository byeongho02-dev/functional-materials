const {test,expect}=require('@playwright/test');
let serial=0;
const fits=async page=>{
  const size=page.viewportSize(),width=await page.evaluate(()=>({document:document.documentElement.scrollWidth,layout:innerWidth}));
  expect(width.document).toBeLessThanOrEqual(size.width+1);expect(width.layout).toBeLessThanOrEqual(size.width+1);
};
async function api(page,path,method='GET',body){return page.evaluate(async({path,method,body})=>{const response=await fetch('/api/exam'+path,{method,headers:{'X-Exam-Client':'1','Content-Type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(body??{})})});return {status:response.status,body:await response.json()};},{path,method,body});}
let apiRecovery=0,uiRecovery=0;
const recovery=(scope,index)=>scope.padEnd(8,'X')+index.toString(16).toUpperCase().padStart(12,'0');
async function createStudent(page,info,name){
  const context=await page.context().browser().newContext(),request=context.request,base='http://127.0.0.1:4182';
  const post=async(path,data)=>{const response=await request.post(base+'/api/exam'+path,{headers:{Origin:base,'X-Exam-Client':'1'},data});expect(response.status()).toBeLessThan(300);return response.json();};
  try{await post('/login',{loginId:'professor-test',password:'TeacherTest!2026',audience:'admin'});await post('/mfa/recover',{recoveryCode:recovery(info.project.name==='iphone-webkit'?'MOBIPHAP':'MOBANDAP',apiRecovery++)});const id=`M-${info.project.name}-${++serial}`,result=await post('/admin/students',{studentCode:id,name});return {id,password:result.temporaryPassword};}finally{await context.close();}
}
async function enter(page,info,name='모바일 검증'){
  const user=await createStudent(page,info,name);await page.goto('http://127.0.0.1:4182/exam/?view=student');await page.locator('#loginId').fill(user.id);await page.locator('#loginPassword').fill(user.password);await page.locator('#loginForm button[type=submit]').click();await expect(page.locator('#passwordView')).toBeVisible();await page.locator('#currentPassword').fill(user.password);await page.locator('#newPassword').fill('MobileChanged!2026');await page.locator('#confirmPassword').fill('MobileChanged!2026');await page.locator('#passwordForm button').click();await expect(page.locator('#overviewView')).toBeVisible();
}
async function start(page,info){await enter(page,info);await page.locator('#startButton').tap();await expect(page.locator('#attemptView')).toBeVisible();}
async function toolbarFits(page){
  const size=page.viewportSize();
  for(const id of ['previousButton','questionOverviewButton','nextButton']){
    const button=page.locator('#'+id);await expect(button).toBeVisible();const box=await button.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(size.height+1);
  }
}

test('mobile entrance puts the form first and the keyboard Next key moves to the password',async({page},info)=>{
  const user=await createStudent(page,info,'키보드 확인');await page.goto('/exam/?view=student');await expect(page.locator('#loginView')).toBeVisible();
  const panel=await page.locator('.login-panel').boundingBox(),story=await page.locator('.login-story').boundingBox();expect(panel.y).toBeLessThan(story.y);
  expect(await page.locator('#loginId').evaluate(node=>parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(16);
  await page.locator('#loginId').tap();await page.locator('#loginId').fill(user.id);await page.locator('#loginId').press('Enter');await expect(page.locator('#loginPassword')).toBeFocused();await expect(page.locator('#overviewView')).toBeHidden();await page.locator('#loginPassword').fill(user.password);await page.locator('#loginPassword').press('Enter');await expect(page.locator('#passwordView')).toBeVisible();
  await page.locator('#currentPassword').fill(user.password);await page.locator('#currentPassword').press('Enter');await expect(page.locator('#newPassword')).toBeFocused();await page.locator('#newPassword').fill('MobileChanged!2026');await page.locator('#newPassword').press('Enter');await expect(page.locator('#confirmPassword')).toBeFocused();await page.locator('#confirmPassword').fill('MobileChanged!2026');await page.locator('#confirmPassword').press('Enter');await expect(page.locator('#overviewView')).toBeVisible();
  await expect(page.locator('#studentProfile')).toContainText('키보드 확인');const button=await page.locator('#startButton').boundingBox(),instructions=await page.locator('.rule-list').boundingBox();expect(button.y).toBeLessThan(instructions.y);await expect(page.locator('#startRuleSummary')).toContainText('3회');await fits(page);
});

test('320px, long participant names and larger text remain readable',async({page},info)=>{
  await page.setViewportSize({width:320,height:568});const name='LongMobile'.repeat(8);await enter(page,info,name);
  await page.evaluate(()=>document.body.style.fontSize='20px');await fits(page);await expect(page.locator('#studentProfile')).toHaveText(new RegExp(name));
  await expect(page.locator('#accountName')).toHaveAttribute('title',name);expect(await page.locator('#accountName').evaluate(node=>getComputedStyle(node).textOverflow)).toBe('ellipsis');
  await page.locator('#startButton').tap();await expect(page.locator('#attemptView')).toBeVisible();await fits(page);await toolbarFits(page);
});

test('touch answers and the fixed navigation survive portrait and landscape changes',async({page},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));await start(page,info);
  await page.locator('#optionList .option').first().tap();await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  for(const size of [{width:320,height:568},{width:844,height:390},{width:390,height:844}]){
    await page.setViewportSize(size);await toolbarFits(page);await fits(page);await expect(page.locator('#optionList input').first()).toBeChecked();
  }
  await page.locator('#nextButton').tap();await expect(page.locator('#questionPosition')).toHaveText('02 / 15');await page.locator('#previousButton').tap();await expect(page.locator('#optionList input').first()).toBeChecked();
  await page.locator('#optionList .option').last().tap();await expect(page.locator('#saveStatus')).toHaveText('저장됨');await expect(page.locator('#optionList input').last()).toBeChecked();
  await page.locator('#questionOverviewButton').tap();await expect(page.locator('#questionNav button[aria-current=step]')).toBeInViewport();await page.locator('#questionNav [data-index="14"]').tap();await expect(page.locator('#questionPosition')).toHaveText('15 / 15');await expect(page.locator('#nextButton')).toBeDisabled();
  await expect(page.locator('#departureCounter')).toContainText('0 / 3');expect(errors).toEqual([]);
});

test('a network reconnection automatically saves the pending touch answer',async({page,context},info)=>{
  await start(page,info);await context.setOffline(true);await page.locator('#optionList .option').last().tap();await expect(page.locator('#retrySave')).toBeVisible();
  await context.setOffline(false);await expect(page.locator('#saveStatus')).toHaveText('저장됨');await expect(page.locator('#globalNotice')).toBeHidden();
  const overview=(await api(page,'/overview')).body,row=(await api(page,'/attempts/'+overview.current)).body;
  expect(Object.keys(row.answers)).toHaveLength(1);expect(row.departureCount).toBe(0);await expect(page.locator('#optionList input').last()).toBeChecked();
});

test('a short landscape screen can scroll the submission dialog and reach its buttons',async({page},info)=>{
  await start(page,info);await page.setViewportSize({width:932,height:320});await toolbarFits(page);await page.locator('#questionOverviewButton').tap();await page.locator('#submitButton').tap();
  await expect(page.locator('#examDialog')).toBeVisible();const box=await page.locator('#examDialog').boundingBox();expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(321);
  await page.locator('#dialogConfirm').tap();await expect(page.locator('#resultView')).toBeVisible();await expect(page.locator('#questionOverviewButton')).toBeHidden();await fits(page);
  await page.locator('#resultBack').tap();await expect(page.locator('#overviewView')).toBeVisible();expect(await page.evaluate(()=>scrollY)).toBe(0);
});

test('an 86.7-point result, explanations and administrator review fit a small touch screen',async({page},info)=>{
  await start(page,info);const bank=(await import('../fixture.mjs')).testBank;
  const overview=(await api(page,'/overview')).body,row=(await api(page,'/attempts/'+overview.current)).body;
  for(let index=0;index<14;index++){
    await page.locator('#questionOverviewButton').tap();await page.locator(`#questionNav [data-index="${index}"]`).tap();
    const question=row.questions[index],correct=bank.questions.find(item=>item.id===question.id).correctId;
    const optionIndex=question.options.findIndex(option=>index<13?option.id===correct:option.id!==correct);await page.locator('#optionList .option').nth(optionIndex).tap();
  }
  await expect(page.locator('#saveStatus')).toHaveText('저장됨');await page.locator('#questionOverviewButton').tap();await page.locator('#submitButton').tap();await expect(page.locator('#dialogMessage')).toContainText('1문항');await page.locator('#dialogConfirm').tap();await expect(page.locator('#resultView')).toBeVisible();
  await page.setViewportSize({width:320,height:568});await expect(page.locator('#scoreSummary .score-item strong').first()).toHaveText('86.7');await fits(page);await page.locator('#allAnswers').tap();await expect(page.locator('#answerReview .review-question')).toHaveCount(15);
  await page.locator('#logoutButton').tap();await page.goto('/exam/?view=admin');await page.locator('#loginId').fill('professor-test');await page.locator('#loginId').press('Enter');await expect(page.locator('#loginPassword')).toBeFocused();await page.locator('#loginPassword').fill('TeacherTest!2026');await page.locator('#loginPassword').press('Enter');await expect(page.locator('#mfaChallenge')).toBeVisible();await fits(page);await page.locator('#mfaChallenge details summary').tap();await page.locator('#mfaRecoveryCode').fill(recovery(info.project.name==='iphone-webkit'?'MOBIPHUI':'MOBANDUI',uiRecovery++));await page.locator('#mfaRecoveryForm button').tap();await expect(page.locator('#adminView')).toBeVisible();await fits(page);
  await page.locator('#openQuestionReview').tap();await page.locator('#toggleQuestionAnswers').tap();await expect(page.locator('#questionReviewList .feedback')).toHaveCount(15);await fits(page);
});

test('reconnecting after a revision conflict still requires an explicit answer reload',async({page},info)=>{
  await start(page,info);await page.locator('#optionList .option').first().tap();await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  const overview=(await api(page,'/overview')).body,row=(await api(page,'/attempts/'+overview.current)).body,question=row.questions[0];
  await api(page,`/attempts/${row.id}/answers`,'PUT',{answers:{[question.id]:question.options[1].id},revision:row.revision});
  await page.locator('#optionList .option').last().tap();await expect(page.locator('#reloadAnswers')).toBeVisible();await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.locator('#reloadAnswers')).toBeVisible();await expect(page.locator('#optionList input').last()).toBeChecked();await page.locator('#reloadAnswers').tap();await page.locator('#dialogConfirm').tap();await expect(page.locator('#optionList input').nth(1)).toBeChecked();
});

test('a short landscape viewport with a fine pointer retains the exam controls',async({browser},info)=>{
  const context=await browser.newContext({viewport:{width:932,height:320},isMobile:false,hasTouch:false}),page=await context.newPage();
  try{
    await enter(page,info,'가로 화면 검증');await page.locator('#startButton').click();await expect(page.locator('#attemptView')).toBeVisible();
    expect(await page.evaluate(()=>matchMedia('(pointer:coarse)').matches)).toBe(false);await toolbarFits(page);await fits(page);await page.locator('#nextButton').click();await expect(page.locator('#questionPosition')).toHaveText('02 / 15');
  }finally{await context.close();}
});
