const {test,expect}=require('@playwright/test');
const {chooseChapter}=require('./learning-nav.cjs');
const {createHash}=require('node:crypto');
for(const width of [1440,390])test('visual meanings follow existing crystal, load, phase and MOF outputs at '+width,async({page})=>{
 test.setTimeout(180000);await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/learning-lecture1.html#chapter-4');
 for(const [structure,neighbors,packing]of [['BCC','8개','68.0%'],['FCC','12개','74.0%'],['HCP','12개','74.0%']]){
  await page.locator('#input-structure').selectOption(structure);
  await expect(page.locator('#readingResults')).toBeVisible();await expect(page.locator('#readingResults dt').nth(0)).toContainText('배위수');
  await expect(page.locator('#readingResults dd').nth(0)).toHaveText(neighbors);await expect(page.locator('#readingResults dd').nth(1)).toHaveText(packing);
  await expect(page.locator('.meaning-bar > span')).toHaveAttribute('data-value',String(parseFloat(packing)));
  if(structure!=='BCC'){await expect(page.locator('.stacking-comparison .is-current')).toContainText(structure);await expect(page.locator('.stacking-comparison p').nth(0)).toContainText('ABCABC');await expect(page.locator('.stacking-comparison p').nth(1)).toContainText('ABABAB');}
  await page.locator('#input-representation').selectOption('spacefill');await expect(page.locator('#readingResults dd').nth(0)).toHaveText(neighbors);
 }
 await expect(page.locator('#metrics')).toHaveCount(1);
 await chooseChapter(page,'button[data-chapter="1"]');await expect(page.locator('#readingResults')).toBeHidden();await expect(page.locator('#metricsHome #metrics')).toHaveCount(1);
 await page.goto('/learning-lecture2.html#chapter-3');
 for(const key of ['Home','End']){
  await page.locator('#input-ratio').focus();await page.keyboard.press(key);
  const result=await page.locator('#readingResults').evaluate(el=>({values:[...el.querySelectorAll('dd')].slice(0,2).map(e=>parseFloat(e.textContent)),bar:[...el.querySelectorAll('.meaning-bar span')].map(e=>Number(e.dataset.value))}));
  for(let i=0;i<2;i++)expect(result.bar[i]).toBeCloseTo(result.values[i],0);expect(result.bar[0]+result.bar[1]).toBeCloseTo(100,8);
 }
 await expect(page.locator('#resultMeaning')).toContainText('k=EA/L');await expect(page.locator('#resultMeaning')).toContainText('같은 변위');
 await page.goto('/learning-lecture3.html#chapter-7');
 await page.locator('#input-temperature').focus();await page.keyboard.press('End');await page.locator('#input-constrained').check();
 await expect(page.locator('#resultMeaning')).toContainText('고정 구속');
 const phase=await page.locator('#readingResults').evaluate(el=>({text:[...el.querySelectorAll('dd')].slice(0,2).map(e=>parseFloat(e.textContent)),bar:[...el.querySelectorAll('.meaning-bar span')].map(e=>Number(e.dataset.value))}));expect(phase.bar).toEqual(phase.text);
 await chooseChapter(page,'button[data-chapter="3"]');await page.locator('#input-mode').selectOption('superelastic');await page.locator('#input-temperature').focus();await page.keyboard.press('Home');await expect(page.locator('#resultMeaning')).toContainText('초탄성 범위 밖');
 await page.goto('/learning-mof/index.html');
 for(const [part,word]of [['node','마디'],['linker','링커'],['pore','기공']]){await page.locator('button[data-focus="'+part+'"]').click();await expect(page.locator('#chapterControls .core-facts .is-current dt')).toContainText(word);await expect(page.locator('#sceneTitle')).toContainText(word);}
 await page.locator('button[data-focus="framework"]').click();await expect(page.locator('#chapterControls .is-current')).toHaveCount(0);
 await page.locator('#advancedTopics > summary').click();await chooseChapter(page,'button[data-chapter="7"]');await page.locator('#gasOptions > summary').click();await page.locator('#gasSize').focus();await page.keyboard.press('End');await expect(page.locator('.adsorption-meaning')).toContainText('입구보다 커');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
});
test('mobile native chapter menu supports keyboard and restores desktop navigation',async({page})=>{
 await page.setViewportSize({width:390,height:1000});await page.emulateMedia({reducedMotion:'reduce'});
 for(const url of ['/learning-lecture1.html','/learning-hydrogen/index.html']){
  await page.goto(url);await expect(page.locator('#chapterPicker')).toHaveJSProperty('open',false);
  await expect(page.locator('#chapterNav button')).toHaveCount(8);await expect(page.locator('#chapterPickerCurrent')).toContainText('1 / 8');
  const summary=page.locator('#chapterPicker > summary');await summary.focus();await page.keyboard.press('Enter');await expect(page.locator('#chapterPicker')).toHaveJSProperty('open',true);
  const next=page.locator('#chapterNav button[data-chapter="1"]');await next.focus();await page.keyboard.press('Enter');await expect(page.locator('#chapterPicker')).toHaveJSProperty('open',false);await expect(summary).toBeFocused();await expect(page.locator('#chapterPickerCurrent')).toContainText('2 / 8');
  await page.setViewportSize({width:1440,height:1000});await expect(page.locator('#chapterPicker')).toHaveJSProperty('open',true);for(const button of await page.locator('#chapterNav button').all())await expect(button).toBeVisible();await page.setViewportSize({width:390,height:1000});
 }
});
test('PCT meaning labels preserve the exact reviewed curves and current points',async({page})=>{
 test.setTimeout(90000);await page.setViewportSize({width:1440,height:1000});await page.emulateMedia({reducedMotion:'reduce'});
 const baseline=require('../../docs/materials-visual-dec07/PCT-BASELINE.json');
 for(const [i,row]of baseline.rows.entries()){
  await page.goto('/learning-hydrogen/index.html#chapter-5');
  for(const [id,value]of [['gasTemperature',row.temperature],['composition',row.composition]])await page.locator('#'+id).evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},value);
  await page.locator('[data-branch="'+row.branch+'"]').click();
  await expect.poll(async()=>{const a=await page.locator('#curve-absorption').getAttribute('d'),b=await page.locator('#curve-desorption').getAttribute('d');return createHash('sha256').update(a+'\n'+b).digest('hex');}).toBe(row.curvesSHA256);
  expect(await page.locator('#compositionPoint').evaluate(e=>[e.getAttribute('cx'),e.getAttribute('cy')])).toEqual(row.point);
  await expect(page.locator('#chartCaption')).toContainText(['α상','α + β','β상'][i]);await expect(page.locator('#pctRegions')).toContainText('고용');
 }
 await chooseChapter(page,'button[data-chapter="3"]');for(const [key,word]of [['End','열을 제거'],['Home','열 공급']]){await page.locator('#gasPressure').focus();await page.keyboard.press(key);await expect(page.locator('#driveMeaning')).toContainText(word);}
 await page.goto('/learning-electromagnetic/index.html');await expect(page.locator('#panel-emi .controls #emiFocusText')).toBeVisible();await expect(page.locator('#energyBar')).toBeVisible();
 await page.locator('#tab-meta').click();await expect(page.locator('#metaExplanation')).toBeVisible();await expect(page.locator('#panel-meta .controls #metaFocusText')).toBeVisible();
});
