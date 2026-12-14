export const SURFACE_FIELDS = Object.freeze({
  coverageFraction: { unit: 'fraction', max: 1 },
  fluorocarbonLayerNm: { unit: 'nm' },
  modifiedInterfaceFraction: { unit: 'fraction', max: 1 },
  residualPolymerNm: { unit: 'nm' },
  substrateEtchDepthNm: { unit: 'nm' },
});
export function createSurfaceState(input = {}) {
  const state = {};
  for (const [key, spec] of Object.entries(SURFACE_FIELDS)) {
    const value = input[key] ?? null;
    if (value !== null && (!Number.isFinite(value) || value < 0 || (spec.max !== undefined && value > spec.max))) {
      throw new RangeError(`Invalid surface state: ${key}`);
    }
    state[key] = value;
  }
  return state;
}
// Null means unknown. Zero is an explicitly supplied state, not a missing value.
// No evolution/reset rule is assumed here; calibrated cycle-memory is Phase 3.
