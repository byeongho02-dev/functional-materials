import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { ProcessClock } from '../../src/fab3d/process.js';
import { emptyRecipe, INPUT_FIELDS, GASES } from '../../src/fab3d/research/schema.js';
import { validateRecipe, checkDatasetSeparation, nmToAngstrom, angstromToNm } from '../../src/fab3d/research/physics/validation.js';
import { createSurfaceState } from '../../src/fab3d/research/physics/surface-state.js';
import { conceptContext } from '../../src/fab3d/research/physics/plasma-adapter.js';
import { inspectResearchRecipe } from '../../src/fab3d/research/physics/cycle-solver.js';
import { referenceDatabase, referencesForModel } from '../../src/fab3d/research/references.js';
import { researchExport, serializeResearchExport } from '../../src/fab3d/research/export.js';
const require = createRequire(import.meta.url);
const { ALEEngine, estimateCoveragePct } = require('../../sim-model.js');
const fixture = JSON.parse(readFileSync(new URL('../fixtures/ale-concept-baseline.json', import.meta.url)));

test('modern Concept values, FC carry-over and site/event identities retain the main baseline', () => {
  assert.equal(fixture.base, '6e9890c4af6f520b6209205b4f6380ed30bc47bb');
  for (const entry of fixture.modern) {
    const clock = new ProcessClock(entry.recipe); clock.setPower(entry.power); clock.tick(1000);
    assert.deepEqual({ metrics: clock.metrics(), history: clock.history, elapsed: clock.elapsed, cycle: clock.cycle,
      eventStates: clock.events.map(e => [e.id, e.status]) }, entry.expected, entry.name);
  }
});
test('archived adsorption and geometric EPC remain demonstration baseline values', () => {
  assert.deepEqual([0, 1, 5, 10, 20].map(t => estimateCoveragePct(t, 0.5)), fixture.legacy.coverage);
  const engine = new ALEEngine();
  const history = [1, 2, 3].map(cycle => engine.completeCycle(engine.prepareCycle({ cycle, sourcePowerW: 300, ionEnergyEv: 50, exposureTimeS: 5 })));
  assert.deepEqual(history, fixture.legacy.history);
});
test('research input distinguishes null, explicit zero, signed bias V, bias W and ion eV without Concept clamps', () => {
  const missing = validateRecipe(emptyRecipe());
  assert.equal(missing.recipe.ionFluxCm2S, null); assert.equal(missing.complete, false);
  const provided = validateRecipe({ ...emptyRecipe(), biasPowerW: 5, biasVoltageV: -24, ionEnergyEv: 0,
    sourcePowerW: 300, adsorptionTimeS: 30, purge1TimeS: 0, activationTimeS: 0, purge2TimeS: 0, cycleCount: 0 });
  assert.equal(provided.valid, true); assert.equal(provided.complete, true);
  assert.equal(provided.recipe.adsorptionTimeS, 30); assert.equal(provided.recipe.biasVoltageV, -24);
  assert.equal(provided.recipe.biasPowerW, 5); assert.equal(provided.recipe.ionEnergyEv, 0);
});
test('invalid numbers never become missing-as-zero, NaN, Infinity, silently clamped time or fractional cycle counts', () => {
  for (const raw of [NaN, Infinity, -Infinity, 'Infinity', 'NaN', '1junk', {}, true]) {
    const v = validateRecipe({ ...emptyRecipe(), ionFluxCm2S: raw });
    assert.equal(v.valid, false); assert.equal(v.recipe.ionFluxCm2S, null);
  }
  for (const [field, raw] of [['dutyRatioPercent', 101], ['sourceRfFrequencyMHz', 0], ['temperatureC', -273.15],
    ['cycleCount', 1.5], ['cycleCount', Number.MAX_SAFE_INTEGER + 1], ['adsorptionTimeS', -1]]) {
    assert.equal(validateRecipe({ ...emptyRecipe(), [field]: raw }).valid, false, field);
  }
  assert.equal(validateRecipe({ ...emptyRecipe(), ionFluxCm2S: '  ' }).recipe.ionFluxCm2S, null);
  assert.equal(validateRecipe({ ...emptyRecipe(), radicalFluxCm2S: '0' }).recipe.radicalFluxCm2S, 0);
});
test('source W and bias V never supply unmeasured flux, energy or fluence', () => {
  const result = inspectResearchRecipe({ ...emptyRecipe(), sourcePowerW: 300, biasPowerW: 5, biasVoltageV: 7,
    ionFluxCm2S: 1e15, activationTimeS: 20 });
  assert.equal(result.plasma.radicalFluxCm2S, null); assert.equal(result.plasma.ionEnergyEv, null);
  assert.equal(result.plasma.ionFluenceCm2, null); assert.deepEqual(result.plasma.inferredQuantities, []);
  assert.equal(result.plasma.calibrated, false);
  const zero = inspectResearchRecipe({ ...emptyRecipe(), ionFluxCm2S: 0, radicalFluxCm2S: 0, activationTimeS: 0 });
  assert.equal(zero.plasma.ionFluxCm2S, 0); assert.ok(Object.values(zero.metrics).every(v => v === null));
});
test('surface contracts retain unknown initial state and reject unphysical supplied coverage or negative polymer', () => {
  assert.ok(Object.values(createSurfaceState()).every(v => v === null));
  assert.equal(createSurfaceState({ coverageFraction: 0, residualPolymerNm: 0 }).coverageFraction, 0);
  assert.equal(createSurfaceState({ coverageFraction: 1 }).coverageFraction, 1);
  for (const state of [{ coverageFraction: 1.001 }, { coverageFraction: -0.1 }, { modifiedInterfaceFraction: 2 },
    { residualPolymerNm: -1 }, { fluorocarbonLayerNm: NaN }, { substrateEtchDepthNm: Infinity }]) {
    assert.throws(() => createSurfaceState(state), RangeError);
  }
});
test('all research gases and material contracts remain gated with no fabricated cycles or coefficients', () => {
  const ids = new Set();
  for (const gas of GASES) {
    const recipe = { ...emptyRecipe(), material: gas === 'Cl2/Ar' ? 'Si' : 'SiO2', gas };
    const a = inspectResearchRecipe(recipe), b = inspectResearchRecipe(recipe);
    assert.deepEqual(a, b); assert.equal(a.predictionEnabled, false); assert.equal(a.model.implemented, false);
    assert.equal(a.model.calibrated, false); assert.deepEqual(a.model.coefficients, []); assert.deepEqual(a.cycles, []);
    assert.ok(Object.values(a.metrics).every(v => v === null)); assert.ok(!ids.has(a.model.id)); ids.add(a.model.id);
    a.model.referenceIds.length = 0;
    assert.ok(inspectResearchRecipe(recipe).model.referenceIds.length > 0, 'caller cannot mutate registry');
  }
  assert.equal(inspectResearchRecipe({ ...emptyRecipe(), material: 'Si', gas: 'C4F6' }).model, null);
});
test('Concept adapter exposes only dimensionless context without changing the real clock', () => {
  const clock = new ProcessClock(); clock.advanceTo(8); const before = clock.snapshot();
  const context = conceptContext(before);
  assert.equal(context.units, 'dimensionless'); assert.equal(context.quantitativePrediction, false);
  assert.ok(!('sourcePowerW' in context)); assert.deepEqual(clock.snapshot(), before);
});
test('standard signed length conversions are reversible arithmetic and reject nonfinite overflow', () => {
  for (const nm of [0, -2.5, 0.11, 10, 1250]) assert.ok(Math.abs(angstromToNm(nmToAngstrom(nm)) - nm) <= Number.EPSILON * Math.max(1, Math.abs(nm)));
  assert.throws(() => nmToAngstrom(Infinity), RangeError); assert.throws(() => nmToAngstrom(Number.MAX_VALUE), RangeError);
  assert.throws(() => angstromToNm(NaN), RangeError);
});
test('dataset boundary detects experiment/recipe ID overlap but does not claim implemented fitting or validation', () => {
  assert.deepEqual(checkDatasetSeparation(['recipe-a'], ['recipe-a', 'recipe-b']).overlap, ['recipe-a']);
  assert.equal(checkDatasetSeparation(['recipe-a'], ['recipe-b']).valid, true);
  assert.equal(checkDatasetSeparation([''], ['recipe-b']).valid, false);
  assert.equal(researchExport(inspectResearchRecipe(emptyRecipe())).validation, null);
});
test('all 13 references have verified bibliographic provenance and reading/data/rights distinctions', () => {
  const refs = referenceDatabase.references;
  assert.equal(refs.length, 13); assert.equal(new Set(refs.map(r => r.doi.toLowerCase())).size, 13);
  assert.equal(refs.filter(r => r.verification.level === 'Full-text verified').length, 4);
  assert.equal(refs.filter(r => r.verification.level === 'Abstract verified').length, 8);
  assert.equal(refs.filter(r => r.verification.level === 'Metadata only').length, 1);
  for (const r of refs) {
    assert.ok(r.title && r.authors.length && r.year && r.urls.doi.startsWith('https://doi.org/'));
    assert.ok(r.verification.sources.length && r.verification.scope && r.extractionLocations.length && r.rights.note);
    assert.equal(r.rights.redistributedAssets, false); assert.equal(r.dataStatus.calibrationParameters, 0);
    for (const c of r.conditions) {
      assert.ok(referenceDatabase.dataKinds.includes(c.dataKind)); assert.ok(c.location);
      assert.equal(c.calibrationAllowed, false); assert.equal(c.measurementUncertainty, null);
    }
  }
  assert.ok(refs.find(r => r.id === 'kim2025').materials.includes('Si3N4'));
  assert.ok(refs.find(r => r.id === 'kang2025').gases.includes('C4H2F6 (isomer unspecified)'));
  assert.ok(refs.find(r => r.id === 'koo2025').findings.some(f => f.includes('1.0')));
  assert.ok(referencesForModel(inspectResearchRecipe(emptyRecipe()).model).length >= 3);
});
test('export is deterministic, preserves null and provenance and includes no datasets or inferred predictions', () => {
  const a = inspectResearchRecipe({ ...emptyRecipe(), sourcePowerW: Infinity, biasVoltageV: 7 });
  const json = serializeResearchExport(a); const parsed = JSON.parse(json);
  assert.equal(json, serializeResearchExport(a)); assert.equal(parsed.result.recipe.sourcePowerW, null);
  assert.equal(parsed.result.recipe.biasVoltageV, 7); assert.equal(parsed.result.plasma.ionEnergyEv, null);
  assert.equal(parsed.inputProvenance.source, 'browser-memory-only'); assert.equal(parsed.references.length, 13);
  assert.equal(parsed.result.predictionEnabled, false); assert.deepEqual(parsed.datasets, []);
  assert.ok(parsed.dataKinds.includes('Assumed parameter')); assert.ok(parsed.referenceVerificationLevels.includes('Metadata only'));
  assert.throws(() => serializeResearchExport({ ...a, metrics: { epcNm: NaN } }), RangeError);
});
test('pure research physics modules do not import rendering, clocks, DOM or networking', () => {
  const directory = new URL('../../src/fab3d/research/physics/', import.meta.url);
  for (const file of readdirSync(directory).filter(f => f.endsWith('.js'))) {
    const source = readFileSync(new URL(file, directory), 'utf8');
    assert.doesNotMatch(source, /from ['"].*(?:three|process\.js)|\b(?:document|window|fetch|XMLHttpRequest|requestAnimationFrame|setInterval)\b/, file);
  }
  assert.equal(new Set(INPUT_FIELDS.map(f => f.key)).size, INPUT_FIELDS.length);
});
