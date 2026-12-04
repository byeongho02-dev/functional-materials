import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VACUUM_VALVES } from './vacuum-model.js';
import { EQUIPMENT_LAYOUT as L, EQUIPMENT_ROUTES } from './equipment-layout.js';
import { AUXILIARY_ROUTES, WAFER_SEAT, waferPose } from './spatial-layout.js';

export const EQUIPMENT_ANCHORS = Object.freeze({
  loadlock: [-5.45, 1.35, 0], tmp: [2, -2.55, 0], dry: [5.9, -0.8, -2],
  rotary: [-5.7, -1, 3.3],
});
export function createVacuumAssembly(waferPrototype) {
  const root = new THREE.Group(); root.name = 'vacuum-system';
  const parts = new Map(), actuators = new Map();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.08);
  const silver = new THREE.MeshStandardMaterial({ color: '#9baebc', metalness: 0.86, roughness: 0.32 });
  const dark = new THREE.MeshStandardMaterial({ color: '#344753', metalness: 0.7, roughness: 0.4 });
  const pumpBlue = new THREE.MeshStandardMaterial({ color: '#32667b', metalness: 0.55, roughness: 0.38 });
  const ceramic = new THREE.MeshStandardMaterial({ color: '#c1c9cc', metalness: 0.05, roughness: 0.5 });
  const cable = new THREE.MeshStandardMaterial({ color: '#a77e54', metalness: 0.35, roughness: 0.5 });
  function part(id) { const g = new THREE.Group(); g.name = id; g.userData.component = id; root.add(g); parts.set(id, g); return g; }
  function mesh(g, geometry, material, p = [0, 0, 0], clip = false, moving = false) {
    const m = new THREE.Mesh(geometry, material.clone()); m.position.set(...p);
    m.userData = { component: g.name, batch: material.uuid, clip, moving };
    g.add(m); return m;
  }
  const box = (g, size, mat, p, clip = false, moving = false) => mesh(g, new THREE.BoxGeometry(...size), mat, p, clip, moving);
  const cylinder = (g, r, h, mat, p, clip = false, moving = false) => mesh(g, new THREE.CylinderGeometry(r, r, h, 40), mat, p, clip, moving);
  const tube = (g, points, r = 0.1) => mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 48, r, 8, false), silver);
  const wire = (g, points) => mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 40, 0.045, 8, false), cable);
  function hollow(g, inner, outer, h, mat, p = [0, 0, 0], clip = false) {
    const profile = [[inner, -h / 2], [outer, -h / 2], [outer, h / 2], [inner, h / 2], [inner, -h / 2]];
    return mesh(g, new THREE.LatheGeometry(profile.map(v => new THREE.Vector2(...v)), 48), mat, p, clip);
  }
  const line = part('pipework');
  line.userData.path = ['main', 'throttle', 'gateM', 'tmp', 'foreline', 'dry'];
  // Stop the connecting pipes at each valve flange: the TV disc and gate plate
  // must remain visible through the cutaway valve bodies, not inside an opaque tube.
  for (const [top, bottom] of [[L.outlet[1], L.throttle[1] + 0.18],
    [L.throttle[1] - 0.18, L.gateM[1] + 0.18],
    [L.gateM[1] - 0.18, L.tmpInlet[1]]]) {
    if (top > bottom) tube(line, [[2, top, 0], [2, bottom, 0]], L.outletRadius);
  }
  tube(line, EQUIPMENT_ROUTES.foreline, 0.105);
  tube(line, EQUIPMENT_ROUTES.roughM, 0.11);
  const llLine = part('loadlock-pipework');
  llLine.userData.path = ['loadlock', 'roughL', 'rotary'];
  tube(llLine, AUXILIARY_ROUTES.roughL, 0.1);
  tube(line, EQUIPMENT_ROUTES.backing, 0.14);
  for (const id of ['ventM', 'ventL', 'ventF']) tube(line, AUXILIARY_ROUTES[id], 0.06);
  function stand(g, x, z, width, depth, top) {
    box(g, [width, 0.1, depth], dark, [x, top - 0.05, z]);
    for (const xx of [x - width * 0.38, x + width * 0.38]) for (const zz of [z - depth * 0.35, z + depth * 0.35]) {
      box(g, [0.1, top + 3.4, 0.1], dark, [xx, (top - 3.6) / 2, zz]);
      box(g, [0.3, 0.1, 0.3], dark, [xx, -3.55, zz]);
    }
  }
  function serviceRack(g, x, z, width, depth, top) {
    box(g, [width, 0.1, depth], dark, [x, top - 0.05, z]);
    // Two front posts keep the shared Dry Pump and its backing lines clear.
    for (const xx of [x - width * 0.44, x + width * 0.44]) {
      box(g, [0.1, top + 3.4, 0.1], dark, [xx, (top - 3.6) / 2, z + depth * 0.44]);
      box(g, [0.32, 0.1, depth], dark, [xx, -3.55, z]);
    }
  }

  const ll = part('loadlock');
  const cx = -5.45;
  box(ll, [3.4, 0.16, 3.5], silver, [cx, -0.65, 0]);
  for (const x of [cx - 1.62, cx + 1.62]) {
    if (x < cx) box(ll, [0.16, 1.9, 3.5], silver, [x, 0.3, 0], true);
    else {
      box(ll, [0.16, 0.78, 3.5], silver, [x, 0.94, 0], true);
      box(ll, [0.16, 0.65, 3.5], silver, [x, -0.325, 0], true);
    }
  }
  for (const z of [-1.67, 1.67]) box(ll, [3.4, 1.9, 0.16], silver, [cx, 0.3, z], true);
  cylinder(ll, 1.48, 0.14, ceramic, [cx, 0.32, 0]);
  const loadPins = new THREE.Group(); ll.add(loadPins);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    const pin = cylinder(loadPins, 0.04, 0.12, ceramic, [cx + Math.cos(a), WAFER_SEAT.top - 0.06, Math.sin(a)], false, true);
    pin.userData.component = 'loadlock';
  }
  for (const x of [cx - 1.2, cx + 1.2]) for (const z of [-1.2, 1.2]) {
    cylinder(ll, 0.08, 2.85, dark, [x, -2.075, z]);
    box(ll, [0.32, 0.1, 0.32], dark, [x, -3.55, z]);
  }
  const door = part('door');
  const hinge = new THREE.Group(); hinge.position.set(cx, 1.31, -1.75); door.add(hinge);
  box(hinge, [3.45, 0.14, 3.5], silver, [0, 0, 1.75], true);
  box(hinge, [1.0, 0.18, 0.12], dark, [0, 0.18, 2.55]);
  actuators.set('door', hinge);

  const tmp = part('tmp');
  hollow(tmp, 0.59, 0.67, 1.18, pumpBlue, L.tmpBody, true);
  hollow(tmp, L.outletRadius, 0.79, 0.1, silver, L.tmpInlet);
  cylinder(tmp, 0.72, 0.14, dark, [2, -3.29, 0]);
  for (const y of [-2.27, -2.52, -2.77, -3.02]) {
    const ring = mesh(tmp, new THREE.TorusGeometry(0.69, 0.035, 6, 40), silver, [2, y, 0], true);
    ring.rotation.x = Math.PI / 2;
  }
  tube(tmp, [[2.5, -3, 0], L.tmpOutlet], 0.105);
  const rotor = new THREE.Group(); rotor.name = 'tmp'; rotor.position.set(2, -2.64, 0); tmp.add(rotor);
  cylinder(rotor, 0.12, 0.9, dark, [0, 0, 0]);
  for (const y of [-0.3, 0, 0.3]) for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const blade = box(rotor, [0.38, 0.025, 0.095], silver, [Math.cos(a) * 0.35, y, Math.sin(a) * 0.35]);
    blade.rotation.set(0.25, -a, 0.15);
  }
  for (const y of [-2.49, -2.79]) {
    hollow(tmp, 0.54, 0.59, 0.045, dark, [2, y, 0]);
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) / 12 * Math.PI * 2;
      const blade = box(tmp, [0.36, 0.025, 0.08], silver, [2 + Math.cos(a) * 0.36, y, Math.sin(a) * 0.36]);
      blade.rotation.set(-0.25, -a, -0.15);
    }
  }
  actuators.set('rotor', rotor);
  const dry = part('dry');
  stand(dry, 5.9, -2, 2.05, 2.2, -2.54);
  box(dry, [2.05, 0.18, 2.2], dark, [5.9, -2.45, -2]);
  box(dry, [1.8, 1.35, 1.9], pumpBlue, [5.9, -1.7, -2]);
  box(dry, [0.75, 0.55, 0.5], dark, [6.15, -0.75, -1.75]);
  for (let i = 0; i < 8; i++) box(dry, [0.075, 0.15, 1.65], silver, [5.3 + i * 0.16, -0.95, -2]);
  const dryLamp = mesh(dry, new THREE.SphereGeometry(0.065, 8, 6), new THREE.MeshBasicMaterial({ color: '#617581' }), [6.4, -0.72, -1.48], false, true);
  actuators.set('dryLamp', dryLamp);
  const rotary = part('rotary');
  stand(rotary, -5.7, 3.3, 2, 1.25, -2.4);
  box(rotary, [2.0, 0.16, 1.25], dark, [-5.7, -2.32, 3.3]);
  const canister = cylinder(rotary, 0.47, 1.0, silver, [-6.1, -1.75, 3.3]); canister.rotation.z = Math.PI / 2;
  canister.userData.role = 'pumping-casing';
  const motor = cylinder(rotary, 0.36, 0.88, pumpBlue, [-5.18, -1.75, 3.3]); motor.rotation.z = Math.PI / 2;
  motor.userData.role = 'drive-motor';
  const rotaryInlet = hollow(rotary, 0.1, 0.15, 0.12, silver, [-6.1, -1.6, 2.83]);
  rotaryInlet.rotation.x = Math.PI / 2;
  rotaryInlet.userData.role = 'pump-inlet';
  box(rotary, [0.65, 0.14, 0.3], dark, [-6.1, -1.15, 3.3]);
  for (let i = 0; i < 6; i++) {
    const fin = mesh(rotary, new THREE.TorusGeometry(0.37, 0.025, 5, 24), dark, [-5.5 + i * 0.12, -1.75, 3.3]);
    fin.rotation.y = Math.PI / 2;
  }
  tube(rotary, [[-6.3, -1.35, 3.3], [-6.3, -0.95, 3.3], [-6.6, -0.95, 3.3]], 0.07);
  const rotaryLamp = mesh(rotary, new THREE.SphereGeometry(0.065, 8, 6), new THREE.MeshBasicMaterial({ color: '#617581' }), [-5.2, -1.43, 3.56], false, true);
  actuators.set('rotaryLamp', rotaryLamp);

  const throttle = part('throttle'); throttle.position.set(...L.throttle);
  hollow(throttle, L.outletRadius, 0.32, 0.22, silver, [0, 0, 0], true);
  for (const y of [-0.15, 0.15]) hollow(throttle, L.outletRadius, 0.37, 0.06, dark, [0, y, 0]);
  box(throttle, [0.4, 0.24, 0.3], pumpBlue, [0.49, 0, 0]);
  const butterfly = cylinder(throttle, L.outletRadius * 0.96, 0.025, dark, [0, 0, 0], false, true);
  actuators.set('throttle', butterfly);

  const sourceRF = part('sourceRF');
  serviceRack(sourceRF, 4.8, -1.3, 2.1, 1.8, 2.5);
  box(sourceRF, [1.7, 1, 1.3], dark, [4.8, 3, -1.4]);
  box(sourceRF, [1.5, 0.72, 0.04], pumpBlue, [4.8, 3, -0.73]);
  for (let i = 0; i < 5; i++) box(sourceRF, [0.12, 0.5, 0.05], silver, [4.25 + i * 0.15, 3, -0.69]);
  const sourceLamp = mesh(sourceRF, new THREE.SphereGeometry(0.065, 8, 6), new THREE.MeshBasicMaterial({ color: '#617581' }), [5.35, 3.12, -0.66], false, true);
  actuators.set('sourceLamp', sourceLamp);
  const sourceMatch = part('sourceMatch');
  box(sourceMatch, [0.68, 0.35, 1.05], dark, [3.05, 2.83, 0.06]);
  box(sourceMatch, [0.18, 0.18, 0.18], ceramic, [3.45, 2.83, 0.06]);
  wire(sourceMatch, [[3.45, 2.83, 0.06], [3.72, 3.6, -0.4], [4.2, 3.6, -0.9], [4.8, 3.5, -1.4]]);
  const biasRF = part('biasRF');
  stand(biasRF, -1.5, 3.6, 1.7, 1.25, -2.225);
  box(biasRF, [1.7, 0.85, 1.25], dark, [-1.5, -1.8, 3.6]);
  box(biasRF, [1.45, 0.6, 0.04], pumpBlue, [-1.5, -1.8, 4.25]);
  box(biasRF, [0.6, 0.45, 0.6], dark, [-2.7, -1.12, 2.1]);
  wire(biasRF, [[-2.3, -1.1, 0.8], [-2.8, -1.1, 1.25], [-2.7, -1.12, 1.8]]);
  wire(biasRF, [[-2.7, -1.12, 2.4], [-2.5, -1.12, 3.1], [-1.5, -1.375, 3.05]]);
  const biasLamp = mesh(biasRF, new THREE.SphereGeometry(0.065, 8, 6), new THREE.MeshBasicMaterial({ color: '#617581' }), [-0.95, -1.7, 4.3], false, true);
  actuators.set('biasLamp', biasLamp);
  const gasSupply = part('gasSupply');
  serviceRack(gasSupply, -0.75, -3.9, 3.5, 1.65, 2.55);
  box(gasSupply, [1.9, 0.7, 1.05], dark, [-0.35, 2.9, -3.8]);
  for (const x of [-0.95, -0.35, 0.25]) {
    box(gasSupply, [0.4, 0.25, 0.7], pumpBlue, [x, 3.38, -3.8]);
    tube(gasSupply, [[x, 3.38, -4.15], [x, 3.65, -4.3], [-1.3, 3.65, -4.3]], 0.035);
  }
  cylinder(gasSupply, 0.24, 1, silver, [-2.15, 3.05, -4.3]);
  tube(gasSupply, [[-2.15, 3.55, -4.3], [-1.7, 3.65, -4.3], [-1.3, 3.65, -4.3]], 0.045);
  tube(gasSupply, [[0.2, 2.95, -3.27], [0.2, 3.1, -3.05], [0.2, 3.1, -2.85]], 0.07);
  const gauge = part('pressureGauge');
  tube(gauge, [[1.2, 1.45, -2.05], [1.45, 1.5, -2.6]], 0.055);
  cylinder(gauge, 0.18, 0.35, ceramic, [1.45, 1.67, -2.6]);
  box(gauge, [0.32, 0.13, 0.32], pumpBlue, [1.45, 1.91, -2.6]);

  const positions = {
    gateM: L.gateM, foreline: L.foreline,
    roughM: [2.3, -2.05, -2.6], roughL: [-5.3, -1.6, 2.45],
    ventM: [2.8, 1.55, -0.5], ventL: [-7.45, 0.5, -0.3], ventF: [4.55, -1.25, -3],
  };
  for (const v of VACUUM_VALVES.filter(v => v.id !== 'gateL')) {
    const group = part(v.id); group.position.set(...positions[v.id]);
    if (v.id === 'foreline') {
      const tangent = new THREE.Vector3(...L.manifold).sub(new THREE.Vector3(...EQUIPMENT_ROUTES.foreline[1])).normalize();
      group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tangent);
    }
    if (v.id === 'roughM' || AUXILIARY_ROUTES[v.id]) {
      const points = v.id === 'roughM' ? EQUIPMENT_ROUTES.roughM : AUXILIARY_ROUTES[v.id];
      const index = v.id.startsWith('rough') ? 2 : 1;
      const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
      group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), curve.getTangent(index / (points.length - 1)));
    }
    const r = v.id === 'gateM' ? 0.32 : v.id.startsWith('vent') ? 0.11 : 0.19;
    if (v.id === 'gateM') {
      hollow(group, L.outletRadius, r, 0.2, silver, [0, 0, 0], true);
      for (const y of [-0.15, 0.15]) hollow(group, L.outletRadius, 0.37, 0.06, dark, [0, y, 0]);
      box(group, [0.4, 0.28, 0.36], pumpBlue, [0.52, 0, 0]);
      actuators.set(v.id, box(group, [0.38, 0.035, 0.38], silver, [0, 0, 0], false, true));
      continue;
    }
    const spool = hollow(group, r * 0.55, r, 0.24, silver); spool.rotation.z = Math.PI / 2;
    for (const x of [-0.16, 0.16]) {
      const flange = hollow(group, r * 0.55, r * 1.2, 0.05, dark, [x, 0, 0]); flange.rotation.z = Math.PI / 2;
    }
    box(group, [r * 1.3, 0.28, r * 1.6], dark, [0, r + 0.2, 0]);
    const lever = box(group, [r * 2.2, 0.06, 0.1], pumpBlue, [0, r + 0.4, 0], false, true);
    actuators.set(v.id, lever);
  }
  const gateL = part('gateL'); gateL.position.set(-3.7, 0.46, 0);
  for (const z of [-1.73, 1.73]) box(gateL, [0.3, 0.9, 0.14], dark, [0, 0, z]);
  box(gateL, [0.3, 0.14, 3.6], dark, [0, 0.45, 0]);
  box(gateL, [0.35, 0.55, 0.5], dark, [0, 1.25, 0]);
  const plate = box(gateL, [0.09, 0.58, 3.15], silver, [0, 0, 0], false, true);
  actuators.set('gateL', plate);

  const wafer = waferPrototype.clone(true); wafer.name = 'transport-wafer'; wafer.visible = false;
  root.add(wafer);
  const mainPins = new THREE.Group(); mainPins.name = 'main-lift-pins'; root.add(mainPins);
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    const pin = cylinder(mainPins, 0.035, 0.12, ceramic, [Math.cos(angle) * 0.9, WAFER_SEAT.top - 0.06, Math.sin(angle) * 0.9]);
    pin.userData.component = 'esc';
  }
  const fork = new THREE.Group(); fork.name = 'conceptual-transfer-fork'; root.add(fork);
  for (const z of [-0.65, 0.65]) {
    const prong = box(fork, [2.0, 0.018, 0.12], ceramic, [-0.15, WAFER_SEAT.top - 0.009, z]);
    prong.userData.component = 'wafer';
  }
  const forkBridge = box(fork, [0.12, 0.018, 1.42], ceramic, [-1.08, WAFER_SEAT.top - 0.009, 0]);
  forkBridge.userData.component = 'wafer';
  // Group only static geometry with identical materials; leave actuators separate.
  for (const group of [...parts.values(), rotor]) {
    const buckets = new Map();
    for (const node of group.children) {
      if (!node.isMesh || node.userData.moving) continue;
      const key = node.userData.batch + '-' + node.userData.clip + '-' + !!node.geometry.index + '-' + (node.userData.role || '');
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(node);
    }
    for (const nodes of buckets.values()) {
      if (nodes.length < 2) continue;
      const geometries = nodes.map(node => { node.updateMatrix(); return node.geometry.clone().applyMatrix4(node.matrix); });
      const merged = new THREE.Mesh(mergeGeometries(geometries), nodes[0].material);
      merged.userData = { ...nodes[0].userData };
      nodes.forEach(node => { group.remove(node); node.geometry.dispose(); if (node.material !== merged.material) node.material.dispose(); });
      geometries.forEach(g => g.dispose()); group.add(merged);
    }
  }
  function setCutaway(on) {
    root.traverse(node => {
      if (node === wafer || !node.isMesh || !node.userData.clip) return;
      node.material.clippingPlanes = on ? [plane] : []; node.material.side = THREE.DoubleSide; node.material.needsUpdate = true;
    });
  }
  function setTransparent(on) {
    root.traverse(node => {
      if (!node.isMesh || !node.userData.clip) return;
      node.material.transparent = on; node.material.opacity = on ? 0.18 : 1;
      node.material.depthWrite = !on; node.material.needsUpdate = true;
    });
  }
  function update(model, power = { plasmaOn: model.processPowered, biasOn: model.processPowered }) {
    for (const v of VACUUM_VALVES) {
      const actuator = actuators.get(v.id);
      if (v.id === 'gateL') actuator.position.y = model.valves.gateL ? 0.85 : 0;
      else if (v.id === 'gateM') actuator.position.x = model.valves.gateM ? 0.52 : 0;
      else { actuator.rotation.y = model.valves[v.id] ? Math.PI / 2 : 0; actuator.material.color.set(model.valves[v.id] ? '#80c9ad' : '#405763'); }
    }
    hinge.rotation.x = model.doorOpen ? -Math.PI / 2 : 0;
    rotor.rotation.y = model.rotorAngle;
    dryLamp.material.color.set(model.dryOn ? '#8ae1bc' : '#617581');
    rotaryLamp.material.color.set(model.rotaryOn ? '#8ae1bc' : '#617581');
    butterfly.rotation.z = model.throttle * Math.PI / 2;
    sourceLamp.material.color.set(power.plasmaOn ? '#8ae1bc' : '#617581');
    biasLamp.material.color.set(power.biasOn ? '#8ae1bc' : '#617581');
    wafer.visible = !!model.transfer || model.waferLocation === 'loadlock';
    const pose = waferPose(model);
    wafer.position.set(pose.x, pose.y, 0);
    fork.visible = pose.forkVisible;
    fork.position.copy(wafer.position);
    mainPins.position.y = pose.y * THREE.MathUtils.clamp(1 - Math.abs(pose.x) / 0.15, 0, 1);
    loadPins.position.y = pose.y * THREE.MathUtils.clamp(1 - Math.abs(pose.x + 5.45) / 0.15, 0, 1);
  }
  setCutaway(true);
  return { root, parts, actuators, wafer, fork, update, setCutaway, setTransparent,
    dispose() {
      root.remove(wafer);
      root.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); });
    },
  };
}
