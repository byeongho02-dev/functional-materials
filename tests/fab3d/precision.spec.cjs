const { test, expect } = require('@playwright/test');
async function open(page, software = false) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/ale-v092-fab-preview.html' + (software ? '?software' : ''));
  await page.waitForFunction(() => window.__fab?.ready);
  if (await page.evaluate(() => window.__fab.clock.playing)) await page.locator('#play').click();
  await page.evaluate(() => { window.__fab.vacuum.running = false; });
}
test('plasma envelope stays above the wafer and below the dielectric and follows Source OFF', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message)); await open(page);
  await page.locator('[data-stage="activation"]').click();
  const bounds = await page.evaluate(() => {
    const { glow, sheath } = window.__fab.plasmaVolume;
    return [glow, sheath].map(mesh => {
      mesh.updateMatrixWorld(true); mesh.geometry.computeBoundingBox();
      const b = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
      return { bottom: b.min.y, top: b.max.y, visible: mesh.visible };
    });
  });
  expect(bounds[0].bottom).toBeGreaterThan(0.45); expect(bounds[0].top).toBeLessThan(2.36);
  expect(bounds[1].bottom).toBeGreaterThan(0.45); expect(bounds[1].top).toBeLessThan(bounds[0].bottom);
  await page.locator('#plasma').uncheck();
  await expect.poll(() => page.evaluate(() => window.__fab.plasmaVolume.glow.visible)).toBe(false);
  expect(errors).toEqual([]);
});
test('interlocked transfer lifts the displayed wafer and fork without advancing the reaction clock', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message)); await open(page);
  await page.locator('#plasma').uncheck(); await page.locator('#bias').uncheck();
  const before = await page.evaluate(() => window.__fab.clock.time);
  await page.evaluate(() => {
    const v = window.__fab.vacuum; v.pressure.loadlock = v.pressure.main;
    if (!v.command('gateL', true).ok || !v.startTransfer('loadlock').ok) throw new Error(v.message);
    v.transfer.progress = 0.5;
  });
  await expect.poll(() => page.evaluate(() => window.__fab.vacuumAssembly.wafer.position.y)).toBeCloseTo(0.075);
  expect(await page.evaluate(() => window.__fab.vacuumAssembly.wafer.position.x)).toBeCloseTo(-2.725);
  expect(await page.evaluate(() => window.__fab.vacuumAssembly.fork.visible)).toBe(true);
  expect(await page.evaluate(() => window.__fab.clock.time)).toBe(before);
  expect(await page.evaluate(() => window.__fab.vacuum.command('gateL', false).ok)).toBe(false);
  expect(errors).toEqual([]);
});
test('software projection keeps actual RF matching selection visible without changing pump or power state', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message)); await open(page, true);
  await page.locator('#structure-options').evaluate(e => { e.open = true; });
  const before = await page.evaluate(() => ({ pressure: { ...window.__fab.vacuum.pressure }, source: window.__fab.clock.plasmaOn, bias: window.__fab.clock.biasOn }));
  await page.locator('#equipment-select').selectOption('sourceMatch');
  await expect(page.locator('#part-title')).toHaveText('Source Matching Network');
  expect(await page.evaluate(() => {
    let selected = 0; window.__fab.vacuumAssembly.parts.get('sourceMatch').traverse(n => { if (n.isMesh && n.userData.selected) selected++; }); return selected;
  })).toBeGreaterThan(0);
  expect(await page.evaluate(() => ({ pressure: { ...window.__fab.vacuum.pressure }, source: window.__fab.clock.plasmaOn, bias: window.__fab.clock.biasOn }))).toEqual(before);
  expect(errors).toEqual([]);
});
