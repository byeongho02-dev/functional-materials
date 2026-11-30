import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VACUUM_VALVES } from './vacuum-model.js';

export const EQUIPMENT_ANCHORS = Object.freeze({
  loadlock: [-5.45, 1.35, 0], tmp: [3.6, -0.45, 0], dry: [5.9, -0.8, -2],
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
  function part(id) { const g = new THREE.Group(); g.name = id; g.userData.component = id; root.add(g); parts.set(id, g); return g; }
  function mesh(g, geometry, material, p = [0, 0, 0], clip = false, moving = false) {
    const m = new THREE.Mesh(geometry, material.clone()); m.position.set(...p);
    m.userData = { component: g.name, batch: material.uuid, clip, moving };
    g.add(m); return m;
  }
  const box = (g, size, mat, p, clip = false, moving = false) => mesh(g, new THREE.BoxGeometry(...size), mat, p, clip, moving);
  const cylinder = (g, r, h, mat, p, clip = false, moving = false) => mesh(g, new THREE.CylinderGeometry(r, r, h, 40), mat, p, clip, moving);
  const tube = (g, points, r = 0.1) => mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 48, r, 8, false), silver);
  const line = part('pipework');
  tube(line, [[1.96, -0.42, 0], [2.6, -0.55, 0], [3.15, -0.55, 0], [3.6, -0.55, 0]], 0.24);
  tube(line, [[3.9, -1.6, 0], [4.3, -1.8, -0.65], [4.75, -1.9, -1.1], [5, -2.05, -2.6]], 0.105);
  tube(line, [[1.15, -0.45, -1.95], [1.6, -1.6, -2.5], [2.3, -2.05, -2.6], [5, -2.05, -2.6]], 0.11);
  const llLine = part('loadlock-pipework');
  llLine.userData.path = ['loadlock', 'roughL', 'rotary'];
  tube(llLine, [[-5.45, -0.55, 1.45], [-5.3, -1.35, 2], [-5.3, -1.6, 2.45], [-5.3, -1.6, 3.05]], 0.1);
  tube(line, [[5, -2.05, -2.6], [5.55, -2.05, -2.6], [5.75, -1.8, -2.45]], 0.14);
  tube(line, [[2.22, 1.55, -0.5], [2.8, 1.55, -0.5], [3.1, 1.9, -0.5]], 0.06);
  tube(line, [[-6.9, 0.5, -0.3], [-7.45, 0.5, -0.3], [-7.6, 0.85, -0.3]], 0.06);
  tube(line, [[5, -2.05, -2.6], [5, -1.25, -3], [5.45, -1.1, -3]], 0.06);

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
  for (const x of [cx - 1.2, cx + 1.2]) for (const z of [-1.2, 1.2]) cylinder(ll, 0.1, 1.35, dark, [x, -1.32, z]);
  const door = part('door');
  const hinge = new THREE.Group(); hinge.position.set(cx, 1.31, -1.75); door.add(hinge);
  box(hinge, [3.45, 0.14, 3.5], silver, [0, 0, 1.75], true);
  box(hinge, [1.0, 0.18, 0.12], dark, [0, 0.18, 2.55]);
  actuators.set('door', hinge);

  const tmp = part('tmp');
  cylinder(tmp, 0.67, 1.18, pumpBlue, [3.6, -1.22, 0], true);
  cylinder(tmp, 0.79, 0.1, silver, [3.6, -0.58, 0]);
  cylinder(tmp, 0.72, 0.14, dark, [3.6, -1.87, 0]);
  for (const y of [-0.85, -1.1, -1.35, -1.6]) {
    const ring = mesh(tmp, new THREE.TorusGeometry(0.69, 0.035, 6, 40), silver, [3.6, y, 0], true);
    ring.rotation.x = Math.PI / 2;
  }
  const rotor = new THREE.Group(); rotor.position.set(3.6, -0.95, 0); tmp.add(rotor);
  cylinder(rotor, 0.15, 0.28, dark, [0, 0, 0]);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const blade = box(rotor, [0.5, 0.035, 0.12], silver, [Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35]);
    blade.rotation.set(0.25, -a, 0.15);
  }
  actuators.set('rotor', rotor);
  const dry = part('dry');
  box(dry, [2.05, 0.18, 2.2], dark, [5.9, -2.45, -2]);
  box(dry, [1.8, 1.35, 1.9], pumpBlue, [5.9, -1.7, -2]);
  box(dry, [0.75, 0.55, 0.5], dark, [6.15, -0.75, -1.75]);
  for (let i = 0; i < 8; i++) box(dry, [0.075, 0.15, 1.65], silver, [5.3 + i * 0.16, -0.95, -2]);
  const dryLamp = mesh(dry, new THREE.SphereGeometry(0.065, 8, 6), new THREE.MeshBasicMaterial({ color: '#617581' }), [6.4, -0.72, -1.48], false, true);
  actuators.set('dryLamp', dryLamp);
  const rotary = part('rotary');
  box(rotary, [2.0, 0.16, 1.25], dark, [-5.7, -2.32, 3.3]);
  const canister = cylinder(rotary, 0.47, 1.0, silver, [-6.1, -1.75, 3.3]); canister.rotation.z = Math.PI / 2;
  const motor = cylinder(rotary, 0.36, 0.88, pumpBlue, [-5.18, -1.75, 3.3]); motor.rotation.z = Math.PI / 2;
  box(rotary, [0.65, 0.14, 0.3], dark, [-6.1, -1.15, 3.3]);
  for (let i = 0; i < 6; i++) {
    const fin = mesh(rotary, new THREE.TorusGeometry(0.37, 0.025, 5, 24), dark, [-5.5 + i * 0.12, -1.75, 3.3]);
    fin.rotation.y = Math.PI / 2;
  }
  tube(rotary, [[-6.3, -1.35, 3.3], [-6.3, -0.95, 3.3], [-6.6, -0.95, 3.3]], 0.07);
  const rotaryLamp = mesh(rotary, new THREE.SphereGeometry(0.065, 8, 6), new THREE.MeshBasicMaterial({ color: '#617581' }), [-5.2, -1.43, 3.56], false, true);
  actuators.set('rotaryLamp', rotaryLamp);

  const positions = {
    gateM: [2.8, -0.55, 0], foreline: [4.75, -1.9, -1.1],
    roughM: [2.3, -2.05, -2.6], roughL: [-5.3, -1.6, 2.45],
    ventM: [2.8, 1.55, -0.5], ventL: [-7.45, 0.5, -0.3], ventF: [5, -1.25, -3],
  };
  for (const v of VACUUM_VALVES.filter(v => v.id !== 'gateL')) {
    const group = part(v.id); group.position.set(...positions[v.id]);
    const r = v.id === 'gateM' ? 0.32 : v.id.startsWith('vent') ? 0.11 : 0.19;
    const spool = cylinder(group, r, 0.24, silver, [0, 0, 0]); spool.rotation.z = Math.PI / 2;
    for (const x of [-0.16, 0.16]) {
      const flange = cylinder(group, r * 1.2, 0.05, dark, [x, 0, 0]); flange.rotation.z = Math.PI / 2;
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
  // Group only static geometry with identical materials; leave actuators separate.
  for (const group of parts.values()) {
    const buckets = new Map();
    for (const node of group.children) {
      if (!node.isMesh || node.userData.moving) continue;
      const key = node.userData.batch + '-' + node.userData.clip;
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
  function update(model) {
    for (const v of VACUUM_VALVES) {
      const actuator = actuators.get(v.id);
      if (v.id === 'gateL') actuator.position.y = model.valves.gateL ? 0.85 : 0;
      else { actuator.rotation.y = model.valves[v.id] ? Math.PI / 2 : 0; actuator.material.color.set(model.valves[v.id] ? '#80c9ad' : '#405763'); }
    }
    hinge.rotation.x = model.doorOpen ? -Math.PI / 2 : 0;
    rotor.rotation.y = model.rotorAngle;
    dryLamp.material.color.set(model.dryOn ? '#8ae1bc' : '#617581');
    rotaryLamp.material.color.set(model.rotaryOn ? '#8ae1bc' : '#617581');
    wafer.visible = !!model.transfer || model.waferLocation === 'loadlock';
    wafer.position.set(-5.45 * model.waferTravel, 0, 0);
  }
  setCutaway(true);
  return { root, parts, actuators, wafer, update, setCutaway,
    dispose() {
      root.remove(wafer);
      root.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); });
    },
  };
}
