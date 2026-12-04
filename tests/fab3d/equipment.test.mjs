import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3, Raycaster } from 'three';
import { EQUIPMENT_LAYOUT as L, EQUIPMENT_ROUTES, EXTERNAL_COMPONENTS, productPosition } from '../../src/fab3d/equipment-layout.js';
import { createChamber } from '../../src/fab3d/chamber.js';
import { createVacuumAssembly } from '../../src/fab3d/vacuum-geometry.js';
import { VacuumSystem } from '../../src/fab3d/vacuum-model.js';

test('lower exhaust has a real bore, stays outside the ESC and reaches the TMP in order', () => {
  const chamber = createChamber(), equipment = createVacuumAssembly(chamber.parts.get('wafer'));
  chamber.root.updateMatrixWorld(true); equipment.root.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(L.outlet[0], -0.12, L.outlet[2]), new Vector3(0, -1, 0));
  assert.equal(ray.intersectObjects([chamber.parts.get('body'), chamber.parts.get('exhaust')], true).length, 0);
  const tmp = new Box3().setFromObject(equipment.parts.get('tmp'));
  const throttle = new Box3().setFromObject(equipment.parts.get('throttle'));
  const gate = new Box3().setFromObject(equipment.parts.get('gateM'));
  assert.ok(tmp.max.y < gate.min.y + 0.04 && gate.max.y < throttle.min.y + 0.04);
  assert.ok(throttle.max.y < -1.2 && L.outlet[0] - L.boreRadius > 1.75);
  assert.ok(tmp.getCenter(new Vector3()).x < 2.58 && tmp.max.y < -1.8);
  assert.deepEqual(equipment.parts.get('pipework').userData.path, ['main', 'throttle', 'gateM', 'tmp', 'foreline', 'dry']);
  assert.deepEqual(EQUIPMENT_ROUTES.foreline.at(-1), EQUIPMENT_ROUTES.backing[0]);
  const discView = new Raycaster(new Vector3(...L.throttle).add(new Vector3(0, 0, 1)), new Vector3(0, 0, -1));
  assert.equal(discView.intersectObject(equipment.parts.get('pipework'), true).length, 0, 'no connecting tube hides the TV disc');
  const forelineAxis = new Vector3(1, 0, 0).applyQuaternion(equipment.parts.get('foreline').quaternion);
  const connectedDirection = new Vector3(...L.manifold).sub(new Vector3(...EQUIPMENT_ROUTES.foreline[1])).normalize();
  assert.ok(forelineAxis.dot(connectedDirection) > 0.999, 'foreline valve follows its pipe');
  equipment.dispose(); chamber.dispose();
});

test('external sources, matching, supply, gauge and pumps retain finite geometry and power indications', () => {
  const c = createChamber(), e = createVacuumAssembly(c.parts.get('wafer')), m = new VacuumSystem();
  assert.equal(c.parts.size, 12);
  for (const part of EXTERNAL_COMPONENTS) {
    const bounds = new Box3().setFromObject(e.parts.get(part.id));
    assert.ok(!bounds.isEmpty(), part.id);
    assert.ok([...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite));
  }
  e.update(m, { plasmaOn: true, biasOn: false });
  assert.equal(e.actuators.get('sourceLamp').material.color.getHexString(), '8ae1bc');
  assert.equal(e.actuators.get('biasLamp').material.color.getHexString(), '617581');
  m.setThrottle(0.25); e.update(m);
  assert.equal(e.actuators.get('throttle').rotation.z, Math.PI / 8);
  for (const enabled of [true, false]) {
    e.setTransparent(enabled);
    e.root.traverse(n => { if (n.isMesh && n.userData.clip) { assert.equal(n.material.transparent, enabled); assert.equal(n.material.depthWrite, !enabled); } });
  }
  e.dispose(); c.dispose();
});

test('product marker remains continuous through annulus, lower stack and backing path', () => {
  const site = { x: -0.7, z: 0.4 };
  assert.ok(productPosition(site, 0).every((v, i) => Math.abs(v - [site.x, 0.47, site.z][i]) < 1e-12));
  const end = productPosition(site, 1);
  assert.ok(end.every((v, i) => Math.abs(v - L.dryInlet[i]) < 1e-12));
  for (const knot of [0.22, 0.42, 0.62, 0.78, 0.88, 0.97]) {
    const left = productPosition(site, knot - 1e-9), right = productPosition(site, knot + 1e-9);
    assert.ok(Math.hypot(...left.map((v, i) => v - right[i])) < 1e-5, String(knot));
  }
  for (let i = 0; i <= 1000; i++) {
    const p = i / 1000, v = productPosition(site, p); assert.ok(v.every(Number.isFinite));
    if (p >= 0.22 && p < 0.78) assert.ok(Math.hypot(v[0], v[2]) > 1.75);
  }
});

test('throttle changes Main transient pumping without substituting for isolation or backing', () => {
  const open = new VacuumSystem(), narrow = new VacuumSystem(), shut = new VacuumSystem();
  for (const m of [open, narrow, shut]) { m.speed = 1; m.pressure.main = 0.01; }
  narrow.setThrottle(0.2); shut.setThrottle(0);
  for (const m of [open, narrow, shut]) m.tick(1);
  assert.ok(open.pressure.main < narrow.pressure.main && narrow.pressure.main < shut.pressure.main);
  assert.equal(shut.processPermission.ok, false); assert.equal(shut.flows.gateM, false);
  assert.equal(shut.command('tmp', false).ok, false);
  assert.equal(shut.command('foreline', false).ok, false);
  assert.equal(shut.tmpOn && shut.dryOn && shut.valves.foreline, true);
  const before = shut.throttle;
  for (const invalid of [-0.1, 1.1, NaN, Infinity]) { assert.equal(shut.setThrottle(invalid).ok, false); assert.equal(shut.throttle, before); }
});

test('automatic pumpdown opens TV; manual TV input cancels automation and leaves LL independence', () => {
  const m = new VacuumSystem('cold'); m.speed = 1; m.startSequence('pumpdown');
  for (let i = 0; i < 2000 && m.sequence; i++) m.tick(0.04);
  assert.equal(m.sequence, null); assert.equal(m.throttle, 1); assert.equal(m.processPermission.ok, true);
  const a = new VacuumSystem(), b = new VacuumSystem();
  a.speed = b.speed = 1; a.setThrottle(0.2); b.setThrottle(0.2); a.startSequence('pumpLL');
  for (let i = 0; i < 300; i++) { a.tick(0.04); b.tick(0.04); assert.equal(a.pressure.main, b.pressure.main); assert.equal(a.pressure.foreline, b.pressure.foreline); }
  assert.ok(a.pressure.loadlock < 0.003); assert.equal(a.tmpSpeed, 1);
  m.startSequence('pumpLL'); m.setThrottle(0.4); assert.equal(m.sequence, null);
});
