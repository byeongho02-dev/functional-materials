'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const SMA=require('../learning-scenes/lecture3.js'),M=SMA.model,MOF=require('../learning-mof/model.js');
test('a constrained heat/cool cycle cannot create unachieved cold displacement',()=>{
  let s={...M.defaults(),chapter:6,biasSpring:false};s=SMA.input(s,'constrained',true);s=M.temperature(s,.95);s=M.temperature(s,.15);
  assert.equal(M.derive(s).stroke,0);s=SMA.input(s,'constrained',false);assert.equal(M.derive(s).stroke,0);
  s=SMA.input(s,'constrained',true);s=M.temperature(s,.95);s=SMA.input(s,'constrained',false);assert.equal(M.derive(s).stroke,1);
  s=M.temperature(s,.65);s=M.temperature(s,.15);assert.equal(M.derive(s).stroke,1,'Actual free recovery persists without a return spring');
});
test('application coils retain a fixed lower end and connect at their actual upper end',()=>{
  for(const application of ['window','robot'])for(const temperature of [.15,.6,.95]){
    const s=M.temperature({...M.defaults(),chapter:5,application},temperature),parts=SMA.scene(s).parts;
    const coil=parts.filter(p=>p.group==='coil'),bottom=coil[0].a,top=coil.at(-1).b;
    assert.ok(Math.abs(bottom[1]-(application==='window'?-1.5:-1.1))<1e-10);
    const link=parts.find(p=>p.id==='actuator-link');assert.ok(link);assert.ok(Math.hypot(...link.a.map((v,i)=>v-top[i]))<1e-10);
    assert.ok(parts.find(p=>p.id===application+'-coil-anchor'));
  }
});
test('interpenetration readings follow the selected number of networks at every step',()=>{
  for(const interpenetrate of [false,true])for(let step=0;step<3;step++){
    const s={...MOF.defaults(5),step,interpenetrate},scene=MOF.scene(s,1),reading=MOF.reading(s);
    assert.equal(scene.parts.some(p=>p.id.startsWith('second-')),interpenetrate);
    assert.ok(reading.description.includes(interpenetrate?'두 연결망':'연결망 하나'));
  }
});
test('sensor response follows a continuous tracer arrival, then a qualitative signal change',()=>{
  const scene=(step,t)=>MOF.scene({...MOF.defaults(8),application:4,step},t),point=m=>m.parts.find(p=>p.id==='appGas-0').p;
  for(let step=0;step<2;step++){const a=point(scene(step,1)),b=point(scene(step+1,0));assert.ok(Math.hypot(...a.map((v,i)=>v-b[i]))<1e-10);}
  assert.notDeepEqual(point(scene(1,0)),point(scene(1,.75)));
  const height=t=>scene(1,t).parts.find(p=>p.id==='sensorSignal').size[1];assert.equal(height(0),height(.7));assert.ok(height(1)>height(.75));
});
