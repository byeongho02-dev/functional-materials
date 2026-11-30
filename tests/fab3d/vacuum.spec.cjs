const { test, expect } = require('@playwright/test');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const screenshots = path.resolve('preview/unified-icp');
mkdirSync(screenshots, { recursive: true });
let exceptions;
test.beforeEach(async ({ page }) => {
  exceptions = []; page.on('pageerror', error => exceptions.push(error.message));
});
test.afterEach(() => expect(exceptions).toEqual([]));
async function open(page, suffix = '') {
  await page.goto('/ale-v092-fab-preview.html' + suffix);
  await page.waitForFunction(() => window.__fab?.ready);
  await page.waitForFunction(() => window.__fab.rig.transition === null);
}
const control = (page, id) => page.locator('[data-control="' + id + '"]');
const sequence = (page, name) => page.locator('[data-sequence="' + name + '"]');
async function waitSequence(page) {
  await expect.poll(() => page.evaluate(() => window.__fab.vacuum.sequence), { timeout: 20000 }).toBe(null);
}
async function cold(page) {
  const details = page.locator('details').filter({ has: page.locator('#vac-cold-reset') });
  await details.locator('summary').click(); await page.locator('#vac-cold-reset').click();
  await page.locator('#vac-speed').selectOption('20');
}

test('one workspace always presents ALE, RF, three pumps, valves, load lock and genuine 3D', async ({ page }) => {
  await open(page, '#vacuum');
  await expect(page.locator('[data-workspace]')).toHaveCount(0);
  await expect(page.locator('#viewport')).toBeVisible();
  await expect(page.locator('#stages .stage-button')).toHaveCount(4);
  await expect(page.locator('#plasma')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rotary Pump 전원', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__fab.vacuumAssembly.root.visible && ['loadlock', 'door', 'tmp', 'dry', 'rotary', 'throttle', 'sourceRF', 'sourceMatch', 'biasRF', 'gasSupply', 'pressureGauge'].every(id => window.__fab.vacuumAssembly.parts.has(id)))).toBe(true);
  expect(await page.evaluate(() => window.__fab.clock.playing && window.__fab.clock.plasmaOn)).toBe(true);
  await expect(page.locator('body')).not.toContainText(/\b(?:OES|IEDF|QMS|CSV)\b|diagnostic/i);
  await page.locator('#vac-open-diagram').click();
  await expect(page.locator('#vac-schematic [data-device]')).toHaveCount(11);
  await expect(page.locator('[data-path="roughL"]')).toHaveAttribute('data-to', 'rotary');
  await page.locator('#vac-schematic [data-device="rotary"]').focus();
  await page.keyboard.press('Enter');
  await expect(control(page, 'rotary')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => window.__fab.clock.playing && window.__fab.clock.plasmaOn)).toBe(true);
});

test('LL rotary pumpdown and vent preserve Main source, bias, process clock and TMP operation', async ({ page }) => {
  await open(page);
  await page.locator('#vac-speed').selectOption('20');
  const start = await page.evaluate(() => window.__fab.clock.cycle);
  await sequence(page, 'pumpLL').click(); await waitSequence(page);
  expect(await page.evaluate(() => {
    const f = window.__fab, m = f.vacuum;
    return m.rotaryOn && m.pressure.loadlock < 0.003 && m.tmpSpeed === 1 &&
      m.tmpOn && m.dryOn && m.valves.foreline && m.valves.gateM &&
      f.clock.playing && f.clock.plasmaOn && f.clock.biasOn;
  })).toBe(true);
  await control(page, 'gateL').click();
  await expect(control(page, 'gateL')).toHaveAttribute('aria-pressed', 'false');
  await sequence(page, 'ventLL').click(); await waitSequence(page);
  expect(await page.evaluate(() => {
    const f = window.__fab;
    return f.vacuum.pressure.loadlock > 700 && f.clock.playing && f.clock.plasmaOn && f.vacuum.tmpSpeed === 1;
  })).toBe(true);
  expect(await page.evaluate(() => window.__fab.clock.cycle)).toBeGreaterThanOrEqual(start);
});

test('Rotary alone evacuates LL while Main and Main pumps remain atmospheric and off', async ({ page }) => {
  await open(page); await cold(page);
  await sequence(page, 'pumpLL').click(); await waitSequence(page);
  expect(await page.evaluate(() => {
    const m = window.__fab.vacuum;
    return m.rotaryOn && !m.dryOn && !m.tmpOn && m.pressure.main === 760 &&
      m.pressure.foreline === 760 && m.pressure.loadlock < 0.003;
  })).toBe(true);
  await control(page, 'gateL').click();
  await expect(control(page, 'gateL')).toHaveAttribute('aria-pressed', 'false');
});

test('cold pumpdown and complete same-wafer / new-wafer transfer retain one equipment scene', async ({ page }) => {
  test.setTimeout(90000);
  await open(page); await cold(page);
  await sequence(page, 'pumpdown').click(); await waitSequence(page);
  expect(await page.evaluate(() => window.__fab.vacuum.processPermission.ok)).toBe(true);
  await page.locator('#vac-speed').selectOption('1');
  await control(page, 'gateL').click();
  // Hold the model during this interlock assertion. A slow software-rendered click
  // can otherwise land after the 2.2 s transfer has already completed legitimately.
  await page.evaluate(() => {
    document.querySelector('.app-shell').addEventListener('click', () => {
      window.__fab.vacuum.running = false;
    }, { once: true });
  });
  await page.locator('[data-transfer="loadlock"]').click();
  expect(await page.evaluate(() => window.__fab.vacuum.transfer !== null)).toBe(true);
  await control(page, 'gateL').click();
  await expect(control(page, 'gateL')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.__fab.vacuum.rejected)).toBe(true);
  await page.evaluate(() => { window.__fab.vacuum.running = true; });
  await page.locator('#vac-speed').selectOption('20');
  await expect(page.locator('#vac-wafer-location')).toContainText('W001 · Load Lock');
  await control(page, 'gateL').click();
  await sequence(page, 'ventLL').click(); await waitSequence(page);
  await page.locator('#vac-door').click();
  await page.locator('[data-wafer="unload"]').click(); await page.locator('[data-wafer="load"]').click();
  await expect(page.locator('#vac-wafer-location')).toContainText('W002 · Load Lock');
  await page.locator('#vac-door').click();
  await sequence(page, 'pumpLL').click(); await waitSequence(page);
  await control(page, 'gateL').click(); await page.locator('[data-transfer="main"]').click();
  await expect(page.locator('#vac-wafer-location')).toContainText('W002 · Main Chamber');
  await control(page, 'gateL').click();
  await expect(page.locator('#site-key')).toContainText('W002');
  expect(await page.evaluate(() => window.__fab.clock.time)).toBe(0);
  await page.locator('#plasma').check(); await page.locator('#bias').check(); await page.locator('#play').click();
  expect(await page.evaluate(() => window.__fab.clock.playing && window.__fab.clock.plasmaOn)).toBe(true);
});

for (const [width, height] of [[1366, 768], [1440, 900], [1280, 720], [1024, 768], [768, 1024], [390, 844], [360, 800]]) {
  test('unified equipment layout ' + width + 'x' + height + ', including independent-pump diagram', async ({ page }) => {
    await page.setViewportSize({ width, height }); await open(page);
    const dimensions = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight,
    }));
    expect(dimensions.width).toBeLessThanOrEqual(width + 1);
    if (width > 980) expect(dimensions.height).toBeLessThanOrEqual(height + 1);
    await page.screenshot({ path: path.join(screenshots, 'equipment-' + width + 'x' + height + '.png'), fullPage: width <= 980 });
    await page.locator('#vac-open-diagram').click();
    await expect(page.locator('#vac-schematic [data-device]')).toHaveCount(11);
    const fits = await page.locator('#vac-schematic svg').evaluate(svg => {
      const b = svg.getBoundingClientRect();
      return [...svg.querySelectorAll('[data-device]')].every(node => {
        const r = node.getBoundingClientRect();
        return r.top >= b.top && r.bottom <= b.bottom && r.left >= b.left && r.right <= b.right;
      });
    });
    expect(fits).toBe(true);
    if (width <= 390) {
      const labelsClear = await page.locator('#vac-schematic').evaluate(svg => {
        const titles = [...svg.querySelectorAll('.vac-vessel .vac-diagram-title')].map(e => e.getBoundingClientRect());
        return ['ventM', 'ventL'].every(id => {
          const r = svg.querySelector('[data-device="' + id + '"] text').getBoundingClientRect();
          return titles.every(t => r.right <= t.left || r.left >= t.right || r.bottom <= t.top || r.top >= t.bottom);
        });
      });
      expect(labelsClear).toBe(true);
    }
    await page.screenshot({ path: path.join(screenshots, 'diagram-' + width + 'x' + height + '.png') });
    await page.keyboard.press('Escape');
    await expect(page.locator('#viewport')).toBeVisible();
  });
}

test('software fallback retains full equipment, rotary controls and coupled process state', async ({ page, browser }) => {
  test.setTimeout(90000);
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) { return /webgl/i.test(type) ? null : original.call(this, type, ...args); };
  });
  await open(page);
  await expect(page.locator('#fallback-note')).toBeVisible();
  expect(await page.evaluate(() => window.__fab.mode)).toBe('software');
  await control(page, 'rotary').click();
  await control(page, 'roughL').click();
  await expect(control(page, 'roughL')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.__fab.clock.plasmaOn)).toBe(true);
  // Verify the live controls first, then hold still for CPU-rendered captures.
  await page.evaluate(() => { window.__fab.clock.playing = false; window.__fab.vacuum.running = false; });
  await page.locator('#cutaway').uncheck(); await page.locator('#cutaway').check();
  await page.screenshot({ path: path.join(screenshots, 'software-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(screenshots, 'software-mobile.png'), fullPage: true });
  writeFileSync(path.join(screenshots, 'runtime.json'), JSON.stringify({ browser: browser.version(),
    observedSoftwareFPS: await page.locator('#fps').textContent(), pageExceptions: exceptions,
    note: 'CPU projection fallback. Geometry captures pause the model after checking live controls; not a GPU performance guarantee.' }, null, 2) + '\n');
});
