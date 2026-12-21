const {test,expect}=require('@playwright/test');
// Touch UI against the same owner-restricted service. No production login bypass is used.
test.use({hasTouch:true});
let recoveryIndex=0;
const recovery=info=>(info.project.name==='webkit-google'?'MOBGWKXX':'MOBGCHXX')+(recoveryIndex++).toString(16).toUpperCase().padStart(12,'0');
async function fits(page){
  const width=page.viewportSize().width;
  const metrics=await page.evaluate(()=>({document:document.documentElement.scrollWidth,layout:innerWidth}));
  expect(metrics.document).toBeLessThanOrEqual(width+1);expect(metrics.layout).toBeLessThanOrEqual(width+1);
}
async function ownerPassword(page){
  await page.goto('/exam/?view=admin&setup=google');
  await page.locator('#loginId').fill('professor-test');await page.locator('#loginId').press('Enter');
  await expect(page.locator('#loginPassword')).toBeFocused();await page.locator('#loginPassword').fill('TeacherTest!2026');await page.locator('#loginPassword').press('Enter');
  await expect(page.locator('#mfaChallenge')).toBeVisible();await expect(page.locator('#adminView')).toBeHidden();
}
async function owner(page,info){
  await ownerPassword(page);await page.locator('#mfaChallenge summary').tap();
  await page.locator('#mfaRecoveryCode').fill(recovery(info));await page.locator('#mfaRecoveryCode').press('Enter');
  await expect(page.locator('#adminView')).toBeVisible();
}
async function touchTarget(locator){
  const box=await locator.boundingBox();expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);
}

test('mobile owner authentication brings the server error into view and allows a valid retry',async({page},info)=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:320,height:568});await ownerPassword(page);
  await page.setViewportSize({width:844,height:320});await page.locator('#mfaChallenge summary').tap();await page.locator('#mfaRecoveryCode').fill('INVALID-RECOVERY');await page.locator('#mfaRecoveryCode').press('Enter');
  await expect(page.locator('#mfaError')).toBeVisible();await expect(page.locator('#mfaError')).toBeFocused();await expect(page.locator('#mfaError')).toBeInViewport();await expect(page.locator('#mfaRecoveryCode')).toHaveAttribute('aria-invalid','true');await expect(page.locator('#adminView')).toBeHidden();await fits(page);
  await page.setViewportSize({width:320,height:568});await page.locator('#mfaRecoveryCode').fill(recovery(info));await expect(page.locator('#mfaError')).toBeHidden();await page.locator('#mfaRecoveryCode').press('Enter');
  await expect(page.locator('#adminView')).toBeVisible();await fits(page);expect(errors).toEqual([]);
});

test('Google setup fits large mobile text, reports invalid IDs and saves a long ID by the keyboard',async({page},info)=>{
  await page.setViewportSize({width:320,height:568});await owner(page,info);await page.evaluate(()=>document.body.style.fontSize='20px');
  const previousId=await page.locator('#googleClientId').inputValue();
  try{
  const link=page.locator('#googleSettingsPanel a');await touchTarget(link);await touchTarget(page.locator('#copyGoogleOrigin'));await fits(page);
  await page.locator('#googleClientId').fill('invalid');await page.locator('#googleClientId').press('Enter');await expect(page.locator('#googleSettingsError')).toBeFocused();await expect(page.locator('#googleSettingsError')).toBeInViewport();await expect(page.locator('#googleClientId')).toHaveAttribute('aria-invalid','true');
  const id='1234567890-'+('mobile-accessible-client-'.repeat(6))+'.apps.googleusercontent.com';
  await page.locator('#googleClientId').fill(id);await expect(page.locator('#googleSettingsError')).toBeHidden();await page.locator('#googleClientId').press('Enter');await expect(page.locator('#globalNotice')).toContainText('저장했습니다');
  await page.reload();await expect(page.locator('#googleClientId')).toHaveValue(id);await expect(page.locator('#accountManagement')).toBeHidden();
  for(const size of [{width:320,height:568},{width:932,height:320},{width:390,height:844}]){await page.setViewportSize(size);await fits(page);await touchTarget(link);}
  const search=await page.locator('#studentSearch').boundingBox(),toolbar=await page.locator('.roster-section .result-toolbar').boundingBox();expect(search.width).toBeGreaterThanOrEqual(toolbar.width-1);
  }finally{
    const response=await page.request.post('http://127.0.0.1:4186/api/exam/admin/google-settings',{headers:{Origin:'http://127.0.0.1:4186','X-Exam-Client':'1'},data:{clientId:previousId}});expect(response.status()).toBe(200);
  }
});

test('an owner can preview a replacement authenticator on a small screen without stretching the QR',async({page},info)=>{
  await page.setViewportSize({width:320,height:568});await owner(page,info);
  await page.locator('#replaceMfaForm').locator('..').locator('summary').tap();await page.locator('#mfaChangePassword').fill('TeacherTest!2026');await page.locator('#replaceMfaForm button').tap();await expect(page.locator('#mfaEnrollment')).toBeVisible();
  await page.evaluate(()=>document.body.style.fontSize='20px');await fits(page);const qr=await page.locator('#mfaQr').boundingBox();expect(Math.abs(qr.width-qr.height)).toBeLessThanOrEqual(1);
  await expect(page.locator('#mfaSetupCode')).toHaveAttribute('inputmode','numeric');await touchTarget(page.locator('#copyMfaSecret'));await touchTarget(page.locator('#mfaConfirmForm button'));
  await page.setViewportSize({width:932,height:320});await fits(page);await page.locator('#cancelMfaSetup').tap();await expect(page.locator('#adminView')).toBeVisible();
});
