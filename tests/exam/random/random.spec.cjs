const {test,expect}=require('@playwright/test');
let serial=0;const password='RandomPool!2026';
async function api(page,path,method='GET',body){return page.evaluate(async({path,method,body})=>{const r=await fetch('/api/exam'+path,{method,headers:{'X-Exam-Client':'1','Content-Type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(body??{})})});return {status:r.status,body:await r.json()};},{path,method,body});}
async function register(page,info){
 const code=('RANDOM-'+info.project.name+'-'+Date.now()+'-'+(++serial)).toUpperCase();
 await page.goto('/exam/');await page.locator('#registerName').fill('랜덤 출제 검증');await page.locator('#registerStudentCode').fill(code);await page.locator('#registerPassword').fill(password);await page.locator('#registerPasswordConfirm').fill(password);await page.locator('#registerIdentity').check();await page.locator('#registrationForm button').click();await expect(page.locator('#overviewView')).toBeVisible();return code;
}
async function current(page){const overview=await api(page,'/overview');return (await api(page,'/attempts/'+overview.body.current)).body;}
test('unlimited repeat exams draw different fifteen-question sets and preserve a resumed attempt and all prior results',async({page},info)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addLocatorHandler(page.getByRole('dialog',{name:'시험 화면 이탈이 기록됐습니다',exact:true}),async warning=>warning.getByRole('button',{name:'확인하고 계속'}).click());const code=await register(page,info);
 await expect(page.locator('#attemptPolicyRule')).toContainText('횟수 제한 없음');await expect(page.locator('#examReadyNote')).toContainText('105문항');await expect(page.locator('#questionPoolRule')).toBeVisible();await expect(page.locator('#themeList small')).toHaveText(Array(6).fill('2~3문항'));
 let previous=[];const attempts=[];
 for(let i=0;i<3;i++){
  await expect(page.locator('#startButton')).toBeEnabled();await page.locator('#startButton').click();await expect(page.locator('#questionNav button')).toHaveCount(15);const a=await current(page),ids=a.questions.map(q=>q.id);expect(new Set(ids).size).toBe(15);expect(ids.filter(id=>previous.includes(id))).toEqual([]);expect(a.questions.filter(q=>q.level==='beginner').length).toBe(10);expect(a.questions.filter(q=>q.level==='intermediate').length).toBe(5);expect(JSON.stringify(a)).not.toMatch(/correctId|feedback|explanation/);
  await page.locator('#optionList input').first().check();await expect(page.locator('#saveStatus')).toHaveText('저장됨');
  if(i===0){await page.reload();await page.locator('#startButton').click();expect((await current(page)).questions).toEqual(a.questions);await expect(page.locator('#answerCount')).toContainText('1 / 15');}
  await page.locator('#submitButton').click();await page.locator('#dialogConfirm').click();await expect(page.locator('#resultView')).toBeVisible();expect((await api(page,'/attempts/'+a.id+'/result')).body.total).toBe(15);attempts.push(a.id);
  await page.locator('#resultBack').click();await expect(page.locator('#startButton')).toHaveText('새 문제로 다시 응시');await expect(page.locator('#pastResultList button')).toHaveCount(i+1);previous=ids;
 }
 await page.locator('#logoutButton').click();await page.locator('#chooseAccountLogin').click();await page.locator('#loginId').fill(code);await page.locator('#loginPassword').fill(password);await page.locator('#loginForm button[type=submit]').click();await expect(page.locator('#overviewView')).toBeVisible();await expect(page.locator('#startButton')).toBeEnabled();await expect(page.locator('#pastResultList button')).toHaveCount(3);for(const id of attempts)expect((await api(page,'/attempts/'+id+'/result')).status).toBe(200);expect(errors).toEqual([]);
});
test('unlimited practice still rejects the answer pool and answers for questions not in the saved exam',async({page},info)=>{
 await register(page,info);await page.locator('#startButton').click();const a=await current(page);expect((await api(page,'/admin/questions')).status).toBe(403);
 expect((await api(page,'/attempts/'+a.id+'/answers','PUT',{answers:{not_in_this_exam:'o-0'},revision:0})).status).toBe(400);
 const second=await api(page,'/attempts','POST',{questionCount:105,questions:['forged']});expect(second.body.id).toBe(a.id);expect(second.body.questions).toEqual(a.questions);expect(second.body.questions.length).toBe(15);
});
test('expanded-bank guidance and a fresh exam fit narrow mobile, landscape and large text',async({page},info)=>{
 await register(page,info);
 for(const [width,height]of [[320,850],[390,844],[740,360],[1440,1000]]){
  await page.setViewportSize({width,height});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await expect(page.locator('#examReadyNote')).toContainText('105문항');await expect(page.locator('#startButton')).toBeEnabled();
 }
 await page.setViewportSize({width:320,height:850});await page.evaluate(()=>document.documentElement.style.fontSize='125%');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await page.screenshot({path:'test-results/exam-random-artifacts/'+info.project.name+'-overview.png',fullPage:true});
 await page.locator('#startButton').click();await expect(page.locator('#questionNav button')).toHaveCount(15);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
