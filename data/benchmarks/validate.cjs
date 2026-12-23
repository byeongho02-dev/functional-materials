// Offline evidence checks. This module is not imported by the simulator or UI.
const fs = require('node:fs');
const path = require('node:path');
const VALUE_KEYS = Object.freeze({
  'Article-reported value': 'measuredValue',
  'Graph-extracted value': 'extractedValue',
  'Arithmetic-derived value': 'derivedValue',
  'Actual raw experimental data': 'measuredValue',
});
const filled = value => typeof value === 'string' && value.trim().length > 0;
const finite = value => typeof value === 'number' && Number.isFinite(value);
const valueOf = record => record[VALUE_KEYS[record.dataProvenance?.kind]];
const axisValue = (pixel, axis) => {
  const [[p0, v0], [p1, v1]] = axis.anchors;
  return Number((v0 + (pixel - p0) * (v1 - v0) / (p1 - p0)).toFixed(axis.decimals));
};

function validateRegistry(catalog, datasets, references, coordinates) {
  const errors = [], ids = new Set(), byId = new Map();
  const check = (ok, message) => { if (!ok) errors.push(message); };
  const referenceById = new Map(references.map(r => [r.id, r]));
  check(catalog.schemaVersion === 1 && catalog.runtimeConnected === false, 'catalog must remain offline');
  check(datasets.length === catalog.datasetFiles.length, 'catalog/file count mismatch');
  for (const data of datasets) {
    const prefix = data.referenceId;
    const ref = referenceById.get(prefix);
    check(!!ref && ref.doi.toLowerCase() === data.doi.toLowerCase(), prefix + ': reference/DOI mismatch');
    check(data.schemaVersion === 1 && data.scope === 'offline-literature-candidates', prefix + ': unsupported schema/scope');
    check(data.runtimeConnected === false && data.predictionEnabled === false, prefix + ': runtime/prediction must remain disabled');
    check(data.rawExperimentalDatasets === 0, prefix + ': no raw experimental dataset has been obtained');
    const recipes = new Map();
    for (const recipe of data.recipes) {
      check(!recipes.has(recipe.id), recipe.id + ': duplicate recipe'); recipes.set(recipe.id, recipe);
      check(recipe.referenceId === prefix && filled(recipe.location?.figure), recipe.id + ': recipe source scope missing');
      check(filled(recipe.material) && Array.isArray(recipe.gasChemistry) && recipe.gasChemistry.length > 0, recipe.id + ': material/gas missing');
      for (const c of recipe.conditions) {
        check(filled(c.quantity) && finite(c.value) && filled(c.unit) && filled(c.stage) && filled(c.sourceLocation), recipe.id + ': incomplete condition provenance');
        if (c.quantity === 'bias_voltage') check(c.unit === 'V', recipe.id + ': bias voltage must not become W/eV');
        if (c.quantity.endsWith('pressure')) check(['Pa', 'mTorr', 'Torr'].includes(c.unit), recipe.id + ': pressure must not become sccm');
      }
    }
    for (const r of data.records) {
      const id = r.id, recipe = recipes.get(r.recipeId), kind = r.dataProvenance?.kind, key = VALUE_KEYS[kind];
      check(filled(id) && !ids.has(id), id + ': duplicate/missing record ID'); ids.add(id); byId.set(id, r);
      check(r.referenceId === prefix && recipe?.referenceId === prefix, id + ': missing/cross-reference recipe');
      check(recipe?.location.figure === r.location?.figure, id + ': figures must not be silently merged into one recipe');
      check(r.material === recipe?.material && JSON.stringify(r.gasChemistry) === JSON.stringify(recipe?.gasChemistry), id + ': material/gas differs from recipe');
      check(filled(r.location?.figure) && Number.isInteger(r.location?.page) && r.location.page > 0, id + ': Figure/Page missing');
      check(!!key && finite(r[key]), id + ': finite value in its correct provenance slot required');
      for (const slot of ['measuredValue', 'extractedValue', 'derivedValue']) if (slot !== key) check(r[slot] === null, id + ': reported/extracted/derived values must remain separate');
      check(filled(r.quantity) && filled(r.unit) && filled(r.extractionMethod), id + ': quantity/unit/extraction missing');
      check(r.measurementUncertainty === null || (finite(r.measurementUncertainty) && r.measurementUncertainty >= 0), id + ': invalid measurement uncertainty');
      const x = r.independentVariable;
      check(x && filled(x.quantity) && filled(x.unit), id + ': independent variable/unit missing');
      check(x && (finite(x.value) || (x.value === null && Array.isArray(x.values) && x.values.length > 0 && x.values.every(finite))), id + ': missing/invalid independent values');
      if (x?.quantity === 'bias_voltage') check(x.unit === 'V', id + ': bias is not ion energy');
      check(r.dataProvenance?.doi === data.doi && filled(r.dataProvenance?.sourceURL), id + ': provenance URL/DOI missing');
      check(filled(r.dataProvenance?.observationGroupId) && r.dataProvenance?.splitGroupId === prefix, id + ': dependency/split group missing');
      check(r.datasetAssignment === null, id + ': no calibration/validation assignment is authorised in this evidence registry');
      for (const field of ['calibrationEligibility', 'validationEligibility']) {
        check(r[field]?.eligible === false && filled(r[field]?.target) && r[field]?.reasonCodes?.length > 0, id + ': unsupported physical-model eligibility');
      }
      check(filled(r.dataReusePermission?.status) && filled(r.dataReusePermission?.scope) && r.dataReusePermission?.originalFiguresRedistributed === false, id + ': reuse scope/permission missing');
      if (r.quantity === 'ion_energy_peak') check(r.unit === 'eV' && r.dataProvenance?.energyBasis === 'RFEA distribution peak', id + ': peak energy must have independent diagnostic evidence');
      if (kind === 'Graph-extracted value') {
        const s = coordinates.series.find(s => s.id === r.dataProvenance.seriesId);
        const p = r.dataProvenance.pixel;
        check(!!s && r.dataReusePermission.status === 'permitted-with-attribution', id + ': graph source/reuse permission not verified');
        if (s && Array.isArray(p)) {
          check(s.figure === r.location.figure && s.page === r.location.page, id + ': digitization source location mismatch');
          check(s.points.some(point => JSON.stringify(point) === JSON.stringify(p)), id + ': unreviewed marker');
          check(x.unit === s.x.unit && r.unit === s.y.unit && r.dataProvenance.axisUnit === s.y.unit, id + ': wrong plot axis/unit');
          check(x.value === axisValue(p[0], s.x) && r.extractedValue === axisValue(p[1], s.y), id + ': marker/axis arithmetic mismatch');
        } else check(false, id + ': marker coordinate missing');
      }
      if (kind === 'Actual raw experimental data') check(false, id + ': raw data unavailable; do not relabel a paper/plot as raw data');
    }
  }
  for (const r of byId.values()) {
    if (r.dataProvenance?.kind !== 'Arithmetic-derived value') continue;
    const parents = r.dataProvenance.parentRecordIds;
    check(parents?.length === 1 && byId.has(parents[0]), r.id + ': arithmetic parent missing');
    const parent = byId.get(parents?.[0]);
    if (parent) {
      check(parent.recipeId === r.recipeId && parent.referenceId === r.referenceId, r.id + ': arithmetic must not merge different Figure recipes');
      check(r.derivedValue === valueOf(parent) * r.independentVariable.value, r.id + ': arithmetic mismatch');
      check(parent.dataProvenance.splitGroupId === r.dataProvenance.splitGroupId, r.id + ': derived sample is not independent of parent');
    }
  }
  return errors;
}

function loadRegistry(directory = __dirname) {
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const catalog = read(path.join(directory, 'catalog.json'));
  return { catalog, datasets: catalog.datasetFiles.map(file => read(path.join(directory, file))),
    references: read(path.join(directory, '../references.json')).references,
    coordinates: read(path.join(directory, 'extraction/jung2023-markers.json')) };
}
function validateLoaded(input) { return validateRegistry(input.catalog, input.datasets, input.references, input.coordinates); }
module.exports = { loadRegistry, validateRegistry, validateLoaded, axisValue, valueOf };
if (require.main === module) {
  const input = loadRegistry(), errors = validateLoaded(input);
  console.log(JSON.stringify({ valid: errors.length === 0, datasets: input.datasets.length,
    records: input.datasets.reduce((n, d) => n + d.records.length, 0), errors }, null, 2));
  if (errors.length) process.exitCode = 1;
}
