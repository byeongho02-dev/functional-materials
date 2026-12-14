import { GASES } from '../schema.js';
export const FC_MODELS = Object.freeze(GASES.filter(gas => gas !== 'Cl2/Ar').map(gas => Object.freeze({
  id: `sio2-fc-${gas.toLowerCase()}`, version: 'contract-1', gas,
  materials: ['SiO2', 'Si3N4'], gases: [gas], implemented: false, calibrated: false,
  coefficients: [], validationDatasetIds: [], calibrationDatasetIds: [],
  referenceIds: ['kang2025', 'choi2025', 'wang2021', 'proshina2026', 'chang2025', 'sung2024', 'kim2025', 'feng2026'],
  reason: gas === 'C4H2F6-unspecified'
    ? '이성질체 미지정: 문헌의 C4H2F6를 iso/E/Z로 자동 배정하지 않습니다.'
    : 'Phase 3 전: 가스·물질별 증착/제거 계수와 cycle-memory 검증이 필요합니다.',
})));
