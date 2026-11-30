const {test}=require('node:test');
const assert=require('node:assert/strict');
const K=require('../learning-scenes/crystals.js');
const A=require('../learning-scenes/lecture1.js');
const guide=require('../learning-shared/group-a-content.js');
const original=require('../learning-shared/content.js');
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
for(const [type,count,packing]of [['BCC',8,.6801747616],['FCC',12,.7404804897],['HCP',12,.7404804897]]){
  test(type+' has ideal nearest neighbours, unique sites and no overlapping centres',()=>{
    const points=K.sites(type),central=K.center(type,points);
    assert.equal(new Set(points.map(p=>p.id)).size,points.length);
    assert.equal(new Set(points.map(p=>p.p.join(','))).size,points.length);
    const neighbours=points.filter(p=>p!==central&&Math.abs(distance(p.p,central.p)-1)<1e-7);
    assert.equal(neighbours.length,count);
    for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)assert.ok(distance(points[i].p,points[j].p)>=1-1e-7);
    assert.ok(Math.abs(K.definitions[type].packing-packing)<1e-9);
    const scene=A.scene({...A.model.defaults(),chapter:3,structure:type});
    assert.equal(scene.counts.neighbors,count);
    assert.equal(scene.parts.filter(p=>p.id.startsWith('neighbour-')).length,count);
    for(const p of scene.parts)for(const v of [p.p,p.a,p.b].filter(Boolean))assert.ok(v.every(Number.isFinite));
  });
}
for(const [type,a,expected]of [['BCC',2/Math.sqrt(3),2],['FCC',Math.sqrt(2),4]]){
  test(type+' conventional cell counts shared corner and face sites correctly',()=>{
    const cell=K.sites(type).filter(p=>p.p.every(v=>v>=-1e-7&&v<=a+1e-7));
    const occupancy=cell.reduce((sum,p)=>sum+1/(2**p.p.filter(v=>Math.abs(v)<1e-7||Math.abs(v-a)<1e-7).length),0);
    assert.equal(occupancy,expected);
  });
}
test('HCP has ABAB positions, triangular hollows and ideal layer separation',()=>{
  const ps=K.sites('HCP'),layers=[0,1,2,3].map(i=>ps.filter(p=>p.layer===i));
  const projected=xs=>xs.map(p=>[p.p[0],p.p[2]].map(v=>v.toFixed(7)).join(',')).sort();
  assert.deepEqual(projected(layers[0]),projected(layers[2]));
  assert.deepEqual(projected(layers[1]),projected(layers[3]));
  assert.notDeepEqual(projected(layers[0]),projected(layers[1]));
  assert.ok(Math.abs(layers[1][0].p[1]-layers[0][0].p[1]-Math.sqrt(2/3))<1e-10);
  const b=layers[1].find(p=>p.id.endsWith('-1,0,0'));
  assert.ok(Math.abs(b.p[0]-.5)<1e-10);assert.ok(Math.abs(b.p[2]-Math.sqrt(3)/6)<1e-10);
});
test('layer visibility and cutaway preserve original site identities and full-lattice interpretation',()=>{
  const initial={...A.model.defaults(),chapter:3,structure:'HCP'};
  const all=A.scene(initial),ids=new Set(all.parts.filter(p=>p.id.startsWith('crystal-')).map(p=>p.id));
  for(const layers of ['A','B']){
    const scene=A.scene({...initial,layers});
    const sites=scene.parts.filter(p=>p.id.startsWith('crystal-'));
    assert.equal(sites.length,38);assert.ok(sites.every(p=>ids.has(p.id)));
    assert.ok(sites.every(p=>p.layer%2===(layers==='A'?0:1)));
    assert.equal(scene.counts.neighbors,12);
    assert.match(A.observe({...initial,layers}).reason,/전체/);
  }
  assert.ok(A.scene({...initial,cutaway:true}).parts.length<all.parts.length);
  const switched=A.input({...initial,layers:'B',cutaway:true},'structure','FCC');
  assert.equal(switched.layers,'all');assert.equal(switched.cutaway,false);
  const old=A.scene({...initial,structure:'schematic'});
  assert.ok(old.parts.some(p=>p.id.startsWith('lattice-')),'original generic lattice remains available');
  for(const mode of ['ionic','polymer'])assert.ok(A.scene({...initial,mode}).parts.length>0);
});
test('all 24 original lessons retain mapped observation tasks, explanation paths and source scopes',()=>{
  for(const course of [1,2,3]){
    const lessons=guide.courses[course].lessons;
    assert.equal(lessons.length,original[course].lessons.length);assert.equal(lessons.length,8);
    for(const l of lessons){
      for(const key of ['need','experiment','application','prompt','answer'])assert.ok(l[key].length>15);
      assert.equal(l.terms.length,2);assert.equal(l.chain.length,3);
      for(const step of l.chain)assert.ok(step.length>12);
      for(const id of l.refs){assert.ok(guide.sources[id].scope);assert.match(guide.sources[id].href,/^https:\/\//);}
      if(l.comparison)assert.ok(l.comparison.rows.every(row=>row.length===l.comparison.headers.length));
    }
  }
});
