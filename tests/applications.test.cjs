const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const research=require('./approved-research-foundation.cjs');
const root=path.resolve(__dirname,'..');
const D=require('../learning-shared/application-stories.js');
const K=require('../learning-scenes/crystals.js');
const A=require('../learning-scenes/lecture1.js');
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

for(const structure of ['BCC','FCC','HCP'])test(structure+' space filling uses touching equal spheres without changing structure or reported physics',()=>{
  const state={...A.model.defaults(),chapter:3,structure};
  const connections=A.scene(state),filled=A.scene({...state,representation:'spacefill'});
  const atoms=s=>s.parts.filter(p=>p.id.startsWith('crystal-'));
  assert.deepEqual(atoms(connections).map(p=>[p.id,p.p]),atoms(filled).map(p=>[p.id,p.p]));
  assert.ok(atoms(filled).every(p=>p.r===.5));
  const points=atoms(filled);let contacts=0;
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
    const gap=distance(points[i].p,points[j].p)-points[i].r-points[j].r;
    assert.ok(gap>=-1e-7);if(Math.abs(gap)<1e-7)contacts++;
  }
  assert.ok(contacts>0);assert.equal(filled.counts.neighbors,K.definitions[structure].coordination);
  assert.deepEqual(A.observe(state).metrics,A.observe({...state,representation:'spacefill'}).metrics);
  const radius=.5,volume=4/3*Math.PI*radius**3;
  const ratio=structure==='BCC'?2*volume/(2/Math.sqrt(3))**3:structure==='FCC'?4*volume/Math.sqrt(2)**3:2*volume/(Math.sqrt(3)/2*Math.sqrt(8/3));
  assert.ok(Math.abs(ratio-K.definitions[structure].packing)<1e-10);
});
test('adopted asset bytes, authors and permissions match the checked-in provenance manifest',()=>{
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/applications/manifest.json')));
  assert.deepEqual(manifest,D.assets);assert.equal(Object.keys(manifest).length,10);
  let total=0;
  for(const a of Object.values(manifest)){
    for(const field of ['author','source','originalURL','license','licenseURL','changes','checked'])assert.ok(a[field],a.file+' '+field);
    assert.match(a.source,/^https:\/\//);assert.match(a.licenseURL,/^https:\/\//);
    const bytes=fs.readFileSync(path.join(root,'assets/applications',a.file));
    assert.equal(bytes.length,a.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sha256);
    assert.ok(a.width>300&&a.height>200);total+=a.bytes;
  }
  assert.ok(total<5_000_000,'new local imagery stays below a 5 MB total budget, lazy loaded');
});
test('real cases preserve distinct scientific scopes and attach only to selected lessons',()=>{
  assert.equal(D.context('lecture-2',1),null);
  assert.equal(D.context('lecture-2',3),null);
  assert.equal(D.context('lecture-3',2),null);
  assert.equal(D.context('hydrogen',7,'hydride'),null);
  assert.equal(D.context('lecture-2',2).asset,'hip');
  assert.equal(D.context('hydrogen',0,'compressed').asset,'compressed-h2');
  assert.equal(D.context('hydrogen',0,'liquid').asset,'liquid-h2');
  assert.equal(D.context('hydrogen',6,'hydride').asset,'nimh');
  assert.equal(D.context('mof',1),null);
  assert.match(D.stories.superconductor.boundary,/YBCO/);
  assert.match(D.stories.meta.boundary,/任意|임의/);
  assert.ok(D.stories.hip.parts.some(p=>p.target?.select==='bone-member'));
});
test('historical ALE preservation allows only explicitly reviewed 3D display changes; models and backups remain identical',()=>{
  const baseline=JSON.parse(fs.readFileSync(path.join(root,'docs/materials-quality-dec01/ALE-PRESERVATION.json')));
  const reviewPath=path.join(root,'docs/fab3d/precision-review/ALE-CHANGES.json');
  const review=fs.existsSync(reviewPath)?JSON.parse(fs.readFileSync(reviewPath)):null;
  const allowed=['ale-v092-fab.html','src/fab3d/chamber.js','src/fab3d/main.js','src/fab3d/plasma.js','src/fab3d/software.js','src/fab3d/vacuum-geometry.js'];
  if(review){assert.equal(review.base,'918264212e8e196409dba2322be53754fc96dd43');assert.deepEqual(Object.keys(review.sha256).sort(),allowed.sort());}
  const cleanupPath=path.join(root,'docs/fab3d/visual-cleanup-dec07/DISPLAY-CHANGES.json');
  const cleanup=fs.existsSync(cleanupPath)?JSON.parse(fs.readFileSync(cleanupPath)):null;
  if(cleanup){
    const displayOnly=['ale-v092-fab.html','src/fab3d/chamber.js'];
    assert.equal(cleanup.base,'d2df42d3b28c456ed50ffd2b9dd01691dec6b10b');
    assert.deepEqual(Object.keys(cleanup.sha256).sort(),displayOnly.sort());
    assert.deepEqual(Object.keys(cleanup.before).sort(),displayOnly.sort());
    for(const file of displayOnly)assert.equal(cleanup.before[file],review?.sha256[file]??baseline.sha256[file],file+' reviewed starting bytes');
  }
  for(const [file,hash]of Object.entries(baseline.sha256)){
    assert.equal(createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'),research.expectedHash(file,cleanup?.sha256[file]??review?.sha256[file]??hash),file);
  }
  for(const file of ['ale.html','ale-v092-fab.html','ale-v092-fab-preview.html']){
    const html=fs.readFileSync(path.join(root,file),'utf8');assert.doesNotMatch(html,/applications\.css|application-stories\.js|learning-shared\/applications/);
  }
});
