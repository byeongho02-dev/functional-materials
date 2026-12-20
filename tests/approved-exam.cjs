// This request adds an independent exam. Every historical manifest stays intact.
// Only these exact prior files may change; there is no model/3D/content exception.
const assert=require('node:assert/strict');
const proof=require('../docs/exam/CHANGES.json');
const allowed=['.gitignore','index.html','package.json','package-lock.json','tests/approved-research-foundation.cjs','tests/fab3d/preservation.test.mjs'];
assert.equal(proof.base,'93b8bbf3993cbaf2321ebd8ef7cc2466370fa6d1');
assert.deepEqual(Object.keys(proof.files).sort(),allowed.sort());
exports.expectedHash=(file,baselineHash)=>{
  if(!Object.hasOwn(proof.files,file))return baselineHash;
  assert.equal(proof.files[file].before,baselineHash,file+' must start from the reviewed main bytes');
  return proof.files[file].after;
};
