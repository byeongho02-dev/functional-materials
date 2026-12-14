// Research contracts only. No Concept indices are converted into physical units.
export const RESEARCH_VERSION = 'ale-research-foundation-1.0.0';
export const MATERIALS = Object.freeze(['Si', 'PolySi', 'SiO2', 'Si3N4']);
export const GASES = Object.freeze(['Cl2/Ar', 'C4H2F6-unspecified', 'C4H2F6-iso', 'C4H2F6-E', 'C4H2F6-Z', 'C4F6', 'C4F8', 'CHF3']);
const field = (key, label, unit, options = {}) => Object.freeze({ key, label, unit, min: 0, ...options });
export const INPUT_FIELDS = Object.freeze([
  field('sourcePowerW', 'Main source power', 'W'),
  field('radicalModulePowerW', 'Radical module power', 'W'),
  field('biasPowerW', 'Bias power', 'W'),
  field('biasVoltageV', 'Bias voltage (signed)', 'V', { min: -Number.MAX_VALUE }),
  field('pressureMTorr', 'Pressure', 'mTorr'),
  field('gasFlowSccm', 'Gas flow', 'sccm'),
  field('sourceRfFrequencyMHz', 'Source RF frequency', 'MHz', { exclusiveMin: true }),
  field('biasRfFrequencyMHz', 'Bias RF frequency', 'MHz', { exclusiveMin: true }),
  field('dutyRatioPercent', 'Duty ratio', '%', { max: 100 }),
  field('ionEnergyEv', 'Ion energy', 'eV'),
  field('ionFluxCm2S', 'Ion flux', 'cm⁻² s⁻¹'),
  field('ionFluenceCm2', 'Ion fluence', 'cm⁻²'),
  field('radicalFluxCm2S', 'Radical flux', 'cm⁻² s⁻¹'),
  field('adsorptionTimeS', 'Adsorption time', 's', { required: true }),
  field('purge1TimeS', 'Purge I time', 's', { required: true }),
  field('activationTimeS', 'Activation time', 's', { required: true }),
  field('purge2TimeS', 'Purge II time', 's', { required: true }),
  field('temperatureC', 'Substrate temperature', '°C', { min: -273.15, exclusiveMin: true }),
  field('cycleCount', 'Cycle count', 'cycle', { required: true, integer: true, max: Number.MAX_SAFE_INTEGER }),
]);
export const INPUT_UNITS = Object.freeze(Object.fromEntries(INPUT_FIELDS.map(f => [f.key, f.unit])));
export function emptyRecipe() {
  return { material: 'Si', gas: 'Cl2/Ar', ...Object.fromEntries(INPUT_FIELDS.map(f => [f.key, null])) };
}
export const METRIC_UNITS = Object.freeze({ epcNm: 'nm/cycle', cumulativeEtchDepthNm: 'nm',
  surfaceCoverage: 'fraction', residualPolymerNm: 'nm', selectivity: 'ratio', totalProcessTimeS: 's' });
