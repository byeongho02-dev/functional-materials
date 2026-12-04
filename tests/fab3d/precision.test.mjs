import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3, Raycaster, CatmullRomCurve3 } from 'three';
import { createChamber } from '../../src/fab3d/chamber.js';
import { createVacuumAssembly } from '../../src/fab3d/vacuum-geometry.js';
import { VacuumSystem } from '../../src/fab3d/vacuum-model.js';
import { ProcessClock } from '../../src/fab3d/process.js';
import { samplePlasmaParticles } from '../../src/fab3d/plasma.js';
import { AUXILIARY_ROUTES, waferPose } from '../../src/fab3d/spatial-layout.js';
import { EQUIPMENT_ROUTES } from '../../src/fab3d/equipment-layout.js';
import { highlightPart } from '../../src/fab3d/selection.js';
import { SoftwareRenderer } from '../../src/fab3d/software.js';
import { Scene, Mesh, BoxGeometry, MeshBasicMaterial, PerspectiveCamera, DoubleSide } from 'three';

test('lifted wafer clears the focus ring, walls and open gate over the entire transfer in both directions', () => {
  const c = createChamber(), a = createVacuumAssembly(c.parts.get('wafer')), m = new VacuumSystem();
  c.setCutaway(false); a.setCutaway(false); m.valves.gateL = true; a.update(m);
  c.root.updateMatrixWorld(true); a.root.updateMatrixWorld(true);
  const obstacles = [...['body', 'liner', 'slit', 'esc', 'focus'].map(k => c.parts.get(k)), ...['loadlock', 'gateL'].map(k => a.parts.get(k))];
  let slices = 0;
  for (const to of ['main', 'loadlock']) {
    m.transfer = { from: to === 'main' ? 'loadlock' : 'main', to, progress: 0, duration: 2.2 };
    for (let i = 0; i <= 40; i++) {
      m.transfer.progress = i / 40;
      const pose = waferPose(m);
      for (let zi = -14; zi <= 14; zi++) {
        const z = zi * 0.1, dx = Math.sqrt(1.45 ** 2 - z ** 2);
        const ray = new Raycaster(new Vector3(pose.x - dx + 0.0001, 0.4375 + pose.y, z), new Vector3(1, 0, 0), 0, 2 * dx - 0.0002);
        const hits = ray.intersectObjects(obstacles, true);
        assert.equal(hits.length, 0, JSON.stringify({ to, progress: i / 40, z, component: hits[0]?.object.userData.component }));
        slices++;
      }
    }
  }
  assert.equal(slices, 2378);
  c.dispose(); a.dispose();
});

test('main chuck and three load-lock support points meet the wafer underside without hovering', () => {
  const c = createChamber(), a = createVacuumAssembly(c.parts.get('wafer'));
  c.root.updateMatrixWorld(true); a.root.updateMatrixWorld(true);
  const waferBottom = new Box3().setFromObject(c.parts.get('wafer')).min.y;
  for (const [x, z, object] of [[0, 0, c.parts.get('esc')], [-4.45, 0, a.parts.get('loadlock')]]) {
    const hits = new Raycaster(new Vector3(x, 0.5, z), new Vector3(0, -1, 0)).intersectObject(object, true);
    assert.ok(hits.length && Math.abs(hits[0].point.y - waferBottom) < 1e-6);
  }
  c.dispose(); a.dispose();
});

test('TMP inlet opens into a hollow casing rather than an opaque cap', () => {
  const c = createChamber(), a = createVacuumAssembly(c.parts.get('wafer'));
  a.setCutaway(false); a.root.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(2.1, -1.94, 0), new Vector3(0, -1, 0), 0, 0.17);
  assert.equal(ray.intersectObject(a.parts.get('tmp'), true).length, 0);
  const body = new Box3().setFromObject(a.parts.get('tmp'));
  assert.ok(body.min.y < -3.2 && body.max.y > -2.1);
  c.dispose(); a.dispose();
});

test('roughing and vent valve bores follow their actual three-dimensional pipe tangent', () => {
  const c = createChamber(), a = createVacuumAssembly(c.parts.get('wafer'));
  for (const [id, points] of Object.entries({ roughM: EQUIPMENT_ROUTES.roughM, ...AUXILIARY_ROUTES })) {
    const index = id.startsWith('rough') ? 2 : 1;
    const tangent = new CatmullRomCurve3(points.map(p => new Vector3(...p))).getTangent(index / (points.length - 1));
    const axis = new Vector3(1, 0, 0).applyQuaternion(a.parts.get(id).quaternion);
    assert.ok(axis.dot(tangent) > 0.9999, id);
  }
  c.dispose(); a.dispose();
});

test('the dedicated load-lock line terminates in the rotary pumping casing, clear of the drive motor', () => {
  const c = createChamber(), a = createVacuumAssembly(c.parts.get('wafer'));
  a.root.updateMatrixWorld(true);
  const parts = a.parts.get('rotary').children;
  const pumping = parts.find(n => n.userData.role === 'pumping-casing');
  const motor = parts.find(n => n.userData.role === 'drive-motor');
  const end = new Vector3(...AUXILIARY_ROUTES.roughL.at(-1));
  const contains = mesh => {
    const p = mesh.worldToLocal(end.clone()), shape = mesh.geometry.parameters;
    return Math.abs(p.y) <= shape.height / 2 && Math.hypot(p.x, p.z) <= shape.radiusTop;
  };
  assert.ok(contains(pumping), 'inlet must meet the modeled pumping chamber');
  assert.equal(contains(motor), false, 'motor is the mechanical drive, not a vacuum inlet');
  c.dispose(); a.dispose();
});

test('matching enclosure selection highlights the actual RF load and restores original materials', () => {
  const c = createChamber(), a = createVacuumAssembly(c.parts.get('wafer'));
  a.root.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(3.05, 2.83, 1), new Vector3(0, 0, -1));
  assert.ok(ray.intersectObject(a.parts.get('sourceMatch'), true).length > 0);
  highlightPart(c, a, 'sourceMatch');
  let colored = 0;
  a.parts.get('sourceMatch').traverse(n => { if (n.isMesh && n.material.emissive?.getHex()) colored++; });
  assert.ok(colored > 0);
  highlightPart(c, a, 'gasSupply');
  a.parts.get('sourceMatch').traverse(n => { if (n.isMesh && n.material.emissive) assert.equal(n.material.emissive.getHex(), 0); });
  const m = new VacuumSystem(); a.update(m, { plasmaOn: true, biasOn: false });
  assert.equal(a.actuators.get('sourceLamp').material.color.getHexString(), '8ae1bc');
  assert.equal(a.actuators.get('biasLamp').material.color.getHexString(), '617581');
  c.dispose(); a.dispose();
});

test('every site-scoped plasma particle resolves to an event on that same site and cycle, including purge', () => {
  for (const r of [{}, { material: 'SiO2', gas: 'C4F8' }]) for (const stage of [0, 1, 2, 3]) {
    const c = new ProcessClock(r); c.seekStage(stage);
    const before = JSON.stringify(c.snapshot());
    for (const budget of [80, 240, 800]) for (const p of samplePlasmaParticles(c, budget)) {
      const event = [...c.events, ...c.plasmaEvents, ...c.damageEvents, ...c.controlEvents].find(e => e.id === p.eventId);
      assert.ok(event, p.eventId);
      if (event.siteId) assert.equal(p.siteId, event.siteId);
      assert.equal(p.cycle, event.cycle);
    }
    assert.equal(JSON.stringify(c.snapshot()), before, 'display sampling must not alter reaction outcomes');
  }
});

test('software projection paints a hidden particle behind the opaque wall and a near particle in front', () => {
  const calls = []; let marker = false;
  const ctx = { setTransform() {}, clearRect() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {},
    beginPath() { marker = false; }, arc() { marker = true; }, fill() { calls.push(marker ? 'particle' : 'wall'); } };
  const canvas = { width: 200, height: 200, getContext() { return ctx; } };
  const renderer = new SoftwareRenderer(canvas), scene = new Scene();
  const wall = new Mesh(new BoxGeometry(2, 2, 0.2), new MeshBasicMaterial({ side: DoubleSide })); scene.add(wall);
  const camera = new PerspectiveCamera(37, 1, 0.1, 20); camera.position.z = 5; camera.lookAt(0, 0, 0);
  for (const z of [-0.5, 0.5]) {
    calls.length = 0; renderer.render(scene, camera, [{ x: 0, y: 0, z, kind: 'cl' }]);
    if (z < 0) assert.ok(calls.indexOf('particle') < calls.lastIndexOf('wall'));
    else assert.ok(calls.indexOf('particle') > calls.lastIndexOf('wall'));
  }
  wall.geometry.dispose(); wall.material.dispose();
});
