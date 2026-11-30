const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const folder='preview/equipment-layout';fs.mkdirSync(folder,{recursive:true});
async function open(page, software=false){
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/ale-v092-fab-preview.html'+(software?'?software':''));
  await page.waitForFunction(()=>window.__fab?.ready);
  await page.waitForFunction(()=>window.__fab.rig.transition===null);
  await page.evaluate(()=>{window.__fab.clock.playing=false;window.__fab.vacuum.running=false;});
}
for(const software of [false,true])test('lower TMP and equipment connections remain visible in front, side and cutaway '+(software?'software':'WebGL'),async({page})=>{
  test.setTimeout(180000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1440,height:1000});await open(page,software);
  for(const view of ['orbit','front','side']){
    await page.locator('[data-view="'+view+'"]').click();await page.waitForFunction(()=>window.__fab.rig.transition===null);
    const bounds=await page.evaluate(()=>{
      const {camera,equipmentLayout:l}=window.__fab;
      camera.updateMatrixWorld(true);
      return [l.tmpBody,[2,-3.36,0],l.throttle,l.gateM,l.outlet].map(p=>camera.position.clone().set(...p).project(camera).toArray());
    });
    expect(bounds.every(p=>Math.abs(p[0])<.95&&Math.abs(p[1])<.95&&p[2]>-1&&p[2]<1),JSON.stringify({view,bounds})).toBe(true);
    for(const cutaway of [false,true]){
      await page.locator('#cutaway').setChecked(cutaway);
      await page.screenshot({path:folder+'/'+(software?'software':'webgl')+'-'+view+'-'+(cutaway?'cutaway':'solid')+'.png'});
    }
  }
  await page.locator('#transparent').check();
  expect(await page.evaluate(()=>{let found=0,ok=true;window.__fab.vacuumAssembly.parts.get('tmp').traverse(n=>{if(n.isMesh&&n.userData.clip){found++;ok&&=n.material.transparent&&!n.material.depthWrite;}});return found>0&&ok;})).toBe(true);
  await page.locator('#structure-options').evaluate(e=>e.open=true);await page.locator('#explode').fill('100');await page.locator('#explode').fill('0');
  await page.locator('#equipment-select').selectOption('tmp');await expect(page.locator('#part-description')).toContainText('TV → GV-M → TMP');
  await page.locator('#equipment-select').selectOption('sourceRF');await expect(page.locator('#part-description')).toContainText('매칭 네트워크');
  expect(errors).toEqual([]);
});

test('TV control shares model, geometry and schematic state while preserving isolation interlocks',async({page})=>{
  test.setTimeout(90000);const errors=[];page.on('pageerror',e=>errors.push(e.message));await open(page);
  const fill=async value=>page.locator('#vac-throttle').evaluate((e,v)=>{e.value=String(v);e.dispatchEvent(new Event('input',{bubbles:true}));},value);
  await fill(35);await expect(page.locator('#vac-throttle-value')).toHaveText('35%');
  await expect.poll(()=>page.evaluate(()=>window.__fab.vacuumAssembly.actuators.get('throttle').rotation.z)).toBeCloseTo(.35*Math.PI/2);
  await page.locator('#vac-open-diagram').click();await expect(page.locator('[data-throttle-symbol]')).toContainText('35%');await page.keyboard.press('Escape');
  const cycle=await page.evaluate(()=>window.__fab.clock.cycle);await fill(0);
  await expect.poll(()=>page.evaluate(()=>window.__fab.clock.playing||window.__fab.clock.plasmaOn||window.__fab.clock.biasOn)).toBe(false);
  await expect(page.locator('#power-note')).toContainText('TV');
  await page.locator('#vac-tmp').click();await expect(page.locator('#vac-message')).toContainText('GV-M');
  expect(await page.evaluate(()=>window.__fab.vacuum.tmpOn&&window.__fab.vacuum.dryOn&&window.__fab.vacuum.valves.foreline)).toBe(true);
  expect(await page.evaluate(()=>window.__fab.clock.cycle)).toBeGreaterThanOrEqual(cycle);
  await fill(100);await expect(page.locator('#vac-throttle-value')).toHaveText('100%');
  expect(await page.evaluate(()=>window.__fab.vacuum.processPermission.ok)).toBe(true);
  await expect(page.locator('#power-note')).toContainText('Source OFF');
  await page.evaluate(()=>window.__fab.vacuum.running=true);await page.locator('#vac-speed').selectOption('20');await page.locator('[data-sequence="pumpLL"]').click();
  await expect.poll(()=>page.evaluate(()=>window.__fab.vacuum.sequence),{timeout:20000}).toBe(null);
  expect(await page.evaluate(()=>window.__fab.vacuum.pressure.loadlock<.003&&window.__fab.vacuum.tmpSpeed===1)).toBe(true);
  expect(errors).toEqual([]);
});
