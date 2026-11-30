(function (g) {
  'use strict';
  // Ideal monoatomic lattices. Coordinates use nearest-neighbour distance = 1.
  // This finite display is not a measured material structure or a property solver.
  const definitions = {
    BCC: { name: '체심입방 · BCC', coordination: 8, packing: Math.PI * Math.sqrt(3) / 8, stacking: '모서리와 체심', example: '상온 α-Fe의 대표 구조' },
    FCC: { name: '면심입방 · FCC', coordination: 12, packing: Math.PI / (3 * Math.sqrt(2)), stacking: '조밀면을 따라 ABCABC', example: 'Al·Cu의 대표 구조' },
    HCP: { name: '조밀육방 · HCP', coordination: 12, packing: Math.PI / (3 * Math.sqrt(2)), stacking: 'ABAB', example: '상온 α-Ti·Mg의 대표 구조' },
  };
  function sites(type) {
    const out = [];
    const add = (id, p, role, layer) => out.push({ id: 'crystal-' + type + '-' + id, p, role, layer });
    if (type === 'BCC') {
      const a = 2 / Math.sqrt(3);
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) add([x,y,z].join(','), [x*a,y*a,z*a], '모서리');
      for (const x of [-.5,.5]) for (const y of [-.5,.5]) for (const z of [-.5,.5]) add([x,y,z].join(','), [x*a,y*a,z*a], '체심');
    } else if (type === 'FCC') {
      for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) {
        if ((x+y+z) % 2) continue;
        add([x,y,z].join(','), [x,y,z].map(v=>v/Math.sqrt(2)), [x,y,z].every(v=>v%2===0) ? '모서리' : '면심');
      }
    } else if (type === 'HCP') {
      for (let layer = 0; layer < 4; layer++) for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
        if (Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r)) > 2) continue;
        const b = layer % 2;
        add([layer,q,r].join(','), [q+r*.5+b*.5, (layer-1.5)*Math.sqrt(2/3), r*Math.sqrt(3)/2+b*Math.sqrt(3)/6], b ? 'B층' : 'A층', layer);
      }
    } else throw new Error('Unknown ideal lattice: ' + type);
    return out;
  }
  function center(type, points) {
    if (type === 'BCC') return points.find(p=>p.p.every(v=>Math.abs(v-1/Math.sqrt(3))<1e-8));
    if (type === 'HCP') return points.find(p=>p.layer===2&&Math.abs(p.p[0])+Math.abs(p.p[2])<1e-8);
    return points.find(p=>p.p.every(v=>Math.abs(v)<1e-8));
  }
  const neighbours = (point, points) => points.filter(p=>Math.abs(Math.hypot(...p.p.map((v,i)=>v-point.p[i]))-1)<1e-7);
  const api = { definitions, sites, center, neighbours };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else g.LearningCrystals = api;
})(typeof window === 'object' ? window : globalThis);
