const { test, expect } = require('@playwright/test');

for (const software of [false, true]) test(`cleaned geometry retains component controls and transparent/cutaway views in ${software ? 'software' : 'WebGL'}`, async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/ale-v092-fab-preview.html' + (software ? '?software' : ''));
  await page.waitForFunction(() => window.__fab?.ready);
  await expect(page.locator('#renderer-mode')).toContainText(software ? 'SOFTWARE 3D' : 'WEBGL');
  if (await page.evaluate(() => window.__fab.clock.playing)) await page.locator('#play').click();
  await page.evaluate(() => { window.__fab.vacuum.running = false; });
  await page.locator('#parts-list').evaluate(list => {
    for (let p = list.parentElement; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
  });
  const snapshot = await page.evaluate(() => JSON.stringify(window.__fab.clock.snapshot()));
  await page.locator('.part-row[data-part="exhaust"] button').click();
  await expect(page.locator('#part-title')).toHaveText('Exhaust annulus');
  expect(await page.evaluate(() => window.__fab.chamber.parts.get('exhaust').children.some(n => n.isMesh && n.userData.selected))).toBe(true);
  await page.getByRole('checkbox', { name: 'Exhaust annulus 표시', exact: true }).uncheck();
  expect(await page.evaluate(() => window.__fab.chamber.parts.get('exhaust').visible)).toBe(false);
  await page.getByRole('checkbox', { name: 'Exhaust annulus 표시', exact: true }).check();
  await page.locator('#transparent').check(); await page.locator('#cutaway').uncheck();
  await page.locator('#explode').fill('50');
  expect(await page.evaluate(() => window.__fab.chamber.state)).toEqual({ cutaway: false, transparent: true, exploded: 0.5 });
  await page.locator('#explode').fill('0'); await page.locator('#transparent').uncheck(); await page.locator('#cutaway').check();
  await page.locator('[data-view="wafer"]').click();
  await page.waitForFunction(() => window.__fab.rig.transition === null);
  expect(await page.evaluate(() => { let count = 0; window.__fab.chamber.parts.get('wafer').traverse(n => { if (n.isLine) count++; }); return count; })).toBe(0);
  expect(await page.evaluate(() => JSON.stringify(window.__fab.clock.snapshot()))).toBe(snapshot);
  expect(errors).toEqual([]);
});
