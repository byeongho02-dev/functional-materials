import { MATERIALS, GASES, INPUT_FIELDS } from '../schema.js';

export function validateRecipe(input = {}) {
  const recipe = {}, errors = [], missing = [];
  for (const [key, allowed] of [['material', MATERIALS], ['gas', GASES]]) {
    const value = input?.[key];
    recipe[key] = allowed.includes(value) ? value : null;
    if (value == null || value === '') missing.push(key);
    else if (recipe[key] === null) errors.push({ field: key, code: 'unsupported-value', message: `${key}: 지원 목록에서 선택하세요.` });
  }
  for (const f of INPUT_FIELDS) {
    const raw = input?.[f.key];
    if (raw == null || (typeof raw === 'string' && !raw.trim())) {
      recipe[f.key] = null;
      if (f.required) missing.push(f.key);
      continue;
    }
    const numeric = typeof raw === 'number' || (typeof raw === 'string' && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim()));
    const value = numeric ? Number(raw) : NaN;
    const valid = Number.isFinite(value) && (f.exclusiveMin ? value > f.min : value >= f.min) &&
      (f.max === undefined || value <= f.max) && (!f.integer || Number.isSafeInteger(value));
    recipe[f.key] = valid ? value : null;
    if (!valid) errors.push({ field: f.key, code: 'invalid-number', message: `${f.label}: ${f.unit} 단위의 유효한 ${f.integer ? '정수' : '수치'}와 범위를 확인하세요.` });
  }
  return { recipe, errors, missing, valid: errors.length === 0, complete: errors.length === 0 && missing.length === 0 };
}

// Dataset splitting/fitting is Phase 4. This guard only detects ID overlap.
export function checkDatasetSeparation(calibrationIds = [], validationIds = []) {
  if (![calibrationIds, validationIds].every(ids => Array.isArray(ids) && ids.every(id => typeof id === 'string' && id.trim()))) {
    return { valid: false, overlap: [], reason: 'Dataset IDs must be nonempty strings.' };
  }
  const calibration = new Set(calibrationIds);
  const overlap = [...new Set(validationIds.filter(id => calibration.has(id)))].sort();
  return { valid: overlap.length === 0, overlap, reason: overlap.length ? 'Calibration/validation ID overlap' : null };
}

export function nmToAngstrom(value) {
  if (!Number.isFinite(value) || !Number.isFinite(value * 10)) throw new RangeError('Finite length required');
  return value * 10;
}
export function angstromToNm(value) {
  if (!Number.isFinite(value)) throw new RangeError('Finite length required');
  return value / 10;
}
