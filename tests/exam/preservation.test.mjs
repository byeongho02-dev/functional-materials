import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import exam from '../approved-exam.cjs';
const read=file=>readFileSync(new URL('../../'+file,import.meta.url));
test('exam changes retain every main learning, ALE, model, asset and historical file except the exact reviewed integration and authentication dependency revisions',()=>{
  const baseline=JSON.parse(read('docs/exam/BASELINE.json'));
  assert.equal(baseline.base,'93b8bbf3993cbaf2321ebd8ef7cc2466370fa6d1');
  assert.ok(Object.keys(baseline.sha256).length>200);
  for(const [file,hash] of Object.entries(baseline.sha256))assert.equal(createHash('sha256').update(read(file)).digest('hex'),exam.expectedHash(file,hash),file);
  for(const path of ['ale-v092-fab.html','learning-mof/app.js','learning-electromagnetic/cooper-pair.js','learning-scenes/model1.js','learning-scenes/model2.js','learning-scenes/model3.js','learning-hydrogen/model.js']){
    assert.ok(baseline.sha256[path]);assert.ok(!JSON.parse(read('docs/exam/CHANGES.json')).files[path]);
  }
});
