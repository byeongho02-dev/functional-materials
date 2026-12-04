import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('docs/fab3d/precision-review/PRESERVATION.json', root)));
test('all six learning themes, homepage and shared assets retain the reviewed PR18 bytes', () => {
  assert.equal(manifest.base, '918264212e8e196409dba2322be53754fc96dd43');
  assert.ok(Object.keys(manifest.learning).length > 50);
  for (const [file, expected] of Object.entries(manifest.learning)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(file, root))).digest('hex'), expected, file);
  }
});
test('reaction equations, clock, vacuum dynamics and interlocks remain the PR18 implementation', () => {
  for (const [file, expected] of Object.entries(manifest.science)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(file, root))).digest('hex'), expected, file);
  }
});
