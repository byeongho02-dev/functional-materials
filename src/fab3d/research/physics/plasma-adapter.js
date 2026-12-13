export function researchPlasmaInput(recipe) {
  return {
    sourcePowerW: recipe.sourcePowerW, radicalModulePowerW: recipe.radicalModulePowerW,
    biasPowerW: recipe.biasPowerW, biasVoltageV: recipe.biasVoltageV,
    ionEnergyEv: recipe.ionEnergyEv, ionFluxCm2S: recipe.ionFluxCm2S,
    ionFluenceCm2: recipe.ionFluenceCm2, radicalFluxCm2S: recipe.radicalFluxCm2S,
    provenance: 'Unverified user input', calibrated: false,
    inferredQuantities: [],
    note: 'W→flux, V→eV 변환 및 진단 신호의 절대량 환산은 보정 전 비활성입니다.',
  };
}

// A read-only boundary for a future visualization adapter. Never supplies W/eV/nm.
export function conceptContext(snapshot) {
  return { mode: 'concept', units: 'dimensionless', quantitativePrediction: false,
    sourceIndex: snapshot.recipe.source, biasIndex: snapshot.recipe.bias,
    epcIndex: snapshot.metrics.epc, residualFilmIndex: snapshot.metrics.residualLayer };
}
