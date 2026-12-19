// Phase 1 permits only the mode hook/styles/generated page and explicit guard/CI
// wiring. No Concept physics, 3D, vacuum, legacy or learning implementation override.
const assert = require('node:assert/strict');
const exam = require('./approved-exam.cjs');
const proof = require('../docs/ale-research-phase1/CHANGES.json');
const allowed = ['AGENTS.md', '.github/workflows/validate-fab-preview.yml', 'ale-v092-fab.html',
  'src/fab3d/main.js', 'src/fab3d/style.css', 'tests/applications.test.cjs',
  'tests/reading-preservation.test.cjs', 'tests/visual-preservation.test.cjs', 'tests/fab3d/visual-cleanup.test.mjs'];
assert.equal(proof.base, '6e9890c4af6f520b6209205b4f6380ed30bc47bb');
assert.deepEqual(Object.keys(proof.files).sort(), allowed.sort());
exports.expectedHash = (file, baselineHash) => {
  if (!Object.hasOwn(proof.files, file)) return exam.expectedHash(file, baselineHash);
  assert.equal(proof.files[file].before, baselineHash, file + ' must start from the main reviewed bytes');
  return exam.expectedHash(file, proof.files[file].after);
};
