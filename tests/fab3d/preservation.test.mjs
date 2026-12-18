import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import exam from '../approved-exam.cjs';
const root = new URL('../../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('docs/fab3d/precision-review/PRESERVATION.json', root)));
const reading = JSON.parse(readFileSync(new URL('docs/materials-ux-dec04/LEARNING-CHANGES.json', root)));
test('all six learning themes match PR18 or the explicitly reviewed reading revision', () => {
  assert.equal(manifest.base, '918264212e8e196409dba2322be53754fc96dd43');
  assert.ok(Object.keys(manifest.learning).length > 50);
  for (const [file, expected] of Object.entries(manifest.learning)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(file, root))).digest('hex'), exam.expectedHash(file, reading.files[file]?.after || expected), file);
  }
});
test('reading revisions cannot override a model, source image, original theory or ALE lock', () => {
  const locked = JSON.parse(readFileSync(new URL('docs/materials-ux-dec04/PRESERVATION.json', root)));
  assert.equal(reading.base, manifest.base);
  assert.equal(Object.keys(reading.files).length, 19);
  for (const [file, revision] of Object.entries(reading.files)) {
    assert.ok(Object.hasOwn(manifest.learning, file), file);
    assert.ok(!Object.hasOwn(locked.sha256, file), file);
    assert.equal(revision.before, manifest.learning[file], file);
    assert.match(revision.after, /^[a-f0-9]{64}$/);
    assert.notEqual(revision.after, revision.before, file);
  }
  assert.deepEqual(Object.keys(reading.added), ['learning-shared/reading.js']);
  for (const [file, expected] of Object.entries(reading.added)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(file, root))).digest('hex'), expected, file);
  }
});
test('reaction equations, clock, vacuum dynamics and interlocks remain the PR18 implementation', () => {
  for (const [file, expected] of Object.entries(manifest.science)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL(file, root))).digest('hex'), expected, file);
  }
});
