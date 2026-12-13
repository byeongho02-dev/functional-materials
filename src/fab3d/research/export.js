import { referenceDatabase, referencesForModel } from './references.js';

export function researchExport(result) {
  return {
    format: 'ale-research-review', schemaVersion: 1,
    warning: 'Phase 1 foundation; quantitative prediction is unavailable. Null is unknown, not zero.',
    inputProvenance: { dataKind: 'Unverified user input', calibrationStatus: 'uncalibrated', source: 'browser-memory-only' },
    result,
    referenceVerificationLevels: referenceDatabase.verificationLevels,
    dataKinds: referenceDatabase.dataKinds,
    linkedReferenceIds: referencesForModel(result.model).map(r => r.id),
    references: referenceDatabase.references,
    datasets: [], calibration: null, validation: null,
  };
}
export function serializeResearchExport(result) {
  const data = researchExport(result);
  return JSON.stringify(data, (_key, value) => {
    if (typeof value === 'number' && !Number.isFinite(value)) throw new RangeError('Nonfinite research export');
    return value;
  }, 2) + '\n';
}
