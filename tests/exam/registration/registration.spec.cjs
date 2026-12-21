const {test,expect}=require('@playwright/test');
let serial=0;const password='PersonalExam!2026';
const identity=info=>`REG-${info.project.name.slice(0,2)}-${Date.now()}-${++serial}`.toUpperCase();
async function register(page,code){
 await page.goto('/exam/?view=student');await expect(page.locator('#registrationForm')).toBeVisible();
 await page.locator('#registerName').fill('응시 등록 확인');await page.locator('#registerStudentCode').fill(code);await page.locator('#registerPassword').fill(password);await page.locator('#registerPasswordConfirm').fill(password);await page.locator('#registerIdentity').check();await page.locator('#registrationForm button[type=submit]').click();await expect(page.locator('#overviewView')).toBeVisible();
}
async function login(page,code){await page.goto('/exam/?view=student');await page.locator('#chooseAccountLogin').click();await page.locator('#loginId').fill(code);await page.locator('#loginPassword').fill(password);await page.locator('#loginForm button[type=submit]').click();await expect(page.locator('#overviewView')).toBeVisible();}
async function submit(page){await page.locator('#submitButton').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#resultView')).toBeVisible();}

test('a visitor registers on this screen, takes fifteen questions and returns to the same result after login',async({page},info)=>{
 const code=identity(info),errors=[];page.on('pageerror',error=>errors.push(error.message));await register(page,code);
 await expect(page.locator('#studentProfile')).toContainText(code);await expect(page.locator('#reviewBanner')).toBeHidden();await expect(page.locator('#attemptPolicyRule')).toBeVisible();await expect(page.locator('#attemptAvailability')).toContainText('1회');
 await page.locator('#startButton').click();await expect(page.locator('#questionNav button')).toHaveCount(15);await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');await submit(page);await expect(page.locator('#scoreSummary')).toBeVisible();await expect(page.locator('#answerReview')).toContainText('검증용 해설');
 await page.locator('#resultBack').click();await expect(page.locator('#startButton')).toBeDisabled();await expect(page.locator('#restartReview')).toBeHidden();await page.locator('#logoutButton').click();await login(page,code);await expect(page.locator('#startButton')).toBeDisabled();await page.locator('#pastResultList button').click();await expect(page.locator('#resultView')).toBeVisible();expect(errors).toEqual([]);
});

test('duplicate registration and mismatching confirmation explain the problem without replacing the existing account',async({page},info)=>{
 const code=identity(info);await register(page,code);await page.locator('#logoutButton').click();await page.locator('#chooseRegistration').click();
 await page.locator('#registerName').fill('새 입력');await page.locator('#registerStudentCode').fill(code.toLowerCase());await page.locator('#registerPassword').fill(password);await page.locator('#registerPasswordConfirm').fill('DifferentPassword!2026');await page.locator('#registerIdentity').check();await page.locator('#registrationForm button').click();await expect(page.locator('#registrationError')).toContainText('일치하지');await expect(page.locator('#registrationError')).toBeFocused();
 await page.locator('#registerPasswordConfirm').fill(password);await page.locator('#registrationForm button').click();await expect(page.locator('#registrationError')).toContainText('이미 등록');await login(page,code);await expect(page.locator('#studentProfile')).toContainText('응시 등록 확인');
});

test('registration, login and confirmation fit narrow mobile screens, landscape and large text',async({page},info)=>{
 for(const width of [320,390,768]){
  await page.setViewportSize({width,height:850});await page.goto('/exam/?view=student');await expect(page.locator('#registrationForm')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  for(const selector of ['#chooseRegistration','#chooseAccountLogin','#registerName','#registerStudentCode','#registerPassword','#registerPasswordConfirm','#registrationForm button']){const box=await page.locator(selector).boundingBox();expect(box.width).toBeGreaterThan(30);expect(box.height).toBeGreaterThanOrEqual(44);expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width+1);}
 }
 await page.setViewportSize({width:740,height:360});await page.goto('/exam/?view=google');await expect(page.locator('#registrationForm')).toBeVisible();await page.evaluate(()=>document.documentElement.style.fontSize='125%');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`test-results/exam-registration-artifacts/${info.project.name}-registration.png`,fullPage:true});
 await register(page,identity(info));await expect(page.locator('#overviewView')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('only the owner with MFA can see registrations and approve a single retake',async({page},info)=>{
 const code=identity(info);await register(page,code);await page.locator('#startButton').click();await submit(page);await page.locator('#logoutButton').click();
 await page.goto('/exam/?view=admin');await expect(page.locator('#registrationForm')).toBeHidden();await page.locator('#loginId').fill('professor-test');await page.locator('#loginPassword').fill('TeacherTest!2026');await page.locator('#loginForm button[type=submit]').click();await expect(page.locator('#mfaChallenge')).toBeVisible();await page.locator('#mfaChallenge summary').click();
 await page.locator('#mfaRecoveryCode').fill((info.project.name.startsWith('webkit')?'REGWK':'REGCH').padEnd(8,'X')+'000000000000');await page.locator('#mfaRecoveryForm button').click();await expect(page.locator('#adminView')).toBeVisible();await page.locator('#studentSearch').fill(code);await expect(page.locator('#studentAccounts')).toContainText('가입 완료');
 await page.locator('.retake-panel summary').click();const option=page.locator('#retakeStudent option').filter({hasText:code});await page.locator('#retakeStudent').selectOption(await option.getAttribute('value'));await page.locator('#retakeForm button').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#globalNotice')).toContainText('새 응시 1회');await page.locator('#logoutButton').click();await login(page,code);await expect(page.locator('#startButton')).toBeEnabled();await expect(page.locator('#attemptAvailability')).toContainText('1회');
});
