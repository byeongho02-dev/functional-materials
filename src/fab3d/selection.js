import { Color } from 'three';
const original = new WeakMap();
const highlight = new Color('#30796c');
// Preserve original PBR materials and power-lamp colors. Software projection
// reads the same selected flag, so the selection remains visible without WebGL.
export function highlightPart(chamber, equipment, id) {
  for (const collection of [chamber.parts, equipment.parts]) for (const [key, group] of collection) {
    group.traverse(node => {
      if (!node.isMesh) return;
      node.userData.selected = key === id;
      const material = node.material;
      if (!material.emissive) return;
      if (!original.has(material)) original.set(material, material.emissive.clone());
      material.emissive.copy(original.get(material));
      if (key === id) material.emissive.lerp(highlight, 0.16);
    });
  }
}
