import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const require = createRequire(import.meta.url);
const { loadRegistry, validateLoaded, valueOf, axisValue } = require('../../data/benchmarks/validate.cjs');
const clone = () => structuredClone(loadRegistry());
const records = input => input.datasets.flatMap(d => d.records);

test('literature registry has 36 provenance-labelled claims, zero raw data and no enabled physical prediction', () => {
  const input = clone(); assert.deepEqual(validateLoaded(input), []);
  assert.equal(input.datasets.length, 4); assert.equal(records(input).length, 36);
  const counts = Object.fromEntries(input.catalog.dataKinds.map(k => [k, records(input).filter(r => r.dataProvenance.kind === k).length]));
  assert.deepEqual(counts, { 'Article-reported value': 18, 'Graph-extracted value': 17, 'Arithmetic-derived value': 1, 'Actual raw experimental data': 0 });
  for (const d of input.datasets) { assert.equal(d.predictionEnabled, false); assert.equal(d.runtimeConnected, false); }
  for (const r of records(input)) { assert.equal(r.measurementUncertainty, null); assert.equal(r.datasetAssignment, null); }
});
test('each scientific record retains the requested fields, source locations and model-use blocking reasons', () => {
  for (const r of records(clone())) {
    for (const key of ['referenceId', 'material', 'gasChemistry', 'location', 'recipeId', 'independentVariable',
      'measuredValue', 'unit', 'measurementUncertainty', 'extractionMethod', 'dataProvenance',
      'calibrationEligibility', 'validationEligibility', 'dataReusePermission']) assert.ok(Object.hasOwn(r, key), r.id + key);
    assert.ok(r.location.figure && r.location.page); assert.equal(r.calibrationEligibility.eligible, false);
    assert.equal(r.validationEligibility.eligible, false); assert.ok(r.calibrationEligibility.reasonCodes.length);
  }
  const input = clone();
  const reported = records(input).find(r => r.id === 'jung2023-fig4-reported-epc');
  assert.equal(reported.location.page, 5); assert.equal(reported.location.figurePage, 6);
  const iedf = input.datasets.find(d => d.referenceId === 'koo2025').recipes.find(r => r.id === 'koo2025-fig4a-iedf');
  assert.equal(iedf.unknownConditions.iedfAcquisitionTimeS, null);
  assert.ok(!iedf.conditions.some(c => c.quantity === 'activation_time'));
});
test('a Figure 5 point cannot silently inherit Figure 6 recipe conditions', () => {
  const input = clone(), d = input.datasets.find(d => d.referenceId === 'jung2023');
  d.records.find(r => r.location.figure === '5').recipeId = 'jung2023-fig6-cycle-sweep';
  assert.ok(validateLoaded(input).some(e => e.includes('figures must not be silently merged')));
});
test('Jung pressure discrepancy and missing Figure 5 conditions are retained instead of repaired', () => {
  const d = clone().datasets.find(d => d.referenceId === 'jung2023');
  const pressure = id => d.recipes.find(r => r.id === id).conditions.find(c => c.quantity === 'pressure' && c.stage === 'adsorption').value;
  assert.equal(pressure('jung2023-fig4-cyclic-30s'), 0.4); assert.equal(pressure('jung2023-fig6-cycle-sweep'), 4);
  assert.deepEqual(d.recipes.find(r => r.id === 'jung2023-fig5-time-sweep').conditions, []);
});
test('Figure 6 blue EPC uses its own Å/cycle axis; depth uses nm, with matching source marker coordinates', () => {
  const input = clone(), d = input.datasets.find(d => d.referenceId === 'jung2023');
  const epc = d.records.filter(r => r.dataProvenance.seriesId === 'jung2023-fig6-epc');
  const depth = d.records.filter(r => r.dataProvenance.seriesId === 'jung2023-fig6-depth');
  assert.deepEqual(epc.map(r => r.unit), Array(4).fill('Å/cycle'));
  assert.deepEqual(depth.map(r => r.unit), Array(4).fill('nm'));
  assert.deepEqual(epc.map(valueOf), [1.08, 1.18, 1.16, 1.13]);
  assert.deepEqual(depth.map(valueOf), [1.08, 2.27, 3.42, 4.54]);
  epc[0].unit = 'nm/cycle'; assert.ok(validateLoaded(input).some(e => e.includes('wrong plot axis')));
});
test('all 17 digitized markers are reproduced solely from reviewed axes and pixels', () => {
  const input = clone();
  for (const r of records(input).filter(r => r.extractedValue !== null)) {
    const s = input.coordinates.series.find(s => s.id === r.dataProvenance.seriesId), [x, y] = r.dataProvenance.pixel;
    assert.equal(r.independentVariable.value, axisValue(x, s.x)); assert.equal(r.extractedValue, axisValue(y, s.y));
  }
  records(input).find(r => r.extractedValue !== null).extractedValue += 0.1;
  assert.ok(validateLoaded(input).some(e => e.includes('marker/axis arithmetic mismatch')));
});
test('arithmetic 4.4 nm is not a measured independent depth and cannot combine different recipes', () => {
  const input = clone(), r = records(input).find(r => r.derivedValue !== null);
  assert.equal(r.derivedValue, 4.4); assert.equal(r.measuredValue, null); assert.equal(r.extractedValue, null);
  assert.equal(r.calibrationEligibility.eligible, false); assert.equal(r.validationEligibility.eligible, false);
  const parent = records(input).find(p => p.id === r.dataProvenance.parentRecordIds[0]);
  assert.equal(parent.recipeId, r.recipeId); assert.equal(parent.dataProvenance.splitGroupId, r.dataProvenance.splitGroupId);
  r.measuredValue = 4.4; assert.ok(validateLoaded(input).some(e => e.includes('must remain separate')));
  r.measuredValue = null; r.recipeId = 'jung2023-fig4-cyclic-30s'; r.location.figure = '4';
  assert.ok(validateLoaded(input).some(e => e.includes('arithmetic must not merge')));
});
test('Koo 60 MHz/30% contradictory claims and aggregate summaries are not multiplied into independent samples', () => {
  const d = clone().datasets.find(d => d.referenceId === 'koo2025');
  const conflict = d.records.filter(r => r.dataProvenance.conflictGroupId === 'koo2025-60mhz-duty30');
  assert.deepEqual(conflict.map(r => r.measuredValue), [1, 1.1]);
  assert.equal(conflict[0].dataProvenance.observationGroupId, conflict[1].dataProvenance.observationGroupId);
  assert.ok(conflict.every(r => !r.calibrationEligibility.eligible && !r.validationEligibility.eligible));
  const summary = d.records.find(r => r.id.endsWith('cw-duty60-summary'));
  assert.deepEqual(summary.independentVariable.values, [100, 60]);
  assert.ok(d.records.every(r => r.dataProvenance.splitGroupId === 'koo2025'));
});
test('bias V, measured RFEA peak eV, pressure and gas flow cannot be interchanged', () => {
  const input = clone();
  const r = records(input).find(r => r.independentVariable.quantity === 'bias_voltage'); r.independentVariable.unit = 'eV';
  assert.ok(validateLoaded(input).some(e => e.includes('bias is not ion energy')));
  const other = clone(), c = other.datasets.find(d => d.referenceId === 'kang2025').recipes[0].conditions.find(c => c.quantity === 'C4H2F6_pressure');
  c.unit = 'sccm'; assert.ok(validateLoaded(other).some(e => e.includes('pressure must not become sccm')));
  const peak = records(clone()).find(r => r.quantity === 'ion_energy_peak');
  assert.equal(peak.unit, 'eV'); assert.equal(peak.dataProvenance.energyBasis, 'RFEA distribution peak');
});
test('missing/nonfinite values cannot masquerade as measured zero; signed EPC remains structurally possible', () => {
  for (const value of [NaN, Infinity, '4.24', null]) {
    const input = clone(); input.datasets.find(d => d.referenceId === 'kang2025').records[0].measuredValue = value;
    assert.ok(validateLoaded(input).some(e => e.includes('finite value')));
  }
  // Mutation for schema testing only; this number is not registered as an experiment.
  const signed = clone(); signed.datasets.find(d => d.referenceId === 'kang2025').records[0].measuredValue = -0.5;
  assert.deepEqual(validateLoaded(signed), []);
});
test('unresolved candidates cannot be activated, assigned to validation or relabelled as raw experiments', () => {
  const input = clone(); records(input)[0].validationEligibility.eligible = true;
  records(input)[1].datasetAssignment = 'validation'; records(input)[2].dataProvenance.kind = 'Actual raw experimental data';
  const errors = validateLoaded(input);
  assert.ok(errors.some(e => e.includes('unsupported physical-model eligibility')));
  assert.ok(errors.some(e => e.includes('no calibration/validation assignment')));
  assert.ok(errors.some(e => e.includes('raw data unavailable')));
});
test('Vella main-ROM access, movie metadata licence, Kang isomer and XPS thickness gaps remain explicit', () => {
  const source = JSON.parse(readFileSync(new URL('../../data/benchmarks/source-review.json', import.meta.url)));
  const v = source.reviews.find(r => r.referenceId === 'vella2025');
  assert.equal(v.level, 'Abstract verified'); assert.equal(v.mainFullTextAccess.publisherHTTP, 403);
  assert.equal(v.supplements.length, 3); assert.ok(v.supplements.every(s => s.contentReviewed === false && s.files.every(f => f.name.endsWith('.mov'))));
  assert.equal(clone().datasets.find(d => d.referenceId === 'vella2025').records.length, 0);
  const k = clone().datasets.find(d => d.referenceId === 'kang2025');
  assert.ok(k.records.every(r => r.gasChemistry.includes('C4H2F6 (isomer unspecified)')));
  assert.equal(k.recipes[0].unknownConditions.residualPolymerThicknessNm, null);
});
test('all baseline runtime, existing tests, reference DB, education and source assets retain main bytes', () => {
  const proof = JSON.parse(readFileSync(new URL('../../docs/ale-research-phase2/PRESERVATION.json', import.meta.url)));
  assert.equal(proof.base, '93b8bbf3993cbaf2321ebd8ef7cc2466370fa6d1');
  assert.deepEqual(proof.allowedExistingChanges, ['data/benchmarks/README.md']); assert.ok(Object.keys(proof.sha256).length > 300);
  for (const [file, expected] of Object.entries(proof.sha256)) {
    const digest = createHash('sha256').update(readFileSync(new URL('../../' + file, import.meta.url))).digest('hex');
    assert.equal(digest, expected, file);
  }
  for (const file of ['ale.html', 'ale-v092-fab.html', 'data/references.json', 'src/fab3d/process.js', 'src/fab3d/recipe.js',
    'src/fab3d/research/physics/si-cl2-model.js', 'tests/fab3d/research.test.mjs', 'index.html', '.github/workflows/validate-fab-preview.yml']) assert.ok(proof.sha256[file], file);
});
