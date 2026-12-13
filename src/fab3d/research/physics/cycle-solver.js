import { RESEARCH_VERSION, INPUT_UNITS, METRIC_UNITS } from '../schema.js';
import { validateRecipe } from './validation.js';
import { researchPlasmaInput } from './plasma-adapter.js';
import { createSurfaceState } from './surface-state.js';
import { SI_CL2_MODEL } from './si-cl2-model.js';
import { FC_MODELS } from './sio2-fc-model.js';

export function inspectResearchRecipe(input, initialState = {}) {
  const validation = validateRecipe(input);
  const recipe = validation.recipe;
  const contract = [SI_CL2_MODEL, ...FC_MODELS].find(m => m.materials.includes(recipe.material) && m.gases.includes(recipe.gas));
  const reasons = [];
  if (validation.errors.length) reasons.push('입력 수치 또는 단위를 확인하세요.');
  if (validation.missing.length) reasons.push(`Missing: ${validation.missing.join(', ')}`);
  if (!contract) reasons.push('이 물질/가스 조합의 연구 모델은 등록되지 않았습니다.');
  else reasons.push(contract.reason, '문헌 확인은 모델 보정·독립 검증 완료를 의미하지 않습니다.');
  return {
    schemaVersion: 1, modelVersion: RESEARCH_VERSION, mode: 'research', status: 'unavailable', predictionEnabled: false,
    recipe, units: { inputs: INPUT_UNITS, metrics: METRIC_UNITS }, validation,
    model: contract ? structuredClone(contract) : null,
    plasma: researchPlasmaInput(recipe), surfaceState: createSurfaceState(initialState),
    metrics: Object.fromEntries(Object.keys(METRIC_UNITS).map(key => [key, null])),
    cycles: [], reasons,
    pipeline: { recipe: validation.complete ? 'validated' : validation.valid ? 'incomplete' : 'invalid', plasma: 'provided-input-only', surfaceReaction: 'not-implemented',
      cycleSolver: 'not-implemented', analysis: 'unavailable', visualization: 'concept-paused-independent' },
  };
}
