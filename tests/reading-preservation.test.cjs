const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),crypto=require('node:crypto');
const {expectedHash}=require('./approved-ale-display.cjs');
const research=require('./approved-research-foundation.cjs');
test('reading locks preserve models/data/images and only permit the separately approved ALE display bytes',()=>{
  const proof=require('../docs/materials-ux-dec04/PRESERVATION.json');
  const revision=proof.reviewed_test_revision;
  assert.equal(revision.path,'tests/fab3d/preservation.test.mjs');
  assert.equal(revision.before,proof.sha256[revision.path]);
  assert.notEqual(revision.after,revision.before);
  for(const [file,hash]of Object.entries(proof.sha256))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),research.expectedHash(file,expectedHash(file,file===revision.path?revision.after:hash)),file);
  const page=fs.readFileSync('learning-hcp.html','utf8'),scripts=[...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].filter(m=>!/^<script[^>]*\bsrc=/.test(m[0]));
  assert.deepEqual(scripts.map(m=>crypto.createHash('sha256').update(m[1]).digest('hex')),require('../docs/materials-ux-dec04/HCP-SCRIPTS.json').sha256);
});
