// Lumped, isothermal teaching model; coefficients and limits are not OEM settings.
export const VACUUM_LIMITS = Object.freeze({
  atmosphere: 760, roughFloor: 3e-4, rotaryFloor: 1e-3, highFloor: 1e-6, handover: 0.05,
  backing: 0.1, process: 0.005, transfer: 0.01, difference: 0.005, door: 700,
});
export const VACUUM_VALVES = Object.freeze([
  { id: 'gateM', code: 'GV-M', name: '메인 게이트', path: 'Main → TMP' },
  { id: 'foreline', code: 'FV', name: '포어라인 밸브', path: 'TMP → Dry Pump' },
  { id: 'roughM', code: 'RV-M', name: '메인 러핑', path: 'Main → Dry Pump' },
  { id: 'roughL', code: 'RV-L', name: 'Load Lock 러핑', path: 'Load Lock → Rotary Pump' },
  { id: 'gateL', code: 'GV-L', name: '이송 게이트', path: 'Main ↔ Load Lock' },
  { id: 'ventM', code: 'Vent-M', name: '메인 벤트', path: 'Vent → Main' },
  { id: 'ventL', code: 'Vent-L', name: 'Load Lock 벤트', path: 'Vent → Load Lock' },
  { id: 'ventF', code: 'Vent-F', name: '포어라인 벤트', path: 'Vent → backing manifold' },
]);
const L = VACUUM_LIMITS;
const approach = (p, target, rate, dt) => target + (p - target) * Math.exp(-rate * dt);
export const formatPressure = p => p >= 100 ? p.toFixed(0) : p >= 0.1 ? p.toFixed(2) : p.toExponential(1);

export class VacuumSystem {
  constructor(preset = 'ready') { this.reset(preset); }
  reset(preset = 'ready') {
    const ready = preset === 'ready';
    this.time = 0; this.speed = 5; this.running = true;
    this.pressure = { main: ready ? 5e-5 : L.atmosphere, loadlock: L.atmosphere, foreline: ready ? 0.002 : L.atmosphere };
    this.valves = Object.fromEntries(VACUUM_VALVES.map(v => [v.id, ready && ['gateM', 'foreline'].includes(v.id)]));
    this.dryOn = ready; this.tmpOn = ready; this.tmpSpeed = ready ? 1 : 0; this.rotorAngle = 0;
    this.rotaryOn = false;
    this.throttle = ready ? 1 : 0;
    this.doorOpen = false; this.processPowered = false;
    this.waferLocation = 'main'; this.waferNumber = 1; this.transfer = null;
    this.sequence = null; this.history = []; this.message = '';
    this.notify(ready ? '공정 준비 상태 · Load Lock은 대기압에서 격리되어 있습니다.' : '대기압 초기화 · 펌프 OFF, 모든 밸브 닫힘');
  }
  notify(text, rejected = false) {
    this.message = text; this.rejected = rejected;
    this.history.unshift({ time: this.time, text, rejected });
    this.history.length = Math.min(16, this.history.length);
    return { ok: !rejected, reason: text };
  }
  get waferId() { return 'W' + String(this.waferNumber).padStart(3, '0'); }
  get processPermission() {
    if (this.transfer || this.waferLocation !== 'main') return { ok: false, reason: '웨이퍼를 Main Chamber로 이송하세요.' };
    if (this.valves.gateL) return { ok: false, reason: 'GV-L 이송 게이트를 먼저 닫으세요.' };
    if (this.throttle === 0) return { ok: false, reason: '이 모형은 공정 중 TV 배기 경로를 열어 두어야 합니다.' };
    if (!this.dryOn || !this.tmpOn || this.tmpSpeed < 0.9 || !this.valves.foreline || !this.valves.gateM) return { ok: false, reason: 'Dry Pump·FV·TMP·GV-M 배기 경로를 준비하세요.' };
    if (this.valves.roughM || this.valves.ventM || this.pressure.main > L.process || this.pressure.foreline > L.backing) return { ok: false, reason: 'Main 진공 준비 조건을 확인하세요. 개념 기준 ≤ 5.0e-3 Torr.' };
    return { ok: true, reason: 'Main 진공·이송 게이트·웨이퍼 조건 충족' };
  }
  get transferPermission() {
    if (this.processPowered) return { ok: false, reason: '이송 전 ICP source와 RF bias를 모두 끄세요.' };
    if (this.doorOpen || this.valves.ventM || this.valves.ventL || this.valves.roughM || this.valves.roughL) return { ok: false, reason: '도어·벤트·러핑 밸브를 닫고 두 챔버를 격리하세요.' };
    if (Math.max(this.pressure.main, this.pressure.loadlock) > L.transfer) return { ok: false, reason: '두 챔버를 1.0e-2 Torr 이하로 배기하세요. 교육용 기준입니다.' };
    if (Math.abs(this.pressure.main - this.pressure.loadlock) > L.difference) return { ok: false, reason: '두 챔버 압력차를 5.0e-3 Torr 이하로 맞추세요.' };
    return { ok: true, reason: '두 챔버의 이송 압력 조건 충족' };
  }
  can(id, on) {
    if (id === 'dry') {
      if (on && this.valves.ventF) return 'Vent-F를 닫고 Dry Pump를 켜세요.';
      if (!on && (this.tmpOn || this.tmpSpeed > 0.02)) return 'GV-M 격리 후 TMP 감속을 마치고 Dry Pump를 끄세요.';
      if (!on && (this.valves.foreline || this.valves.roughM)) return 'FV·RV-M을 닫고 Main Dry Pump를 끄세요.';
      return null;
    }
    if (id === 'rotary') {
      if (!on && this.valves.roughL) return 'RV-L을 닫고 Load Lock Rotary Pump를 끄세요.';
      return null;
    }
    if (id === 'tmp') {
      if (!on && this.valves.gateM) return 'GV-M으로 Main을 격리한 뒤 TMP를 정지하세요.';
      if (on && (!this.dryOn || !this.valves.foreline || this.valves.ventF)) return 'Dry Pump를 켜고 FV를 열어 backing 경로를 준비하세요.';
      if (on && this.valves.roughM) return 'Main 러핑 경로 RV-M을 먼저 닫으세요.';
      if (on && this.pressure.foreline > L.backing) return '포어라인을 1.0e-1 Torr 이하로 먼저 배기하세요.';
      if (on && this.valves.gateM && this.pressure.main > L.handover) return '대기압 Main은 TMP에 직접 연결할 수 없습니다. GV-M을 닫고 러핑하세요.';
      return null;
    }
    if (!Object.hasOwn(this.valves, id)) return '알 수 없는 장치입니다.';
    if (!on) {
      if (id === 'foreline' && (this.tmpOn || this.tmpSpeed > 0.02)) return 'TMP가 감속하는 동안 FV와 Dry Pump를 유지하세요.';
      if (id === 'gateL' && this.transfer) return '웨이퍼 이송이 끝난 뒤 GV-L을 닫으세요.';
      return null;
    }
    if (id === 'gateM') {
      if (!this.tmpOn || this.tmpSpeed < 0.9 || !this.dryOn || !this.valves.foreline) return 'TMP가 90% 이상으로 가속되고 backing 경로가 준비되어야 합니다.';
      if (this.valves.roughM || this.valves.ventM) return 'RV-M과 Vent-M을 먼저 닫으세요.';
      if (this.pressure.main > L.handover || this.pressure.foreline > L.backing) return 'Main 러핑과 포어라인 배기를 먼저 완료하세요.';
    }
    if (id === 'foreline') {
      if (!this.dryOn || this.valves.ventF) return 'Vent-F를 닫고 Dry Pump를 먼저 켜세요.';
      if (this.valves.roughM) return 'Main Dry Pump의 RV-M 러핑 경로를 먼저 격리하세요.';
    }
    if (id === 'roughM' || id === 'roughL') {
      if (id === 'roughM' && !this.dryOn) return 'Main Dry Pump를 먼저 켜세요.';
      if (id === 'roughL' && !this.rotaryOn) return 'Load Lock 전용 Rotary Pump를 먼저 켜세요.';
      if (id === 'roughM' && (this.tmpOn || this.tmpSpeed > 0.02 || this.valves.foreline || this.valves.gateM)) return 'GV-M 격리 → TMP 감속 완료 → FV 닫힘 순서로 Main 러핑 경로를 준비하세요.';
      if (this.valves.gateL) return 'GV-L을 닫고 러핑할 챔버를 격리하세요.';
      if (this.valves[id === 'roughM' ? 'ventM' : 'ventL']) return '해당 챔버의 벤트 밸브를 먼저 닫으세요.';
      if (id === 'roughL' && this.doorOpen) return 'Load Lock 도어를 먼저 닫으세요.';
      if (id === 'roughM' && this.processPowered) return 'ICP source와 RF bias를 먼저 끄세요.';
    }
    if (id === 'gateL') {
      const permit = this.transferPermission; if (!permit.ok) return permit.reason;
    }
    if (id === 'ventM' && (this.valves.gateM || this.valves.roughM || this.valves.gateL || this.processPowered)) return 'GV-M·RV-M·GV-L을 닫고 공정 전원을 끈 뒤 Main을 벤트하세요.';
    if (id === 'ventL' && (this.valves.gateL || this.valves.roughL)) return 'GV-L과 RV-L로 Load Lock을 격리한 뒤 벤트하세요.';
    if (id === 'ventF' && (this.dryOn || this.tmpOn || this.tmpSpeed > 0.02 || this.valves.foreline || this.valves.roughM || this.valves.gateM)) return 'Main 펌프의 정지·감속과 배기 라인 격리를 마친 뒤 Vent-F를 여세요.';
    return null;
  }
  command(id, value, internal = false) {
    const on = Boolean(value);
    const reason = this.can(id, on);
    if (reason) return internal ? { ok: false, reason } : this.notify(reason, true);
    if (!internal) this.sequence = null;
    if (id === 'dry') this.dryOn = on;
    else if (id === 'tmp') this.tmpOn = on;
    else if (id === 'rotary') this.rotaryOn = on;
    else this.valves[id] = on;
    if (id === 'gateM' && !on) this.processPowered = false;
    if (internal) return { ok: true };
    const name = id === 'dry' ? 'Main Dry Pump' : id === 'tmp' ? 'TMP' : id === 'rotary' ? 'LL Rotary Pump' : VACUUM_VALVES.find(v => v.id === id).code;
    return this.notify(name + (['dry', 'tmp', 'rotary'].includes(id) ? (on ? ' ON' : ' OFF') : (on ? ' 열림' : ' 닫힘')));
  }
  setThrottle(value, internal = false) {
    if (!Number.isFinite(value) || value < 0 || value > 1) return internal ? { ok: false } : this.notify('TV 개도는 0–100% 범위로 설정하세요.', true);
    if (!internal) this.sequence = null;
    this.throttle = value;
    if (value === 0) this.processPowered = false;
    return internal ? { ok: true } : this.notify('TV 개도 ' + Math.round(value * 100) + '% · 배기 속도의 정성 비교');
  }
  setDoor(open) {
    if (open && (this.transfer || this.valves.gateL || this.valves.roughL || this.pressure.loadlock < L.door)) return this.notify('GV-L·RV-L 격리 후 Load Lock을 대기압 근처로 벤트해야 도어를 열 수 있습니다.', true);
    this.sequence = null; this.doorOpen = Boolean(open);
    return this.notify('Load Lock 도어 ' + (open ? '열림' : '닫힘'));
  }
  handleWafer(action) {
    if (!this.doorOpen || this.pressure.loadlock < L.door || this.valves.gateL || this.transfer) return this.notify('대기압 Load Lock의 도어를 연 뒤 웨이퍼를 반입·반출하세요.', true);
    if (action === 'load' && this.waferLocation === 'outside') {
      this.waferNumber++; this.waferLocation = 'loadlock';
      return this.notify(this.waferId + ' Load Lock 반입');
    }
    if (action === 'unload' && this.waferLocation === 'loadlock') {
      this.waferLocation = 'outside'; return this.notify(this.waferId + ' 외부 반출');
    }
    return this.notify(action === 'load' ? '이미 웨이퍼가 장비 안에 있습니다.' : '반출할 웨이퍼를 먼저 Load Lock으로 이송하세요.', true);
  }
  startTransfer(destination) {
    const permit = this.transferPermission;
    if (!permit.ok) return this.notify(permit.reason, true);
    if (!this.valves.gateL) return this.notify('압력을 맞춘 뒤 GV-L을 여세요.', true);
    if (this.transfer || !['main', 'loadlock'].includes(destination) || this.waferLocation === 'outside' || this.waferLocation === destination) return this.notify('웨이퍼 위치와 이송 방향을 확인하세요.', true);
    this.sequence = null;
    this.transfer = { from: this.waferLocation, to: destination, progress: 0, duration: 2.2 };
    return this.notify(this.waferId + ' 이송 중 · GV-L 유지');
  }
  startSequence(name) {
    if (!['pumpdown', 'pumpLL', 'ventLL', 'shutdown'].includes(name)) return this.notify('알 수 없는 시퀀스입니다.', true);
    if (this.transfer) return this.notify('웨이퍼 이송을 마친 뒤 시퀀스를 시작하세요.', true);
    if (name === 'pumpdown' || name === 'shutdown') this.processPowered = false;
    this.sequence = { name, step: 0, label: '' };
    return this.notify({ pumpdown: '전체 배기 시작', pumpLL: 'Load Lock 배기 시작', ventLL: 'Load Lock 벤트 시작', shutdown: '격리·정지 시작' }[name]);
  }
  stopSequence() { this.sequence = null; return this.notify('자동 시퀀스 중지 · 현재 밸브 상태 유지'); }
  _set(id, value) {
    const current = id === 'dry' ? this.dryOn : id === 'tmp' ? this.tmpOn : id === 'rotary' ? this.rotaryOn : this.valves[id];
    return current === value || this.command(id, value, true).ok;
  }
  _auto() {
    const seq = this.sequence;
    if (!seq) return;
    const phase = (label, action, complete) => {
      if (seq.label !== label) { seq.label = label; this.notify(label); }
      action();
      if (complete()) { seq.step++; seq.label = ''; }
    };
    const set = (id, value) => this._set(id, value);
    if (seq.name === 'pumpLL') {
      if (seq.step === 0) phase('Load Lock 격리 · 전용 Rotary Pump 준비', () => {
        set('gateL', false); set('roughL', false); set('ventL', false);
        this.doorOpen = false; set('rotary', true);
      }, () => !this.valves.gateL && !this.valves.ventL && this.rotaryOn);
      else if (seq.step === 1) phase('Rotary Pump로 Load Lock 저진공 배기', () => set('roughL', true), () => this.pressure.loadlock <= 0.003);
      else {
        set('roughL', false); this.sequence = null;
        this.notify('Load Lock Rotary 배기 완료 · Main 배기 경로 유지');
      }
      return;
    }
    if (seq.name === 'ventLL') {
      if (seq.step === 0) phase('Load Lock 격리', () => { set('gateL', false); set('roughL', false); }, () => !this.valves.gateL && !this.valves.roughL);
      else if (seq.step === 1) phase('Load Lock 벤트', () => set('ventL', true), () => this.pressure.loadlock >= 735);
      else { set('ventL', false); this.sequence = null; this.notify('Load Lock 대기압 · 도어 열기 가능'); }
      return;
    }
    if (seq.step === 0) {
      phase('격리 후 TMP 감속 · backing 유지', () => {
        this.processPowered = false;
        set('gateL', false); set('gateM', false);
        this.setThrottle(seq.name === 'shutdown' ? 0 : 1, true);
        set('roughM', false); set('roughL', false);
        set('ventM', false); set('ventL', false); set('ventF', false);
        set('tmp', false);
        if (seq.name !== 'shutdown' || this.tmpSpeed > 0.02) set('dry', true);
        this.doorOpen = false;
      }, () => this.tmpSpeed <= 0.02 && !this.tmpOn);
      return;
    }
    if (seq.name === 'shutdown') {
      set('foreline', false); set('dry', false); set('rotary', false);
      this.sequence = null; this.notify('모든 경로 격리 · 펌프 정지 완료'); return;
    }
    if (seq.step === 1) {
      phase('Main Dry · LL Rotary 독립 러핑', () => {
        set('foreline', false); set('roughM', true); set('rotary', true); set('roughL', true);
      }, () => this.pressure.main <= 0.03 && this.pressure.loadlock <= 0.003);
    } else if (seq.step === 2) {
      phase('러핑 격리 · Main 포어라인 준비', () => { set('roughM', false); set('roughL', false); set('foreline', true); }, () => this.valves.foreline && this.pressure.foreline <= L.backing);
    } else if (seq.step === 3) {
      phase('TMP 가속', () => set('tmp', true), () => this.tmpSpeed >= 0.95);
    } else if (seq.step === 4) {
      phase('GV-M 연결 · Main 고진공 배기', () => set('gateM', true), () => this.valves.gateM && this.pressure.main <= 5e-4);
    } else { this.sequence = null; this.notify('배기 완료 · 압력 조건 확인 후 GV-L로 이송 가능'); }
  }
  _step(dt) {
    this._auto();
    this.time += dt;
    this.tmpSpeed = this.tmpOn ? Math.min(1, this.tmpSpeed + dt / 6) : Math.max(0, this.tmpSpeed - dt / 8);
    this.rotorAngle = (this.rotorAngle + this.tmpSpeed * 8 * dt) % (Math.PI * 2);
    const p = this.pressure, v = this.valves;
    if (!this.dryOn && this.tmpSpeed > 0.02) {
      this.tmpOn = false; v.gateM = false; this.processPowered = false;
    }
    const load = v.roughM ? p.main : 0;
    if (this.dryOn) p.foreline = approach(p.foreline, L.roughFloor + load * 0.008, 3, dt);
    else p.foreline += 1e-5 * dt;
    if (v.ventF) p.foreline = approach(p.foreline, L.atmosphere, 1.5, dt);
    if (this.dryOn && v.roughM) p.main = approach(p.main, Math.max(L.roughFloor, p.foreline + 2e-5), 0.75, dt);
    if (this.rotaryOn && v.roughL) p.loadlock = approach(p.loadlock, L.rotaryFloor, 1.25, dt);
    if (this.dryOn && this.tmpOn && v.foreline && v.gateM && p.foreline <= L.backing) p.main = approach(p.main, L.highFloor, this.tmpSpeed * 1.15 * this.throttle, dt);
    if (v.ventM) p.main = approach(p.main, L.atmosphere, 1.1, dt);
    if (v.ventL || this.doorOpen) p.loadlock = approach(p.loadlock, L.atmosphere, this.doorOpen ? 4 : 1.4, dt);
    if (v.gateL) {
      const equilibrium = (p.main * 6 + p.loadlock) / 7;
      const difference = (p.main - p.loadlock) * Math.exp(-3 * dt);
      p.main = equilibrium + difference / 7;
      p.loadlock = equilibrium - 6 * difference / 7;
    }
    p.main = Math.max(L.highFloor, Math.min(L.atmosphere, p.main + 1e-8 * dt));
    p.loadlock = Math.max(L.highFloor, Math.min(L.atmosphere, p.loadlock + 1e-7 * dt));
    p.foreline = Math.max(L.highFloor, Math.min(L.atmosphere, p.foreline));
    if (this.transfer) {
      this.transfer.progress = Math.min(1, this.transfer.progress + dt / this.transfer.duration);
      if (this.transfer.progress === 1) {
        this.waferLocation = this.transfer.to; this.transfer = null;
        this.notify(this.waferId + (this.waferLocation === 'main' ? ' Main 도착' : ' Load Lock 도착'));
      }
    }
    if (!this.processPermission.ok) this.processPowered = false;
  }
  tick(seconds) {
    if (!this.running || !Number.isFinite(seconds) || seconds <= 0) return;
    // Fixed internal increments keep pump/valve sequences stable at low frame rates.
    let remaining = seconds * this.speed;
    while (remaining > 1e-9) { const dt = Math.min(0.04, remaining); this._step(dt); remaining -= dt; }
  }
  get waferTravel() {
    if (!this.transfer) return this.waferLocation === 'loadlock' ? 1 : 0;
    const p = this.transfer.progress;
    const eased = p * p * (3 - 2 * p);
    return this.transfer.to === 'loadlock' ? eased : 1 - eased;
  }
  get flows() {
    return {
      gateM: this.valves.gateM && this.throttle > 0 && this.tmpSpeed > 0.1 && this.dryOn && this.valves.foreline,
      foreline: this.valves.foreline && this.dryOn,
      roughM: this.valves.roughM && this.dryOn,
      roughL: this.valves.roughL && this.rotaryOn,
      gateL: this.valves.gateL,
      ventM: this.valves.ventM && this.pressure.main < 750,
      ventL: this.valves.ventL && this.pressure.loadlock < 750,
      ventF: this.valves.ventF && this.pressure.foreline < 750,
    };
  }
  snapshot() {
    return { time: this.time, pressure: { ...this.pressure }, valves: { ...this.valves }, dryOn: this.dryOn, tmpOn: this.tmpOn, rotaryOn: this.rotaryOn,
      throttle: this.throttle,
      tmpSpeed: this.tmpSpeed, doorOpen: this.doorOpen, waferId: this.waferId, waferLocation: this.waferLocation,
      transfer: this.transfer ? { ...this.transfer } : null, sequence: this.sequence ? { ...this.sequence } : null,
      processPermission: this.processPermission, transferPermission: this.transferPermission, message: this.message, rejected: this.rejected,
      flows: this.flows, history: this.history.map(item => ({ ...item })) };
  }
}
