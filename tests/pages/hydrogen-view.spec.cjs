const {test,expect}=require('@playwright/test');
test('hydrogen controls stay beside the scene and lower playback reveals it without altering pause',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/learning-hydrogen/index.html#chapter-4');
 expect(await page.locator('.explanation-column').evaluate(e=>[...e.children].map(x=>x.id||x.className))).toEqual(['focusControls','driveMeaning','process-card']);
 await page.locator('#gasPressure').focus();
 expect(await page.locator('#viewport').evaluate(e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight;})).toBe(true);
 await page.goto('/learning-hydrogen/index.html#chapter-3');await page.locator('#playScene').evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));
 expect(await page.locator('#viewport').evaluate(e=>e.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);
 await page.locator('#playScene').focus();await page.keyboard.press('Enter');await expect(page.locator('#playScene')).toHaveAttribute('aria-pressed','true');
 expect(await page.locator('#viewport').evaluate(e=>{const r=e.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight;})).toBe(true);
 await expect.poll(async()=>Number(await page.locator('#sceneProgress').inputValue())).toBeGreaterThan(0);
 await page.keyboard.press('Enter');await expect(page.locator('#playScene')).toHaveAttribute('aria-pressed','false');
 const held=await page.locator('#sceneProgress').inputValue();await page.waitForTimeout(200);await expect(page.locator('#sceneProgress')).toHaveValue(held);
});
