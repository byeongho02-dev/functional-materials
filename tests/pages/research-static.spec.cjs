const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
test('standalone Research/Concept runs under a GitHub Pages prefix without development imports or remote assets', async ({ page }) => {
  const errors = [], external = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:4174/')) external.push(request.url()); });
  await page.route('**/functional-materials/ale-v092-fab.html*', route => route.fulfill({ contentType: 'text/html', body: readFileSync('ale-v092-fab.html') }));
  await page.goto('/functional-materials/ale-v092-fab.html?mode=research&software=1');
  await page.waitForFunction(() => window.__fab?.research);
  await expect(page.locator('#research-mode')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#renderer-mode')).toHaveText('SOFTWARE 3D');
  expect(await page.evaluate(() => window.__fab.research.result.metrics.epcNm)).toBeNull();
  await page.locator('#concept-mode').click(); await expect(page.locator('#play')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/functional-materials/ale-v092-fab.html');
  expect(external).toEqual([]); expect(errors).toEqual([]);
});
