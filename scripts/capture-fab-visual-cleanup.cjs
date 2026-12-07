// Actual Chromium/WebGL captures at fixed camera poses and ProcessClock states.
const { chromium } = require('@playwright/test');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const folder = path.resolve(process.argv[2] || 'docs/fab3d/visual-cleanup-dec07/screenshots/before');
const base = process.env.FAB_CAPTURE_URL || 'http://127.0.0.1:4187';
const poses = [
  ['01-front', [0, 1, 20], [-0.4, -0.3, 0], false, 'body'],
  ['02-side', [19, 1, 0], [0.1, -0.3, 0], false, 'body'],
  ['03-chamber-cutaway', [6.6, 3.9, 8], [0, 0.9, 0], true, 'liner'],
  ['04-exhaust-annulus', [4.5, 2.3, 5.4], [0, -0.15, 0], true, 'exhaust'],
  ['05-wafer-esc', [3, 3.9, 4.8], [0, 0.35, 0], true, 'wafer'],
  ['06-coil-quartz', [6.7, 6.5, 6], [1.4, 2.7, -0.8], true, 'window'],
  ['07-tmp-exhaust', [7.1, -0.2, 7.3], [2.5, -2.05, -0.55], true, 'pump'],
  ['08-plasma-sheath', [4.2, 2.6, 6.1], [0, 1.2, 0], true, 'liner'],
];
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
(async () => {
  fs.mkdirSync(folder, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.FAB_CHROMIUM_PATH || '/usr/bin/chromium',
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-webgl'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(base + '/ale-v092-fab-preview.html');
    await page.waitForFunction(() => window.__fab?.ready);
    if (await page.evaluate(() => window.__fab.mode !== 'webgl')) throw new Error('Expected actual WebGL capture');
    if (await page.evaluate(() => window.__fab.clock.playing)) await page.locator('#play').click();
    await page.evaluate(() => { window.__fab.clock.playing = false; window.__fab.vacuum.running = false; });
    await page.locator('#parts-list').evaluate(list => {
      for (let p = list.parentElement; p; p = p.parentElement) if (p.tagName === 'DETAILS') p.open = true;
    });
    const records = [];
    for (const [name, position, target, cutaway, selected] of poses) {
      await page.locator(`.part-row[data-part="${selected}"] button`).click();
      await page.locator('#cutaway').setChecked(cutaway);
      await page.locator('#transparent').setChecked(name.includes('plasma'));
      await page.evaluate(({ position, target, plasma }) => {
        const f = window.__fab;
        f.clock.seekStage(plasma ? 2 : 1);
        if (plasma) f.clock.advanceTo(7.2);
        f.rig.setPose('review', position, target, false);
      }, { position, target, plasma: name.includes('plasma') });
      await page.waitForFunction(() => window.__fab.rig.transition === null);
      await page.locator('#viewport').screenshot({ path: path.join(folder, name + '.png'), animations: 'disabled' });
      const state = await page.evaluate(() => ({ mode: window.__fab.mode, time: window.__fab.clock.time,
        snapshot: window.__fab.clock.snapshot(), events: window.__fab.clock.timeline,
        waferTravel: window.__fab.vacuum.waferTravel, transparent: window.__fab.chamber.state.transparent }));
      records.push({ name, position, target, cutaway, selected, mode: state.mode, time: state.time,
        transparent: state.transparent, waferTravel: state.waferTravel,
        processSHA256: digest(state.snapshot), eventsSHA256: digest(state.events) });
    }
    await page.locator('#process-recipe').evaluate(e => { e.open = true; });
    await page.locator('#recipe-material').selectOption('SiO2');
    await page.locator('#recipe-gas').selectOption('C4F8');
    await page.locator('[data-process-view="surface"]').click();
    await page.locator('[data-stage="purge-1"]').click();
    await page.locator('#surface').screenshot({ path: path.join(folder, '09-surface-reaction.png') });
    records.push({ name: '09-surface-reaction', ...(await page.evaluate(() => ({ time: window.__fab.clock.time,
      recipe: window.__fab.clock.recipe, selectedSite: window.__fab.selectedSite }))) });
    fs.writeFileSync(path.join(folder, 'capture.json'), JSON.stringify({ viewport: { width: 1440, height: 1000 },
      chromium: browser.version(), baseURL: base, records, errors }, null, 2) + '\n');
    if (errors.length) throw new Error(errors.join('\n'));
    process.stdout.write(JSON.stringify({ folder, captures: 9, pageExceptions: 0 }) + '\n');
  } finally { await browser.close(); }
})().catch(e => { process.stderr.write(e.stack + '\n'); process.exitCode = 1; });
