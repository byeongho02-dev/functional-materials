import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createChamber, COMPONENTS } from './chamber.js';
import { CameraRig, VIEWS } from './cameras.js';
import { ProcessClock, SITES, STAGES, sampleParticles } from './process.js';
import { SoftwareRenderer } from './software.js';
import { SurfaceView } from './surface.js';
import { VacuumSystem } from './vacuum-model.js';
import { createVacuumAssembly, EQUIPMENT_ANCHORS } from './vacuum-geometry.js';
import { VacuumUI } from './vacuum-ui.js';
import { EQUIPMENT_LAYOUT, EXTERNAL_COMPONENTS } from './equipment-layout.js';
import { samplePlasmaParticles, PARTICLE_TYPES } from './plasma.js';
import { ProcessUI } from './process-ui.js';
import { PLASMA_VOLUME } from './spatial-layout.js';
import { highlightPart } from './selection.js';
import { mountResearchUI } from './research/research-ui.js';

const $ = id => document.getElementById(id);
const viewport = $('viewport');
const clock = new ProcessClock();
const chamber = createChamber();
const scene = new THREE.Scene();
scene.add(chamber.root);
const vacuum = new VacuumSystem();
const vacuumAssembly = createVacuumAssembly(chamber.parts.get('wafer'));
vacuumAssembly.root.visible = true;
scene.add(vacuumAssembly.root);
let vacuumUI;
let processUI;
let currentWaferId = vacuum.waferId;
const partPreferences = new Map(COMPONENTS.map(part => [part.id, true]));
const camera = new THREE.PerspectiveCamera(37, 1, 0.1, 80);
camera.position.set(...VIEWS.orbit.position);
const target = new THREE.Vector3(...VIEWS.orbit.target);
let renderer;
let controls;
let rig;
let mode = 'webgl';
let selectedPart = 'liner';
let selectedSite = 'S01';
let budget = 240;
let dirty = true;
let pmrem;
let environment;
let canvas;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function attachControls() {
  controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.minDistance = 3.2;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI * 0.88;
  controls.addEventListener('start', () => rig?.cancel());
  controls.addEventListener('change', () => { dirty = true; });
  rig = new CameraRig(camera, controls.target);
}
function activateSoftware() {
  mode = 'software';
  if (controls) { target.copy(controls.target); controls.dispose(); }
  if (renderer?.isWebGLRenderer) renderer.dispose();
  canvas?.remove();
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-label', '소프트웨어 3D 챔버');
  viewport.prepend(canvas);
  renderer = new SoftwareRenderer(canvas);
  $('renderer-mode').textContent = 'SOFTWARE 3D';
  $('fallback-note').hidden = false;
  attachControls();
  resize();
  dirty = true;
}
canvas = document.createElement('canvas');
canvas.setAttribute('aria-label', 'Three.js 3D 챔버');
viewport.prepend(canvas);
try {
  const gl = new URLSearchParams(location.search).has('software') ? null : canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL2 unavailable');
  renderer = new THREE.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.localClippingEnabled = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  room.dispose();
  pmrem.dispose();
  $('renderer-mode').textContent = `THREE.JS r${THREE.REVISION} / WEBGL`;
  attachControls();
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); activateSoftware(); }, { once: true });
} catch {
  activateSoftware();
}

scene.environmentIntensity = 0.7;
scene.add(new THREE.HemisphereLight('#d5edff', '#26333c', 0.8));
const keyLight = new THREE.DirectionalLight('#edf6ff', 2.1);
keyLight.position.set(2, 7, 5); scene.add(keyLight);
const rimLight = new THREE.DirectionalLight('#8cc6e4', 1.4);
rimLight.position.set(-5, 3, -3); scene.add(rimLight);
const warmLight = new THREE.DirectionalLight('#eec4a2', 1.0);
warmLight.position.set(5, 1, -2); scene.add(warmLight);
const grid = new THREE.GridHelper(12, 24, '#536d7a', '#344a58');
grid.position.y = -3.6; grid.material.transparent = true; grid.material.opacity = 0.17; scene.add(grid);
const glow = new THREE.Mesh(new THREE.SphereGeometry(PLASMA_VOLUME.radius, 28, 18), new THREE.MeshBasicMaterial({ color: '#94cee9', transparent: true, opacity: 0.027, side: THREE.BackSide, depthWrite: false }));
glow.position.y = PLASMA_VOLUME.centerY; glow.scale.y = PLASMA_VOLUME.scaleY; glow.renderOrder = 2; glow.userData.softwareSkip = true; scene.add(glow);
const sheath = new THREE.Mesh(new THREE.CylinderGeometry(1.47, 1.47, 0.43, 64), new THREE.MeshBasicMaterial({ color: '#e6af7e', transparent: true, opacity: 0.055, depthWrite: false }));
sheath.position.y = 0.7; sheath.renderOrder = 3; sheath.userData.softwareSkip = true; scene.add(sheath);
const sprite = document.createElement('canvas'); sprite.width = 32; sprite.height = 32;
const spriteContext = sprite.getContext('2d');
const gradient = spriteContext.createRadialGradient(16, 16, 1, 16, 16, 16);
gradient.addColorStop(0, '#fff'); gradient.addColorStop(0.25, '#ffffffd9'); gradient.addColorStop(1, '#ffffff00');
spriteContext.fillStyle = gradient; spriteContext.fillRect(0, 0, 32, 32);
const spriteTexture = new THREE.CanvasTexture(sprite);
const particleLayers = Object.fromEntries(Object.entries(PARTICLE_TYPES).map(([kind, type]) => {
  const geometry = new THREE.BufferGeometry(), positions = new Float32Array(800 * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Points(geometry, new THREE.PointsMaterial({ size: type.size, color: type.color,
    map: spriteTexture, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = 3; scene.add(mesh);
  return [kind, { geometry, positions, mesh, count: 0 }];
}));
const siteMarkers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.024, 8, 6), new THREE.MeshBasicMaterial(), SITES.length);
siteMarkers.name = 'surface-sites'; siteMarkers.userData.softwareSkip = true;
siteMarkers.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(siteMarkers);
const markerTransform = new THREE.Object3D();
const markerColor = new THREE.Color();

function resize() {
  const w = viewport.clientWidth;
  const h = viewport.clientHeight;
  if (!w || !h || !renderer) return;
  const aspectChanged = Math.abs(camera.aspect - w / h) > 1e-5;
  camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false); dirty = true;
  if (aspectChanged && rig?.current === 'equipment') equipmentCamera();
}
new ResizeObserver(resize).observe(viewport);
resize();

function selectPart(id) {
  const part = [...COMPONENTS, ...EXTERNAL_COMPONENTS].find(item => item.id === id);
  if (!part) return;
  selectedPart = id;
  highlightPart(chamber, vacuumAssembly, id);
  $('part-title').textContent = part.name;
  $('part-material').textContent = part.material;
  $('part-description').textContent = part.note;
  document.getElementById('part-inspector')?.setAttribute('open', '');
  $('part-label-text').textContent = part.name;
  document.querySelectorAll('.part-row').forEach(row => row.classList.toggle('active', row.dataset.part === id));
  if ($('equipment-select')) $('equipment-select').value = EXTERNAL_COMPONENTS.some(item => item.id === id) ? id : '';
  dirty = true;
}
for (const [i, component] of COMPONENTS.entries()) {
  const row = document.createElement('div'); row.className = 'part-row'; row.dataset.part = component.id;
  const input = document.createElement('input'); input.type = 'checkbox'; input.checked = true;
  input.setAttribute('aria-label', `${component.name} 표시`);
  input.addEventListener('change', () => {
    partPreferences.set(component.id, input.checked);
    if (component.id === 'pump') vacuumAssembly.parts.get('pipework').visible = input.checked;
    else chamber.setVisible(component.id, input.checked);
    dirty = true;
  });
  const button = document.createElement('button'); button.title = component.ko;
  const index = document.createElement('span'); index.className = 'part-index'; index.textContent = String(i + 1).padStart(2, '0');
  button.append(index, document.createTextNode(component.name)); button.addEventListener('click', () => selectPart(component.id));
  row.append(input, button); $('parts-list').append(row);
}
selectPart('liner');

function setView(name) {
  controls.enableDamping = false; controls.update(); controls.enableDamping = true;
  if (name === 'orbit') equipmentCamera(); else rig.setView(name, reducedMotion);
  if (name === 'front' || name === 'side' || name === 'wafer') { $('cutaway').checked = true; chamber.setCutaway(true); vacuumAssembly.setCutaway(true); }
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === name)));
  dirty = true;
}
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => setView(button.dataset.view)));
$('cutaway').addEventListener('change', event => { chamber.setCutaway(event.target.checked); vacuumAssembly.setCutaway(event.target.checked); dirty = true; });
$('transparent').addEventListener('change', event => { chamber.setTransparent(event.target.checked); vacuumAssembly.setTransparent(event.target.checked); dirty = true; });
$('explode').addEventListener('input', event => {
  chamber.setExploded(event.target.value / 100); $('explode-value').textContent = `${event.target.value}%`; dirty = true;
});
$('particle-budget').addEventListener('input', event => {
  budget = Number(event.target.value); $('budget-value').textContent = String(budget); $('particle-max').textContent = String(budget); dirty = true;
});
function updatePowerNote() {
  const permission = vacuum.processPermission;
  const note = !permission.ok ? permission.reason : !clock.model ? '선택 조합의 반응 모형 미지원 · 장비 조작과 분리해 검토하세요.' :
    !clock.plasmaOn ? 'Source OFF · 신규 활성종 생성 정지. 중성 기체와 구별하세요.' : !clock.biasOn ? 'Bias OFF · 추가 방향성 제거 정지. 실제 이온 에너지가 0이라는 뜻은 아니며, Bulk 이온·자연 쉬스는 남을 수 있습니다.' : 'Source는 활성종 공급, Bias는 추가 가속을 비교합니다. 실제 플라즈마에서는 상호 영향을 줍니다.';
  if ($('power-note').textContent !== note) $('power-note').textContent = note;
}
function updatePower() {
  const permission = vacuum.processPermission;
  if (($('plasma').checked || $('bias').checked) && !permission.ok) {
    $('plasma').checked = false; $('bias').checked = false;
    vacuum.notify(permission.reason, true);
  }
  clock.setPower({ plasmaOn: $('plasma').checked, biasOn: $('bias').checked });
  vacuum.processPowered = clock.plasmaOn || clock.biasOn;
  $('source-status').textContent = clock.plasmaOn ? 'ICP SOURCE ON' : 'ICP SOURCE OFF';
  $('source-dot').style.background = clock.plasmaOn ? '' : '#687986';
  updatePowerNote();
  dirty = true;
}
$('plasma').addEventListener('change', updatePower);
$('bias').addEventListener('change', updatePower);
function setPlaying(value) {
  if (value && !clock.model) { vacuum.notify('이 가스/재료 조합은 반응 모델 미지원입니다. EPC를 산출하지 않습니다.', true); value = false; }
  if (value && !vacuum.processPermission.ok) {
    vacuum.notify(vacuum.processPermission.reason, true);
    value = false;
  }
  if (value && clock.finished) { clock.reset(); clock.setTransport({ pumping: vacuum.flows.gateM ? vacuum.throttle : 0 }); }
  clock.playing = value;
  $('play-symbol').textContent = value ? 'Ⅱ' : '▶'; $('play-text').textContent = value ? '일시정지' : '재생';
  $('play').setAttribute('aria-label', value ? '공정 일시정지' : '공정 재생');
}
$('play').addEventListener('click', () => setPlaying(!clock.playing));
$('reset').addEventListener('click', () => { clock.reset(); dirty = true; });
$('speed').addEventListener('change', event => { clock.speed = Number(event.target.value); });
STAGES.forEach((stage, i) => {
  const button = document.createElement('button'); button.className = 'stage-button'; button.dataset.stage = stage.id;
  button.innerHTML = `<span class="stage-number">0${i + 1}</span><b>${stage.title}</b><small>${stage.en}</small><span class="stage-progress"></span>`;
  button.addEventListener('click', () => { clock.seekStage(i); dirty = true; });
  $('stages').append(button);
});
SITES.forEach(site => { const option = document.createElement('option'); option.value = site.id; option.textContent = site.id; $('site').append(option); });
function selectSite(id) { selectedSite = id; $('site').value = id; dirty = true; }
$('site').addEventListener('change', event => selectSite(event.target.value));
const surfaceView = new SurfaceView($('surface'), selectSite);
const eventLabels = { arrival: '입사', adsorption: '표면 흡착', 'ion-arrival': 'Ar⁺ 입사', activation: '활성화', removal: '제거', exhaust: '배기' };
for (const [type, label] of Object.entries(eventLabels)) {
  const li = document.createElement('li'); li.dataset.event = type; li.innerHTML = `<span>${label}</span><small>대기</small>`; $('event-list').append(li);
}
viewport.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-'].includes(event.key)) return;
  event.preventDefault(); rig.cancel();
  const offset = camera.position.clone().sub(controls.target);
  const spherical = new THREE.Spherical().setFromVector3(offset);
  if (event.key === 'ArrowLeft') spherical.theta -= 0.12;
  if (event.key === 'ArrowRight') spherical.theta += 0.12;
  if (event.key === 'ArrowUp') spherical.phi -= 0.1;
  if (event.key === 'ArrowDown') spherical.phi += 0.1;
  if (event.key === '+') spherical.radius *= 0.9;
  if (event.key === '-') spherical.radius *= 1.1;
  spherical.makeSafe(); spherical.radius = THREE.MathUtils.clamp(spherical.radius, controls.minDistance, controls.maxDistance);
  camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical)); dirty = true;
});

function stopProcess() {
  $('plasma').checked = false; $('bias').checked = false;
  updatePower(); setPlaying(false);
}
function enforceVacuumInterlock() {
  if (!vacuum.processPermission.ok && (clock.plasmaOn || clock.biasOn || clock.playing)) {
    stopProcess();
  }
  updatePowerNote();
}
const equipmentLabels = Object.entries(EQUIPMENT_ANCHORS).map(([id, anchor]) => {
  const label = document.createElement('span'); label.className = 'equipment-label'; label.hidden = true;
  label.textContent = { loadlock: 'LOAD LOCK', tmp: 'TMP', dry: 'MAIN DRY', rotary: 'LL ROTARY' }[id];
  viewport.append(label); return { id, anchor, label };
});
function equipmentCamera(immediate = reducedMotion) {
  controls.enableDamping = false; controls.update(); controls.enableDamping = true;
  controls.maxDistance = 45;
  const aim = new THREE.Vector3(-0.2, 0.15, 0);
  const direction = new THREE.Vector3(14, 8.7, 18.2).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize();
  const up = direction.clone().cross(right).normalize();
  const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const horizontal = vertical * (viewport.clientWidth / viewport.clientHeight || 1);
  let distance = 10;
  for (const x of [EQUIPMENT_LAYOUT.low[0], EQUIPMENT_LAYOUT.high[0]]) for (const y of [EQUIPMENT_LAYOUT.low[1], EQUIPMENT_LAYOUT.high[1]]) for (const z of [EQUIPMENT_LAYOUT.low[2], EQUIPMENT_LAYOUT.high[2]]) {
    const corner = new THREE.Vector3(x, y, z).sub(aim);
    distance = Math.max(distance, corner.dot(direction) + Math.max(Math.abs(corner.dot(right)) / horizontal, Math.abs(corner.dot(up)) / vertical) * 1.12);
  }
  rig.setPose('equipment', aim.clone().addScaledVector(direction, distance).toArray(), aim.toArray(), immediate);
}
chamber.parts.get('pump').visible = false;
vacuumUI = new VacuumUI(vacuum, {
  stopProcess,
  action(action) {
    vacuum.processPowered = clock.plasmaOn || clock.biasOn;
    action(); enforceVacuumInterlock(); dirty = true; vacuumUI.update();
  },
  coldReset() {
    stopProcess(); vacuum.reset('cold'); currentWaferId = vacuum.waferId; clock.reset();
    vacuumUI.get('vac-speed').value = '5'; dirty = true; vacuumUI.update();
  },
});
const equipmentSelector = document.createElement('label'); equipmentSelector.className = 'equipment-selector';
equipmentSelector.textContent = '외부 장비 설명';
const equipmentSelect = document.createElement('select'); equipmentSelect.id = 'equipment-select';
const blankEquipment = document.createElement('option'); blankEquipment.value = ''; blankEquipment.textContent = '장비 선택'; equipmentSelect.append(blankEquipment);
for (const part of EXTERNAL_COMPONENTS) { const option = document.createElement('option'); option.value = part.id; option.textContent = part.name; equipmentSelect.append(option); }
equipmentSelect.addEventListener('change', () => { if (equipmentSelect.value) selectPart(equipmentSelect.value); });
equipmentSelector.append(equipmentSelect); $('structure-options').append(equipmentSelector);
processUI = new ProcessUI(clock, {
  selected: () => selectedSite,
  view(mode) { surfaceView.mode = mode; surfaceView.points = []; dirty = true; },
  apply(recipe, complete = false) {
    const playing = clock.playing;
    clock.setRecipe(recipe); clock.setTransport({ pumping: vacuum.flows.gateM ? vacuum.throttle : 0 });
    if (complete && clock.model) clock.advanceTo(clock.duration - 1e-6);
    setPlaying(!complete && playing); updatePowerNote(); dirty = true;
  },
  step() {
    if (!clock.model) { vacuum.notify('지원하는 반응 조합을 선택하세요.', true); return; }
    setPlaying(false);
    const next = clock.timeline.find(e => e.siteId === selectedSite && e.at > clock.time + 1e-7 && e.status === 'pending');
    if (next) clock.advanceTo(Math.min(clock.duration, next.at + 1e-6));
    dirty = true;
  },
});
equipmentCamera(true);

let last = performance.now();
let lastSoftware = 0;
let uiAt = 0;
let fpsAt = last;
let renderedFrames = 0, totalDraws = 0, lastPaintState = '';
let liveParticles = [];
let frameHandle;
document.addEventListener('visibilitychange', () => { last = performance.now(); });
function frame(now) {
  const delta = Math.max(0, (now - last) / 1000); last = now;
  vacuum.processPowered = clock.plasmaOn || clock.biasOn;
  vacuum.tick(delta);
  enforceVacuumInterlock();
  clock.setTransport({ pumping: vacuum.flows.gateM ? vacuum.throttle : 0 });
  if (currentWaferId !== vacuum.waferId && vacuum.waferLocation === 'main' && !vacuum.transfer) {
    currentWaferId = vacuum.waferId; clock.reset();
  }
  clock.tick(delta);
  if (clock.finished && $('play').getAttribute('aria-label') !== '공정 재생') setPlaying(false);
  if (rig.transition) { rig.update(delta); dirty = true; }
  controls.update();
  const exploded = chamber.state.exploded;
  const surfaceParticles = exploded > 0.01 ? [] : sampleParticles(clock, Math.floor(budget * 0.67));
  liveParticles = exploded > 0.01 ? [] : [...surfaceParticles, ...samplePlasmaParticles(clock, budget - surfaceParticles.length)];
  glow.visible = clock.plasmaOn && !!clock.model && exploded < 0.01;
  glow.material.opacity = 0.018 + clock.recipe.source * 0.01;
  sheath.visible = clock.plasmaOn && !!clock.model && exploded < 0.01;
  sheath.material.opacity = clock.biasOn && clock.stageIndex === 2 ? 0.065 : 0.02;
  chamber.parts.get('wafer').visible = partPreferences.get('wafer') && vacuum.waferLocation === 'main' && !vacuum.transfer;
  vacuumAssembly.update(vacuum, clock);
  siteMarkers.visible = chamber.parts.get('wafer').visible;
  siteMarkers.position.copy(chamber.parts.get('wafer').position);
  for (const [i, site] of SITES.entries()) {
    const state = clock.siteState(site.id);
    markerColor.set(state.sputtered ? '#d49181' : state.removed ? '#594d42' : state.activated ? '#efbb82' : state.adsorbed ? '#a2e5bd' : '#56788f');
    markerTransform.position.set(site.x, 0.474 - (state.removed ? 0.02 : 0) - (state.sputtered ? 0.03 : 0), site.z);
    markerTransform.scale.setScalar(site.id === selectedSite ? 1.65 : 1); markerTransform.updateMatrix();
    siteMarkers.setMatrixAt(i, markerTransform.matrix); siteMarkers.setColorAt(i, markerColor);
  }
  siteMarkers.instanceMatrix.needsUpdate = true;
  siteMarkers.instanceColor.needsUpdate = true;
  for (const layer of Object.values(particleLayers)) layer.count = 0;
  for (const p of liveParticles) {
    const layer = particleLayers[p.kind]; layer.positions.set([p.x, p.y, p.z], layer.count++ * 3);
  }
  for (const layer of Object.values(particleLayers)) { layer.geometry.setDrawRange(0, layer.count); layer.geometry.attributes.position.needsUpdate = true; }
  const paintState = [clock.cycle, clock.time, clock.plasmaOn, clock.biasOn, selectedSite, ...Object.values(vacuum.pressure).map(p => p.toExponential(2))].join(':');
  if (paintState !== lastPaintState) dirty = true;
  const animating = clock.playing || vacuum.sequence || vacuum.transfer;
  if (viewport.clientWidth && (dirty || (animating && (mode === 'webgl' || now - lastSoftware > 750)))) {
    if (mode === 'software') { renderer.render(scene, camera, liveParticles); lastSoftware = performance.now(); } else renderer.render(scene, camera);
    renderedFrames++; totalDraws++; lastPaintState = paintState; dirty = false;
  }
  const external = EXTERNAL_COMPONENTS.find(item => item.id === selectedPart);
  const partWorld = (external ? new THREE.Vector3(...external.anchor) : chamber.anchor(selectedPart)).project(camera);
  const label = $('part-label');
  const selectedVisible = external ? vacuumAssembly.parts.get(selectedPart).visible : selectedPart === 'pump' ? vacuumAssembly.parts.get('pipework').visible : chamber.parts.get(selectedPart).visible;
  label.hidden = (!external && rig.current === 'equipment') || !selectedVisible || partWorld.z > 1 || partWorld.z < -1;
  label.style.left = `${THREE.MathUtils.clamp((partWorld.x + 1) * viewport.clientWidth / 2, 8, Math.max(8, viewport.clientWidth - label.offsetWidth - 10))}px`;
  label.style.top = `${THREE.MathUtils.clamp((1 - partWorld.y) * viewport.clientHeight / 2, 55, viewport.clientHeight - 105)}px`;
  if (now - fpsAt > 800) { $('fps').textContent = String(Math.round(renderedFrames * 1000 / (now - fpsAt))); renderedFrames = 0; fpsAt = now; }
  for (const { id, anchor, label } of equipmentLabels) {
    label.hidden = rig.current !== 'equipment' || id === selectedPart || (viewport.clientWidth < 520 && !['loadlock', 'rotary'].includes(id));
    if (label.hidden) continue;
    const point = new THREE.Vector3(...anchor).project(camera);
    label.hidden = point.z < -1 || point.z > 1;
    label.style.left = THREE.MathUtils.clamp((point.x + 1) * viewport.clientWidth / 2 - label.offsetWidth / 2, 8, viewport.clientWidth - label.offsetWidth - 8) + 'px';
    const offset = { loadlock: -20, tmp: 18, dry: -45, rotary: 18 }[id];
    label.style.top = THREE.MathUtils.clamp((1 - point.y) * viewport.clientHeight / 2 + offset, 20, viewport.clientHeight - 40) + 'px';
  }
  if (now - uiAt > 80) {
    vacuumUI.update();
    const index = clock.stageIndex;
    const stage = clock.stage;
    const tag = `0${index + 1} / ${stage.en.toUpperCase()}`;
    $('stage-tag').textContent = tag; $('stage-description-label').textContent = tag; $('stage-description').textContent = stage.description;
    $('clock').textContent = clock.time.toFixed(2).padStart(5, '0'); $('cycle').textContent = `CYCLE ${String(clock.cycle).padStart(3, '0')}`;
    $('cycle-duration').textContent = ` / ${clock.duration.toFixed(2)} 모형 s`;
    $('particle-active').textContent = String(liveParticles.length);
    $('site-key').textContent = `C${clock.cycle} / ${selectedSite} · 같은 ID로 전체 경로 연결`;
    $('site-key').textContent = currentWaferId + ' / ' + $('site-key').textContent;
    document.querySelectorAll('.stage-button').forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === index));
      button.querySelector('b').textContent = clock.stages[i].title; button.querySelector('small').textContent = clock.stages[i].en;
      button.querySelector('.stage-progress').style.width = `${i === index ? (clock.time - stage.start) / (stage.end - stage.start) * 100 : 0}%`;
    });
    const state = clock.siteState(selectedSite);
    $('event-list').querySelectorAll('li').forEach(li => {
      const event = state.events.find(event => event.type === li.dataset.event);
      li.className = event.status;
      li.querySelector('small').textContent = event.status === 'applied' ? `${event.at.toFixed(2)} s` : event.status === 'skipped' ? '조건 미충족' : `${event.at.toFixed(2)} s 대기`;
    });
    surfaceView.draw(clock, selectedSite); processUI.update(); uiAt = now;
  }
  frameHandle = requestAnimationFrame(frame);
}
window.__fab = { clock, chamber, camera, vacuum, vacuumAssembly, processUI, surfaceView, plasmaVolume: { glow, sheath }, equipmentLayout: EQUIPMENT_LAYOUT,
  get drawCount() { return totalDraws; }, get rig() { return rig; }, get mode() { return mode; },
  get particles() { return liveParticles; }, get renderer() { return renderer; }, get selectedSite() { return selectedSite; }, ready: true };
const researchUI = mountResearchUI({ clock, vacuum, setPlaying });
window.__fab.research = researchUI;
frameHandle = requestAnimationFrame(frame);
let cachedPage = false, disposedPage = false;
window.addEventListener('pagehide', event => {
  cancelAnimationFrame(frameHandle);
  if (event.persisted) { cachedPage = true; return; }
  if (disposedPage) return;
  disposedPage = true;
  controls.dispose(); renderer.dispose();
  vacuumUI.dispose(); vacuumAssembly.dispose(); chamber.dispose(); processUI.dispose(); researchUI.dispose();
  environment?.dispose();
  for (const layer of Object.values(particleLayers)) { layer.geometry.dispose(); layer.mesh.material.dispose(); }
  spriteTexture.dispose(); siteMarkers.geometry.dispose(); siteMarkers.material.dispose();
});
window.addEventListener('pageshow', event => {
  if (!event.persisted || !cachedPage || disposedPage) return;
  cachedPage = false; last = performance.now(); dirty = true;
  frameHandle = requestAnimationFrame(frame);
});
