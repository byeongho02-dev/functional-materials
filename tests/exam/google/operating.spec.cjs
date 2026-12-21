const {test,expect}=require('@playwright/test');
// Only the Google SDK is synthetic. Nonces, signed tokens, roles, quotas and grading use the service.
const SDK='https://accounts.google.com/gsi/client';
const sdk=`window.google={accounts:{id:{initialize(c){window.examGoogleConfig=c},renderButton(root,o){const b=document.createElement('button');b.type='button';b.textContent='Google로 로그인';b.style.width=o.width+'px';b.onclick=async()=>{const r=await fetch('/__test__/google-token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce:window.examGoogleConfig.nonce,claims:window.examGoogleClaims})});window.examGoogleConfig.callback(await r.json())};root.append(b)},disableAutoSelect(){}}}};`;
let serial=0;
async function prepare(page,info){
 const id=`operating-${info.project.name}-${++serial}`;
 await page.addInitScript(claims=>{window.examGoogleClaims=claims},{sub:id,email:id+'@example.test',name:'운영 정책 검증'});
 await page.route(SDK,route=>route.fulfill({contentType:'text/javascript',body:sdk}));
}
async function student(page){await page.goto('/exam/?view=student');await page.getByRole('button',{name:'Google로 로그인',exact:true}).click();await expect(page.locator('#overviewView')).toBeVisible();}
async function api(page,path,method='GET',body){return page.evaluate(async({path,method,body})=>{const r=await fetch('/api/exam'+path,{method,headers:{'X-Exam-Client':'1','Content-Type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(body??{})})});return {status:r.status,body:await r.json()};},{path,method,body});}
async function submit(page){await page.locator('#submitButton').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#resultView')).toBeVisible();await page.locator('#resultBack').click();await expect(page.locator('#overviewView')).toBeVisible();}

test('a student sees the live attempt policy and cannot restart a submitted exam after signing in again',async({page},info)=>{
 await prepare(page,info);await student(page);await expect(page.locator('#reviewBanner')).toBeHidden();await expect(page.locator('#attemptPolicyRule')).toBeVisible();await expect(page.locator('#attemptAvailability')).toContainText('1회');
 await page.locator('#startButton').click();await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');await submit(page);
 await expect(page.locator('#startButton')).toBeDisabled();await expect(page.locator('#restartReview')).toBeHidden();expect((await api(page,'/review/restart','POST',{review:true,allowance:50})).status).toBe(403);
 await page.locator('#logoutButton').click();await student(page);await expect(page.locator('#startButton')).toBeDisabled();await expect(page.locator('#pastResultList button')).toHaveCount(1);expect((await api(page,'/overview')).body.remaining).toBe(0);
});

test('owner MFA approval provides one retake without duplicate clicks adding more attempts',async({page},info)=>{
 await prepare(page,info);await student(page);const identity=(await api(page,'/session')).body.user;await page.locator('#startButton').click();await submit(page);await page.locator('#logoutButton').click();
 await page.goto('/exam/?view=admin&setup=google');await page.locator('#loginId').fill('professor-test');await page.locator('#loginPassword').fill('TeacherTest!2026');await page.locator('#loginForm button[type=submit]').click();await expect(page.locator('#mfaChallenge')).toBeVisible();
 await page.locator('#mfaChallenge summary').click();await page.locator('#mfaRecoveryCode').fill((info.project.name==='webkit-google'?'LIVEGWK':'LIVEGCH').padEnd(8,'X')+'000000000000');await page.locator('#mfaRecoveryForm button').click();await expect(page.locator('#adminView')).toBeVisible();await expect(page.locator('#googleSettingsPanel .google-setup-steps')).toBeVisible();
 await page.locator('#studentSearch').fill('student-test');await expect(page.locator('#studentAccounts')).toContainText('비밀번호 입장 종료');const roster=(await api(page,'/admin/overview')).body,legacy=roster.students.find(s=>s.login_id==='student-test');await expect(page.locator(`#retakeStudent option[value="${legacy.id}"]`)).toHaveCount(0);await page.locator('#studentSearch').clear();
 await page.locator('.retake-panel summary').click();
 for(const duplicate of [false,true]){await page.locator('#retakeStudent').selectOption(identity.id);await page.locator('#retakeForm button').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#globalNotice')).toContainText(duplicate?'중복 추가하지':'새 응시 1회');}
 await page.locator('#logoutButton').click();await student(page);expect((await api(page,'/session')).body.user.id).toBe(identity.id);await expect(page.locator('#attemptAvailability')).toContainText('1회');await page.locator('#startButton').click();await submit(page);
 await expect(page.locator('#startButton')).toBeDisabled();await expect(page.locator('#pastResultList button')).toHaveCount(2);expect((await api(page,'/overview')).body.remaining).toBe(0);
});
