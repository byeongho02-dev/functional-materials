// Repeatable, real browser captures. No synthetic images or OEM artwork.
const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2] || 'docs/fab3d/precision-review/screenshots/before');
const base = process.env.FAB_CAPTURE_URL || 'http://127.0.0.1:4186';
const poses = [
  ['01-front', [0, 1, 20], [-0.4, -0.3, 0], false],
  ['02-side', [19, 1, 0], [0.1, -0.3, 0], false],
  ['03-tmp-exhaust', [7.1, -0.2, 7.3], [2.5, -2.05, -0.55], true],
  ['04-chamber-cutaway', [6.6, 3.9, 8], [0, 0.9, 0], true],
  ['05-loadlock-transfer', [-5.2, 2.2, 6.6], [-3.3, 0.45, 0], true],
  ['06-coil-rf', [6.7, 6.5, 6], [1.4, 2.7, -0.8], true],
  ['07-plasma-sheath', [4.2, 2.6, 6.1], [0, 1.2, 0], true],
];
(async () => {
  fs.mkdirSync(root, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.FAB_CHROMIUM_PATH || '/usr/bin/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-webgl'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base + '/ale-v092-fab-preview.html');
  await page.waitForFunction(() => window.__fab?.ready);
  await page.locator('#play').click();
  await page.evaluate(() => { window.__fab.clock.playing = false; window.__fab.vacuum.running = false; });
  const records = [];
  for (const [name, position, target, cutaway] of poses) {
    if (name.includes('transfer')) {
      await page.locator('#plasma').uncheck(); await page.locator('#bias').uncheck();
      await page.evaluate(() => {
        const v = window.__fab.vacuum; v.processPowered = false;
        // Equal-pressure fixture followed by the real, interlocked transfer command.
        v.pressure.loadlock = v.pressure.main; v.command('gateL', true);
        if (!v.startTransfer('loadlock').ok) throw new Error(v.message);
        v.transfer.progress = 0.55;
      });
    } else if (name.includes('coil')) {
      await page.evaluate(() => { const v = window.__fab.vacuum; v.transfer = null; v.waferLocation = 'main'; v.command('gateL', false); });
      await page.locator('#plasma').check(); await page.locator('#bias').check();
    }
    await page.locator('#cutaway').setChecked(cutaway);
    await page.locator('#transparent').setChecked(name.includes('plasma'));
    await page.evaluate(({ position, target, name }) => {
      const f = window.__fab;
      f.clock.seekStage(name.includes('plasma') ? 2 : 1);
      if (name.includes('plasma')) f.clock.advanceTo(7.2);
      f.rig.setPose('review', position, target, false);
    }, { position, target, name });
    await page.waitForFunction(() => window.__fab.rig.transition === null);
    await page.locator('#viewport').screenshot({ path: path.join(root, name + '.png'), animations: 'disabled' });
    records.push({ name, position, target, cutaway, ...(await page.evaluate(() => ({ mode: window.__fab.mode, clock: window.__fab.clock.time, waferTravel: window.__fab.vacuum.waferTravel }))) });
  }
  await page.locator('#process-recipe').evaluate(e => { e.open = true; });
  await page.locator('#recipe-material').selectOption('SiO2');
  await page.locator('#recipe-gas').selectOption('C4F8');
  await page.locator('[data-process-view="surface"]').click();
  await page.locator('[data-stage="purge-1"]').click();
  await page.locator('#surface').screenshot({ path: path.join(root, '08-surface-reaction.png') });
  const report = { baseURL: base, viewport: { width: 1440, height: 1000 }, chromium: browser.version(), records, errors };
  fs.writeFileSync(path.join(root, 'capture.json'), JSON.stringify(report, null, 2));
  await browser.close();
  if (errors.length) throw new Error(errors.join('\n'));
  process.stdout.write(JSON.stringify({ folder: root, captures: 8, pageExceptions: errors.length }) + '\n');
})().catch(e => { process.stderr.write(e.stack + '\n'); process.exitCode = 1; });
