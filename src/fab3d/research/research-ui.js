import { emptyRecipe, INPUT_FIELDS, MATERIALS, GASES, RESEARCH_VERSION } from './schema.js';
import { inspectResearchRecipe } from './physics/cycle-solver.js';
import { referenceDatabase } from './references.js';
import { serializeResearchExport } from './export.js';

const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

export function mountResearchUI({ clock, vacuum, setPlaying }) {
  const abort = new AbortController();
  const on = (node, type, fn) => node.addEventListener(type, fn, { signal: abort.signal });
  const workspace = document.querySelector('.workspace');
  const conceptPanels = [workspace.querySelector('.control-panel'), workspace.querySelector('.detail-panel')];
  const sequence = workspace.querySelector('.sequence');
  const vacuumDiagram = document.getElementById('vac-open-diagram');
  const originalSequence = [...sequence.children];
  const modeBar = element('div', undefined, 'research-mode-switch');
  modeBar.setAttribute('role', 'group'); modeBar.setAttribute('aria-label', 'ALE 사용 모드');
  const conceptButton = element('button', 'Concept Mode'); conceptButton.id = 'concept-mode';
  const researchButton = element('button', 'Research Mode'); researchButton.id = 'research-mode';
  const modeLabel = element('span', '정성 · 무차원');
  modeBar.append(conceptButton, researchButton, modeLabel);
  document.querySelector('.title-block').append(modeBar);
  let active = 'concept', savedPlaying = false, savedVacuumRunning = true, savedDiagramDisabled = false;
  let savedPanels, savedSequence, left, right, note;
  let draft = emptyRecipe(), result = inspectResearchRecipe(draft);
  const inputs = new Map();

  function build() {
    left = element('aside', undefined, 'panel research-control-panel');
    right = element('aside', undefined, 'panel research-results-panel');
    left.id = 'research-conditions'; right.id = 'research-results';
    left.setAttribute('aria-label', 'Research Process Conditions');
    right.setAttribute('aria-label', 'Research Results');
    left.innerHTML = '<h2>Process Conditions <span>PHASE 1</span></h2><p class="research-intro">물리 단위 입력 · 미보정</p>';
    const form = element('form'); form.noValidate = true;
    on(form, 'submit', event => { event.preventDefault(); update(); });
    for (const [key, label, choices] of [['material', 'Material', MATERIALS], ['gas', 'Gas chemistry', GASES]]) {
      const row = element('label', undefined, 'research-field'); row.append(element('span', label));
      const select = element('select'); select.id = `research-${key}`; select.name = key;
      for (const value of choices) { const option = element('option', value === 'C4H2F6-unspecified' ? 'C₄H₂F₆ · 이성질체 미지정' : value); option.value = value; select.append(option); }
      select.value = draft[key]; inputs.set(key, select); row.append(select); form.append(row);
    }
    const basic = new Set(['biasVoltageV', 'ionEnergyEv', 'adsorptionTimeS', 'purge1TimeS', 'activationTimeS', 'purge2TimeS', 'cycleCount']);
    const advanced = element('details', undefined, 'research-advanced');
    advanced.append(element('summary', '전력 · 플럭스 · RF · 환경 조건'));
    for (const field of INPUT_FIELDS) {
      const row = element('label', undefined, 'research-field');
      row.append(element('span', `${field.label} (${field.unit})`));
      const input = element('input'); input.type = 'text'; input.inputMode = field.integer ? 'numeric' : 'decimal';
      input.id = `research-${field.key}`; input.name = field.key; input.placeholder = 'Missing'; input.autocomplete = 'off';
      input.setAttribute('aria-describedby', 'research-unit-note');
      inputs.set(field.key, input); row.append(input); (basic.has(field.key) ? form : advanced).append(row);
    }
    form.append(advanced);
    const unitNote = element('p', 'Bias W / V / ion eV는 별개입니다. Source W로 절대 flux를 추정하지 않습니다.', 'research-note');
    unitNote.id = 'research-unit-note'; form.append(unitNote);
    const actions = element('div', undefined, 'research-actions');
    const check = element('button', '조건 점검'); check.type = 'submit'; check.id = 'research-check';
    const reset = element('button', '입력 초기화'); reset.type = 'button'; reset.id = 'research-reset';
    on(reset, 'click', () => {
      draft = emptyRecipe();
      for (const [key, input] of inputs) input.value = draft[key] ?? '';
      update();
    });
    actions.append(check, reset); form.append(actions); left.append(form);
    const status = element('p', undefined, 'research-note'); status.id = 'research-validation'; status.setAttribute('role', 'status'); left.append(status);
    on(form, 'input', update); on(form, 'change', update);

    right.innerHTML = '<h2>Simulation Results <span>NOT CALIBRATED</span></h2>';
    const metrics = element('dl', undefined, 'research-metrics');
    for (const [id, label, unit] of [['epcNm', 'EPC', 'nm/cycle'], ['cumulativeEtchDepthNm', 'Cumulative depth', 'nm'],
      ['surfaceCoverage', 'Surface coverage', '0–1'], ['residualPolymerNm', 'Residual polymer', 'nm · FC'],
      ['selectivity', 'Selectivity', 'ratio'], ['totalProcessTimeS', 'Total process time', 's']]) {
      const item = element('div'); const value = element('dd', 'N/A'); value.dataset.researchMetric = id;
      item.append(element('dt', label), value, element('small', unit)); metrics.append(item);
    }
    right.append(metrics);
    right.append(element('p', '연구 예측 미활성 · 보정 및 독립 검증 데이터 없음', 'research-note'));
    const run = element('button', '계산 실행 · Phase 2 이후'); run.id = 'research-run'; run.disabled = true; right.append(run);
    const details = element('details', undefined, 'research-reasons'); details.append(element('summary', '계산이 비활성인 이유'));
    const reasons = element('ul'); reasons.id = 'research-reasons'; details.append(reasons); right.append(details);
    const surface = element('section', undefined, 'research-section'); surface.append(element('h3', 'Surface State'));
    surface.append(element('p', 'Coverage · FC layer · modified interface · residual polymer · substrate depth: N/A', 'research-note'));
    surface.append(element('p', '측정·초기 상태와 반응 계수가 없어 표면 상태를 계산하지 않습니다.', 'research-note')); right.append(surface);
    const comparison = element('section', undefined, 'research-section'); comparison.id = 'research-comparison';
    comparison.append(element('h3', 'Experimental Comparison'), element('p', '데이터셋 없음 · 그래프 및 오차 지표 N/A', 'research-note'),
      element('p', 'CSV 비교·보정은 Phase 4입니다. 현재 입력과 내보내기는 브라우저 안에서 처리합니다.', 'research-note')); right.append(comparison);
    const info = element('details', undefined, 'research-model-info'); info.id = 'research-model-info';
    info.append(element('summary', 'Model Information & References'));
    info.append(element('p', RESEARCH_VERSION, 'research-note'));
    const model = element('p', undefined, 'research-note'); model.id = 'research-model-name'; info.append(model);
    info.append(element('p', '원문 확인 수준과 데이터 종류는 별개입니다. 문헌 수치 ≠ 보정 계수. 추출·보정 데이터셋은 0개입니다.', 'research-note'));
    info.append(element('p', `출처 확인: ${referenceDatabase.verificationLevels.join(' / ')}`, 'research-note'));
    info.append(element('p', `데이터 종류: ${referenceDatabase.dataKinds.join(' / ')}. 현재 입력: Unverified user input.`, 'research-note'));
    const list = element('div'); list.id = 'research-references';
    for (const reference of referenceDatabase.references) {
      const entry = element('details', undefined, 'research-reference'); entry.dataset.referenceId = reference.id;
      entry.append(element('summary', `${reference.authors[0]} (${reference.year}) · ${reference.verification.level}`));
      entry.append(element('p', reference.title));
      const link = element('a', reference.doi); link.href = reference.urls.doi; link.target = '_blank'; link.rel = 'noopener noreferrer'; entry.append(link);
      entry.append(element('p', `재료: ${reference.materials.join(', ') || '미확인'} / 가스: ${reference.gases.join(', ') || '미확인'}`));
      for (const finding of reference.findings) entry.append(element('p', finding));
      for (const condition of reference.conditions) entry.append(element('p', `${condition.quantity}: ${condition.value} ${condition.unit} · ${condition.location} · ${condition.dataKind} · 보정 미사용`));
      entry.append(element('p', `확인 범위: ${reference.verification.scope}`));
      entry.append(element('p', `추출 위치: ${reference.extractionLocations.join('; ')}`));
      entry.append(element('p', `권한: ${reference.rights.note}`)); list.append(entry);
    }
    info.append(list); right.append(info);
    const download = element('button', '조건 · 모델 · 출처 JSON 내보내기'); download.id = 'research-export';
    on(download, 'click', () => {
      update(); const blob = new Blob([serializeResearchExport(result)], { type: 'application/json' });
      const url = URL.createObjectURL(blob), link = element('a');
      link.href = url; link.download = 'ale-research-phase1.json'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }); right.append(download);
    workspace.insertBefore(left, conceptPanels[0]); workspace.insertBefore(right, conceptPanels[1]);
    note = element('p', 'Research Mode · Concept 공정·장비 운전 일시정지. 3D는 연구 계산과 아직 연결되지 않았습니다.', 'research-view-note');
    sequence.append(note); update();
  }
  function update() {
    if (!left) return;
    for (const [key, input] of inputs) draft[key] = input.value;
    result = inspectResearchRecipe(draft);
    const invalid = new Set(result.validation.errors.map(e => e.field));
    for (const [key, input] of inputs) input.setAttribute('aria-invalid', String(invalid.has(key)));
    const errors = result.validation.errors;
    left.querySelector('#research-validation').textContent = errors.length ? errors.map(e => e.message).join(' ') :
      `입력 오류 0 · 필수 Missing ${result.validation.missing.length}개 · 연구 예측 미활성`;
    const reasons = right.querySelector('#research-reasons'); reasons.replaceChildren(...result.reasons.map(reason => element('li', reason)));
    right.querySelector('#research-model-name').textContent = `${result.model?.id || '미지원 조합'} · 구현 전 / 미보정`;
    const linked = new Set(result.model?.referenceIds || []);
    right.querySelectorAll('[data-reference-id]').forEach(entry => entry.dataset.linked = String(linked.has(entry.dataset.referenceId)));
  }
  function setMode(next, updateURL = true) {
    if (!['concept', 'research'].includes(next) || next === active) return;
    if (next === 'research') {
      if (!left) build();
      savedPlaying = clock.playing;
      savedVacuumRunning = vacuum.running; savedDiagramDisabled = vacuumDiagram.disabled;
      savedPanels = conceptPanels.map(panel => panel.hidden);
      savedSequence = originalSequence.map(node => ({ visibility: node.style.visibility, inert: node.inert, aria: node.getAttribute('aria-hidden') }));
      setPlaying(false);
      vacuum.running = false; vacuumDiagram.disabled = true;
      conceptPanels.forEach(panel => { panel.hidden = true; });
      originalSequence.forEach(node => { node.style.visibility = 'hidden'; node.inert = true; node.setAttribute('aria-hidden', 'true'); });
      left.hidden = false; right.hidden = false; note.hidden = false;
    } else {
      left.hidden = true; right.hidden = true; note.hidden = true;
      conceptPanels.forEach((panel, index) => { panel.hidden = savedPanels[index]; });
      originalSequence.forEach((node, index) => {
        const saved = savedSequence[index]; node.style.visibility = saved.visibility; node.inert = saved.inert;
        if (saved.aria === null) node.removeAttribute('aria-hidden'); else node.setAttribute('aria-hidden', saved.aria);
      });
      vacuum.running = savedVacuumRunning; vacuumDiagram.disabled = savedDiagramDisabled;
      setPlaying(savedPlaying);
    }
    active = next; workspace.dataset.aleMode = active;
    conceptButton.setAttribute('aria-pressed', String(active === 'concept'));
    researchButton.setAttribute('aria-pressed', String(active === 'research'));
    modeLabel.textContent = active === 'concept' ? '정성 · 무차원' : 'Phase 1 · 미보정';
    if (updateURL) {
      const url = new URL(location.href);
      if (active === 'concept') url.searchParams.delete('mode'); else url.searchParams.set('mode', 'research');
      history.replaceState(history.state, '', url);
    }
  }
  conceptButton.setAttribute('aria-pressed', 'true'); researchButton.setAttribute('aria-pressed', 'false');
  on(conceptButton, 'click', () => setMode('concept')); on(researchButton, 'click', () => setMode('research'));
  if (new URLSearchParams(location.search).get('mode') === 'research') setMode('research', false);
  return { setMode, get mode() { return active; }, get result() { return structuredClone(result); },
    exportJSON: () => serializeResearchExport(result), dispose: () => abort.abort() };
}
