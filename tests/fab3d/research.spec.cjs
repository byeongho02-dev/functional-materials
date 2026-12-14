const { test, expect } = require('@playwright/test');
const { mkdirSync, readFileSync } = require('node:fs');
const captures = 'preview/ale-research-phase1';
mkdirSync(captures, { recursive: true });
async function open(page, query = '') {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/ale-v092-fab-preview.html' + query);
  await page.waitForFunction(() => window.__fab?.research);
  return errors;
}

test('Concept remains default with original controls, one clock and no research panels in its initial DOM', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#concept-mode')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#research-conditions')).toHaveCount(0);
  await expect(page.locator('#play')).toBeVisible(); await expect(page.locator('#reset')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/\b(?:OES|IEDF|QMS|CSV)\b|diagnostic/i);
  expect(await page.evaluate(() => window.__fab.chamber.parts.size)).toBe(12);
  expect(errors).toEqual([]);
});
test('mode round-trip retains Concept time, recipe, exact events, surface and playing/paused state', async ({ page }) => {
  const errors = await open(page);
  const proof = await page.evaluate(() => {
    const f = window.__fab, before = f.clock.snapshot(), playing = f.clock.playing;
    f.research.setMode('research');
    const paused = f.clock.snapshot();
    f.research.setMode('research'); // repeated activation must not overwrite saved playing state
    f.research.setMode('concept');
    const resumed = f.clock.snapshot();
    return { before, paused, resumed, playing, playingAfter: f.clock.playing };
  });
  expect(proof.paused).toEqual(proof.before); expect(proof.resumed).toEqual(proof.before);
  expect(proof.playingAfter).toBe(proof.playing);
  if (await page.evaluate(() => window.__fab.clock.playing)) await page.locator('#play').click();
  await page.locator('#research-mode').click();
  const paused = await page.evaluate(() => window.__fab.clock.snapshot());
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.__fab.clock.snapshot())).toEqual(paused);
  await page.locator('#research-reset').click();
  expect(await page.evaluate(() => window.__fab.clock.snapshot())).toEqual(paused);
  await page.locator('#concept-mode').click();
  expect(await page.evaluate(() => window.__fab.clock.playing)).toBe(false);
  await expect(page.locator('#play')).toBeVisible(); expect(errors).toEqual([]);
});
test('Research validates physical units, preserves zero/30s and never infers eV or flux from W/V', async ({ page }) => {
  const errors = await open(page, '?mode=research');
  await page.locator('#research-biasVoltageV').fill('-24');
  await page.locator('#research-adsorptionTimeS').fill('30');
  await page.locator('#research-purge1TimeS').fill('0');
  await page.locator('#research-activationTimeS').fill('0');
  await page.locator('#research-purge2TimeS').fill('0');
  await page.locator('#research-cycleCount').fill('0');
  await page.locator('.research-advanced > summary').click();
  await page.locator('#research-sourcePowerW').fill('300');
  await page.locator('#research-biasPowerW').fill('5');
  await page.locator('#research-ionFluxCm2S').fill('0');
  const result = await page.evaluate(() => window.__fab.research.result);
  expect(result.recipe.adsorptionTimeS).toBe(30); expect(result.recipe.cycleCount).toBe(0);
  expect(result.recipe.biasVoltageV).toBe(-24); expect(result.recipe.biasPowerW).toBe(5);
  expect(result.plasma.ionFluxCm2S).toBe(0); expect(result.plasma.radicalFluxCm2S).toBeNull();
  expect(result.plasma.ionEnergyEv).toBeNull(); expect(result.predictionEnabled).toBe(false);
  await expect(page.locator('#research-validation')).toContainText('Missing 0개');
  await page.locator('#research-adsorptionTimeS').fill('NaN');
  await expect(page.locator('#research-adsorptionTimeS')).toHaveAttribute('aria-invalid', 'true');
  expect(await page.evaluate(() => window.__fab.research.result.recipe.adsorptionTimeS)).toBeNull();
  await expect(page.locator('#research-run')).toBeDisabled();
  expect(errors).toEqual([]);
});
test('Research pauses a pending vacuum sequence and restores its prior running state without changing its physics', async ({ page }) => {
  const errors = await open(page, '?software=1');
  const paused = await page.evaluate(() => {
    const f = window.__fab; f.vacuum.startSequence('pumpLL'); f.research.setMode('research');
    return f.vacuum.snapshot();
  });
  await expect(page.locator('#vac-open-diagram')).toBeDisabled();
  await page.waitForTimeout(350);
  expect(await page.evaluate(() => window.__fab.vacuum.snapshot())).toEqual(paused);
  const restored = await page.evaluate(() => { const f = window.__fab; f.research.setMode('concept'); return { running: f.vacuum.running, state: f.vacuum.snapshot() }; });
  expect(restored.running).toBe(true); expect(restored.state).toEqual(paused);
  await expect(page.locator('#vac-open-diagram')).toBeEnabled();
  await expect.poll(() => page.evaluate(() => window.__fab.vacuum.time)).toBeGreaterThan(paused.time);
  expect(await page.evaluate(() => { const f = window.__fab; f.vacuum.running = false; f.research.setMode('research'); f.research.setMode('concept'); return f.vacuum.running; })).toBe(false);
  expect(errors).toEqual([]);
});
test('all five Research sections show unavailable results and provenance without invented plots', async ({ page }) => {
  const errors = await open(page, '?mode=research');
  await expect(page.locator('#research-results [data-research-metric]')).toHaveCount(6);
  for (const metric of await page.locator('#research-results [data-research-metric]').all()) await expect(metric).toHaveText('N/A');
  await expect(page.locator('#research-comparison')).toContainText('데이터셋 없음');
  expect(await page.locator('#research-comparison canvas, #research-comparison svg').count()).toBe(0);
  await page.locator('#research-model-info > summary').click();
  await expect(page.locator('#research-references > details')).toHaveCount(13);
  await expect(page.locator('#research-model-info')).toContainText('Assumed parameter');
  await page.locator('[data-reference-id="kang2025"] > summary').click();
  await expect(page.locator('[data-reference-id="kang2025"]')).toContainText('이성질체');
  await expect(page.locator('[data-reference-id="kang2025"]')).toContainText('Figure 4');
  await page.locator('#research-material').selectOption('SiO2');
  await page.locator('#research-gas').selectOption('C4H2F6-iso');
  expect((await page.evaluate(() => window.__fab.research.result)).model.calibrated).toBe(false);
  await expect(page.locator('#research-run')).toBeDisabled(); expect(errors).toEqual([]);
});
test('JSON download preserves conditions/units/reference levels locally and never puts values in URL/storage/network', async ({ page }) => {
  const errors = await open(page, '?software=1#vacuum');
  const external = []; page.on('request', request => { if (/^https?:/.test(request.url())) external.push(request.url()); });
  await page.locator('#research-mode').click();
  await page.locator('#research-biasVoltageV').fill('7');
  await page.locator('#research-adsorptionTimeS').fill('30');
  const event = page.waitForEvent('download'); await page.locator('#research-export').click();
  const download = await event; const data = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(data.result.recipe.biasVoltageV).toBe(7); expect(data.result.recipe.adsorptionTimeS).toBe(30);
  expect(data.result.plasma.ionEnergyEv).toBeNull(); expect(data.result.units.inputs.biasVoltageV).toBe('V');
  expect(data.references).toHaveLength(13); expect(data.datasets).toEqual([]); expect(data.calibration).toBeNull();
  expect(data.referenceVerificationLevels).toContain('Full-text verified'); expect(data.dataKinds).toContain('Experimental data');
  const url = new URL(page.url()); expect(url.searchParams.get('mode')).toBe('research'); expect(url.searchParams.get('software')).toBe('1');
  expect(url.searchParams.has('biasVoltageV')).toBe(false); expect(url.hash).toBe('#vacuum');
  expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({ local: 0, session: 0 });
  expect(external).toEqual([]); expect(errors).toEqual([]);
});
for (const [width, height] of [[1440, 900], [1366, 768], [1280, 720], [390, 844]]) {
  test(`Concept/Research fit ${width}×${height} with existing responsive stack and usable camera`, async ({ page }) => {
    await page.setViewportSize({ width, height }); const errors = await open(page);
    await page.evaluate(() => { const c = window.__fab.clock; c.playing = false; c.reset(); c.advanceTo(2); });
    await page.screenshot({ path: `${captures}/concept-${width}x${height}.png`, fullPage: true });
    await page.locator('#research-mode').click();
    await page.screenshot({ path: `${captures}/research-${width}x${height}.png`, fullPage: true });
    const layout = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight,
      viewer: document.querySelector('.viewer-panel').getBoundingClientRect().top,
      conditions: document.querySelector('#research-conditions').getBoundingClientRect().top,
      results: document.querySelector('#research-results').getBoundingClientRect().top }));
    expect(layout.width).toBeLessThanOrEqual(width + 1);
    if (width > 980) expect(layout.height).toBeLessThanOrEqual(height + 1);
    else { expect(layout.conditions).toBeGreaterThan(layout.viewer); expect(layout.results).toBeGreaterThan(layout.conditions); }
    await page.locator('[data-view="top"]').click();
    await expect(page.locator('[data-view="top"]')).toHaveAttribute('aria-pressed', 'true');
    expect(errors).toEqual([]);
  });
}
test('WebGL unavailable still provides interactive software 3D and safe Research/Concept return', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return /^webgl/.test(type) ? null : original.call(this, type, ...args);
    };
  });
  const errors = await open(page, '?mode=research');
  await expect(page.locator('#renderer-mode')).toHaveText('SOFTWARE 3D');
  await expect(page.locator('#fallback-note')).toBeVisible();
  await page.locator('[data-view="front"]').click(); await page.locator('#cutaway').uncheck();
  expect(await page.evaluate(() => window.__fab.chamber.state.cutaway)).toBe(false);
  await page.locator('#concept-mode').click(); await expect(page.locator('#play')).toBeVisible();
  expect(errors).toEqual([]);
});
