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
    this.model = model; this.handlers = handlers; this.workspace = 'chamber'; this.equipmentView = 'schematic';
    this.edges = new Map(); this.devices = new Map(); this.fields = new Map(); this.lastMessage = ''; this.lastHistory = '';
    this.app = document.querySelector('.app-shell');
    this.original = document.querySelector('.workspace'); this.original.id = 'chamber-workspace';
    this.tabs = document.createElement('nav'); this.tabs.className = 'equipment-tabs'; this.tabs.setAttribute('aria-label', '시뮬레이터 작업 공간');
    this.tabs.innerHTML = '<button type="button" data-workspace="chamber" aria-pressed="true">챔버 3D · ALE</button><button type="button" data-workspace="vacuum" aria-pressed="false">진공 운전 · Load Lock</button><span>CHAMBER / VACUUM / TRANSFER</span>';
    this.app.insertBefore(this.tabs, this.original);
    this.section = document.createElement('section'); this.section.id = 'vacuum-workspace'; this.section.className = 'vacuum-workspace'; this.section.hidden = true;
    this.section.setAttribute('aria-label', '펌프·밸브·Load Lock 장비 운전');
    this.section.innerHTML = [
      '<aside class="panel vac-control-panel"><div class="vac-panel-heading"><h2>펌프와 밸브</h2><span>MANUAL</span></div><div class="vac-scroll">',
      '<div class="vac-pump-control"><div><b>Dry Pump</b><small>공유 저진공 · backing</small></div><button id="vac-dry" type="button" data-control="dry" aria-label="Dry Pump 전원" aria-pressed="true">ON</button></div>',
      '<div class="vac-pump-control"><div><b>TMP</b><small id="vac-tmp-speed">100% · 운전</small></div><button id="vac-tmp" type="button" data-control="tmp" aria-label="TMP 전원" aria-pressed="true">ON</button></div>',
      '<div class="vac-control-caption">버튼 또는 계통도의 장치를 눌러 조작</div><div id="vac-valves" class="vac-valves"></div>',
      '</div><div class="vac-control-footer"><button id="vac-cold-reset" type="button">대기압 초기화</button><span>교육용 시작 상태</span></div></aside>',
      '<section class="panel vac-diagram-panel"><div class="vac-panel-heading"><div><span class="vac-eyebrow">EQUIPMENT CONTROL</span><h2>진공 계통과 웨이퍼 이송</h2></div><div class="vac-view-tabs" role="group" aria-label="장비 보기"><button data-equipment-view="schematic" aria-pressed="true" type="button">계통도</button><button data-equipment-view="3d" aria-pressed="false" type="button">장비 3D</button></div></div>',
      '<div id="vac-schematic" class="vac-schematic" aria-label="Main Chamber, TMP, 포어라인, 공유 Dry Pump와 Load Lock의 상호작용 계통도"></div>',
      '<div id="vac-3d-mount" class="vac-3d-mount" hidden></div>',
      '<div class="vac-3d-options" id="vac-3d-options" hidden><button type="button" id="vac-camera-reset">장비 전체 보기</button><label><input id="vac-cutaway" type="checkbox" checked>절개</label><span>드래그 회전 · 휠/핀치 확대</span></div>',
      '<div class="vac-sequence"><div class="vac-sequence-header"><h3>자동 시퀀스</h3><label for="vac-speed">진공 시간 <select id="vac-speed"><option value="1">1×</option><option value="5" selected>5×</option><option value="20">20×</option></select></label></div>',
      '<div class="vac-auto-actions"><button type="button" data-sequence="pumpdown">전체 배기</button><button type="button" data-sequence="pumpLL">LL 배기</button><button type="button" data-sequence="ventLL">LL 벤트</button><button type="button" data-sequence="shutdown">격리·정지</button></div>',
      '<div class="vac-sequence-state"><span id="vac-sequence-state">수동 운전</span><button id="vac-sequence-stop" type="button" hidden>자동 중지</button></div>',
      '<p id="vac-message" class="vac-message" role="status" aria-live="polite"></p></div></section>',
      '<aside class="panel vac-state-panel"><div class="vac-panel-heading"><h2>압력과 Load Lock</h2><span>CONCEPT MODEL</span></div><div class="vac-scroll">',
      '<div class="vac-pressure-card"><span>Main Chamber</span><div><b id="vac-pressure-main">—</b><small>Torr</small></div><small id="vac-ig">IG · 개념 범위 표시</small></div>',
      '<div class="vac-pressure-card"><span>Load Lock</span><div><b id="vac-pressure-loadlock">—</b><small>Torr</small></div><small>Bourdon · 대기압 구간 참고</small></div>',
      '<div class="vac-backing"><span>Backing manifold</span><b id="vac-pressure-foreline">—</b><small>Torr</small></div>',
      '<section class="vac-transfer"><h3>웨이퍼 이송</h3><p id="vac-wafer-location" class="vac-wafer-location"></p><p id="vac-transfer-condition" class="vac-transfer-condition"></p>',
      '<div class="vac-transfer-buttons"><button type="button" data-transfer="loadlock">Main에서 LL로</button><button type="button" data-transfer="main">LL에서 Main으로</button></div>',
      '<button type="button" id="vac-door" class="vac-door-button" aria-pressed="false">도어 열기</button><div class="vac-transfer-buttons"><button type="button" data-wafer="load">웨이퍼 반입</button><button type="button" data-wafer="unload">웨이퍼 반출</button></div></section>',
      '<section class="vac-history"><h3>운전 기록</h3><ol id="vac-history"></ol></section>',
      '<p class="vac-model-note">압력·시간·임계값은 교육용 가정입니다. 실제 장비 설정이나 운전 절차를 뜻하지 않습니다.</p>',
      '</div></aside>',
    ].join('');
    this.app.insertBefore(this.section, this.app.querySelector('.app-footer'));
    for (const valve of VACUUM_VALVES) {
      const row = document.createElement('div'); row.className = 'vac-valve-row';
      const label = document.createElement('div'); const code = document.createElement('b'); code.textContent = valve.code;
      const name = document.createElement('span'); name.textContent = valve.name; const path = document.createElement('small'); path.textContent = valve.path;
      label.append(code, name, path);
      const button = document.createElement('button'); button.type = 'button'; button.dataset.control = valve.id;
      button.setAttribute('aria-label', valve.code + ' ' + valve.name); button.setAttribute('aria-pressed', 'false'); button.textContent = '닫힘';
      row.append(label, button); this.get('vac-valves').append(row);
    }
    this.tabs.addEventListener('click', event => {
      const tab = event.target.closest('[data-workspace]'); if (tab) this.setWorkspace(tab.dataset.workspace);
    });
    this.section.addEventListener('click', event => {
      const control = event.target.closest('[data-control]');
      if (control) this.command(control.dataset.control);
      const sequence = event.target.closest('[data-sequence]');
      if (sequence) this.handlers.action(() => this.model.startSequence(sequence.dataset.sequence));
      const transfer = event.target.closest('[data-transfer]');
      if (transfer) this.handlers.action(() => this.model.startTransfer(transfer.dataset.transfer));
      const wafer = event.target.closest('[data-wafer]');
      if (wafer) this.handlers.action(() => this.model.handleWafer(wafer.dataset.wafer));
      const view = event.target.closest('[data-equipment-view]'); if (view) this.setEquipmentView(view.dataset.equipmentView);
    });
    this.get('vac-door').addEventListener('click', () => this.handlers.action(() => this.model.setDoor(!this.model.doorOpen)));
    this.get('vac-sequence-stop').addEventListener('click', () => this.handlers.action(() => this.model.stopSequence()));
    this.get('vac-cold-reset').addEventListener('click', () => this.handlers.coldReset());
    this.get('vac-camera-reset').addEventListener('click', () => this.handlers.equipmentView('3d'));
    this.get('vac-cutaway').addEventListener('change', event => this.handlers.cutaway(event.target.checked));
    this.get('vac-speed').addEventListener('change', event => { this.model.speed = Number(event.target.value); });
    this.resizeObserver = new ResizeObserver(() => this.drawDiagram());
    this.resizeObserver.observe(this.get('vac-schematic'));
  }
  get(id) { return this.section.querySelector('#' + id); }
  command(id) {
    const current = id === 'dry' ? this.model.dryOn : id === 'tmp' ? this.model.tmpOn : this.model.valves[id];
    this.handlers.action(() => this.model.command(id, !current));
  }
  setWorkspace(name, updateHash = true) {
    if (!['chamber', 'vacuum'].includes(name)) return;
    this.workspace = name; this.app.dataset.workspace = name;
    this.original.hidden = name !== 'chamber'; this.section.hidden = name !== 'vacuum';
    this.tabs.querySelectorAll('[data-workspace]').forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.workspace === name)));
    this.handlers.workspace(name, this.equipmentView);
    if (updateHash) history.replaceState(null, '', name === 'vacuum' ? '#vacuum' : '#chamber');
    this.update(); this.drawDiagram();
  }
  setEquipmentView(name) {
    this.equipmentView = name;
    this.get('vac-schematic').hidden = name !== 'schematic';
    this.get('vac-3d-mount').hidden = name !== '3d';
    this.get('vac-3d-options').hidden = name !== '3d';
    this.section.querySelectorAll('[data-equipment-view]').forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.equipmentView === name)));
    this.handlers.equipmentView(name); this.drawDiagram();
  }
  drawDiagram() {
    const container = this.get('vac-schematic'), w = container.clientWidth, h = container.clientHeight;
    if (!w || !h || container.hidden || this.section.hidden) return;
    const mobile = w < 520;
    this.edges.clear(); this.devices.clear(); this.fields.clear();
    const svg = el('svg', { viewBox: '0 0 ' + w + ' ' + h, width: '100%', height: '100%', role: 'group', 'aria-label': '진공 펌프와 밸브 계통도' });
    svg.append(el('title', {}, 'Main과 Load Lock의 독립 러핑, TMP 포어라인과 공유 Dry Pump'));
    const c = mobile ? {
      mx: w * 0.36, my: 180, mw: Math.min(170, w * 0.46), mh: 140, ly: 420, lh: 110,
      tx: w * 0.83, ty: 215, dx: w * 0.83, dy: 65, trunk: w - 22,
      gateM: [w * 0.67, 215], foreline: [w * 0.69, 125], roughM: [w * 0.69, 298],
      roughL: [w * 0.69, 455], gateL: [w * 0.36, 300], ventM: [27, 180], ventL: [27, 420], ventF: [w * 0.75, 340],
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
      const path = el('path', { d: points.map((p, i) => (i ? 'L ' : 'M ') + p[0] + ' ' + p[1]).join(' '), class: 'vac-pipe', fill: 'none' });
      svg.append(path); if (id) this.edges.set(id, path); return path;
    };
    pipe('gateM', [[right, c.ty], c.gateM, [c.tx - 29, c.ty]]);
    if (mobile) pipe('foreline', [[c.tx, c.ty - 29], [c.foreline[0], c.ty - 29], c.foreline, [c.foreline[0], c.dy], [c.dx - 28, c.dy]]);
    else pipe('foreline', [[c.tx, c.ty - 29], [c.tx, c.dy], c.foreline, [c.dx - 28, c.dy]]);
    pipe('trunk', [[c.dx + (mobile ? 28 : -28), c.dy], [c.trunk, c.dy], [c.trunk, c.roughL[1]]]);
    pipe('roughM', mobile ? [[right, mainBottom - 8], [right + 8, mainBottom - 8], [right + 8, c.roughM[1]], c.roughM, [c.trunk, c.roughM[1]]] : [[right, c.roughM[1]], c.roughM, [c.trunk, c.roughM[1]]]);
    pipe('roughL', [[right, c.roughL[1]], c.roughL, [c.trunk, c.roughL[1]]]);
    pipe('gateL', [[c.mx, mainBottom], c.gateL, [c.mx, llTop]]);
    pipe('ventM', [[8, c.ventM[1]], c.ventM, [left, c.ventM[1]]]);
    pipe('ventL', [[8, c.ventL[1]], c.ventL, [left, c.ventL[1]]]);
    pipe('ventF', mobile ? [[c.trunk, c.ventF[1]], c.ventF, [c.ventF[0] - 30, c.ventF[1]]] : [[c.trunk, c.ventF[1]], c.ventF, [Math.min(w - 8, c.ventF[0] + 30), c.ventF[1]]]);
    for (const y of [c.dy, c.roughM[1], c.roughL[1]]) svg.append(el('circle', { cx: c.trunk, cy: y, r: 3, class: 'vac-junction' }));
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
    for (const [x, name] of [[c.mx - 40, 'IG'], [c.mx + 50, 'Bourdon']]) {
      pipe(null, [[x, 39], [x, mainTop]]);
      svg.append(el('circle', { cx: x, cy: 30, r: 9, class: 'vac-gauge' }));
      svg.append(el('text', { x, y: 14, 'text-anchor': 'middle', class: 'vac-diagram-meta' }, name));
    }
    const button = (id, x, y, code, pump = false) => {
      const g = el('g', { class: 'vac-symbol', role: 'button', tabindex: '0', 'data-device': id, 'aria-label': code + ' 계통도 제어', 'aria-pressed': 'false' });
      g.append(el('rect', { x: x - 23, y: y - 23, width: 46, height: 46, fill: 'transparent', class: 'vac-hit' }));
      if (pump) g.append(el('circle', { cx: x, cy: y, r: 29, class: 'vac-pump-symbol' }));
      else g.append(el('path', { d: 'M ' + (x - 12) + ' ' + (y - 11) + ' L ' + (x + 12) + ' ' + (y + 11) + ' L ' + (x + 12) + ' ' + (y - 11) + ' L ' + (x - 12) + ' ' + (y + 11) + ' Z', class: 'vac-valve-symbol' }));
      const labelY = pump ? y + 5 : y - 18;
      g.append(el('text', { x: mobile && ['ventM', 'ventL'].includes(id) ? 7 : x, y: labelY, 'text-anchor': mobile && ['ventM', 'ventL'].includes(id) ? 'start' : 'middle', class: 'vac-diagram-code' }, code));
      g.addEventListener('click', () => this.command(id));
      g.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); this.command(id); } });
      this.devices.set(id, g); svg.append(g);
    };
    button('tmp', c.tx, c.ty, 'TMP', true); button('dry', c.dx, c.dy, 'Dry', true);
    for (const valve of VACUUM_VALVES) button(valve.id, ...c[valve.id], valve.code);
    svg.append(el('text', { x: 12, y: h - 12, class: 'vac-diagram-meta' }, '강조선: 열린 연결·동작 경로 · 유량 계산 아님'));
    container.replaceChildren(svg); this.updateDiagram();
  }
  updateDiagram() {
    const m = this.model;
    this.fields.get('main')?.replaceChildren(document.createTextNode(formatPressure(m.pressure.main)));
    this.fields.get('loadlock')?.replaceChildren(document.createTextNode(formatPressure(m.pressure.loadlock)));
    this.fields.get('door')?.replaceChildren(document.createTextNode(m.doorOpen ? '도어 열림' : '도어 닫힘'));
    for (const [id, node] of this.devices) {
      const on = id === 'dry' ? m.dryOn : id === 'tmp' ? m.tmpOn : m.valves[id];
      node.dataset.on = String(on); node.setAttribute('aria-pressed', String(on));
    }
    for (const [id, edge] of this.edges) {
      const active = id === 'trunk' ? m.dryOn : m.flows[id];
      edge.dataset.active = String(!!active);
      edge.style.strokeDashoffset = String(-m.time * 14);
    }
  }
  update() {
    if (this.workspace !== 'vacuum') return;
    const m = this.model;
    for (const key of ['main', 'loadlock', 'foreline']) this.get('vac-pressure-' + key).textContent = formatPressure(m.pressure[key]);
    this.get('vac-ig').textContent = m.pressure.main <= 1e-3 ? 'IG · 고진공 개념 범위' : 'IG 대기 · 모델 압력 표시';
    this.get('vac-tmp-speed').textContent = Math.round(m.tmpSpeed * 100) + '% · ' + (m.tmpOn ? (m.tmpSpeed < 0.95 ? '가속' : '운전') : (m.tmpSpeed > 0.02 ? '감속' : '정지'));
    this.section.querySelectorAll('[data-control]').forEach(button => {
      const id = button.dataset.control;
      const value = id === 'dry' ? m.dryOn : id === 'tmp' ? m.tmpOn : m.valves[id];
      button.setAttribute('aria-pressed', String(value));
      button.textContent = ['dry', 'tmp'].includes(id) ? (value ? 'ON' : 'OFF') : (value ? '열림' : '닫힘');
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
