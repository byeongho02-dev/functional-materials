const {chooseChapter}=require('./learning-nav.cjs');
const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const folder='preview/materials-quality';fs.mkdirSync(folder,{recursive:true});
for(const width of [1440,390])test('real case images, part mapping and existing models at '+width,async({page})=>{
  test.setTimeout(180000);await page.setViewportSize({width,height:1000});await page.emulateMedia({reducedMotion:'reduce'});
  const errors=[],bad=[],external=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)bad.push(r.url());});
  page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4174/')&&!r.url().startsWith('data:'))external.push(r.url());});
  for(const [id,url]of [['bio','/learning-lecture2.html'],['steel','/learning-lecture1.html#chapter-4'],['sma','/learning-lecture3.html'],['hydrogen','/learning-hydrogen/index.html'],['mof','/learning-mof/index.html']]){
    await page.goto(url);const card=page.locator('.ml-real-case:not([hidden])');await expect(card).toHaveCount(1);
    await card.scrollIntoViewIfNeeded();await expect(card.locator('img')).toHaveJSProperty('complete',true);
    expect(await card.locator('img').evaluate(e=>e.naturalWidth)).toBeGreaterThan(300);
    await expect(card.locator('.ml-case-credit a')).toHaveCount(3);await card.locator('details summary').click();await expect(card.locator('details')).toHaveJSProperty('open',true);
    expect(await card.locator('button:visible').evaluateAll(es=>es.filter(e=>e.getBoundingClientRect().height<44).map(e=>e.textContent))).toEqual([]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:folder+'/'+id+'-'+width+'.png',fullPage:true});
    if(id==='bio'){
      await card.getByRole('button',{name:'2. 임플란트 줄기',exact:true}).click();
      await card.getByRole('button',{name:'줄기의 하중 분담을 3D에서 보기'}).click();
      await expect(page.locator('#viewport')).toHaveAttribute('data-chapter','2');
      await expect(page.locator('#objectSelect')).toHaveValue('implant-member');await expect(page.locator('#viewport')).toBeFocused();
      await page.locator('.ml-case-marker[aria-label="주변 대퇴골"]').click();
      await page.getByRole('button',{name:'뼈가 받는 힘을 3D에서 보기'}).click();await expect(page.locator('#objectSelect')).toHaveValue('bone-member');
      await chooseChapter(page,'#chapterNav [data-chapter="1"]');await expect(page.locator('.ml-real-case')).toBeHidden();
    }
    if(id==='steel'){
      for(const structure of ['BCC','FCC','HCP']){
        await page.locator('#input-structure').selectOption(structure);
        await page.locator('#input-representation').selectOption('spacefill');
        await expect(page.locator('#mechanism')).toContainText('맞닿습니다');
        await page.locator('#viewport').focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('+');await page.keyboard.press('Enter');
        await expect(page.locator('#selectionTitle')).not.toContainText('구성 요소를 선택');
      }
      await page.locator('#viewOptions').evaluate(e=>{e.open=true});await page.locator('#resetScene').click();await expect(page.locator('#input-representation')).toHaveValue('connections');
    }
    if(id==='hydrogen'){
      for(const [method,file]of [['liquid','liquid-hydrogen-delivery.jpg'],['hydride','nimh-battery.jpg'],['compressed','compressed-hydrogen.jpg']]){
        await page.locator('#focusControls [data-method="'+method+'"]').click();
        await expect(card.locator('img')).toHaveAttribute('src',new RegExp(file));
        await expect(page.locator('#viewport')).toHaveAttribute('data-hydrogen-count','12');
        if(method!=='hydride')await expect(page.locator('#viewport')).toHaveAttribute('data-molecule-bonds','6');
      }
    }
  }
  await page.goto('/learning-electromagnetic/index.html');
  for(const topic of ['emi','super','meta']){
    await page.locator('#tab-'+topic).click();const card=page.locator('#panel-'+topic+' .ml-real-case');
    await card.scrollIntoViewIfNeeded();await expect(card.locator('img')).toHaveJSProperty('complete',true);
    expect(await card.locator('img').evaluate(e=>e.naturalWidth)).toBeGreaterThan(300);
    if(topic==='super'){
      await card.getByRole('button',{name:'쌍 형성 → 결맞음 → 지속 전류 보기'}).click();await expect(page.locator('#cooper-lab')).toBeFocused();
      await expect(page.locator('#superTemperature')).toBeAttached();
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await card.screenshot({path:folder+'/'+topic+'-'+width+'.png'});
  }
  expect(errors).toEqual([]);expect(bad).toEqual([]);expect(external).toEqual([]);
});
test('real-case links and space filling remain usable with WebGL disabled and keyboard input',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await context.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...rest){return /webgl/i.test(kind)?null:original.call(this,kind,...rest);};});
  const page=await context.newPage();await page.goto('/learning-lecture2.html');const card=page.locator('.ml-real-case');
  const button=card.getByRole('button',{name:'2. 임플란트 줄기',exact:true});await button.focus();await page.keyboard.press('Enter');
  const jump=card.getByRole('button',{name:'줄기의 하중 분담을 3D에서 보기'});await jump.focus();await page.keyboard.press('Enter');
  await expect(page.locator('#fallbackScene')).toBeVisible();await expect(page.locator('#objectSelect')).toHaveValue('implant-member');
  await page.goto('/learning-lecture1.html#chapter-4');await page.locator('#input-representation').selectOption('spacefill');await expect(page.locator('#fallbackScene')).toBeVisible();
  await page.locator('#viewport').focus();await page.keyboard.press('ArrowLeft');await page.keyboard.press('+');await page.keyboard.press('Enter');await expect(page.locator('#selectionTitle')).not.toContainText('구성 요소를 선택');
  await context.close();
});
