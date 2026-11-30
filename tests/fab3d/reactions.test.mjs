import test from 'node:test';
import assert from 'node:assert/strict';
import { ProcessClock, SITES, makeSurfaceEvents, compareCycle, sampleParticles } from '../../src/fab3d/process.js';
import { samplePlasmaParticles } from '../../src/fab3d/plasma.js';
import { DEFAULT_RECIPE, normalizeRecipe, reactionModel, transportState, GASES } from '../../src/fab3d/recipe.js';
const nearly = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} vs ${b}`);
const end = (r = {}, power = {}) => compareCycle(normalizeRecipe(r), power);

test('legacy Si recipe retains 96 unique site events and four default stage times', () => {
  const c = new ProcessClock();
  assert.equal(c.duration, 12); assert.equal(c.events.length, 96);
  assert.equal(new Set(c.events.map(e => e.id)).size, 96);
  assert.deepEqual(c.stages.map(s => [s.start, s.end]), [[0, 4], [4, 6], [6, 10], [10, 12]]);
  assert.equal(makeSurfaceEvents(1).find(e => e.siteId === 'S01' && e.type === 'adsorption').at, 1.15);
  c.tick(11.9); assert.equal(c.snapshot().removed, 16);
});

test('plasma chain shares molecule/site/cycle identities before surface arrival', () => {
  const c = new ProcessClock(); c.advanceTo(3);
  for (const site of SITES) {
    const get = t => c.plasmaEvents.find(e => e.siteId === site.id && e.type === t);
    assert.ok(get('precursor-inlet').at < get('electron-heating').at);
    assert.ok(get('electron-heating').at < get('dissociation').at);
    assert.ok(get('dissociation').at < c.siteState(site.id).events[0].at);
    assert.equal(get('dissociation').status, 'applied');
    assert.equal(get('dissociation').moleculeId, get('precursor-inlet').moleculeId);
  }
});

test('Source OFF leaves neutral transport but no newly heated or active particles', () => {
  const c = new ProcessClock(); c.setPower({ plasmaOn: false }); c.tick(3);
  const p = samplePlasmaParticles(c, 100);
  assert.ok(p.some(p => p.kind === 'molecule' && p.species === 'Cl₂'));
  assert.ok(p.every(p => p.kind === 'molecule'));
  assert.equal(c.snapshot().removed, 0); assert.equal(sampleParticles(c, 240).length, 0);
});

test('Bias OFF preserves source-generated bulk ions and surface modification without directed removal', () => {
  const c = new ProcessClock(); c.setPower({ biasOn: false }); c.tick(7.2);
  assert.ok(samplePlasmaParticles(c, 160).some(p => p.kind === 'ion' && p.bulk));
  assert.ok(SITES.every(s => c.siteState(s.id).adsorbed));
  assert.equal(c.metrics().epc, 0); assert.equal(c.metrics().unmodifiedSputter, 0);
});

test('Si and SiO2 use distinct chemistry, oxide film supply is not a universally saturating deposition', () => {
  const a = new ProcessClock(), b = new ProcessClock({ material: 'SiO2', gas: 'C4F8', adsorption: 8 });
  a.advanceTo(4); b.advanceTo(8);
  assert.equal(a.film, 0); nearly(b.film, 2);
  assert.equal(b.metrics().coveragePeak, 1);
  assert.ok(b.events.some(e => e.species === 'CFₓ계 활성종'));
  assert.equal(b.model.material, 'SiO2');
  const short = end({ material: 'SiO2', gas: 'C4F8', adsorption: 8, removal: 0.5 });
  assert.ok(short.residualLayer > 1 && short.epc < 1);
});

test('turning power off does not retroactively restore eroded film or change applied event history', () => {
  const c = new ProcessClock({ material: 'SiO2', gas: 'C4F8' }); c.advanceTo(8);
  const film = c.film, applied = c.events.filter(e => e.status === 'applied').map(e => e.id);
  c.setPower({ plasmaOn: false, biasOn: false }); nearly(c.film, film);
  c.advanceTo(11); nearly(c.film, film);
  assert.ok(applied.every(id => c.events.find(e => e.id === id).status === 'applied'));
});

test('low energy, complete modification-assisted removal and bare-substrate sputtering are distinct', () => {
  assert.equal(end({ bias: 0.2 }).epc, 0);
  assert.equal(end({ bias: 1.2 }).modifiedRemoval, 1);
  assert.equal(end({ bias: 1.2 }).unmodifiedSputter, 0);
  const bare = end({ flow: 0, bias: 3.5 });
  assert.equal(bare.modifiedRemoval, 0); assert.ok(bare.unmodifiedSputter > 0);
  assert.equal(end({ flow: 0, bias: 1.2 }).epc, 0);
});

test('relative pressure affects transport without masquerading as voltage, eV or a pressure controller', () => {
  const low = transportState(normalizeRecipe({ pressure: 0.25 }));
  const high = transportState(normalizeRecipe({ pressure: 3 }));
  assert.ok(low.meanFreePathRelative > high.meanFreePathRelative);
  assert.ok(low.ionEnergyRelative > high.ionEnergyRelative && low.angularSpread < high.angularSpread);
});

test('short purge and restricted exhaust leave more gas while bound surface species persist', () => {
  const a = new ProcessClock(), b = new ProcessClock({ purge1: 0.25 }), c = new ProcessClock();
  c.setTransport({ pumping: 0.2 });
  for (const m of [a, b, c]) m.advanceTo(m.stages[2].start);
  assert.ok(b.gasResidual > a.gasResidual && c.gasResidual > a.gasResidual);
  assert.ok([a, b, c].every(m => SITES.every(s => m.siteState(s.id).adsorbed)));
});

test('cycle count, variable durations and cumulative removal use the same clock', () => {
  const c = new ProcessClock({ adsorption: 2, purge1: 0.25, removal: 1, purge2: 0.25, cycles: 3 });
  c.tick(100);
  assert.equal(c.history.length, 3); assert.equal(c.playing, false); assert.equal(c.finished, true);
  assert.equal(c.cycle, 3); nearly(c.elapsed, 10.5);
  nearly(c.metrics().depth, c.history.reduce((n, v) => n + v.epc, 0));
  assert.equal(c.stageIndex, 3);
});

test('new reactions remain cadence-invariant and particle budgets cannot alter model results', () => {
  const r = { material: 'SiO2', gas: 'C4F8', adsorption: 6 };
  const a = new ProcessClock(r), b = new ProcessClock(r);
  for (let i = 0; i < 1190; i++) a.tick(0.01);
  b.tick(11.9);
  assert.deepEqual(a.events, b.events); assert.deepEqual(a.plasmaEvents, b.plasmaEvents); assert.deepEqual(a.damageEvents, b.damageEvents);
  nearly(a.adsDose, b.adsDose); nearly(a.ionDose, b.ionDose); nearly(a.film, b.film);
  const state = JSON.stringify(a.snapshot());
  for (const budget of [0, 80, 800]) {
    const p = samplePlasmaParticles(a, budget);
    assert.ok(p.length <= budget);
    assert.ok(p.every(p => [p.x, p.y, p.z].every(Number.isFinite)));
  }
  assert.equal(JSON.stringify(a.snapshot()), state);
});

test('unsupported research combinations return no EPC and reject nonfinite or out-of-range controls', () => {
  for (const gas of ['BF3', 'CHF3', 'C4F6', 'isoC4H2F6', 'EC4H2F6', 'ZC4H2F6', 'O2', 'Ar']) {
    const c = new ProcessClock({ gas, material: 'SiO2' }); c.tick(20);
    assert.equal(c.metrics().epc, null); assert.equal(reactionModel(c.recipe), null);
  }
  for (const r of [{ source: NaN }, { bias: Infinity }, { flow: -1 }, { cycles: 1.5 }, { gas: 'fake' }]) assert.throws(() => normalizeRecipe(r), RangeError);
  assert.equal(GASES.BF3.atoms.C, undefined);
  assert.deepEqual(GASES.isoC4H2F6.atoms, GASES.EC4H2F6.atoms);
  assert.notEqual(GASES.isoC4H2F6.structure, GASES.EC4H2F6.structure);
  assert.deepEqual(normalizeRecipe(), DEFAULT_RECIPE);
});
