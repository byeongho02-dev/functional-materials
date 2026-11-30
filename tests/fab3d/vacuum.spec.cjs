const { test, expect } = require('@playwright/test');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const screenshots = path.resolve('preview/vacuum');
mkdirSync(screenshots, { recursive: true });
let exceptions;
test.beforeEach(async ({ page }) => {
  exceptions = [];
  page.on('pageerror', error => exceptions.push(error.message));
});
test.afterEach(() => expect(exceptions).toEqual([]));
async function open(page, suffix = '#vacuum') {
  await page.goto('/ale-v092-fab-preview.html' + suffix);
  await page.waitForFunction(() => window.__fab?.ready);
  await expect(page.locator('#vacuum-workspace')).toBeVisible();
}
const control = (page, id) => page.locator('[data-control="' + id + '"]');
const sequence = (page, name) => page.locator('[data-sequence="' + name + '"]');
async function waitSequence(page) {
  await expect.poll(() => page.evaluate(() => window.__fab.vacuum.sequence), { timeout: 20000 }).toBe(null);
}
async function pumpdown(page) {
  await page.locator('#vac-cold-reset').click();
  await page.locator('#vac-speed').selectOption('20');
  await sequence(page, 'pumpdown').click(); await waitSequence(page);
}

test('vacuum workspace stops ALE power and shares pump/valve state between diagram and controls', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => {
    const f = window.__fab;
    return !f.clock.playing && !f.clock.plasmaOn && !f.clock.biasOn && f.workspace === 'vacuum';
  })).toBe(true);
  await expect(page.locator('#vac-schematic [data-device]')).toHaveCount(10);
  await expect(page.locator('body')).not.toContainText(/\b(?:OES|IEDF|QMS|CSV)\b|diagnostic/i);
  await control(page, 'ventM').click();
  await expect(page.locator('#vac-message')).toHaveClass(/rejected/);
  await expect(control(page, 'ventM')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#vac-schematic [data-device="gateM"]').focus();
  await page.keyboard.press('Enter');
  await expect(control(page, 'gateM')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#vac-schematic [data-device="gateM"]')).toHaveAttribute('aria-pressed', 'false');
  await control(page, 'ventM').click();
  await expect(control(page, 'ventM')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate(() => window.__fab.vacuum.pressure.main)).toBeGreaterThan(1);
  await page.locator('[data-workspace="chamber"]').click();
  await expect(page.locator('#viewport')).toBeVisible();
  await page.locator('#plasma').click();
  await expect(page.locator('#plasma')).not.toBeChecked();
  await page.locator('#play').click();
  expect(await page.evaluate(() => window.__fab.clock.playing)).toBe(false);
});

test('actual buttons complete atmospheric pumpdown, unloading, loading and return of a new wafer', async ({ page }) => {
  test.setTimeout(90000);
  await open(page); await pumpdown(page);
  expect(await page.evaluate(() => window.__fab.vacuum.processPermission.ok)).toBe(true);
  await page.locator('#vac-speed').selectOption('1');
  await control(page, 'gateL').click();
  await page.locator('[data-transfer="loadlock"]').click();
  await control(page, 'gateL').click();
  await expect(page.locator('#vac-message')).toContainText('이송이 끝난');
  await expect(control(page, 'gateL')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#vac-speed').selectOption('20');
  await expect(page.locator('#vac-wafer-location')).toContainText('W001 · Load Lock');
  await control(page, 'gateL').click();
  await sequence(page, 'ventLL').click(); await waitSequence(page);
  await page.locator('#vac-door').click();
  await page.locator('[data-wafer="unload"]').click();
  await expect(page.locator('#vac-wafer-location')).toContainText('외부');
  await page.locator('[data-wafer="load"]').click();
  await expect(page.locator('#vac-wafer-location')).toContainText('W002 · Load Lock');
  await page.locator('#vac-door').click();
  await sequence(page, 'pumpLL').click(); await waitSequence(page);
  await control(page, 'gateL').click();
  await page.locator('[data-transfer="main"]').click();
  await expect(page.locator('#vac-wafer-location')).toContainText('W002 · Main Chamber');
  await control(page, 'gateL').click();
  expect(await page.evaluate(() => window.__fab.vacuum.processPermission.ok)).toBe(true);
  await page.locator('[data-workspace="chamber"]').click();
  await expect(page.locator('#site-key')).toContainText('W002');
  expect(await page.evaluate(() => window.__fab.clock.time)).toBe(0);
  await page.locator('#plasma').check(); await page.locator('#bias').check();
  await page.locator('#play').click();
  expect(await page.evaluate(() => window.__fab.clock.playing && window.__fab.clock.plasmaOn)).toBe(true);
});

test('additional equipment has real 3D geometry, follows valves, orbits and restores the chamber view', async ({ page, browser }) => {
  await open(page);
  const original = await page.evaluate(() => window.__fab.camera.position.toArray());
  await page.locator('[data-equipment-view="3d"]').click();
  await page.waitForFunction(() => window.__fab.rig.transition === null);
  expect(await page.evaluate(() => {
    const a = window.__fab.vacuumAssembly;
    return a.parts.size === 13 && a.root.visible && [...a.parts.values()].every(g => {
      let found = false; g.traverse(n => { if (n.isMesh && n.geometry.attributes.position.count > 0) found = true; }); return found;
    });
  })).toBe(true);
  await page.locator('#vac-cutaway').uncheck();
  expect(await page.evaluate(() => window.__fab.chamber.state.cutaway)).toBe(false);
  await page.locator('#vac-cutaway').check();
  await page.locator('#vac-door').click();
  await expect.poll(() => page.evaluate(() => window.__fab.vacuumAssembly.actuators.get('door').rotation.x)).toBe(-Math.PI / 2);
  await page.locator('#vac-door').click();
  await page.screenshot({ path: path.join(screenshots, 'equipment-3d-1440x900.png') });
  const rect = await page.locator('#viewport').boundingBox();
  const before = await page.evaluate(() => window.__fab.camera.position.toArray());
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down(); await page.mouse.move(rect.x + rect.width / 2 + 70, rect.y + rect.height / 2 + 20, { steps: 6 }); await page.mouse.up();
  expect(await page.evaluate(() => window.__fab.camera.position.toArray())).not.toEqual(before);
  await expect.poll(() => page.locator('#fps').textContent()).not.toBe('0');
  writeFileSync(path.join(screenshots, 'render-report.json'), JSON.stringify({
    browser: browser.version(),
    ...(await page.evaluate(() => ({
      mode: window.__fab.mode, observedFPS: document.getElementById('fps').textContent,
      drawCalls: window.__fab.renderer.info.render.calls, triangles: window.__fab.renderer.info.render.triangles,
      userAgent: navigator.userAgent,
    }))),
    note: 'Observed software-rasterized Chromium, not a real GPU performance guarantee.',
  }, null, 2) + '\n');
  await page.locator('[data-workspace="chamber"]').click();
  await page.waitForFunction(() => window.__fab.rig.transition === null);
  expect(await page.evaluate(() => window.__fab.vacuumAssembly.root.visible)).toBe(false);
  const restored = await page.evaluate(() => window.__fab.camera.position.toArray());
  restored.forEach((value, i) => expect(value).toBeCloseTo(original[i], 6));
  await expect(page.locator('.part-row')).toHaveCount(12);
});

for (const [width, height] of [[1366, 768], [1440, 900], [1280, 720], [1024, 768], [768, 1024], [390, 844], [360, 800]]) {
  test('vacuum layout ' + width + 'x' + height + ' stays usable and produces a browser capture', async ({ page }) => {
    await page.setViewportSize({ width, height }); await open(page);
    await expect(page.locator('#vac-schematic svg')).toBeVisible();
    const layout = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight,
      diagram: document.querySelector('.vac-diagram-panel').getBoundingClientRect().toJSON(),
      controls: document.querySelector('.vac-control-panel').getBoundingClientRect().toJSON(),
      state: document.querySelector('.vac-state-panel').getBoundingClientRect().toJSON(),
    }));
    expect(layout.width).toBeLessThanOrEqual(width + 1);
    if (width > 1180) expect(layout.height).toBeLessThanOrEqual(height + 1);
    else {
      expect(layout.controls.top).toBeGreaterThan(layout.diagram.bottom - 1);
      expect(layout.state.top).toBeGreaterThan(layout.controls.bottom - 1);
    }
    const symbolsFit = await page.locator('#vac-schematic svg').evaluate(svg => {
      const b = svg.getBoundingClientRect();
      return [...svg.querySelectorAll('[data-device]')].every(node => {
        const r = node.getBoundingClientRect();
        return r.top >= b.top && r.bottom <= b.bottom && r.left >= b.left && r.right <= b.right;
      });
    });
    expect(symbolsFit).toBe(true);
    await page.screenshot({ path: path.join(screenshots, 'schematic-' + width + 'x' + height + '.png'), fullPage: width < 641 });
  });
}

test('WebGL-unavailable environment retains diagram controls and interactive software equipment geometry', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) { return /webgl/i.test(type) ? null : original.call(this, type, ...args); };
  });
  await open(page);
  await control(page, 'gateM').click();
  await expect(control(page, 'gateM')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('[data-equipment-view="3d"]').click();
  await expect(page.locator('#fallback-note')).toBeVisible();
  await page.waitForFunction(() => window.__fab.rig.transition === null);
  await page.screenshot({ path: path.join(screenshots, 'equipment-software-1440x900.png') });
  expect(await page.evaluate(() => window.__fab.mode)).toBe('software');
  await page.locator('#vac-cutaway').uncheck(); await page.locator('#vac-cutaway').check();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(screenshots, 'equipment-software-390x844.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
