const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),crypto=require('node:crypto');
const {expectedHash}=require('./approved-ale-display.cjs');
const research=require('./approved-research-foundation.cjs');
test('visual-learning retains all 99 reviewed locks with the separately approved ALE display revision',()=>{
 const proof=require('../docs/materials-visual-dec07/PRESERVATION.json');
 assert.equal(proof.base,'9116ceb347821e5162de2419542fa2c87ce4aa79');
 assert.equal(Object.keys(proof.sha256).length,99);
 for(const [file,hash]of Object.entries(proof.sha256))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),research.expectedHash(file,expectedHash(file,hash)),file);
 const scripts=[...fs.readFileSync('learning-hcp.html','utf8').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].filter(m=>!/^<script[^>]*\bsrc=/.test(m[0]));
 assert.deepEqual(scripts.map(m=>crypto.createHash('sha256').update(m[1]).digest('hex')),require('../docs/materials-ux-dec04/HCP-SCRIPTS.json').sha256);
 const before=require('../docs/materials-visual-dec07/PR20-UI-REVISION.json');
 assert.equal(Object.keys(before.files).length,19);
});
