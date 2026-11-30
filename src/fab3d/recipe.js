// Dimensionless teaching controls. These coefficients are NOT fitted process data.
export const GASES = Object.freeze({
  Cl2: { label: 'Cl₂', name: '염소', formula: 'Cl2', atoms: { Cl: 2 }, structure: 'Cl–Cl' },
  C4F8: { label: 'c-C₄F₈', name: '옥타플루오로사이클로부테인', formula: 'C4F8', atoms: { C: 4, F: 8 }, structure: '고리형 (CF₂)₄' },
  CHF3: { label: 'CHF₃', name: '플루오로폼', formula: 'CHF3', atoms: { C: 1, H: 1, F: 3 }, structure: 'H–C(F)₃' },
  C4F6: { label: 'C₄F₆ (1,3-부타다이엔)', name: '헥사플루오로-1,3-부타다이엔', formula: 'C4F6', atoms: { C: 4, F: 6 }, structure: 'CF₂=CF–CF=CF₂' },
  BF3: { label: 'BF₃', name: '삼플루오린화 붕소', formula: 'BF3', atoms: { B: 1, F: 3 }, structure: '평면 삼각형 B(F)₃' },
  isoC4H2F6: { label: 'iso-C₄H₂F₆', name: '헥사플루오로아이소부틸렌', formula: 'C4H2F6', atoms: { C: 4, H: 2, F: 6 }, structure: 'CH₂=C(CF₃)₂' },
  EC4H2F6: { label: 'E-C₄H₂F₆', name: '(E)-헥사플루오로-2-부텐', formula: 'C4H2F6', atoms: { C: 4, H: 2, F: 6 }, structure: 'CF₃–CH=CH–CF₃ · CF₃가 반대쪽' },
  ZC4H2F6: { label: 'Z-C₄H₂F₆', name: '(Z)-헥사플루오로-2-부텐', formula: 'C4H2F6', atoms: { C: 4, H: 2, F: 6 }, structure: 'CF₃–CH=CH–CF₃ · CF₃가 같은 쪽' },
  O2: { label: 'O₂', name: '산소', formula: 'O2', atoms: { O: 2 }, structure: 'O=O' },
  Ar: { label: 'Ar', name: '아르곤', formula: 'Ar', atoms: { Ar: 1 }, structure: '단원자 기체' },
});
export const MATERIALS = Object.freeze({
  Si: { label: 'Si · 단결정 실리콘', motif: '다이아몬드형 Si–Si 결합의 일부' },
  SiO2: { label: 'SiO₂ · 산화막', motif: 'Si–O 연결망 · 실제 박막은 흔히 비정질' },
  PolySi: { label: 'Poly-Si · 다결정 실리콘', motif: '방향이 다른 Si 결정립과 입계' },
  Si3N4: { label: 'Si₃N₄ · 질화막', motif: 'Si–N 연결망 · 박막의 조성·구조는 제조 조건에 의존' },
});
export const REACTION_MODELS = Object.freeze({
  Si_Cl2: { id: 'Si_Cl2', title: 'Model A · Si / Cl₂ / Ar', material: 'Si', gas: 'Cl2',
    radical: 'Cl·', layer: 'Si 표면 염소화', product: 'SiClₓ',
    onset: 0.65, complete: 1.0, sputter: 1.7,
    doi: '10.1116/1.4913379',
    scope: '염소화된 표면의 이온 보조 제거를 비교합니다. 계수·에너지 축은 문헌의 실측값이 아닙니다.' },
  SiO2_C4F8: { id: 'SiO2_C4F8', title: 'Model B · SiO₂ / c-C₄F₈ / Ar', material: 'SiO2', gas: 'C4F8',
    radical: 'CFₓ계 활성종', layer: 'FC 층과 SiO₂ 계면 개질', product: 'SiFₓ·C/O 함유 생성물',
    onset: 0.8, complete: 1.15, sputter: 1.9,
    doi: '10.1116/1.4843575',
    scope: '제어한 FC 공급량과 Ar⁺ 활성화의 모형입니다. FC 막 성장 자체가 언제나 자기제한된다는 뜻은 아닙니다.' },
});
export const DEFAULT_RECIPE = Object.freeze({ material: 'Si', gas: 'Cl2', flow: 1, source: 1, bias: 1.2,
  pressure: 1, adsorption: 4, purge1: 2, removal: 4, purge2: 2, cycles: 0 });
const RANGES = Object.freeze({ flow: [0, 2], source: [0.25, 2], bias: [0, 3.5], pressure: [0.25, 3],
  adsorption: [0.5, 10], purge1: [0.25, 6], removal: [0.5, 10], purge2: [0.25, 6], cycles: [0, 50] });
export const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
export function normalizeRecipe(input = {}) {
  const r = { ...DEFAULT_RECIPE, ...input };
  if (!MATERIALS[r.material] || !GASES[r.gas]) throw new RangeError('알 수 없는 재료 또는 전구체');
  for (const [key, [min, max]] of Object.entries(RANGES)) {
    if (!Number.isFinite(r[key]) || r[key] < min || r[key] > max || (key === 'cycles' && !Number.isInteger(r[key]))) throw new RangeError('유효하지 않은 recipe 값: ' + key);
  }
  return Object.freeze(Object.fromEntries(['material', 'gas', ...Object.keys(RANGES)].map(key => [key, r[key]])));
}
export function reactionModel(recipe) {
  return Object.values(REACTION_MODELS).find(m => m.material === recipe.material && m.gas === recipe.gas) || null;
}
export function recipeStages(recipe) {
  const a = recipe.adsorption, b = a + recipe.purge1, c = b + recipe.removal;
  const model = reactionModel(recipe);
  return [
    { id: 'adsorption', title: '표면 흡착 · 개질', en: model?.id === 'SiO2_C4F8' ? 'FC modification' : 'Chlorination', start: 0, end: a,
      description: model?.id === 'SiO2_C4F8' ? 'CFₓ계 활성종이 FC 층과 산화막 계면을 바꿉니다. 공급이 길어지면 막이 더 쌓일 수 있습니다.' : '전자 충돌로 생긴 Cl 활성종이 Si의 접근 가능한 표면 자리에 결합합니다.' },
    { id: 'purge-1', title: '1차 퍼지', en: 'Purge I', start: a, end: b, description: '기상 잔류종을 배기합니다. 표면에 결합한 개질층은 기체와 함께 모두 사라지지 않습니다.' },
    { id: 'activation', title: '활성화 · 제거', en: 'Activation', start: b, end: c,
      description: model?.id === 'SiO2_C4F8' ? '쉬스를 통과한 Ar⁺가 FC 층·산화막 계면의 반응과 제거를 돕습니다. 두꺼운 FC 잔류층은 접근을 막을 수 있습니다.' : '쉬스에서 가속된 Ar⁺가 염소화된 Si 표면의 제거를 돕습니다. 에너지가 지나치면 비개질층도 스퍼터링됩니다.' },
    { id: 'purge-2', title: '2차 퍼지', en: 'Purge II', start: c, end: c + recipe.purge2, description: '같은 site에서 생긴 부산물을 하부 배기로 보냅니다. 잔류층과 누적 제거 지표는 다음 cycle에 이어집니다.' },
  ];
}
export function transportState(recipe, plasmaOn = true, biasOn = true) {
  return {
    electronHeating: plasmaOn ? recipe.source : 0,
    ionFlux: plasmaOn ? recipe.source : 0,
    collisionIndex: recipe.pressure,
    meanFreePathRelative: 1 / recipe.pressure,
    // An illustrative loss law, not eV = bias voltage or an RF sheath calculation.
    ionEnergyRelative: plasmaOn && biasOn ? recipe.bias / (1 + 0.1 * recipe.pressure) : 0,
    angularSpread: 0.04 + 0.07 * recipe.pressure,
  };
}
export function removalAvailability(recipe, ionDose, film, power = {}) {
  const model = reactionModel(recipe);
  if (!model) return null;
  const t = transportState(recipe, power.plasmaOn ?? true, power.biasOn ?? true);
  const activation = clamp((t.ionEnergyRelative - model.onset) / (model.complete - model.onset));
  const access = model.id === 'SiO2_C4F8' ? 1 / (1 + 2 * Math.max(0, film - 0.6)) : 1;
  return activation * clamp(ionDose / 0.7) * access;
}
export function sputterAvailability(recipe, ionDose, power = {}) {
  const model = reactionModel(recipe);
  if (!model) return null;
  const t = transportState(recipe, power.plasmaOn ?? true, power.biasOn ?? true);
  return clamp((t.ionEnergyRelative - model.sputter) / 0.9) * clamp(ionDose / 1.2);
}
