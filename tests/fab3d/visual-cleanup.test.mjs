import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import research from '../approved-research-foundation.cjs';
import { createChamber } from '../../src/fab3d/chamber.js';
import { EQUIPMENT_LAYOUT as L } from '../../src/fab3d/equipment-layout.js';
const root = new URL('../../', import.meta.url);
const read = file => readFileSync(new URL(file, root));
const digest = value => createHash('sha256').update(value).digest('hex');
const baseline = JSON.parse(read('docs/fab3d/visual-cleanup-dec07/baseline-audit.json'));
const preservation = JSON.parse(read('docs/fab3d/visual-cleanup-dec07/MAIN-PRESERVATION.json'));
const shapeDigest = group => {
  const data = [];
  group.traverse(node => {
    if (!node.isMesh) return;
    node.updateMatrix();
    data.push({ position: Array.from(node.geometry.attributes.position.array),
      index: node.geometry.index ? Array.from(node.geometry.index.array) : null, matrix: node.matrix.toArray() });
  });
  return digest(JSON.stringify(data));
};

test('the annulus has no elevated radial blocks while its plate and lower-outlet bore remain', () => {
  const chamber = createChamber();
  try {
    chamber.root.updateMatrixWorld(true);
    const exhaust = chamber.parts.get('exhaust');
    let plateHits = 0;
    for (let i = 0; i < 112; i++) {
      const a = i / 112 * Math.PI * 2, x = Math.sin(a) * 1.97, z = Math.cos(a) * 1.97;
      const hits = new THREE.Raycaster(new THREE.Vector3(x, 0.1, z), new THREE.Vector3(0, -1, 0)).intersectObject(exhaust, true);
      assert.ok(!hits.length || hits[0].point.y < -0.25, `raised block at angle ${i}`);
      if (Math.hypot(x - L.outlet[0], z - L.outlet[2]) > L.boreRadius + 0.02) {
        assert.ok(hits.length, `annular plate missing at angle ${i}`);
        assert.ok(Math.abs(hits[0].point.y + 0.26) < 1e-6); plateHits++;
      }
    }
    assert.ok(plateHits > 95);
    assert.equal(new THREE.Raycaster(new THREE.Vector3(L.outlet[0], 0.1, L.outlet[2]), new THREE.Vector3(0, -1, 0)).intersectObject(exhaust, true).length, 0);
  } finally { chamber.dispose(); }
});

test('wafer notch, support, focus-ring clearance, coil and other retained component geometry match the deployed baseline', () => {
  const chamber = createChamber();
  try {
    for (const [id, expected] of Object.entries(baseline.componentShapeSHA256)) {
      if (['exhaust', 'gas'].includes(id)) continue;
      assert.equal(shapeDigest(chamber.parts.get(id)), expected, id);
    }
  } finally { chamber.dispose(); }
});

test('the smooth equipment wafer stays opaque and visually distinct from the chuck and edge ring', () => {
  const chamber = createChamber();
  try {
    const wafer = chamber.parts.get('wafer'); let lines = 0;
    wafer.traverse(node => { if (node.isLine || node.isLineSegments) lines++; });
    assert.equal(lines, 0);
    const surface = wafer.children.find(node => node.isMesh).material;
    assert.equal(surface.transparent, false); assert.equal(surface.depthWrite, true);
    const edge = chamber.parts.get('focus').children[0].material;
    const chuck = chamber.parts.get('esc').children.map(node => node.material).find(mat => mat.metalness < 0.1);
    assert.ok(chuck); assert.notEqual(surface.color.getHex(), edge.color.getHex());
    assert.notEqual(chuck.color.getHex(), edge.color.getHex());
    assert.ok(surface.roughness > 0.2, 'mirror glare should not obscure site markers');
  } finally { chamber.dispose(); }
});

test('all sixteen existing feed positions have open downward nozzles and follow manifold cutaway', () => {
  const chamber = createChamber();
  try {
    chamber.root.updateMatrixWorld(true);
    const outlets = chamber.parts.get('gas').children.filter(node => node.userData.role === 'gas-outlet');
    assert.ok(outlets.length);
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8, x = Math.sin(a) * 1.97, z = Math.cos(a) * 1.97;
      const cast = dx => new THREE.Raycaster(new THREE.Vector3(x + dx, 2.1, z), new THREE.Vector3(0, -1, 0)).intersectObjects(outlets, true);
      assert.equal(cast(0).length, 0, `closed nozzle ${i}`);
      assert.ok(cast(0.03).length > 0, `missing nozzle ${i}`);
    }
    assert.ok(outlets.every(node => node.material.clippingPlanes.length === 1));
    chamber.setCutaway(false);
    assert.ok(outlets.every(node => node.material.clippingPlanes.length === 0));
  } finally { chamber.dispose(); }
});

test('transparent shells preserve depth policy and restore opaque materials without moving components', () => {
  const chamber = createChamber();
  try {
    chamber.setExploded(0.5);
    const positions = [...chamber.parts].map(([id, group]) => [id, group.position.toArray()]);
    for (const value of [true, false, true, false]) {
      chamber.setTransparent(value);
      chamber.root.traverse(node => {
        if (!node.isMesh || !node.userData.cutaway) return;
        assert.equal(node.material.transparent, value); assert.equal(node.material.depthWrite, !value);
        assert.equal(node.material.opacity === 1, !value);
        if (value) assert.ok(node.material.opacity > 0 && node.material.opacity < 0.25);
      });
      assert.deepEqual([...chamber.parts].map(([id, group]) => [id, group.position.toArray()]), positions);
    }
    const quartz = chamber.parts.get('window').children.find(node => !node.userData.cutaway).material;
    assert.equal(quartz.transparent, true); assert.equal(quartz.depthWrite, false);
  } finally { chamber.dispose(); }
});

test('baseline learning, physics and interlocks remain identical with explicit Research mode/guard wiring', () => {
  assert.equal(preservation.base, 'caea7e92176840ec88738f776f7f834d295543c9');
  assert.deepEqual(preservation.allowedDisplayChanges, ['ale-v092-fab.html', 'src/fab3d/chamber.js']);
  for (const essential of ['src/fab3d/process.js', 'src/fab3d/recipe.js', 'src/fab3d/vacuum-model.js', 'src/fab3d/spatial-layout.js',
    'src/fab3d/vacuum-geometry.js', 'src/fab3d/plasma.js', 'src/fab3d/surface.js', 'src/fab3d/main.js', 'src/fab3d/software.js',
    'tests/fab3d/precision.test.mjs', 'tests/fab3d/precision.spec.cjs', 'tests/pages/lectures.spec.cjs']) assert.ok(preservation.sha256[essential], essential);
  assert.ok(Object.keys(preservation.sha256).length > 100);
  const revisions = preservation.reviewedGuardRevisions;
  assert.deepEqual(Object.keys(revisions).sort(), ['tests/applications.test.cjs', 'tests/reading-preservation.test.cjs', 'tests/visual-preservation.test.cjs']);
  for (const [file, revision] of Object.entries(revisions)) {
    assert.equal(revision.before, preservation.sha256[file], file);
    assert.notEqual(revision.after, revision.before, file);
  }
  for (const [file, hash] of Object.entries(preservation.sha256)) assert.equal(digest(read(file)), research.expectedHash(file, revisions[file]?.after ?? hash), file);
  assert.deepEqual(Object.keys(preservation.addedHelpers), ['tests/approved-ale-display.cjs']);
  for (const [file, hash] of Object.entries(preservation.addedHelpers)) assert.equal(digest(read(file)), hash, file);
});
