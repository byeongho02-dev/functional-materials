const {chooseChapter}=require('./learning-nav.cjs');
const {test,expect}=require('@playwright/test');
const {mkdirSync}=require('node:fs');
const folder='preview/group-a';mkdirSync(folder,{recursive:true});
for(const [width,height]of [[1440,1000],[390,844]]){
 test('Group A teaching flow and controls remain connected at '+width,async({page})=>{
  test.setTimeout(240000);const errors=[],bad=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push(r.url());});
  await page.setViewportSize({width,height});await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/learning-electromagnetic/index.html');
  const reference=await page.locator('#materialsLab').evaluate(e=>({background:getComputedStyle(e).backgroundColor,accent:getComputedStyle(e).getPropertyValue('--lab-cyan').trim()}));
  if(width===1440)await page.screenshot({path:folder+'/reference-electromagnetic.png',fullPage:true});
  for(let course=1;course<=3;course++){
   await page.goto('/learning-lecture'+course+'.html');
   await expect(page.locator('#lectureLab')).toHaveAttribute('data-initialized','true');
   expect(await page.locator('#lectureLab').evaluate(e=>getComputedStyle(e).backgroundColor)).toBe(reference.background);
   expect(await page.locator('body').evaluate(e=>getComputedStyle(e).getPropertyValue('--ml-accent').trim())).toBe(reference.accent);
   for(let chapter=0;chapter<8;chapter++){
    await chooseChapter(page,'#chapterNav [data-chapter="'+chapter+'"]');
    await expect(page.locator('#viewport')).toHaveAttribute('data-chapter',String(chapter));
    await expect(page.locator('#lessonTerms dt')).toHaveCount(2);const compact=await page.evaluate(({course,chapter})=>MaterialsGroupA.courses[course].lessons[chapter].reading,{course,chapter});await expect(page.locator('#principleChain li')).toHaveCount(compact.flow.length);expect(compact.flow.length).toBeGreaterThanOrEqual(compact.kind==='compare'?2:3);await expect(page.locator('#fullPrincipleChain li')).toHaveCount(3);
    for(const id of ['courseGoal','lessonNeed','experimentTask','lessonApplication','explainPrompt','explainExample'])await expect(page.locator('#'+id)).not.toBeEmpty();
    const order=await page.locator('#chapterKey,.story-principle,.lab-grid,.ml-cause-effect,.story-application,.reading-recap,#theoryDetails').evaluateAll(es=>es.map(e=>({y:e.getBoundingClientRect().y,b:e.getBoundingClientRect().bottom})));
    for(let i=1;i<order.length;i++)expect(order[i].y).toBeGreaterThanOrEqual(order[i-1].b-1);
    await expect(page.locator('.stage-heading #experimentTask')).toBeVisible();
    expect(await page.locator('#experimentTask').evaluate(e=>parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   }
   const selected=course===1?3:course===2?0:3;
   await chooseChapter(page,'#chapterNav [data-chapter="'+selected+'"]');
   await page.locator('#theoryDetails > summary').click();await page.locator('#lessonComparison > summary').click();await expect(page.locator('#comparisonTable')).toBeVisible();
   expect(await page.locator('#comparisonTable tbody tr').count()).toBe(course===1?3:2);
   await page.locator('#lessonComparison > summary').click();
   await page.locator('.reading-recap > summary').click();await page.locator('.story-tellback > details > summary').click();await expect(page.locator('#explainExample')).toBeVisible();await page.locator('.reading-recap > summary').click();
   if(course===1){
    await page.locator('#lessonComparison > summary').click();await page.locator('#input-structure').selectOption('FCC');await expect(page.locator('#lessonComparison')).toHaveJSProperty('open',true);await page.locator('#lessonComparison > summary').click();
    for(const [type,count]of [['BCC','8'],['FCC','12'],['HCP','12']]){await page.locator('#input-structure').selectOption(type);await expect(page.locator('#viewport')).toHaveAttribute('data-neighbors',count);await expect(page.locator('#stateLine')).toContainText(type);}
    const full=Number(await page.locator('#viewport').getAttribute('data-parts'));
    await page.locator('#input-layers').selectOption('B');expect(Number(await page.locator('#viewport').getAttribute('data-parts'))).toBeLessThan(full);await expect(page.locator('#observation')).toContainText('B층만');
    await page.locator('#input-layers').selectOption('all');await page.locator('#viewport').scrollIntoViewIfNeeded();
    await page.locator('.lab-grid').screenshot({path:folder+'/hcp-'+width+'.png'});
    await page.locator('#input-structure').selectOption('BCC');await page.locator('.lab-grid').screenshot({path:folder+'/bcc-'+width+'.png'});
    await page.locator('#input-structure').selectOption('FCC');await page.locator('.lab-grid').screenshot({path:folder+'/fcc-'+width+'.png'});
    await chooseChapter(page,'#chapterNav [data-chapter="1"]');await expect(page.locator('#viewport')).not.toHaveAttribute('data-neighbors',/./);
    await chooseChapter(page,'#chapterNav [data-chapter="3"]');await page.locator('#input-structure').selectOption('HCP');
   }else if(course===2){
    await expect(page.locator('#observation')).toContainText('산화피막');await page.screenshot({path:folder+'/ti-surface-'+width+'.png',fullPage:true});
    await chooseChapter(page,'#chapterNav [data-chapter="2"]');await page.locator('#input-ratio').focus();await page.keyboard.press('End');await expect(page.locator('#observation')).toContainText('12.00배');
   }else{
    await page.locator('#input-mode').selectOption('superelastic');await page.locator('#input-load').focus();await page.keyboard.press('End');await page.keyboard.press('Home');await expect(page.locator('#stateLine')).toContainText('오스테나이트');
   }
   await page.locator('#viewport').scrollIntoViewIfNeeded();
   await expect(page.locator('#viewport')).toHaveAttribute('data-renderer','webgl');
   await page.screenshot({path:folder+'/lecture'+course+'-'+width+'.png',fullPage:true});
   if(!await page.locator('#theoryDetails').evaluate(e=>e.open))await page.locator('#theoryDetails > summary').click();await expect(page.locator('#lessonSources')).toBeVisible();await expect(page.locator('#lessonSources')).not.toBeEmpty();
   expect(await page.locator('button:visible').evaluateAll(es=>es.filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.textContent))).toEqual([]);
  }
  expect(errors).toEqual([]);expect(bad).toEqual([]);
 });
}
test('HCP layer exploration also works in the existing software 3D fallback',async({page})=>{
 await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return /webgl/.test(type)?null:get.call(this,type,...args);};});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/learning-lecture1.html#chapter-4');await page.locator('#input-structure').selectOption('HCP');await page.locator('#viewport').scrollIntoViewIfNeeded();
 await expect(page.locator('#viewport')).toHaveAttribute('data-renderer','svg');await expect(page.locator('#fallbackScene')).toBeVisible();
 for(const layer of ['A','B','all']){await page.locator('#input-layers').selectOption(layer);await expect(page.locator('#viewport')).toHaveAttribute('data-neighbors','12');await expect.poll(()=>page.locator('#fallbackScene circle,#fallbackScene ellipse').count()).toBeGreaterThan(0);}
 await page.locator('#input-cutaway').check();await page.locator('.lab-grid').screenshot({path:folder+'/hcp-software.png'});expect(errors).toEqual([]);
});
