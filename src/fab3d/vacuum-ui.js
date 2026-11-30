import { VACUUM_VALVES, formatPressure } from './vacuum-model.js';
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attributes = {}, text = '') => {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
};
export class VacuumUI {
  constructor(model, handlers) {
    this.model = model; this.handlers = handlers;
    this.edges = new Map(); this.devices = new Map(); this.fields = new Map(); this.lastMessage = ''; this.lastHistory = '';
    this.app = document.querySelector('.app-shell'); this.app.classList.add('unified-equipment');
    const controls = document.querySelector('.control-content');
    const structure = document.createElement('details'); structure.id = 'structure-options'; structure.className = 'unified-disclosure';
    structure.innerHTML = '<summary>3D 표시 · 부품</summary>';
    while (this.get('power-note').nextElementSibling) structure.append(this.get('power-note').nextElementSibling);
    const pumps = document.createElement('section'); pumps.className = 'vac-pumps';
    pumps.innerHTML = [
      '<h3 class="unified-section-title">펌프 · 배기 경로</h3>',
      '<div class="vac-pump-control"><div><b>Dry Pump</b><small>Main 러핑 · TMP backing</small></div><button id="vac-dry" type="button" data-control="dry" aria-label="Dry Pump 전원">ON</button></div>',
      '<div class="vac-pump-control"><div><b>TMP</b><small id="vac-tmp-speed"></small></div><button id="vac-tmp" type="button" data-control="tmp" aria-label="TMP 전원">ON</button></div>',
      '<div class="vac-pump-control"><div><b>Rotary Pump</b><small>Load Lock 전용 · 저진공</small></div><button id="vac-rotary" type="button" data-control="rotary" aria-label="Rotary Pump 전원">OFF</button></div>',
      '<label class="vac-throttle" for="vac-throttle">TV · 스로틀 개도 <output id="vac-throttle-value" for="vac-throttle">100%</output><input id="vac-throttle" type="range" min="0" max="100" step="5" value="100"><small>배기 속도 비교 · GV-M 격리와 구분<br>설정 압력의 자동 제어는 계산하지 않습니다.</small></label>',
      '<div id="vac-valves" class="vac-valves"></div>',
    ].join('');
    controls.append(pumps, structure);
    document.querySelector('.control-panel .panel-heading h2').textContent = 'RF · 펌프 · 밸브';
    document.querySelector('.detail-panel .panel-heading h2').textContent = '표면 · Load Lock';
    document.querySelector('#viewer-title').textContent = 'ICP · Load Lock';
    const open = document.createElement('button'); open.id = 'vac-open-diagram'; open.type = 'button'; open.textContent = '배관 계통도';
    document.querySelector('.viewer-toolbar').append(open);
    const pressures = document.createElement('section'); pressures.className = 'vac-pressure-strip'; pressures.setAttribute('aria-label', '장비 압력 · 교육용 모델');
    pressures.innerHTML = '<div><span>Main · Dry/TMP</span><b id="vac-pressure-main">—</b><small>Torr</small><span id="vac-ig" class="visually-hidden"></span></div><div><span>Load Lock · Rotary</span><b id="vac-pressure-loadlock">—</b><small>Torr</small></div><div><span>Main 포어라인</span><b id="vac-pressure-foreline">—</b><small>Torr</small></div>';
    document.querySelector('.camera-toolbar').after(pressures);
    const right = document.querySelector('.detail-scroll');
    const part = document.querySelector('.part-detail');
    const inspector = document.createElement('details'); inspector.id = 'part-inspector'; inspector.className = 'unified-disclosure'; inspector.innerHTML = '<summary>선택한 부품 설명</summary>'; inspector.append(part);
    const operations = document.createElement('section'); operations.className = 'vac-operations';
    operations.innerHTML = [
      '<div class="vac-sequence"><div class="vac-sequence-header"><h3>진공 운전</h3><label for="vac-speed">시간 <select id="vac-speed"><option value="1">1×</option><option value="5" selected>5×</option><option value="20">20×</option></select></label></div>',
      '<div class="vac-auto-actions"><button type="button" data-sequence="pumpdown">전체 배기</button><button type="button" data-sequence="pumpLL">LL Rotary 배기</button><button type="button" data-sequence="ventLL">LL 벤트</button><button type="button" data-sequence="shutdown">격리·정지</button></div>',
      '<div class="vac-sequence-state"><span id="vac-sequence-state"></span><button id="vac-sequence-stop" type="button" hidden>자동 중지</button></div>',
      '<p id="vac-message" class="vac-message" role="status" aria-live="polite"></p></div>',
      '<section class="vac-transfer"><h3>Load Lock · 웨이퍼 이송</h3><p id="vac-wafer-location" class="vac-wafer-location"></p><p id="vac-transfer-condition" class="vac-transfer-condition"></p>',
      '<div class="vac-transfer-buttons"><button type="button" data-transfer="loadlock">Main에서 LL로</button><button type="button" data-transfer="main">LL에서 Main으로</button></div>',
      '<button type="button" id="vac-door" class="vac-door-button" aria-pressed="false">도어 열기</button><div class="vac-transfer-buttons"><button type="button" data-wafer="load">웨이퍼 반입</button><button type="button" data-wafer="unload">웨이퍼 반출</button></div></section>',
      '<details class="unified-disclosure"><summary>운전 기록 · 초기화</summary><ol id="vac-history" class="vac-history"></ol><button id="vac-cold-reset" type="button">대기압 초기화</button><p class="vac-model-note">압력·시간·임계값은 교육용 가정입니다. LL은 전용 Rotary Pump로 배기합니다.</p></details>',
    ].join('');
    right.append(operations, inspector);
    this.dialog = document.createElement('dialog'); this.dialog.id = 'vac-schematic-dialog'; this.dialog.setAttribute('aria-labelledby', 'vac-diagram-title');
    this.dialog.innerHTML = '<div class="vac-dialog-heading"><div><h2 id="vac-diagram-title">배관 계통도</h2><p>Main → TV → GV-M → TMP → FV → Dry<br>Load Lock → RV-L → 전용 Rotary</p></div><button id="vac-close-diagram" type="button">닫기</button></div><div id="vac-schematic" class="vac-schematic"></div>';
    this.app.append(this.dialog);
    for (const valve of VACUUM_VALVES) {
      const row = document.createElement('div'); row.className = 'vac-valve-row'; row.title = valve.path;
      const label = document.createElement('div'), code = document.createElement('b'), name = document.createElement('span');
      code.textContent = valve.code; name.textContent = valve.name; label.append(code, name);
      const button = document.createElement('button'); button.type = 'button'; button.dataset.control = valve.id;
      button.setAttribute('aria-label', valve.code + ' ' + valve.name); button.setAttribute('aria-pressed', 'false'); button.textContent = '닫힘';
      row.append(label, button); this.get('vac-valves').append(row);
    }
    this.app.addEventListener('click', event => {
      const control = event.target.closest('[data-control]'); if (control) this.command(control.dataset.control);
      const sequence = event.target.closest('[data-sequence]');
      if (sequence) {
        if (['pumpdown', 'shutdown'].includes(sequence.dataset.sequence)) this.handlers.stopProcess();
        this.handlers.action(() => this.model.startSequence(sequence.dataset.sequence));
      }
      const transfer = event.target.closest('[data-transfer]');
      if (transfer) this.handlers.action(() => this.model.startTransfer(transfer.dataset.transfer));
      const wafer = event.target.closest('[data-wafer]');
      if (wafer) this.handlers.action(() => this.model.handleWafer(wafer.dataset.wafer));
    });
    open.addEventListener('click', () => { this.dialog.showModal(); this.drawDiagram(); });
    this.get('vac-close-diagram').addEventListener('click', () => this.dialog.close());
    this.get('vac-door').addEventListener('click', () => this.handlers.action(() => this.model.setDoor(!this.model.doorOpen)));
    this.get('vac-sequence-stop').addEventListener('click', () => this.handlers.action(() => this.model.stopSequence()));
    this.get('vac-cold-reset').addEventListener('click', () => this.handlers.coldReset());
    this.get('vac-speed').addEventListener('change', event => { this.model.speed = Number(event.target.value); });
    this.get('vac-throttle').addEventListener('input', event => this.handlers.action(() => this.model.setThrottle(Number(event.target.value) / 100)));
    this.resizeObserver = new ResizeObserver(() => this.drawDiagram()); this.resizeObserver.observe(this.get('vac-schematic'));
    this.update();
  }
  get(id) { return document.getElementById(id); }
  deviceState(id) { return id === 'dry' ? this.model.dryOn : id === 'tmp' ? this.model.tmpOn : id === 'rotary' ? this.model.rotaryOn : this.model.valves[id]; }
  command(id) { this.handlers.action(() => this.model.command(id, !this.deviceState(id))); }
  drawDiagram() {
    const container = this.get('vac-schematic'), w = container.clientWidth, h = container.clientHeight;
    if (!w || !h || !this.dialog.open) return;
    const mobile = w < 520;
    this.edges.clear(); this.devices.clear(); this.fields.clear();
    const svg = el('svg', { viewBox: '0 0 ' + w + ' ' + h, width: '100%', height: '100%', role: 'group', 'aria-label': '진공 펌프와 밸브 계통도' });
    svg.append(el('title', {}, 'Main Dry Pump·TMP와 Load Lock 전용 Rotary Pump의 분리된 배기 경로'));
    const c = mobile ? {
      mx: w * 0.29, my: 180, mw: Math.min(150, w * 0.4), mh: 140, ly: 420, lh: 110,
      tx: w * 0.86, ty: 215, dx: w * 0.86, dy: 65, trunk: w - 18,
      gateM: [w * 0.67, 215], foreline: [w * 0.69, 125], roughM: [w * 0.69, 298],
      roughL: [w * 0.69, 455], gateL: [w * 0.29, 300], ventM: [24, 180], ventL: [24, 420], ventF: [w * 0.75, 340],
    } : {
      mx: w * 0.26, my: h * 0.375, mw: Math.min(220, w * 0.27), mh: h * 0.42, ly: h * 0.84, lh: h * 0.21,
      tx: w * 0.64, ty: h * 0.34, dx: w * 0.91, dy: h * 0.12, trunk: w * 0.82,
      gateM: [w * 0.5, h * 0.34], foreline: [w * 0.73, h * 0.12], roughM: [w * 0.51, h * 0.56],
      roughL: [w * 0.63, h * 0.84], gateL: [w * 0.26, h * 0.68],
      ventM: [w * 0.26 - Math.min(220, w * 0.27) / 2 - 30, h * 0.4],
      ventL: [w * 0.26 - Math.min(220, w * 0.27) / 2 - 30, h * 0.84], ventF: [w * 0.91, h * 0.65],
    };
    const right = c.mx + c.mw / 2, left = c.mx - c.mw / 2;
    const mainTop = c.my - c.mh / 2, mainBottom = c.my + c.mh / 2, llTop = c.ly - c.lh / 2;
    const pipe = (id, points) => {
      const path = el('path', { d: points.map((p, i) => (i ? 'L ' : 'M ') + p[0] + ' ' + p[1]).join(' '), class: 'vac-pipe', fill: 'none', 'data-path': id || '' });
      svg.append(path); if (id) this.edges.set(id, path); return path;
    };
    pipe('gateM', [[right, c.ty], c.gateM, [c.tx - 29, c.ty]]);
    const tvX = mobile ? w * 0.55 : (right + c.gateM[0]) / 2;
    const tv = el('g', { 'aria-label': 'TV 압력 조절 · 개도는 왼쪽 슬라이더로 제어', 'data-throttle-symbol': '' });
    tv.append(el('circle', { cx: tvX, cy: c.ty, r: 8, class: 'vac-gauge' }));
    const blade = el('line', { x1: tvX - 7, y1: c.ty, x2: tvX + 7, y2: c.ty, stroke: '#a5e3c9', 'stroke-width': 2 });
    const value = el('text', { x: tvX, y: c.ty + 23, 'text-anchor': 'middle', class: 'vac-diagram-meta' });
    tv.append(blade, el('text', { x: tvX, y: c.ty - 15, 'text-anchor': 'middle', class: 'vac-diagram-code' }, 'TV'), value);
    this.fields.set('throttleValue', value); this.fields.set('throttleBlade', blade);
    blade.dataset.x = tvX; blade.dataset.y = c.ty; svg.append(tv);
    if (mobile) pipe('foreline', [[c.tx, c.ty - 29], [c.foreline[0], c.ty - 29], c.foreline, [c.foreline[0], c.dy], [c.dx - 28, c.dy]]);
    else pipe('foreline', [[c.tx, c.ty - 29], [c.tx, c.dy], c.foreline, [c.dx - 28, c.dy]]);
    pipe('trunk', [[c.dx + (mobile ? 28 : -28), c.dy], [c.trunk, c.dy], [c.trunk, c.ventF[1]]]);
    pipe('roughM', mobile ? [[right, mainBottom - 8], [right + 8, mainBottom - 8], [right + 8, c.roughM[1]], c.roughM, [c.trunk, c.roughM[1]]] : [[right, c.roughM[1]], c.roughM, [c.trunk, c.roughM[1]]]);
    const llPipe = pipe('roughL', [[right, c.roughL[1]], c.roughL, [c.dx - 29, c.roughL[1]]]);
    llPipe.dataset.from = 'loadlock'; llPipe.dataset.to = 'rotary';
    pipe('gateL', [[c.mx, mainBottom], c.gateL, [c.mx, llTop]]);
    pipe('ventM', [[8, c.ventM[1]], c.ventM, [left, c.ventM[1]]]);
    pipe('ventL', [[8, c.ventL[1]], c.ventL, [left, c.ventL[1]]]);
    pipe('ventF', mobile ? [[c.trunk, c.ventF[1]], c.ventF, [c.ventF[0] - 30, c.ventF[1]]] : [[c.trunk, c.ventF[1]], c.ventF, [Math.min(w - 8, c.ventF[0] + 30), c.ventF[1]]]);
    for (const y of [c.dy, c.roughM[1], c.ventF[1]]) svg.append(el('circle', { cx: c.trunk, cy: y, r: 3, class: 'vac-junction' }));
    const chamber = (id, cx, cy, width, height, title) => {
      const g = el('g', { class: 'vac-vessel' });
      g.append(el('rect', { x: cx - width / 2, y: cy - height / 2, width, height, rx: 17 }));
      g.append(el('text', { x: cx, y: cy - 17, 'text-anchor': 'middle', class: 'vac-diagram-title' }, title));
      const p = el('text', { x: cx, y: cy + 9, 'text-anchor': 'middle', class: 'vac-diagram-pressure' });
      this.fields.set(id, p); g.append(p);
      const label = el('text', { x: cx, y: cy + 30, 'text-anchor': 'middle', class: 'vac-diagram-meta' }, id === 'main' ? '모델 압력 · Torr' : '도어 닫힘');
      if (id === 'loadlock') this.fields.set('door', label);
      g.append(label); svg.append(g);
    };
    chamber('main', c.mx, c.my, c.mw, c.mh, 'Main Chamber');
    chamber('loadlock', c.mx, c.ly, c.mw, c.lh, 'Load Lock');
    for (const [x, name] of [[c.mx - 40, 'IG'], [c.mx + 50, 'CDG']]) {
      pipe(null, [[x, 39], [x, mainTop]]);
      svg.append(el('circle', { cx: x, cy: 30, r: 9, class: 'vac-gauge' }));
      svg.append(el('text', { x, y: 14, 'text-anchor': 'middle', class: 'vac-diagram-meta' }, name));
    }
    const button = (id, x, y, code, pump = false) => {
      const g = el('g', { class: 'vac-symbol', role: 'button', tabindex: '0', 'data-device': id, 'aria-label': code + ' 계통도 제어', 'aria-pressed': 'false' });
      g.append(el('rect', { x: x - 23, y: y - 23, width: 46, height: 46, fill: 'transparent', class: 'vac-hit' }));
      if (pump) g.append(el('circle', { cx: x, cy: y, r: 29, class: 'vac-pump-symbol' }));
      else g.append(el('path', { d: 'M ' + (x - 12) + ' ' + (y - 11) + ' L ' + (x + 12) + ' ' + (y + 11) + ' L ' + (x + 12) + ' ' + (y - 11) + ' L ' + (x - 12) + ' ' + (y + 11) + ' Z', class: 'vac-valve-symbol' }));
      const labelY = pump ? y + 5 : y - (mobile && ['ventM', 'ventL'].includes(id) ? 45 : 18);
      g.append(el('text', { x: mobile && ['ventM', 'ventL'].includes(id) ? 7 : x, y: labelY, 'text-anchor': mobile && ['ventM', 'ventL'].includes(id) ? 'start' : 'middle', class: 'vac-diagram-code' }, code));
      g.addEventListener('click', () => this.command(id));
      g.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); this.command(id); } });
      this.devices.set(id, g); svg.append(g);
    };
    button('tmp', c.tx, c.ty, 'TMP', true); button('dry', c.dx, c.dy, 'Dry', true);
    button('rotary', c.dx, c.roughL[1], 'Rotary', true);
    for (const valve of VACUUM_VALVES) button(valve.id, ...c[valve.id], valve.code);
    svg.append(el('text', { x: 12, y: h - 12, class: 'vac-diagram-meta' }, '강조선: 열린 연결·동작 경로 · 유량 계산 아님'));
    container.replaceChildren(svg); this.updateDiagram();
  }
  updateDiagram() {
    const m = this.model;
    this.fields.get('main')?.replaceChildren(document.createTextNode(formatPressure(m.pressure.main)));
    this.fields.get('loadlock')?.replaceChildren(document.createTextNode(formatPressure(m.pressure.loadlock)));
    this.fields.get('door')?.replaceChildren(document.createTextNode(m.doorOpen ? '도어 열림' : '도어 닫힘'));
    this.fields.get('throttleValue')?.replaceChildren(document.createTextNode(Math.round(m.throttle * 100) + '%'));
    const blade = this.fields.get('throttleBlade');
    blade?.setAttribute('transform', 'rotate(' + (90 - m.throttle * 90) + ' ' + blade.dataset.x + ' ' + blade.dataset.y + ')');
    for (const [id, node] of this.devices) {
      const on = this.deviceState(id);
      node.dataset.on = String(on); node.setAttribute('aria-pressed', String(on));
    }
    for (const [id, edge] of this.edges) {
      const active = id === 'trunk' ? m.dryOn : m.flows[id];
      edge.dataset.active = String(!!active);
      edge.style.strokeDashoffset = String(-m.time * 14);
    }
  }
  update() {
    const m = this.model;
    this.get('vac-throttle').value = String(Math.round(m.throttle * 100));
    this.get('vac-throttle-value').textContent = Math.round(m.throttle * 100) + '%';
    this.get('vac-throttle').setAttribute('aria-valuetext', Math.round(m.throttle * 100) + '% · 정성적 배기 속도 제어');
    for (const key of ['main', 'loadlock', 'foreline']) this.get('vac-pressure-' + key).textContent = formatPressure(m.pressure[key]);
    this.get('vac-ig').textContent = m.pressure.main <= 1e-3 ? 'IG · 고진공 개념 범위' : 'IG 대기 · 모델 압력 표시';
    this.get('vac-tmp-speed').textContent = Math.round(m.tmpSpeed * 100) + '% · ' + (m.tmpOn ? (m.tmpSpeed < 0.95 ? '가속' : '운전') : (m.tmpSpeed > 0.02 ? '감속' : '정지'));
    this.app.querySelectorAll('[data-control]').forEach(button => {
      const id = button.dataset.control;
      const value = this.deviceState(id);
      button.setAttribute('aria-pressed', String(value));
      button.textContent = ['dry', 'tmp', 'rotary'].includes(id) ? (value ? 'ON' : 'OFF') : (value ? '열림' : '닫힘');
    });
    this.get('vac-door').textContent = m.doorOpen ? '도어 닫기' : '도어 열기'; this.get('vac-door').setAttribute('aria-pressed', String(m.doorOpen));
    this.get('vac-wafer-location').textContent = m.waferId + ' · ' + (m.transfer ? '이송 중 ' + Math.round(m.transfer.progress * 100) + '%' : { main: 'Main Chamber', loadlock: 'Load Lock', outside: '외부' }[m.waferLocation]);
    this.get('vac-transfer-condition').textContent = m.transferPermission.reason;
    this.get('vac-sequence-state').textContent = m.sequence ? m.sequence.label || '시퀀스 준비' : '수동 운전 · 진공 시간 ' + m.time.toFixed(1) + ' s';
    this.get('vac-sequence-stop').hidden = !m.sequence;
    if (this.lastMessage !== m.message) {
      this.get('vac-message').textContent = m.message; this.get('vac-message').classList.toggle('rejected', m.rejected); this.lastMessage = m.message;
    }
    const historyKey = m.history.map(item => item.text + item.time).join('|');
    if (this.lastHistory !== historyKey) {
      const rows = m.history.slice(0, 3).map(item => { const li = document.createElement('li'); li.textContent = item.time.toFixed(1) + ' s · ' + item.text; return li; });
      this.get('vac-history').replaceChildren(...rows); this.lastHistory = historyKey;
    }
    this.updateDiagram();
  }
  dispose() { this.resizeObserver.disconnect(); }
}
