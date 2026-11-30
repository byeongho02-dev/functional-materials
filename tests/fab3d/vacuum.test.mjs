import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { VacuumSystem, VACUUM_LIMITS as L, VACUUM_VALVES } from '../../src/fab3d/vacuum-model.js';
import { createVacuumAssembly } from '../../src/fab3d/vacuum-geometry.js';
import { createChamber } from '../../src/fab3d/chamber.js';

function runUntil(m, predicate, limit = 120) {
  for (let t = 0; t < limit && !predicate(); t += 0.1) m.tick(0.1);
  assert.ok(predicate(), JSON.stringify(m.snapshot()));
}
function evacuated() {
  const m = new VacuumSystem('cold'); m.speed = 1;
  m.startSequence('pumpdown'); runUntil(m, () => !m.sequence);
  return m;
}

test('ready and atmospheric presets expose distinct main, load lock and backing states', () => {
  const ready = new VacuumSystem();
  assert.equal(ready.processPermission.ok, true);
  assert.equal(ready.pressure.loadlock, 760);
  assert.equal(ready.transferPermission.ok, false);
  const cold = new VacuumSystem('cold');
  assert.deepEqual(Object.values(cold.pressure), [760, 760, 760]);
  assert.equal(cold.dryOn || cold.tmpOn, false);
  assert.ok(Object.values(cold.valves).every(v => !v));
  assert.equal(VACUUM_VALVES.length, 8);
});

test('full automatic pumpdown uses separate pumps and never connects atmospheric main to TMP', () => {
  const m = new VacuumSystem('cold'); m.speed = 1; m.startSequence('pumpdown');
  runUntil(m, () => {
    if (m.valves.roughM) assert.ok(m.dryOn);
    if (m.valves.roughL) assert.ok(m.rotaryOn);
    if (m.valves.gateM) {
      assert.ok(m.pressure.main <= L.handover && m.tmpSpeed >= 0.9);
      assert.ok(m.dryOn && m.valves.foreline && m.pressure.foreline <= L.backing);
    }
    if (m.valves.roughM) assert.ok(!m.valves.foreline && m.tmpSpeed <= 0.02);
    return !m.sequence;
  });
  assert.equal(m.processPermission.ok, true);
  assert.equal(m.transferPermission.ok, true);
  assert.ok(m.pressure.main < 5e-4 && m.pressure.loadlock < 0.003);
});

test('load lock uses only its rotary pump, preserving main TMP speed, valves, RF and backing', () => {
  const m = new VacuumSystem(); m.speed = 1; const initial = m.pressure.main;
  const before = { gateM: m.valves.gateM, foreline: m.valves.foreline, dryOn: m.dryOn };
  m.processPowered = true;
  m.startSequence('pumpLL'); runUntil(m, () => {
    assert.equal(m.tmpSpeed, 1); assert.equal(m.tmpOn, true);
    assert.equal(m.processPowered, true);
    assert.deepEqual({ gateM: m.valves.gateM, foreline: m.valves.foreline, dryOn: m.dryOn }, before);
    return !m.sequence;
  });
  assert.ok(m.pressure.main < initial * 1.1);
  assert.equal(m.valves.gateL, false); assert.equal(m.valves.roughL, false);
  assert.ok(m.dryOn && m.tmpOn && m.valves.foreline && m.valves.gateM);
  assert.equal(m.transferPermission.ok, false);
  m.processPowered = false;
  assert.equal(m.transferPermission.ok, true);
  const cold = new VacuumSystem('cold'); cold.speed = 1; cold.startSequence('pumpLL');
  runUntil(cold, () => !cold.sequence);
  assert.equal(cold.pressure.main, 760);
  assert.equal(cold.pressure.foreline, 760);
  assert.ok(!cold.dryOn && !cold.tmpOn && cold.rotaryOn);
  assert.equal(cold.valves.gateM, false);
  assert.equal(cold.processPermission.ok, false);
});

test('dedicated rotary pumping works with Main Dry and TMP off and reaches only its low vacuum floor', () => {
  const m = new VacuumSystem('cold'); m.speed = 1;
  assert.equal(m.command('roughL', true).ok, false);
  m.command('rotary', true); assert.equal(m.command('roughL', true).ok, true);
  assert.equal(m.command('rotary', false).ok, false);
  m.tick(80);
  assert.equal(m.pressure.main, 760); assert.equal(m.pressure.foreline, 760);
  assert.ok(m.pressure.loadlock >= L.rotaryFloor && m.pressure.loadlock < L.rotaryFloor * 1.01);
  assert.ok(!m.tmpOn && !m.dryOn);
  m.command('roughL', false); assert.equal(m.command('rotary', false).ok, true);
});

test('LL pumpdown and vent do not change Main pressure evolution, backing or process power', () => {
  const actual = new VacuumSystem(), reference = new VacuumSystem();
  actual.speed = reference.speed = 1; actual.processPowered = reference.processPowered = true;
  for (const sequence of ['pumpLL', 'ventLL']) {
    actual.startSequence(sequence);
    for (let t = 0; t < 60 && actual.sequence; t += 0.1) {
      actual.tick(0.1); reference.tick(0.1);
      assert.equal(actual.pressure.main, reference.pressure.main);
      assert.equal(actual.pressure.foreline, reference.pressure.foreline);
      assert.equal(actual.tmpSpeed, 1); assert.equal(actual.processPowered, true);
      assert.ok(actual.valves.gateM && actual.valves.foreline && actual.dryOn && actual.tmpOn);
    }
    assert.equal(actual.sequence, null);
  }
});

test('rejected valve and pump commands retain physical state and explain prerequisites', () => {
  const m = new VacuumSystem();
  for (const [id, value] of [['dry', false], ['tmp', false], ['foreline', false], ['gateL', true], ['roughM', true], ['ventM', true], ['ventF', true]]) {
    const before = { ...m.snapshot(), message: '', rejected: false, history: [] };
    const result = m.command(id, value);
    assert.equal(result.ok, false, id); assert.ok(result.reason.length > 10);
    assert.deepEqual({ ...m.snapshot(), message: '', rejected: false, history: [] }, before, id);
  }
  assert.equal(new VacuumSystem('cold').command('tmp', true).ok, false);
});

test('shutdown keeps backing during rotor coast, then permits foreline vent and pressure rise', () => {
  const cold = new VacuumSystem('cold'); cold.startSequence('shutdown'); cold.tick(1);
  assert.equal(cold.pressure.foreline, 760);
  assert.equal(cold.dryOn, false);
  const m = new VacuumSystem(); m.speed = 1; m.startSequence('shutdown');
  m.tick(2);
  assert.equal(m.valves.gateM, false); assert.equal(m.tmpOn, false);
  assert.ok(m.tmpSpeed > 0.02 && m.dryOn && m.valves.foreline);
  assert.equal(m.command('foreline', false).ok, false);
  runUntil(m, () => !m.sequence);
  assert.ok(!m.dryOn && !m.valves.foreline && m.tmpSpeed <= 0.02);
  assert.equal(m.command('ventF', true).ok, true); m.tick(4);
  assert.ok(m.pressure.foreline > 700);
  assert.equal(m.command('dry', true).ok, false);
});

test('transfer requires matched low pressures, power off, closed door and open gate', () => {
  const m = evacuated();
  assert.equal(m.startTransfer('loadlock').ok, false);
  m.processPowered = true;
  assert.equal(m.command('gateL', true).ok, false);
  m.processPowered = false;
  m.pressure.loadlock = 0.009; m.pressure.main = 1e-5;
  assert.equal(m.command('gateL', true).ok, false);
  m.pressure.loadlock = 0.002;
  assert.equal(m.command('gateL', true).ok, true);
  assert.equal(m.processPermission.ok, false);
  assert.equal(m.startTransfer('loadlock').ok, true);
  assert.equal(m.command('gateL', false).ok, false);
  assert.equal(m.startSequence('ventLL').ok, false);
  m.tick(1.1); assert.ok(m.waferTravel > 0.4 && m.waferTravel < 0.6);
  m.tick(1.2); assert.equal(m.waferLocation, 'loadlock'); assert.equal(m.waferId, 'W001');
});

test('complete unload and reload cycle retains one wafer identity and increments only on new load', () => {
  const m = evacuated();
  m.command('gateL', true); m.startTransfer('loadlock'); m.tick(2.3);
  assert.equal(m.setDoor(true).ok, false);
  m.command('gateL', false); m.startSequence('ventLL'); runUntil(m, () => !m.sequence);
  assert.ok(m.pressure.loadlock >= 735 && !m.valves.ventL);
  assert.equal(m.setDoor(true).ok, true);
  assert.equal(m.handleWafer('unload').ok, true); assert.equal(m.waferLocation, 'outside');
  assert.equal(m.handleWafer('load').ok, true); assert.equal(m.waferId, 'W002');
  assert.equal(m.handleWafer('load').ok, false);
  assert.equal(m.command('roughL', true).ok, false);
  m.setDoor(false); m.startSequence('pumpLL'); runUntil(m, () => !m.sequence);
  m.command('gateL', true); assert.equal(m.startTransfer('main').ok, true); m.tick(2.3);
  assert.equal(m.waferLocation, 'main'); assert.equal(m.waferId, 'W002');
  m.command('gateL', false); assert.equal(m.processPermission.ok, true);
});

test('closed main stays at low pressure while load lock vents; exposed main disables process', () => {
  const m = evacuated(); const p = m.pressure.main;
  m.startSequence('ventLL'); runUntil(m, () => !m.sequence);
  assert.ok(m.pressure.main <= p && m.pressure.loadlock > 700);
  assert.equal(m.processPermission.ok, true);
  m.command('gateM', false); assert.equal(m.processPermission.ok, false);
  assert.equal(m.command('ventM', true).ok, true); m.tick(3);
  assert.ok(m.pressure.main > 700);
  assert.equal(m.command('gateM', true).ok, false);
});

test('isolated inter-chamber equalization conserves volume-weighted pressure', () => {
  const m = new VacuumSystem('cold'); m.speed = 1;
  m.pressure.main = 0.001; m.pressure.loadlock = 0.004;
  const total = m.pressure.main * 6 + m.pressure.loadlock;
  m.command('gateL', true); m.tick(2);
  assert.ok(Math.abs((6 * m.pressure.main + m.pressure.loadlock) - total) < 4e-7);
  assert.ok(Math.abs(m.pressure.main - m.pressure.loadlock) < 1e-5);
});

test('fixed internal integration is cadence stable and pause/invalid deltas do not advance', () => {
  const a = new VacuumSystem('cold'), b = new VacuumSystem('cold');
  for (const m of [a, b]) { m.speed = 1; m.startSequence('pumpdown'); }
  for (let i = 0; i < 500; i++) a.tick(0.08);
  for (let i = 0; i < 1000; i++) b.tick(0.04);
  assert.deepEqual(a.valves, b.valves);
  for (const key of Object.keys(a.pressure)) assert.ok(Math.abs(a.pressure[key] - b.pressure[key]) < 1e-10);
  const time = a.time; a.running = false; a.tick(20); a.running = true;
  for (const dt of [0, -1, NaN, Infinity]) a.tick(dt);
  assert.equal(a.time, time);
  a.tick(1000);
  assert.ok(Object.values(a.pressure).every(p => Number.isFinite(p) && p > 0 && p <= 760));
});

test('manual accepted commands stop automation; rejected commands leave the sequence running', () => {
  const m = new VacuumSystem('cold'); m.startSequence('pumpdown');
  assert.equal(m.command('tmp', true).ok, false); assert.ok(m.sequence);
  m.command('ventL', true); assert.equal(m.sequence, null);
  m.startSequence('pumpdown'); m.stopSequence(); assert.equal(m.sequence, null);
});

test('additional true 3D pump, valve and load lock geometry actuates without changing original parts', () => {
  const chamber = createChamber(), assembly = createVacuumAssembly(chamber.parts.get('wafer'));
  assert.equal(chamber.parts.size, 12);
  for (const id of ['loadlock', 'door', 'tmp', 'dry', 'rotary', 'pipework', 'loadlock-pipework', ...VACUUM_VALVES.map(v => v.id)]) {
    const part = assembly.parts.get(id); assert.ok(part, id);
    const bounds = new Box3().setFromObject(part);
    assert.ok(!bounds.isEmpty()); assert.ok([...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite));
  }
  assert.deepEqual(assembly.parts.get('loadlock-pipework').userData.path, ['loadlock', 'roughL', 'rotary']);
  const m = new VacuumSystem(); m.doorOpen = true; m.waferLocation = 'loadlock'; m.valves.gateL = true;
  assembly.update(m);
  assert.equal(assembly.actuators.get('door').rotation.x, -Math.PI / 2);
  assert.equal(assembly.actuators.get('gateL').position.y, 0.85);
  assert.equal(assembly.wafer.visible, true); assert.equal(assembly.wafer.position.x, -5.45);
  for (const on of [false, true]) {
    assembly.setCutaway(on);
    assembly.root.traverse(n => { if (n.isMesh && n.userData.clip) assert.equal(n.material.clippingPlanes.length, on ? 1 : 0); });
  }
  assembly.dispose(); chamber.dispose();
});
