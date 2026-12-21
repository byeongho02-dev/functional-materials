import test from 'node:test';
import assert from 'node:assert/strict';
import { DepartureGuard } from '../../exam/guard.js';

const pause=ms=>new Promise(r=>setTimeout(r,ms));
function setup(overrides={}) {
  const target=new EventTarget(),doc=new EventTarget();doc.hidden=false;doc.focused=true;doc.hasFocus=()=>doc.focused;
  const map=new Map(),calls=[];
  const guard=new DepartureGuard({target,documentTarget:doc,storage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},grace:15,
    onLeave:async r=>calls.push(['leave',r.id]),onReturn:async r=>calls.push(['return',r.id]),...overrides});
  guard.setAttempt('attempt-test');guard.setActive(true);
  return {target,doc,guard,calls,map};
}
test('hidden+blur count as one episode and a return preserves its ID',async()=>{
  const {target,doc,calls}=setup();doc.hidden=true;doc.focused=false;
  doc.dispatchEvent(new Event('visibilitychange'));target.dispatchEvent(new Event('blur'));await pause(30);
  doc.hidden=false;doc.focused=true;doc.dispatchEvent(new Event('visibilitychange'));target.dispatchEvent(new Event('focus'));await pause(10);
  assert.equal(calls.length,2);assert.equal(calls[0][0],'leave');assert.equal(calls[1][0],'return');assert.equal(calls[0][1],calls[1][1]);
});
test('short blur and normal input focus changes do not cause a departure',async()=>{
  const {target,doc,calls}=setup();doc.focused=false;target.dispatchEvent(new Event('blur'));doc.focused=true;target.dispatchEvent(new Event('focus'));await pause(30);assert.equal(calls.length,0);
});
test('sustained blur is counted and inactive overview/results are not monitored',async()=>{
  const {target,doc,guard,calls}=setup();doc.focused=false;target.dispatchEvent(new Event('blur'));await pause(30);assert.equal(calls.length,1);
  doc.focused=true;target.dispatchEvent(new Event('focus'));await pause(10);guard.setActive(false);doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));await pause(10);assert.equal(calls.length,2);
});
test('network retry retains the same ID and persists across page instances',async()=>{
  let failed=true;
  const s=setup({onLeave:async r=>{s.calls.push(['leave',r.id]);if(failed)throw new Error('network');}});
  s.doc.hidden=true;s.doc.dispatchEvent(new Event('visibilitychange'));await pause(10);
  failed=false;s.doc.hidden=false;s.doc.dispatchEvent(new Event('visibilitychange'));await pause(20);
  assert.equal(s.calls.filter(c=>c[0]==='leave').length,2);assert.equal(s.calls[0][1],s.calls[1][1]);
  const records=JSON.parse(s.map.get('materials-exam-departures'));assert.equal(records.length,0);
});
test('becoming visible without window focus does not split one away episode into two',async()=>{
  const {target,doc,calls}=setup();doc.focused=false;doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));await pause(10);
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));await pause(10);assert.equal(calls.length,1);
  target.dispatchEvent(new Event('blur'));await pause(25);assert.equal(calls.length,1);
  doc.focused=true;target.dispatchEvent(new Event('focus'));await pause(10);assert.equal(calls.length,2);assert.equal(calls[0][1],calls[1][1]);
});
test('pageshow restores one pagehide episode without adding a second departure',async()=>{
  let resumes=0;const {target,calls}=setup({onResume:()=>resumes++});
  target.dispatchEvent(new Event('pagehide'));await pause(10);
  target.dispatchEvent(new Event('pageshow'));target.dispatchEvent(new Event('focus'));await pause(10);
  assert.deepEqual(calls.map(call=>call[0]),['leave','return']);assert.equal(calls[0][1],calls[1][1]);assert.ok(resumes>=1);
});
test('viewport, orientation and touch events do not count as departures',async()=>{
  const {target,calls}=setup();for(const type of ['resize','orientationchange','touchstart','touchend','pageshow'])target.dispatchEvent(new Event(type));
  await pause(30);assert.equal(calls.length,0);
});
