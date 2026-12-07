const {chooseChapter}=require('./learning-nav.cjs');
const {test,expect}=require('@playwright/test');

for(const width of [1440,390])test('reading hierarchy preserves all lessons, theory and BCS stages at '+width,async({page})=>{
  test.setTimeout(240000);
  await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const groups=[...Array.from({length:3},(_,i)=>['/learning-lecture'+(i+1)+'.html','#lectureLab',8]),['/learning-hydrogen/index.html','#hydrogenLab',8],['/learning-mof/index.html','#mofLearning',9]];
  for(const [url,root,count]of groups){
    await page.goto(url);
    const buttons=page.locator(root+' button[data-chapter]');await expect(buttons).toHaveCount(count);
    for(let i=0;i<count;i++){
      if(url.includes('mof')&&![0,1,2].includes(i))await page.locator('#advancedTopics').evaluate(e=>e.open=true);
      await chooseChapter(page,root+' button[data-chapter="'+i+'"]');
      const key=page.locator('#chapterKey'),model=page.locator('#viewport');
      await expect(key).toBeVisible();await expect(model).toBeVisible();
      expect(await key.evaluate(e=>parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(19);
      const reading=await page.locator(root).evaluate(el=>{
        const k=el.querySelector('#chapterKey'),m=el.querySelector('#viewport'),t=el.querySelector('#theoryDetails'),c=el.querySelector('.ml-real-case:not([hidden])');
        return {key:k.getBoundingClientRect().bottom,model:m.getBoundingClientRect().top,closed:!t.open,case:c?.getBoundingClientRect().top,modelEnd:m.getBoundingClientRect().bottom};
      });
      expect(reading.key).toBeLessThan(reading.model);expect(reading.closed).toBe(true);
      if(await page.locator('#gasOptions').count()){expect(await page.locator('#gasOptions').evaluate(e=>!!e.closest('#theoryDetails,.lab-grid'))).toBe(false);await expect(page.locator('#gasOptions > summary')).toBeVisible();await page.locator('#gasOptions > summary').focus();await page.keyboard.press('Enter');await expect(page.locator('#gasSize')).toBeVisible();await page.keyboard.press('Enter');}
      if(reading.case!==undefined)expect(reading.case).toBeGreaterThan(reading.modelEnd);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      // Native keyboard disclosure exposes retained complete explanations on every chapter.
      const summary=page.locator('#theoryDetails > summary');await summary.focus();await page.keyboard.press('Enter');
      await expect(page.locator('#originalChapterKey')).toBeVisible();
      if(url.includes('lecture')){
        const exact=await page.evaluate(()=>{const n=Number(document.querySelector('[data-learning-course]').dataset.learningCourse),i=Number(document.querySelector('#viewport').dataset.chapter);return {key:LearningContent[n].lessons[i].key,theory:LearningContent[n].lessons[i].theory,title:MaterialsGroupA.courses[n].lessons[i].reading.title||LearningContent[n].lessons[i].title};});
        await expect(page.locator('#chapterTitle')).toHaveText(exact.title);await expect(page.locator('#originalChapterKey')).toHaveText(exact.key);await expect(page.locator('#theoryText')).toHaveText(exact.theory);
        await expect(page.locator('#fullPrincipleChain li')).toHaveCount(3);
      }else await expect(page.locator('#chapterTheory')).not.toBeEmpty();
      await summary.focus();await page.keyboard.press('Enter');
    }
  }
  await page.goto('/learning-electromagnetic/index.html#cooper-lab');
  for(let i=0;i<7;i++){
    await page.locator('[data-cp-step="'+i+'"]').click();
    const positions=await page.locator('#cooper-lab').evaluate(el=>({key:el.querySelector('.cp-key').getBoundingClientRect().bottom,model:el.querySelector('.cp-stage').getBoundingClientRect().top,controls:el.querySelector('.cp-controls').getBoundingClientRect().top}));
    expect(positions.key).toBeLessThanOrEqual(positions.model);expect(positions.key).toBeLessThan(positions.controls);
    await expect(page.locator('#cp-scene')).not.toBeEmpty();await expect(page.locator('#cp-key-sentence')).not.toBeEmpty();
    await page.locator('#cp-theory > summary').click();await expect(page.locator('#cp-theory-body')).toBeVisible();await page.locator('#cp-theory > summary').click();
  }
  await page.goto('/learning-hcp.html');await expect(page.locator('#hcpKey')).toBeVisible();
  for(const layer of ['A','B','compare','all']){await page.locator('[data-layer="'+layer+'"]').click();await expect(page.locator('[data-layer="'+layer+'"]')).toHaveAttribute('aria-pressed','true');}
  await page.locator('.reading-foundations > summary').click();await expect(page.locator('.lead')).toBeVisible();
  await page.locator('#next').click();await page.locator('[data-answer="ABAB"]').click();await expect(page.locator('#answer')).toContainText('정답');
  expect(errors).toEqual([]);
});

for(const width of [768,390])test('BCS playback reveals the scene before starting from lower controls at '+width,async({page})=>{
  await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/learning-electromagnetic/index.html#cooper-lab');
  await page.locator('[data-cp-step="6"]').click();await page.locator('#cp-reset').click();
  await page.locator('#cp-play').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
  expect(await page.locator('.cp-stage').evaluate(el=>el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);
  await page.locator('#cp-play').focus();await page.keyboard.press('Enter');
  await expect(page.locator('#cp-play')).toHaveAttribute('aria-pressed','true');
  expect(await page.locator('.cp-stage').evaluate(el=>{const b=el.getBoundingClientRect();return b.bottom>0&&b.top<innerHeight;})).toBe(true);
  await expect.poll(async()=>Number(await page.locator('#cp-progress').inputValue())).toBeGreaterThan(0);
  await page.keyboard.press('Enter');await expect(page.locator('#cp-play')).toHaveAttribute('aria-pressed','false');
  const held=await page.locator('#cp-progress').inputValue();await page.waitForTimeout(200);await expect(page.locator('#cp-progress')).toHaveValue(held);
});
