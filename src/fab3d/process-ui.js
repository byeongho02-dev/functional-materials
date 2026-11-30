import { DEFAULT_RECIPE, GASES, MATERIALS, normalizeRecipe, transportState } from './recipe.js';
import { compareCycle } from './process.js';
import { PARTICLE_TYPES } from './plasma.js';
import { fitLines } from './plasma-view.js';

const fieldInfo = [
  ['flow', '전구체 공급', 0, 2, 0.1, '상대값'], ['source', 'Source 구동', 0.25, 2, 0.05, '상대값'],
  ['bias', 'Bias 가속 구동', 0, 3.5, 0.1, '상대값'], ['pressure', '수송 비교 압력', 0.25, 3, 0.05, '상대값'],
  ['adsorption', '개질 시간', 0.5, 10, 0.5, '모형 s'], ['purge1', '1차 퍼지', 0.25, 6, 0.25, '모형 s'],
  ['removal', '제거 시간', 0.5, 10, 0.5, '모형 s'], ['purge2', '2차 퍼지', 0.25, 6, 0.25, '모형 s'],
];
const node = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const format = n => Number.isFinite(n) ? n.toFixed(2) : '—';
const chartNames = { energy: 'ALE window · 이온 에너지 비교', coverage: '개질 site · 시간', cycles: 'Cycle당 제거 지표', depth: '누적 제거 지표', layers: '개질층·잔류·스퍼터링', halves: '같은 조건의 반쪽 반응 비교' };

export class ProcessUI {
  constructor(clock, handlers) {
    this.clock = clock; this.handlers = handlers; this.fields = new Map(); this.abort = new AbortController(); this.cacheKey = '';
    const signal = this.abort.signal, app = document.querySelector('.app-shell');
    this.recipe = node('details', 'unified-disclosure process-recipe'); this.recipe.id = 'process-recipe';
    this.summary = node('summary'); this.recipe.append(this.summary);
    const intro = node('p', 'process-note', '조건을 바꾸면 현재 실험을 처음부터 재생합니다. 구동·유량·압력은 정성적 상대값이며 W·sccm·V·eV 설정값이 아닙니다.');
    this.recipe.append(intro);
    const pair = node('div', 'process-pair');
    const select = (key, label, options, parent) => {
      const wrap = node('label', 'process-field', label), e = node('select'); e.id = 'recipe-' + key;
      for (const [value, text] of options) { const o = node('option', '', text); o.value = value; e.append(o); }
      wrap.htmlFor = e.id; wrap.append(e); parent.append(wrap); this.fields.set(key, e);
      e.addEventListener('change', () => this.applyFields(), { signal });
    };
    select('material', '기판', Object.entries(MATERIALS).map(([k, v]) => [k, v.label]), pair);
    select('gas', '전구체 · Ar 운반/활성화 기체', Object.entries(GASES).map(([k, v]) => [k, v.label]), pair);
    this.recipe.append(pair);
    this.support = node('p', 'process-support'); this.support.id = 'recipe-support'; this.support.setAttribute('role', 'status'); this.recipe.append(this.support);
    this.structure = node('p', 'process-note'); this.structure.id = 'recipe-structure'; this.recipe.append(this.structure);
    for (const [key, name, min, max, step, unit] of fieldInfo) {
      const label = node('label', 'process-field'), row = node('span', 'range-heading');
      const text = node('span', '', name), output = node('output'); output.id = 'recipe-' + key + '-value';
      const e = node('input'); e.type = 'range'; e.id = 'recipe-' + key; e.min = min; e.max = max; e.step = step;
      label.htmlFor = e.id; output.htmlFor = e.id; row.append(text, output); label.append(row, e); this.recipe.append(label);
      const help = { flow: '공급 dose가 표면 개질·FC 층에 반영됩니다.', source: '전자 가열과 활성종·이온 공급의 비교값입니다.', bias: '쉬스의 추가 가속 비교이며 실제 이온 eV가 아닙니다.', pressure: '진공 HUD 설정 압력과 다른 충돌 비교값입니다.' }[key];
      if (help) label.append(node('small', 'process-note', help));
      this.fields.set(key, e);
      const show = () => { output.textContent = Number(e.value).toFixed(key.includes('purge') || key === 'source' || key === 'pressure' ? 2 : 1) + ' ' + unit; };
      e.addEventListener('input', show, { signal });
      e.addEventListener('change', () => this.applyFields(), { signal });
      e._showValue = show;
    }
    select('cycles', '목표 cycle', [[0, '연속'], [1, '1 cycle'], [3, '3 cycles'], [5, '5 cycles'], [10, '10 cycles'], [50, '50 cycles']], this.recipe);
    const reset = node('button', '', '기본 조건'); reset.type = 'button'; reset.id = 'recipe-defaults';
    reset.addEventListener('click', () => { handlers.apply(DEFAULT_RECIPE); this.sync(); }, { signal }); this.recipe.append(reset);
    this.recipe.append(node('p', 'process-note', '수송 비교 압력은 충돌 경향을 비교하는 별도 가정입니다. 위 진공 압력은 기존 진공 모형 값이며, MFC 유량/설정 압력 피드백을 계산하지 않습니다. TV는 모형의 퍼지 잔류 감소에 정성적으로 연결됩니다.'));
    document.querySelector('.vac-pumps').before(this.recipe);

    const canvas = document.getElementById('surface'), section = canvas.closest('section');
    const views = node('div', 'process-view-buttons'); views.setAttribute('role', 'group'); views.setAttribute('aria-label', '원리 확대 보기');
    for (const [mode, text] of [['surface', '표면 원자'], ['plasma', '플라즈마 경로']]) {
      const b = node('button', '', text); b.type = 'button'; b.dataset.processView = mode; b.setAttribute('aria-pressed', String(mode === 'surface'));
      b.addEventListener('click', () => {
        handlers.view(mode); for (const el of views.children) el.setAttribute('aria-pressed', String(el === b));
        canvas.setAttribute('aria-label', mode === 'surface' ? '같은 16개 site의 재료별 결합·개질·제거 개념 확대' : '같은 공정 시계의 전자 충돌, 중성종, 여기종, 라디칼, 이온 및 쉬스 이동 개념');
      }, { signal }); views.append(b);
    }
    canvas.before(views);
    const legend = node('div', 'process-species');
    for (const [key, p] of Object.entries(PARTICLE_TYPES)) {
      const item = node('span'), dot = node('i'); dot.style.background = p.color; item.append(dot, document.createTextNode(p.label)); legend.append(item);
    }
    legend.append(node('span', '', '표면 결합종: Cl 또는 C/F 층 · 산화막 O: 붉은색'));
    canvas.after(legend);
    this.event = node('p', 'process-event'); this.event.id = 'process-event'; this.event.setAttribute('aria-live', 'off');
    const step = node('button', 'process-step', '선택 site의 다음 사건'); step.type = 'button'; step.id = 'process-next-event';
    step.addEventListener('click', () => handlers.step(), { signal });
    section.append(this.event, step, node('p', 'process-note', '입자와 결합 그림은 대표 표식입니다. 모든 파편·원자 수·실제 속도/밀도를 그린 것이 아닙니다.'));

    this.analysis = node('details', 'unified-disclosure process-analysis'); this.analysis.id = 'process-analysis';
    this.analysis.append(node('summary', '', '반응 원리 · ALE window 분석'));
    this.regime = node('p', 'process-regime'); this.regime.id = 'process-regime'; this.analysis.append(this.regime);
    const metrics = node('dl', 'process-metrics'); this.outputs = new Map();
    for (const [key, label] of [['coveragePeak', '개질 도달 site'], ['epc', '현재 cycle 제거'], ['depth', '누적 제거'], ['residualLayer', '현재 FC 모형량']]) {
      const d = node('div'); d.append(node('dt', '', label)); const out = node('dd', '', '—'); out.dataset.metric = key; this.outputs.set(key, out); d.append(out); metrics.append(d);
    }
    this.analysis.append(metrics);
    this.chartSelect = node('select'); this.chartSelect.id = 'process-chart'; this.chartSelect.setAttribute('aria-label', '반응 분석 그래프');
    for (const [k, v] of Object.entries(chartNames)) { const o = node('option', '', v); o.value = k; this.chartSelect.append(o); }
    this.chartSelect.addEventListener('change', () => this.drawChart(), { signal }); this.analysis.append(this.chartSelect);
    this.chart = node('canvas', 'process-chart'); this.chart.id = 'process-chart-canvas'; this.chart.setAttribute('role', 'img');
    this.analysis.append(this.chart); this.caption = node('p', 'process-note'); this.caption.id = 'process-chart-caption'; this.analysis.append(this.caption);
    const compare = node('div', 'process-compare-buttons');
    for (const [regime, text] of [['low', '불완전 제거'], ['window', 'ALE window'], ['high', '스퍼터링']]) {
      const b = node('button', '', text); b.type = 'button'; b.dataset.compareRegime = regime;
      b.addEventListener('click', () => {
        const m = clock.model; if (!m) return;
        const e = regime === 'low' ? m.onset * 0.45 : regime === 'high' ? m.sputter + 0.8 : (m.complete + m.sputter) / 2;
        handlers.apply({ bias: Math.min(3.5, Math.round(e * (1 + 0.1 * clock.recipe.pressure) * 10) / 10) }, true); this.sync();
      }, { signal }); compare.append(b);
    }
    this.analysis.append(compare, node('p', 'process-note', '위 버튼은 현재 전원·시작층 조건으로 cycle 완료 상태를 바로 비교합니다. 그래프와 제거값은 정규화한 모형 지표이며 실측 EPC·nm/cycle이 아닙니다.'));
    const theory = node('details', 'process-theory');
    theory.innerHTML = '<summary>왜 이렇게 달라지나요?</summary><p><b>전자 충돌</b>은 분자를 나누는 해리, 전자를 떼는 이온화, 내부 에너지를 높이는 여기로 구별합니다. 라디칼은 짝짓지 않은 전자를 가진 종입니다. 여기서는 중성 라디칼을, 이온은 전하를 가진 종을 구별해 그립니다.</p><p><b>Source</b>는 전자 가열과 활성종 공급, <b>Bias</b>는 쉬스와 이온의 추가 가속에 관계합니다. 실제로 두 구동은 상호 영향을 줍니다. Bias OFF도 모든 이온·자연 쉬스가 없어진다는 뜻은 아닙니다.</p><p><b>Si</b>의 염소화는 표면 반응 자리를 바꿉니다. <b>SiO₂</b>의 FC-assisted 경로는 C/F 층과 산화막 계면이 함께 작용합니다. 전구체 공급량 제어를 모든 조건에서의 자기제한 증착이라고 해석하면 안 됩니다.</p><p><b>연속 RIE</b>는 반응종과 이온 충격을 함께 공급하는 반면, 이 ALE 실험은 개질 → 퍼지 → 활성화·제거 → 퍼지를 분리합니다. 자기 제한성은 정해진 조건에서 반응이 더 진행되지 않는 포화 특성입니다. 모든 기체·표면에서 성립하지 않습니다.</p><p><b>피복 포화</b>와 <b>제거 포화</b>는 다른 조건입니다. 에너지가 낮으면 개질층이 남고, 적절하면 유한한 개질층이 제거되며, 지나치면 비개질층도 손상될 수 있습니다. 퍼지 부족·두꺼운 FC 잔류도 확인하세요.</p><p>수송 비교에서는 온도·충돌 단면적을 고정했습니다. 압력 증가가 실제 모든 에너지 분포에서 같은 변화를 만든다는 뜻은 아닙니다. Bias 전압·전력과 입사 이온 에너지도 같은 물리량이 아닙니다.</p><p><a href="https://doi.org/10.1116/1.4913379" target="_blank" rel="noopener noreferrer">Si ALE 개요</a> · <a href="https://doi.org/10.1116/1.4935462" target="_blank" rel="noopener noreferrer">FC-assisted ALE</a> · <a href="./docs/fab3d/SCIENCE-DEC01.md">확인 자료·모형 가정</a></p>';
    this.analysis.append(theory); document.querySelector('.stage-description').after(this.analysis);
    this.analysis.addEventListener('toggle', () => { if (this.analysis.open) this.drawChart(); }, { signal });
    this.observer = new ResizeObserver(() => { if (this.analysis.open) this.drawChart(); }); this.observer.observe(this.chart);
    this.sync();
  }
  applyFields() {
    try {
      const r = Object.fromEntries([...this.fields].map(([key, e]) => [key, ['gas', 'material'].includes(key) ? e.value : Number(e.value)]));
      this.handlers.apply(normalizeRecipe(r)); this.sync();
    } catch (error) { this.support.textContent = error.message; }
  }
  sync() {
    const c = this.clock, m = c.model;
    for (const [key, e] of this.fields) { e.value = c.recipe[key]; e._showValue?.(); }
    this.summary.textContent = `${c.recipe.material} · ${GASES[c.recipe.gas].label}${c.recipe.gas === 'Ar' ? ' 단독' : '/Ar'} · 반응 조건`;
    this.support.textContent = m ? m.title + ' · 정성 학습 모형' : '현재 미지원 조합 · 반응/EPC를 계산하지 않습니다. 관련 연구가 없다는 뜻은 아닙니다.';
    this.structure.textContent = `${GASES[c.recipe.gas].name}: ${GASES[c.recipe.gas].structure}. ${MATERIALS[c.recipe.material].motif}.` + (c.recipe.gas === 'BF3' ? ' BF₃ 자체에 탄소가 없지만 혼합 기체·chamber의 탄소 오염까지 없는 것은 아닙니다.' : '');
    this.cacheKey = ''; this.update();
  }
  update() {
    const c = this.clock, m = c.metrics();
    const active = c.timeline.filter(e => e.siteId === this.handlers.selected() && e.at <= c.time && e.status === 'applied').at(-1);
    const name = { 'precursor-inlet': '중성 전구체 유입', 'electron-heating': '전자 가열', dissociation: '해리', excitation: '여기', 'argon-inlet': 'Ar 유입', 'electron-ion-heating': '전자 가열', ionization: '이온화', arrival: '활성종 입사', adsorption: '표면 개질', 'ion-arrival': '쉬스 이온 입사', activation: '이온 활성화', removal: '개질층 제거', exhaust: '부산물 배기', sputter: '비개질층 스퍼터링', 'sputter-exhaust': '스퍼터 생성물 배기' };
    this.event.textContent = active ? `${active.id} · ${name[active.type]}` : '같은 cycle/site ID로 기상 과정과 표면 반응을 연결합니다.';
    this.regime.textContent = !m.supported ? '미지원 · 수치 결과 없음' : `${m.regime} · 기상 잔류 비교 ${Math.round(m.gasResidual * 100)}%`;
    for (const [key, out] of this.outputs) {
      const text = !m.supported ? '—' : key === 'coveragePeak' ? Math.round(m[key] * 100) + '%' : format(m[key]) + ' 상대';
      if (out.textContent !== text) out.textContent = text;
    }
    for (const b of this.analysis.querySelectorAll('[data-compare-regime]')) b.disabled = !m.supported;
    if (this.analysis.open) this.drawChart();
  }
  comparisons() {
    const c = this.clock, key = JSON.stringify([c.recipe, c.plasmaOn, c.biasOn, c.cycleFilmStart, c.pumping]);
    if (key === this.cacheKey) return this.cache;
    const start = { film: c.cycleFilmStart, pumping: c.pumping }, power = { plasmaOn: c.plasmaOn, biasOn: c.biasOn };
    const current = compareCycle(c.recipe, power, start);
    const energy = Array.from({ length: 26 }, (_, i) => {
      const recipe = { ...c.recipe, bias: i * 3.5 / 25 };
      return { x: transportState(recipe).ionEnergyRelative, y: compareCycle(recipe, power, start).epc };
    });
    this.cache = { current, energy, halves: [current.epc, compareCycle(c.recipe, { ...power, biasOn: false }, start).epc, compareCycle({ ...c.recipe, flow: 0 }, power, start).epc] };
    this.cacheKey = key; return this.cache;
  }
  drawChart() {
    const canvas = this.chart, w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
    const ctx = canvas.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, w, h);
    const c = this.clock, m = c.metrics(), kind = this.chartSelect.value;
    canvas.setAttribute('aria-label', chartNames[kind] + ' · 정규화된 교육용 지표');
    ctx.font = '10px system-ui'; ctx.fillStyle = '#b7ccd5';
    if (!m.supported) { fitLines(ctx, '미지원 조합: 0 식각이라고 단정하지 않으며 EPC를 산출하지 않습니다.', 12, 36, w - 24); this.caption.textContent = '지원 모델: Si/Cl₂/Ar 또는 SiO₂/c-C₄F₈/Ar.'; return; }
    const L = 32, R = w - 12, T = 29, B = h - 35;
    let xmax = 1, ymax = 1;
    const x = n => L + n / xmax * (R - L), y = n => B - n / ymax * (B - T);
    const axes = (a, b, xlabel, ylabel, numericTicks = true) => {
      xmax = Math.max(a, 1e-6); ymax = Math.max(b, 1);
      ctx.strokeStyle = '#405664'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(L, T); ctx.lineTo(L, B); ctx.lineTo(R, B); ctx.stroke();
      ctx.fillStyle = '#91adbb'; ctx.fillText(ylabel, L, 12);
      for (const v of [0, ymax / 2, ymax]) ctx.fillText(v.toFixed(v < 10 ? 1 : 0), 3, y(v) + 3);
      if (numericTicks) for (const v of [0, xmax / 2, xmax]) { const text = v.toFixed(xmax < 10 ? 1 : 0); ctx.fillText(text, Math.min(x(v) - 6, w - ctx.measureText(text).width - 2), B + 15); }
      ctx.fillText(xlabel, L, h - 5);
    };
    const line = (points, color = '#91d7c7') => { ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(x(p.x), y(p.y)) : ctx.moveTo(x(p.x), y(p.y))); ctx.stroke(); };
    const dot = (px, py) => { ctx.fillStyle = '#91d7c7'; ctx.beginPath(); ctx.arc(x(px), y(py), 3, 0, 7); ctx.fill(); };
    if (kind === 'energy') {
      const data = this.comparisons().energy, xmax = data.at(-1).x;
      axes(xmax, Math.max(1, ...data.map(p => p.y)), '입사 에너지 비교 지표', '완료 cycle 제거 지표');
      const bands = [[0, c.model.complete, '#dfa86b18', '불완전'], [c.model.complete, c.model.sputter, '#91d7c71c', '포화'], [c.model.sputter, xmax, '#dc81701c', '스퍼터']];
      for (const [a, b, color, text] of bands) { ctx.fillStyle = color; ctx.fillRect(x(a), T, x(b) - x(a), B - T); ctx.fillStyle = '#aabfc9'; ctx.fillText(text, (x(a) + x(b)) / 2 - 14, 25); }
      line(data); ctx.strokeStyle = '#a8c6e2'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x(m.ionEnergyRelative), T); ctx.lineTo(x(m.ionEnergyRelative), B); ctx.stroke(); ctx.setLineDash([]);
      this.caption.textContent = '곡선은 같은 시작층·전원을 한 cycle 유지한 가상 비교입니다. 세로선은 현재 가속 조건이며, 진행 중 제거량은 위 수치와 표면에 반영됩니다. 축은 eV가 아닙니다.';
    } else if (kind === 'coverage') {
      axes(c.recipe.adsorption, 1, '개질 단계의 모형 시간', '개질에 도달한 site 비율');
      const events = c.events.filter(e => e.type === 'adsorption' && e.status === 'applied').toSorted((a, b) => a.at - b.at);
      const ps = [{ x: 0, y: 0 }]; let n = 0;
      for (const e of events) { ps.push({ x: e.at, y: n / 16 }, { x: e.at, y: ++n / 16 }); }
      ps.push({ x: Math.min(c.time, c.recipe.adsorption), y: n / 16 }); line(ps);
      this.caption.textContent = '현재 cycle에서 개질에 한 번 도달한 site의 기록입니다. 제거 후 남은 피복과 다릅니다. SiO₂의 FC 공급은 이 비율이 포화돼도 더 늘 수 있습니다.';
    } else if (kind === 'cycles' || kind === 'depth') {
      const points = c.history.map(p => ({ x: p.cycle, y: kind === 'cycles' ? p.epc : p.depth }));
      if (c.history.at(-1)?.cycle !== c.cycle) points.push({ x: c.cycle, y: kind === 'cycles' ? m.epc : m.depth });
      axes(Math.max(1, c.cycle), Math.max(1, ...points.map(p => p.y)), 'Cycle · 마지막은 진행 중일 수 있음', kind === 'cycles' ? 'Cycle당 제거 지표' : '누적 제거 지표');
      line(kind === 'depth' ? [{ x: 0, y: 0 }, ...points] : points); for (const p of points) dot(p.x, p.y);
      this.caption.textContent = '같은 ProcessClock의 완료 cycle 기록과 현재 진행 상태입니다. nm·실제 원자층 수가 아니며 잔류 FC와 비개질층 제거도 확인하세요.';
    } else if (kind === 'layers') {
      const values = [['개질층 제거', m.modifiedRemoval], ['비개질 sputter', m.unmodifiedSputter], ['FC 잔류 모형량', m.residualLayer], ['기상 잔류 비교', m.gasResidual]];
      values.forEach(([text, v], i) => { const yy = 20 + i * 38; ctx.fillStyle = '#b7ccd5'; ctx.fillText(text + '  ' + format(v), 10, yy); ctx.fillStyle = '#2b3d49'; ctx.fillRect(10, yy + 7, w - 20, 8); ctx.fillStyle = i === 1 ? '#dc9584' : '#91d7c7'; ctx.fillRect(10, yy + 7, (w - 20) * v / Math.max(1, v), 8); });
      this.caption.textContent = '서로 다른 모형 지표를 각각 정규화한 표시입니다. FC 잔류 모형량과 기상 잔류는 같은 물리 단위가 아니며 표면 결합종이 퍼지로 모두 지워지지는 않습니다.';
    } else {
      const values = this.comparisons().halves; axes(3, Math.max(1, ...values), '동일 출발층의 단계 대조', 'Cycle당 제거 지표', false);
      ['두 단계', 'Bias OFF', '전구체 OFF'].forEach((text, i) => { ctx.fillStyle = '#91d7c7'; ctx.fillRect(x(i + 0.3), y(values[i]), (R - L) / 5, B - y(values[i])); ctx.fillStyle = '#aabfc9'; ctx.fillText(text, x(i + 0.2), B + 15); });
      this.caption.textContent = '같은 시작층·Source·압력 조건에서 Bias 또는 전구체 공급만 끈 대조입니다. 결합한 단계의 효과를 살펴보는 모형이며 측정한 synergy 값은 아닙니다.';
    }
  }
  dispose() { this.abort.abort(); this.observer.disconnect(); }
}
