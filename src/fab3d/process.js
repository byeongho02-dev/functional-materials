import { productPosition } from './equipment-layout.js';
import { DEFAULT_RECIPE, normalizeRecipe, reactionModel, recipeStages, transportState, removalAvailability, sputterAvailability, clamp } from './recipe.js';
// A deterministic teaching event model. No plasma or transport solver is used.
export const STAGES = Object.freeze([
  { id: 'adsorption', title: '표면 흡착', en: 'Chlorination', start: 0, end: 4, description: 'Cl 계열 입자가 입사하고 Si 표면의 같은 site에 흡착합니다.' },
  { id: 'purge-1', title: '1차 퍼지', en: 'Purge I', start: 4, end: 6, description: '기상 잔류종을 비우고 표면의 흡착 상태를 유지합니다.' },
  { id: 'activation', title: '활성화 · 제거', en: 'Activation', start: 6, end: 10, description: '바이어스로 유도된 Ar⁺ 입사가 흡착 site를 활성화하고 제거합니다.' },
  { id: 'purge-2', title: '2차 퍼지', en: 'Purge II', start: 10, end: 12, description: '같은 site에서 생성된 제거종이 배기 경로로 이동합니다.' },
]);
export const CYCLE_DURATION = 12;
export const EVENT_TYPES = ['arrival', 'adsorption', 'ion-arrival', 'activation', 'removal', 'exhaust'];
export const SITES = Object.freeze(Array.from({ length: 16 }, (_, i) => {
  const angle = i * Math.PI * (3 - Math.sqrt(5));
  const radius = Math.sqrt((i + 0.5) / 16) * 1.24;
  return Object.freeze({ id: `S${String(i + 1).padStart(2, '0')}`, x: Math.cos(angle) * radius, z: Math.sin(angle) * radius });
}));

export function makeSurfaceEvents(cycle = 1, recipe = DEFAULT_RECIPE) {
  const stages = recipeStages(recipe), model = reactionModel(recipe);
  return SITES.flatMap((site, i) => {
    const offset = i / SITES.length;
    const times = [(0.25 + offset * 1.3) * recipe.adsorption / 4, (1.15 + offset * 1.3) * recipe.adsorption / 4,
      stages[2].start + (0.2 + offset * 1.15) * recipe.removal / 4,
      stages[2].start + (0.85 + offset * 1.15) * recipe.removal / 4,
      stages[2].start + (1.5 + offset * 1.15) * recipe.removal / 4,
      stages[3].start + (0.45 + offset * 0.9) * recipe.purge2 / 2];
    return EVENT_TYPES.map((type, j) => ({
      id: `C${cycle}-${site.id}-${type}`, cycle, siteId: site.id, type, at: times[j],
      species: j < 2 ? (model?.radical || '미지원') : j < 4 ? 'Ar+' : (model?.product || '미지원'), status: 'pending',
    }));
  }).sort((a, b) => a.at - b.at);
}

export function makePlasmaEvents(events, recipe = DEFAULT_RECIPE) {
  return SITES.flatMap(site => {
    const arrival = events.find(e => e.siteId === site.id && e.type === 'arrival');
    const ion = events.find(e => e.siteId === site.id && e.type === 'ion-arrival');
    const a = recipe.adsorption / 4, b = recipe.removal / 4;
    return [['precursor-inlet', arrival.at - 0.22 * a], ['electron-heating', arrival.at - 0.18 * a],
      ['dissociation', arrival.at - 0.08 * a], ['excitation', arrival.at - 0.03 * a],
      ['argon-inlet', ion.at - 0.18 * b], ['electron-ion-heating', ion.at - 0.14 * b], ['ionization', ion.at - 0.07 * b]]
      .map(([type, at]) => ({ id: `C${arrival.cycle}-${site.id}-${type}`, moleculeId: `C${arrival.cycle}-${site.id}-gas`, cycle: arrival.cycle,
        siteId: site.id, type, at, status: 'pending', domain: 'plasma', surfaceEventId: type.includes('ion') || type === 'argon-inlet' ? ion.id : arrival.id }));
  });
}

const overlap = (a, b, lo, hi) => Math.max(0, Math.min(b, hi) - Math.max(a, lo));

export class ProcessClock {
  constructor(recipe = {}) {
    this.recipe = normalizeRecipe(recipe);
    this.plasmaOn = true;
    this.biasOn = true;
    this.playing = true;
    this.speed = 1;
    this.reset();
  }
  reset() {
    this.time = 0;
    this.cycle = 1;
    this.elapsed = 0;
    this.completedRemovals = 0;
    this.completedSputters = 0;
    this.depthCompleted = 0; this.history = []; this.residualFilm = 0; this.gasResidual = 0;
    this.cycleGasStart = 0; this.cycleFilmStart = 0; this.finished = false;
    this.pumping = 1;
    this._startCycle();
  }
  get stages() { return recipeStages(this.recipe); }
  get duration() { return this.stages[3].end; }
  get model() { return reactionModel(this.recipe); }
  get stageIndex() { return this.time >= this.duration ? 3 : this.stages.findIndex(stage => this.time >= stage.start && this.time < stage.end); }
  get stage() { return this.stages[Math.max(0, this.stageIndex)]; }
  setRecipe(patch) { this.recipe = normalizeRecipe({ ...this.recipe, ...patch }); this.reset(); }
  setTransport({ pumping = this.pumping }) {
    if (!Number.isFinite(pumping) || pumping < 0 || pumping > 1) throw new RangeError('Invalid pumping comparison');
    this.pumping = pumping;
  }
  _startCycle() {
    this.time = 0; this.adsDose = 0; this.ionDose = 0; this.erosionDose = 0; this._recorded = false;
    this.gasResidual = this.cycleGasStart;
    this.events = makeSurfaceEvents(this.cycle, this.recipe);
    this.plasmaEvents = makePlasmaEvents(this.events, this.recipe);
    this.controlEvents = [
      { id: `C${this.cycle}-source-0`, cycle: this.cycle, type: this.plasmaOn ? 'source-on' : 'source-off', at: 0, status: 'applied', domain: 'control' },
      { id: `C${this.cycle}-carrier`, cycle: this.cycle, type: 'carrier-supply', at: 0, status: 'applied', domain: 'control' },
    ];
    this.damageEvents = SITES.flatMap(site => {
      const e = this.events.find(e => e.siteId === site.id && e.type === 'removal');
      const out = this.events.find(e => e.siteId === site.id && e.type === 'exhaust');
      return [{ ...e, id: `C${this.cycle}-${site.id}-sputter`, type: 'sputter', at: e.at + 0.1 * this.recipe.removal, domain: 'damage' },
        { ...out, id: `C${this.cycle}-${site.id}-sputter-exhaust`, type: 'sputter-exhaust', at: out.at + 0.03 * this.recipe.purge2, domain: 'damage' }];
    });
    this.timeline = [...this.events, ...this.plasmaEvents, ...this.damageEvents].sort((a, b) => a.at - b.at);
  }
  _integrate(target) {
    const r = this.recipe, stages = this.stages;
    const ads = overlap(this.time, target, 0, stages[0].end);
    const remove = overlap(this.time, target, stages[2].start, stages[2].end);
    const purge = overlap(this.time, target, stages[1].start, stages[1].end) + overlap(this.time, target, stages[3].start, stages[3].end);
    if (this.plasmaOn) this.adsDose += ads * r.flow * r.source;
    if (this.plasmaOn && this.biasOn) {
      this.ionDose += remove * r.source;
      if (this.model) this.erosionDose += remove * r.source * 0.25 * clamp(transportState(r).ionEnergyRelative / this.model.onset);
    }
    if (ads) this.gasResidual = 1 - (1 - this.gasResidual) * Math.exp(-r.flow * ads);
    if (purge) this.gasResidual *= Math.exp(-2 * this.pumping * purge);
    this.time = target;
  }
  get film() {
    if (this.model?.id !== 'SiO2_C4F8') return 0;
    // Film thickness is an illustrative relative inventory, never nm or a monolayer count.
    return Math.max(0, this.cycleFilmStart + this.adsDose * 0.25 - this.erosionDose);
  }
  setPower({ plasmaOn = this.plasmaOn, biasOn = this.biasOn }) {
    if (Boolean(plasmaOn) !== this.plasmaOn) this.controlEvents.push({ id: `C${this.cycle}-source-${this.controlEvents.length}`, cycle: this.cycle,
      type: plasmaOn ? 'source-on' : 'source-off', at: this.time, status: 'applied', domain: 'control' });
    this.plasmaOn = Boolean(plasmaOn);
    this.biasOn = Boolean(biasOn);
  }
  // Stage selection explicitly replays this cycle with the current power settings.
  seekStage(index) {
    if (!Number.isInteger(index) || !this.stages[index]) throw new RangeError('Unknown ALE stage');
    if (this.finished) this.reset();
    this._startCycle();
    this.advanceTo(this.stages[index].start + Math.min(0.01, (this.stages[index].end - this.stages[index].start) / 10));
  }
  advanceTo(target) {
    if (!Number.isFinite(target) || target < this.time - 1e-9 || target > this.duration + 1e-9) throw new RangeError('Clock target outside this cycle');
    for (const event of this.timeline) {
      if (event.status !== 'pending' || event.at > target) continue;
      this._integrate(Math.max(this.time, event.at));
      const done = type => this.events.some(e => e.siteId === event.siteId && e.type === type && e.status === 'applied');
      const gasDone = type => this.plasmaEvents.some(e => e.siteId === event.siteId && e.type === type && e.status === 'applied');
      const rank = (SITES.findIndex(site => site.id === event.siteId) + 0.5) / SITES.length;
      let applied = false;
      if (this.model) {
        if (event.domain === 'plasma') {
          applied = event.type === 'precursor-inlet' ? this.recipe.flow > 0 : event.type === 'argon-inlet' ? true :
            this.plasmaOn && (event.type !== 'dissociation' || gasDone('precursor-inlet') && gasDone('electron-heating')) &&
            (event.type !== 'ionization' || gasDone('argon-inlet') && gasDone('electron-ion-heating'));
        } else if (event.type === 'arrival') applied = this.plasmaOn && gasDone('dissociation');
        else if (event.type === 'adsorption') applied = this.plasmaOn && done('arrival') && 1 - Math.exp(-2 * this.adsDose) + 1e-9 >= rank;
        else if (event.type === 'ion-arrival') applied = this.plasmaOn && this.biasOn && gasDone('ionization');
        else if (event.type === 'activation') applied = this.plasmaOn && this.biasOn && done('adsorption') && done('ion-arrival') && removalAvailability(this.recipe, this.ionDose, this.film, this) + 1e-9 >= rank;
        else if (event.type === 'removal') applied = this.plasmaOn && this.biasOn && done('activation');
        else if (event.type === 'exhaust') applied = done('removal');
        else if (event.type === 'sputter') applied = this.plasmaOn && this.biasOn && done('ion-arrival') && sputterAvailability(this.recipe, this.ionDose, this) + 1e-9 >= rank;
        else if (event.type === 'sputter-exhaust') applied = this.damageEvents.some(e => e.siteId === event.siteId && e.type === 'sputter' && e.status === 'applied');
      }
      event.status = applied ? 'applied' : 'skipped';
    }
    this._integrate(target);
  }
  tick(seconds) {
    if (!this.playing || !this.model || !Number.isFinite(seconds) || seconds <= 0) return;
    let remaining = seconds * this.speed;
    while (remaining > 1e-9) {
      const step = Math.min(remaining, this.duration - this.time);
      this.elapsed += step;
      this.advanceTo(this.time + step);
      remaining -= step;
      if (this.time >= this.duration - 1e-9) {
        const m = this.metrics();
        this.completedRemovals += m.modifiedCount; this.completedSputters += m.sputteredCount;
        this.depthCompleted += m.epc;
        this.history.push({ cycle: this.cycle, epc: m.epc, depth: this.depthCompleted, modified: m.modifiedRemoval, sputter: m.unmodifiedSputter, residual: this.film });
        if (this.history.length > 200) this.history.shift();
        this.residualFilm = this.film; this._recorded = true;
        if (this.recipe.cycles && this.cycle >= this.recipe.cycles) { this.finished = true; this.playing = false; break; }
        this.cycleFilmStart = this.residualFilm; this.cycleGasStart = this.gasResidual;
        this.cycle += 1;
        this._startCycle();
      }
    }
  }
  siteState(siteId) {
    const events = this.events.filter(event => event.siteId === siteId);
    const done = type => events.find(event => event.type === type)?.status === 'applied';
    return {
      siteId, events, arrived: done('arrival'), adsorbed: done('adsorption'),
      activated: done('activation'), removed: done('removal'), exhausted: done('exhaust'),
      sputtered: this.damageEvents.some(e => e.siteId === siteId && e.type === 'sputter' && e.status === 'applied'),
    };
  }
  metrics() {
    if (!this.model) return { supported: false, epc: null, depth: null, coverage: null, residualLayer: null };
    const sites = SITES.map(site => this.siteState(site.id));
    const modifiedCount = sites.filter(s => s.removed).length, sputteredCount = sites.filter(s => s.sputtered).length;
    const modifiedRemoval = modifiedCount / SITES.length, unmodifiedSputter = sputteredCount / SITES.length;
    const epc = modifiedRemoval + unmodifiedSputter;
    const t = transportState(this.recipe, this.plasmaOn, this.biasOn);
    return { supported: true, modifiedCount, sputteredCount, modifiedRemoval, unmodifiedSputter, epc,
      coverage: sites.filter(s => s.adsorbed && !s.removed && !s.sputtered).length / SITES.length,
      coveragePeak: sites.filter(s => s.adsorbed).length / SITES.length,
      residualLayer: this.film, gasResidual: this.gasResidual,
      depth: this.depthCompleted + (this._recorded ? 0 : epc),
      regime: t.ionEnergyRelative > this.model.sputter ? 'Physical sputtering' : t.ionEnergyRelative < this.model.complete ? 'Incomplete removal' : 'ALE window 후보 · 개질/퍼지/노출 조건 확인',
      ...t };
  }
  snapshot() {
    const sites = SITES.map(site => ({ ...site, ...this.siteState(site.id) }));
    return { time: this.time, cycle: this.cycle, stage: this.stage.id, plasmaOn: this.plasmaOn, biasOn: this.biasOn,
      recipe: { ...this.recipe }, model: this.model?.id || null, metrics: this.metrics(), history: this.history.map(p => ({ ...p })),
      sites, events: this.events.map(event => ({ ...event })), plasmaEvents: this.plasmaEvents.map(event => ({ ...event })),
      controlEvents: this.controlEvents.map(event => ({ ...event })),
      removed: sites.filter(site => site.removed).length };
  }
}

// A deterministic, stopped replay for comparison charts; never a second UI timer.
export function compareCycle(recipe, power = {}, start = {}) {
  const c = new ProcessClock(recipe);
  c.cycleFilmStart = start.film ?? 0;
  c.setTransport({ pumping: start.pumping ?? 1 });
  c.setPower(power);
  c.advanceTo(c.duration - 1e-7);
  return c.metrics();
}

// Every trajectory is indexed by an actual surface event and its site's coordinates.
// A larger particle budget samples the same event paths; it never changes chemistry.
export function sampleParticles(clock, budget = 240) {
  const particles = [];
  const t = clock.time;
  for (const site of SITES) {
    const state = clock.siteState(site.id);
    const event = type => state.events.find(item => item.type === type);
    const cl = event('adsorption');
    const ion = event('activation');
    const out = event('exhaust');
    const paths = [];
    if (clock.plasmaOn && event('arrival').status === 'applied' && cl.status === 'pending') {
      const p = Math.max(0, (t - event('arrival').at) / (cl.at - event('arrival').at));
      const wander = Math.sin(Math.PI * p) * 0.18;
      paths.push({ kind: 'cl', species: clock.model?.radical, eventId: cl.id, p, x: site.x * (0.5 + 0.5 * p) + Math.sin(p * 9 + site.x * 3) * wander,
        y: 1.96 - 1.49 * p + Math.sin(p * 7) * wander, z: site.z * (0.5 + 0.5 * p) + Math.cos(p * 11 + site.z) * wander });
    }
    if (clock.plasmaOn && clock.biasOn && state.adsorbed && event('ion-arrival').status === 'applied' && ion.status === 'pending') {
      const p = (t - event('ion-arrival').at) / (ion.at - event('ion-arrival').at);
      const sheath = clamp((p - 0.55) / 0.45), spread = transportState(clock.recipe).angularSpread * Math.sin(Math.PI * p);
      paths.push({ kind: 'ion', eventId: ion.id, p, x: site.x + Math.sin(p * 8) * spread,
        y: p < 0.55 ? 1.9 - p / 0.55 * 0.95 : 0.95 - 0.48 * sheath * sheath, z: site.z + Math.cos(p * 7) * spread });
    }
    if (state.removed && !state.exhausted) {
      const p = Math.max(0, Math.min(1, (t - event('removal').at) / (out.at - event('removal').at)));
      const [x, y, z] = productPosition(site, p);
      paths.push({ kind: 'product', eventId: out.id, p, x, y, z });
    }
    for (const path of paths) {
      const copies = Math.max(1, Math.floor(budget / SITES.length));
      for (let n = 0; n < copies && particles.length < budget; n++) {
        const jitter = n === 0 ? 0 : Math.min(path.kind === 'product' ? 0.045 : Infinity, 0.018 * Math.sqrt(n));
        particles.push({ ...path, siteId: site.id, x: path.x + Math.sin(n * 2.4) * jitter, z: path.z + Math.cos(n * 2.4) * jitter });
      }
    }
  }
  return particles;
}
