// Only the two display files reviewed in PR #22 may differ from the learning
// preservation records. All model, academic-data and image locks stay exact.
const assert = require('node:assert/strict');
const proof = require('../docs/fab3d/visual-cleanup-dec07/DISPLAY-CHANGES.json');
const approved = {
  'ale-v092-fab.html': '563224730d375ee2527ad2b2f4b5a3fd13a930b1028859eb42b7dee2606ce482',
  'src/fab3d/chamber.js': '655606d0d4ec5e63ac205420b0d62f6bc3fb8d0f03a6f10f6112811dac6921d5',
};
assert.equal(proof.base, 'd2df42d3b28c456ed50ffd2b9dd01691dec6b10b');
assert.deepEqual(proof.sha256, approved);
assert.deepEqual(Object.keys(proof.before).sort(), Object.keys(approved).sort());
exports.expectedHash = (file, baselineHash) => {
  if (!Object.hasOwn(approved, file)) return baselineHash;
  assert.equal(proof.before[file], baselineHash, file + ' must start from the reviewed display bytes');
  return approved[file];
};
