const {chooseChapter}=require('./learning-nav.cjs');
const {test,expect}=require('@playwright/test');
const {mkdirSync}=require('node:fs');
const folder='preview/learning-style';
mkdirSync(folder,{recursive:true});
const lessons=[
 ['lecture1','/learning-lecture1.html','#lectureLab'],
 ['lecture2','/learning-lecture2.html','#lectureLab'],
 ['lecture3','/learning-lecture3.html','#lectureLab'],
 ['hydrogen','/learning-hydrogen/index.html','#hydrogenLearning'],
 ['mof','/learning-mof/index.html','#mofLearning'],
 ['hcp','/learning-hcp.html','body'],
];
for(const[width,height]of[[1440,1000],[768,1024],[390,844],[360,800]]){
 test('electromagnetic learning style across the hub and all lessons at '+width,async({page})=>{
  test.setTimeout(240000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width,height});await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/learning-electromagnetic/index.html');
  const reference=await page.locator('#materialsLab').evaluate(e=>({background:getComputedStyle(e).backgroundColor,accent:getComputedStyle(e).getPropertyValue('--lab-cyan').trim()}));
  if(width===1440)await page.screenshot({path:folder+'/reference-electromagnetic.png',fullPage:true});
  await page.goto('/#learning');
  await expect(page.locator('#themeGrid .theme')).toHaveCount(6);
  await expect(page.locator('header .brand')).toHaveAttribute('href','#learning');
  await expect(page.locator('#learning h1')).toContainText('눈으로 배우는');
  expect(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor)).toBe(reference.background);
  const fit=async()=>{
   const sizes=await page.evaluate(()=>({width:innerWidth,document:document.documentElement.scrollWidth}));
   expect(sizes.document,page.url()).toBeLessThanOrEqual(sizes.width+1);
   const clipped=await page.locator('button:visible').evaluateAll(es=>es.filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>e.textContent));
   expect(clipped,page.url()).toEqual([]);
  };
  await fit();await page.screenshot({path:folder+'/hub-'+width+'.png',fullPage:true});
  const links=await page.locator('#themeGrid .theme').evaluateAll(es=>es.map(a=>a.getAttribute('href')));
  expect(links).toEqual(['#theme-fundamentals','#theme-biomaterials','#theme-sma','learning-hydrogen/index.html','#theme-nano','learning-mof/index.html']);
  for(const[name,url,root]of lessons){
   await page.goto(url);
   await expect(page.locator('body')).toHaveClass(/materials-lab-page/);
   expect(await page.locator(root).evaluate(e=>getComputedStyle(e).backgroundColor),name).toBe(reference.background);
   expect(await page.locator('body').evaluate(e=>parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
   await expect(page.locator('.ml-brand-mark')).toBeVisible();
   expect(await page.locator(root).evaluate(e=>getComputedStyle(e).getPropertyValue('--ml-accent').trim()),name).toBe(reference.accent);
   if(name.startsWith('lecture')){
    const nav=await page.locator('.outline').boundingBox(),hero=await page.locator('.course-hero').boundingBox();
    expect(nav.y).toBeGreaterThanOrEqual(hero.y+hero.height-1);
    await expect(page.locator('#chapterNav button')).toHaveCount(8);
    await chooseChapter(page,'#chapterNav [data-chapter="1"]');
    await expect(page.locator('#viewport')).toHaveAttribute('data-chapter','1');
   }else if(name==='hydrogen'){
    await chooseChapter(page,'#chapterNav [data-chapter="1"]');
    await expect(page.locator('#chapterTitle')).not.toBeEmpty();
   }else if(name==='mof'){
    await page.locator('[data-focus="node"]').click();
    await expect(page.locator('#viewport')).toHaveAttribute('data-atom-count','23');
   }else{
    await page.locator('[data-layer="B"]').click();
    await expect(page.locator('[data-layer="B"]')).toHaveClass(/active/);
   }
   await fit();
   await page.screenshot({path:folder+'/'+name+'-'+width+'.png',fullPage:true});
  }
  expect(errors).toEqual([]);
 });
}
