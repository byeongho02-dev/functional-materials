const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const dir = 'preview/ale-reactions'; fs.mkdirSync(dir, { recursive: true });
async function open(page, software = false) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/ale-v092-fab-preview.html' + (software ? '?software' : ''));
  await page.waitForFunction(() => window.__fab?.ready);
  if (await page.evaluate(() => window.__fab.clock.playing)) await page.locator('#play').click();
  await page.evaluate(() => { window.__fab.vacuum.running = false; });
  await page.locator('#process-recipe').evaluate(e => { e.open = true; });
}
async function set(page, key, value) {
  const field = page.locator('#recipe-' + key);
  if (await field.evaluate(e => e.tagName === 'SELECT')) await field.selectOption(String(value));
  else await field.evaluate((e, v) => { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, value);
}
const metric = (page, key) => page.evaluate(k => window.__fab.clock.metrics()[k], key);
test('oxide chemistry, residual layer, energy window and all charts share the displayed recipe', async ({ page }) => {
  test.setTimeout(240000); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await open(page); await set(page, 'material', 'SiO2'); await set(page, 'gas', 'C4F8');
  await expect(page.locator('#recipe-support')).toContainText('Model B');
  await page.locator('[data-stage="purge-1"]').click();
  expect(await metric(page, 'coveragePeak')).toBe(1); expect(await metric(page, 'residualLayer')).toBeGreaterThan(0.95);
  await page.locator('#surface').scrollIntoViewIfNeeded();
  await page.locator('#surface').screenshot({ path: dir + '/oxide-modified-surface.png' });
  expect(await page.locator('#surface').evaluate(e => {
    const d = e.getContext('2d').getImageData(0, 0, e.width, e.height).data;
    let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 140 && d[i] > d[i + 1] * 1.2 && d[i + 3] > 100) red++;
    return red;
  })).toBeGreaterThan(20);
  await page.locator('#process-analysis').evaluate(e => { e.open = true; });
  for (const [regime, file] of [['low', 'incomplete'], ['window', 'ale-window'], ['high', 'sputter']]) {
    await page.locator('[data-compare-regime="' + regime + '"]').click();
    expect(await page.evaluate(() => window.__fab.clock.recipe.bias)).toBe(Number(await page.locator('#recipe-bias').inputValue()));
    if (regime === 'low') expect(await metric(page, 'modifiedRemoval')).toBe(0);
    if (regime === 'window') expect(await metric(page, 'modifiedRemoval')).toBeGreaterThan(0.9);
    if (regime === 'high') expect(await metric(page, 'unmodifiedSputter')).toBeGreaterThan(0);
    await page.locator('#process-chart').selectOption('energy');
    await page.locator('#process-chart-canvas').scrollIntoViewIfNeeded();
    await page.locator('#process-chart-canvas').screenshot({ path: dir + '/' + file + '.png' });
  }
  for (const name of ['coverage', 'cycles', 'depth', 'layers', 'halves']) {
    await page.locator('#process-chart').selectOption(name);
    await page.locator('#process-chart-canvas').screenshot({ path: dir + '/chart-' + name + '.png' });
  }
  await set(page, 'adsorption', 8); await set(page, 'removal', 0.5);
  await page.locator('[data-compare-regime="window"]').click();
  expect(await metric(page, 'residualLayer')).toBeGreaterThan(1);
  await page.locator('#process-chart').selectOption('layers');
  await page.locator('#process-chart-canvas').screenshot({ path: dir + '/oxide-residual-layer.png' });
  await page.locator('#process-recipe').evaluate(e => { e.open = false; });
  await page.locator('#viewport').scrollIntoViewIfNeeded();
  await page.screenshot({ path: dir + '/desktop-recipe-surface-analysis.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('Source and Bias switches preserve the distinction between neutrals, bulk ions and directed removal', async ({ page }) => {
  test.setTimeout(120000); const errors = []; page.on('pageerror', e => errors.push(e.message)); await open(page);
  await page.locator('#bias').uncheck();
  await page.evaluate(() => { window.__fab.clock.seekStage(2); window.__fab.clock.advanceTo(7.2); });
  await expect.poll(() => page.evaluate(() => window.__fab.particles.some(p => p.kind === 'ion' && p.bulk))).toBe(true);
  expect(await metric(page, 'epc')).toBe(0);
  await expect(page.locator('#power-note')).toContainText('자연 쉬스');
  await page.locator('#plasma').uncheck();
  await page.evaluate(() => { window.__fab.clock.seekStage(0); window.__fab.clock.advanceTo(3); });
  await expect.poll(() => page.evaluate(() => window.__fab.particles.length > 0 && window.__fab.particles.every(p => p.kind === 'molecule'))).toBe(true);
  await page.locator('[data-process-view="plasma"]').click();
  await page.locator('#surface').screenshot({ path: dir + '/source-off-neutral-transport.png' });
  await page.locator('#plasma').check(); await page.locator('#bias').check();
  await set(page, 'adsorption', 0.5); await set(page, 'purge1', 0.25); await set(page, 'removal', 0.5); await set(page, 'purge2', 0.25); await set(page, 'cycles', 1);
  await page.locator('#play').click();
  await expect.poll(() => page.evaluate(() => window.__fab.clock.finished), { timeout: 20000 }).toBe(true);
  expect(await page.evaluate(() => window.__fab.clock.history.length)).toBe(1);
  await expect(page.locator('#cycle-duration')).toContainText('1.50');
  await expect(page.locator('#play')).toHaveAttribute('aria-label', '공정 재생');
  expect(errors).toEqual([]);
});

test('unsupported research pairs show structure and no numerical EPC while machine controls remain available', async ({ page }) => {
  test.setTimeout(120000); const errors = []; page.on('pageerror', e => errors.push(e.message)); await open(page);
  await set(page, 'material', 'Si3N4'); await set(page, 'gas', 'BF3');
  await expect(page.locator('#recipe-support')).toContainText('미지원');
  await expect(page.locator('#recipe-structure')).toContainText('탄소 오염');
  await page.locator('#process-analysis').evaluate(e => { e.open = true; });
  expect(await metric(page, 'epc')).toBe(null);
  await expect(page.locator('[data-metric="epc"]')).toHaveText('—');
  await page.locator('#play').click(); await expect(page.locator('#vac-message')).toContainText('미지원');
  expect(await page.evaluate(() => window.__fab.vacuum.dryOn && window.__fab.vacuum.tmpOn)).toBe(true);
  for (const gas of ['isoC4H2F6', 'EC4H2F6', 'ZC4H2F6', 'CHF3', 'C4F6', 'O2', 'Ar']) {
    await set(page, 'gas', gas); expect(await metric(page, 'epc')).toBe(null);
  }
  await page.locator('#recipe-defaults').click(); await expect(page.locator('#recipe-support')).toContainText('Model A');
  expect(errors).toEqual([]);
});

test('mobile software view keeps both new principle views, stepping and recipe controls usable', async ({ page }) => {
  test.setTimeout(180000); const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 }); await open(page, true);
  await expect(page.locator('#renderer-mode')).toHaveText('SOFTWARE 3D');
  await set(page, 'material', 'SiO2'); await set(page, 'gas', 'C4F8');
  await page.locator('[data-process-view="plasma"]').click();
  const before = await page.evaluate(() => window.__fab.clock.time);
  await page.locator('#process-next-event').click();
  expect(await page.evaluate(() => window.__fab.clock.time)).toBeGreaterThan(before);
  await page.locator('#surface').screenshot({ path: dir + '/mobile-plasma-path.png' });
  await page.locator('[data-process-view="surface"]').click();
  await set(page, 'pressure', 3);
  expect(await metric(page, 'meanFreePathRelative')).toBeCloseTo(1 / 3);
  await page.locator('[data-stage="purge-1"]').click();
  await page.locator('#surface').screenshot({ path: dir + '/mobile-oxide-surface.png' });
  await page.locator('#process-analysis').evaluate(e => { e.open = true; });
  await page.locator('#process-chart').selectOption('energy'); await page.locator('#process-chart-canvas').scrollIntoViewIfNeeded();
  await page.locator('#process-chart-canvas').screenshot({ path: dir + '/mobile-energy-window.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: dir + '/mobile-recipe-surface-analysis.png', fullPage: true });
  expect(errors).toEqual([]);
});
