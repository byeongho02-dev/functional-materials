import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import research from '../approved-research-foundation.cjs';
const read = path => readFileSync(new URL('../../' + path, import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const proof = JSON.parse(read('docs/ale-research-phase1/PRESERVATION.json'));
const changes = JSON.parse(read('docs/ale-research-phase1/CHANGES.json'));

test('Phase 1 preserves every baseline source, learning page, asset and historical document outside nine explicit revisions', () => {
  assert.equal(proof.base, changes.base); assert.ok(Object.keys(proof.sha256).length > 200);
  for (const [file, hash] of Object.entries(proof.sha256)) assert.equal(digest(read(file)), research.expectedHash(file, hash), file);
  for (const essential of ['ale.html', 'sim-model.js', 'app.js', 'ale-v092-fab-preview.html',
    'src/fab3d/chamber.js', 'src/fab3d/process.js', 'src/fab3d/recipe.js', 'src/fab3d/vacuum-model.js',
    'src/fab3d/vacuum-geometry.js', 'src/fab3d/software.js', 'src/fab3d/plasma.js', 'src/fab3d/surface.js',
    'tests/approved-ale-display.cjs', 'learning-electromagnetic/index.html', 'learning-lecture1.html', 'index.html', 'package-lock.json']) {
    assert.ok(proof.sha256[essential], essential); assert.ok(!changes.files[essential], essential + ' has no exception');
  }
});
test('Research mode styles append to the complete existing Concept stylesheet', () => {
  const css = read('src/fab3d/style.css'); const baselineBytes = changes.files['src/fab3d/style.css'].beforeBytes;
  assert.equal(digest(css.subarray(0, baselineBytes)), changes.files['src/fab3d/style.css'].before);
});
