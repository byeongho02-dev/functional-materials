const {chooseChapter}=require('./learning-nav.cjs');
const {test,expect}=require('@playwright/test');
test('ALE remains usable after leaving and returning through browser history',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/ale-v092-fab.html');await page.waitForFunction(()=>window.__fab?.ready);
  if(await page.evaluate(()=>window.__fab.clock.playing))await page.locator('#play').click();
  await page.goto('/index.html');await page.goBack();await page.waitForFunction(()=>window.__fab?.ready);
  await page.locator('#viewport').scrollIntoViewIfNeeded();
  await page.locator('[data-stage="activation"]').click();
  expect(await page.evaluate(()=>window.__fab.clock.stageIndex)).toBe(2);
  const before=await page.evaluate(()=>window.__fab.drawCount);
  await page.locator('#bias').uncheck();
  await expect.poll(()=>page.evaluate(()=>window.__fab.drawCount)).toBeGreaterThan(before);
  await expect(page.locator('#power-note')).toContainText('실제 이온');
  expect(errors).toEqual([]);
});
for(const [width,height]of [[1440,1000],[390,844]])test('platform audit causal regressions and readable theory at '+width,async({page})=>{
  test.setTimeout(150000);await page.setViewportSize({width,height});await page.emulateMedia({reducedMotion:'reduce'});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/404/.test(m.text()))errors.push(m.text());});
  const input=async(id,value)=>page.locator('#'+id).evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
  const fit=async()=>{expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);expect(await page.locator('button:visible').evaluateAll(es=>es.filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.textContent))).toEqual([]);};
  const shot=async(name,selector)=>page.locator(selector).screenshot({path:'preview/platform-audit/'+width+'/'+name+'.png'});
  await page.goto('/learning-lecture1.html#chapter-4');await expect(page.locator('#links a[href="learning-hcp.html"]')).toBeVisible();await page.locator('#links a[href="learning-hcp.html"]').click();await expect(page).toHaveURL(/learning-hcp.html/);await page.locator('[data-layer="B"]').click();await expect(page.locator('#hint')).toContainText('B층');await page.locator('#viewport').focus();const hcpBefore=await page.locator('#model').evaluate(c=>c.toDataURL());await page.keyboard.press('ArrowRight');expect(await page.locator('#model').evaluate(c=>c.toDataURL())).not.toBe(hcpBefore);await page.keyboard.press('Home');await page.goBack();
  await page.goto('/learning-lecture2.html#chapter-1');await expect(page.locator('#chapterWhy')).toContainText('생체적합성');await shot('biocompatibility','#lectureLab');
  await page.goto('/learning-lecture3.html#chapter-7');await page.locator('#input-biasSpring').uncheck();await page.locator('#input-constrained').check();await input('input-temperature',.95);await input('input-temperature',.15);await page.locator('#input-constrained').uncheck();await expect(page.locator('#metrics')).toContainText('0.00 a.u.');await fit();await shot('sma-history','#lectureLab');
  await chooseChapter(page,'[data-chapter="5"]');await page.locator('#input-application').selectOption('robot');await input('input-temperature',.95);await fit();await shot('sma-robot','#lectureLab');
  await page.goto('/learning-hydrogen/index.html#chapter-3');await page.locator('[data-step="1"]').click();await expect(page.locator('#observation')).toContainText('해리 흡착');await shot('hydrogen-adsorption','#hydrogenLab .lab-grid');
  await page.goto('/learning-mof/index.html');await page.locator('#advancedTopics').evaluate(el=>el.open=true);await chooseChapter(page,'[data-chapter="5"]');await page.locator('#interpenetration').check();await page.locator('#viewSettings').evaluate(el=>el.open=true);await page.locator('#previousScene').click();await expect(page.locator('#sceneWhy')).toContainText('두 연결망');await page.locator('#interpenetration').uncheck();await page.locator('#nextScene').click();await page.locator('#nextScene').click();await expect(page.locator('#sceneWhy')).toContainText('연결망 하나');await fit();await shot('mof-network-state','#mofLab .lab-grid');
  await page.goto('/learning-electromagnetic/index.html#cooper-lab');await page.locator('#superConditions').evaluate(el=>el.open=true);await expect(page.locator('#superConditions')).toContainText('임계전류');await fit();await shot('super-conditions','#superConditions');
  await page.goto('/ale-v092-fab.html');await page.waitForFunction(()=>window.__fab?.ready);await page.locator('#viewport').scrollIntoViewIfNeeded();if(await page.evaluate(()=>window.__fab.clock.playing))await page.locator('#play').click();
  // PR15 adds an independently running vacuum model. Freeze both before the idle-render assertion.
  await page.evaluate(()=>{window.__fab.vacuum.running=false;});await page.waitForTimeout(900);
  const before=await page.evaluate(()=>window.__fab.drawCount);await page.waitForTimeout(200);expect(await page.evaluate(()=>window.__fab.drawCount)).toBe(before);
  await page.locator('#bias').uncheck();await expect(page.locator('#power-note')).toContainText('실제 이온');await page.locator('#viewport').scrollIntoViewIfNeeded();await expect.poll(()=>page.evaluate(()=>window.__fab.drawCount)).toBeGreaterThan(before);
  await page.locator('#process-analysis').evaluate(el=>el.open=true);await page.locator('.process-theory').evaluate(el=>el.open=true);await expect(page.locator('.process-theory')).toContainText('자기 제한');await expect(page.locator('.process-theory')).toContainText('RIE');await fit();await shot('ale-theory','#process-analysis');
  expect(errors).toEqual([]);
});

test('platform audit memory reuse after repeated lesson navigation',async({page})=>{
  test.setTimeout(150000);await page.setViewportSize({width:1440,height:1000});await page.emulateMedia({reducedMotion:'reduce'});
  const evidence=[];
  for(let n=1;n<=3;n++){
    await page.goto('/learning-lecture'+n+'.html');
    const passes=[];
    for(let cycle=0;cycle<3;cycle++){
      for(let chapter=0;chapter<8;chapter++){
        const beforeDraws=Number(await page.locator('#viewport').getAttribute('data-draws'));
        await chooseChapter(page,'#chapterNav [data-chapter="'+chapter+'"]');await page.locator('#viewport').scrollIntoViewIfNeeded();
        await expect.poll(()=>page.locator('#viewport').getAttribute('data-draws').then(Number)).toBeGreaterThan(beforeDraws);
        await expect(page.locator('#viewport')).toHaveAttribute('data-chapter',String(chapter));
        await expect.poll(()=>page.locator('#viewport').getAttribute('data-geometry-count').then(Number)).toBeGreaterThan(0);
      }
      passes.push(await page.locator('#viewport').evaluate(el=>({geometries:Number(el.dataset.geometryCount),materials:Number(el.dataset.materialPool),batches:Number(el.dataset.instanceBatches)})));
    }
    expect(passes[2]).toEqual(passes[1]);evidence.push({course:n,passes});
  }
  require('node:fs').mkdirSync('preview/platform-audit',{recursive:true});require('node:fs').writeFileSync('preview/platform-audit/reuse.json',JSON.stringify({scope:'Three repeated default-state tours; resource counts, not heap bytes or a long-duration device guarantee',evidence},null,2));
});
