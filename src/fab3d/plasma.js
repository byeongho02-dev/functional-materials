import { SITES } from './process.js';
import { GASES, transportState, clamp } from './recipe.js';
import { productPosition } from './equipment-layout.js';

export const PARTICLE_TYPES = Object.freeze({
  electron: { color: '#d6f4ff', label: 'e⁻ · 전자', size: 0.038 },
  molecule: { color: '#b3c1cc', label: '중성 기체 · Cl₂/C₄F₈/Ar', size: 0.067 },
  cl: { color: '#8be1bc', label: '라디칼·중성 활성종', size: 0.078 },
  ion: { color: '#83bffa', label: 'Ar⁺ · 양이온', size: 0.083 },
  excited: { color: '#d4a4ef', label: 'Ar* · 여기종', size: 0.095 },
  product: { color: '#e9ac77', label: '식각 부산물', size: 0.081 },
});

// Representative paths only. Every sample uses the ProcessClock's time and an
// actual clock event/control ID. Sampling never applies a chemical reaction.
export function samplePlasmaParticles(clock, budget = 80) {
  const result = [], t = clock.time, r = clock.recipe, model = clock.model;
  if (budget <= 0 || !model) return result;
  const plasma = transportState(r, clock.plasmaOn, clock.biasOn);
  const sourceEvent = clock.controlEvents.findLast(e => e.type === 'source-on');
  const carrier = clock.controlEvents.find(e => e.type === 'carrier-supply');
  const add = p => { if (result.length < budget) result.push({ ...p, cycle: clock.cycle, displayOnly: true }); };
  const base = Math.max(1, Math.floor(budget / 5));
  // Fast, irregular electron paths in the bulk; the oscillation is not an RF frequency.
  if (clock.plasmaOn && sourceEvent) for (let i = 0; i < base; i++) {
    const a = t * (19 + i % 5) * Math.sqrt(r.source) + i * 2.399, radius = 0.35 + (i % 6) * 0.19;
    add({ kind: 'electron', species: 'e−', eventId: sourceEvent.id, siteId: SITES[i % 16].id,
      x: Math.sin(a) * radius, y: 1.4 + Math.cos(a * 1.7) * 0.43, z: Math.cos(a * 1.13) * radius });
  }
  for (let i = 0; i < Math.max(2, base / 3); i++) {
    const a = t * 0.9 + i * 2.399;
    add({ kind: 'molecule', species: 'Ar', eventId: carrier.id, siteId: SITES[i % 16].id,
      x: Math.sin(a) * 1.3, y: 1.47 + Math.sin(a * 1.3) * 0.5, z: Math.cos(a) * 1.3 });
  }
  for (const site of SITES) {
    const event = type => clock.plasmaEvents.find(e => e.siteId === site.id && e.type === type);
    const inlet = event('precursor-inlet'), dissociation = event('dissociation'), excitation = event('excitation'), ionization = event('ionization');
    const common = { siteId: site.id, moleculeId: inlet.moleculeId };
    if (inlet.status === 'applied' && t < dissociation.at) {
      const p = clamp((t - inlet.at) / (dissociation.at - inlet.at));
      add({ ...common, kind: 'molecule', species: GASES[r.gas].label, eventId: inlet.id, x: 0.2 + (site.x * 0.5 - 0.2) * p,
        y: 2.3 - 0.34 * p, z: -0.7 + (site.z * 0.5 + 0.7) * p });
    }
    if (inlet.status === 'applied' && dissociation.status === 'skipped' && clock.stageIndex === 0) {
      const p = clamp((t - inlet.at) / (r.adsorption - inlet.at));
      add({ ...common, kind: 'molecule', species: GASES[r.gas].label, eventId: inlet.id,
        x: site.x * p, y: 2.3 - 0.8 * p, z: -0.7 + (site.z + 0.7) * p });
    }
    if (dissociation.status === 'applied' && clock.plasmaOn && t >= dissociation.at && t < dissociation.at + 0.65 * r.adsorption / 4) {
      const p = (t - dissociation.at) / (0.65 * r.adsorption / 4);
      add({ ...common, kind: 'cl', species: model.radical, eventId: dissociation.id, fragment: 1,
        x: site.x * 0.5 + p * 0.6, y: 1.96 + Math.sin(p * 5) * 0.2, z: site.z * 0.5 + p * 0.2 });
    }
    if (excitation.status === 'applied' && clock.plasmaOn && t < excitation.at + 0.25) {
      add({ ...common, kind: 'excited', species: 'Ar*', eventId: excitation.id,
        x: site.x * 0.7, y: 1.55 + Math.sin(t * 3 + site.x) * 0.15, z: site.z * 0.7 });
    }
    // Positive ions still exist with Bias OFF. These are bulk representatives,
    // distinct from the event-linked, directed sheath impacts in sampleParticles.
    if (clock.plasmaOn && sourceEvent && result.length < budget && (ionization.status === 'applied' || clock.stageIndex !== 2)) {
      const a = t * 0.7 + site.x * 3;
      add({ ...common, kind: 'ion', species: 'Ar+', eventId: ionization.status === 'applied' ? ionization.id : sourceEvent.id,
        bulk: true, x: site.x + Math.sin(a) * 0.07, y: 1.25 + Math.cos(a) * 0.2, z: site.z + Math.cos(a * 0.8) * 0.09 });
    }
    const sputter = clock.damageEvents.find(e => e.siteId === site.id && e.type === 'sputter');
    const out = clock.damageEvents.find(e => e.siteId === site.id && e.type === 'sputter-exhaust');
    if (sputter.status === 'applied' && out.status === 'pending') {
      const p = clamp((t - sputter.at) / (out.at - sputter.at)), [x, y, z] = productPosition(site, p);
      add({ ...common, kind: 'product', species: '비개질층 유래', eventId: out.id, origin: 'sputter', x, y, z });
    }
  }
  if (clock.stageIndex === 1 || clock.stageIndex === 3) {
    const start = clock.stage.start;
    for (let i = 0; i < Math.floor(clock.gasResidual * 10); i++) {
      const site = SITES[i];
      const event = clock.plasmaEvents.find(e => e.siteId === site.id && e.type === 'precursor-inlet' && e.status === 'applied');
      if (!event) continue;
      const p = clamp((t - start) / (clock.stage.end - start));
      const [x, y, z] = productPosition(site, p);
      add({ kind: 'molecule', species: GASES[r.gas].label, eventId: event.id, siteId: site.id, residual: true, x, y, z });
    }
  }
  return result.slice(0, budget).map(p => ({ ...p, collisionIndex: plasma.collisionIndex }));
}
