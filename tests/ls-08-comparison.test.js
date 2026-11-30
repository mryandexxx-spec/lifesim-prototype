import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {newSocialGraph,markAcquainted,getPair,applySocialEvent,restoreSocialGraph} from '../src/social-graph.js';
import {episodeAppraisal} from '../src/social-episodes.js';

// Diagnostic only: compare two candidate representations on identical
// authorized, normalized events. No gameplay or save format changes.
const A='resident_a',B='resident_b',C='resident_c';
const DAY=1440;
const clone=x=>JSON.parse(JSON.stringify(x));
const blank=()=>({pending:null,active:false,boundary:false,trust:{[A]:45,[B]:45},lastPositive:{},lastSeq:0});
function step(s,e){
 if(!Number.isSafeInteger(e.seq)||e.seq<=s.lastSeq||![A,B].includes(e.actor)||![A,B].includes(e.target)||e.actor===e.target)return;
 s.lastSeq=e.seq;
 if(e.kind==='propose'){s.pending=e.actor;return;}
 if(e.kind==='accept'&&s.pending===e.target){s.active=true;s.pending=null;return;}
 if(e.kind==='revoke'){s.active=false;s.pending=null;return;}
 if(e.kind==='close'&&e.actor===B){s.boundary=true;return;}
 if(e.kind==='open'&&e.actor===B){s.boundary=false;return;}
 if(e.kind==='pressure'&&s.boundary&&e.target===B)s.trust[B]=Math.max(0,s.trust[B]-6);
 if(e.kind==='breach'&&s.active&&e.observed===true)s.trust[e.target]=Math.max(0,s.trust[e.target]-8);
 if(e.kind==='support'){
  const key=e.target+':'+e.category,day=Math.floor(e.at/DAY);
  if(s.lastPositive[key]!==day){s.trust[e.target]=Math.min(100,s.trust[e.target]+2);s.lastPositive[key]=day;}
 }
}
const projection=(s)=>({active:s.active,pending:s.pending,boundary:s.boundary,trust:s.trust});
const replay=events=>{const s=blank();for(const e of events)step(s,e);return s;};
const ev=(seq,kind,actor=A,target=B,extra={})=>({seq,kind,actor,target,at:seq*10,...extra});
const scenarios=[
 ['ordinary refusal',[ev(1,'refuse')],{active:false,boundary:false,trust:{[A]:45,[B]:45}}],
 ['unacknowledged expectation',[ev(1,'propose'),ev(2,'breach',A,B,{observed:true})],{active:false,boundary:false,trust:{[A]:45,[B]:45}}],
 ['self acceptance invalid',[ev(1,'propose'),ev(2,'accept'),ev(3,'breach',A,B,{observed:true})],{active:false,boundary:false,trust:{[A]:45,[B]:45}}],
 ['acknowledged and observed breach',[ev(1,'propose'),ev(2,'accept',B,A),ev(3,'breach',A,B,{observed:true})],{active:true,boundary:false,trust:{[A]:45,[B]:37}}],
 ['unwitnessed breach',[ev(1,'propose'),ev(2,'accept',B,A),ev(3,'breach')],{active:true,boundary:false,trust:{[A]:45,[B]:45}}],
 ['revoked agreement',[ev(1,'propose'),ev(2,'accept',B,A),ev(3,'revoke',B,A),ev(4,'breach',A,B,{observed:true})],{active:false,boundary:false,trust:{[A]:45,[B]:45}}],
 ['boundary pressure',[ev(1,'close',B,A),ev(2,'refuse'),ev(3,'pressure')],{active:false,boundary:true,trust:{[A]:45,[B]:39}}],
 ['boundary reopened',[ev(1,'close',B,A),ev(2,'open',B,A),ev(3,'pressure')],{active:false,boundary:false,trust:{[A]:45,[B]:45}}],
 ['repeat support',[ev(1,'support',A,B,{category:'listen'}),ev(2,'support',A,B,{category:'listen'}),ev(3,'support',A,B,{category:'help'}),ev(4,'support',A,B,{category:'listen',at:DAY})],{active:false,boundary:false,trust:{[A]:45,[B]:51}}],
 ['third party',[ev(1,'propose'),ev(2,'accept',C,A),ev(3,'breach',A,B,{observed:true})],{active:false,boundary:false,trust:{[A]:45,[B]:45}}],
 ['duplicate receipt',[ev(1,'close',B,A),ev(2,'pressure'),ev(2,'pressure')],{active:false,boundary:true,trust:{[A]:45,[B]:39}}]
];
for(const [name,events,expected] of scenarios)test('LS08B matched '+name,()=>{
 const s=blank();for(const e of events)step(s,e);
 const p=projection(s);assert.deepEqual(p,projection(replay(events.slice(-32))));
 for(const key of Object.keys(expected))assert.deepEqual(p[key],expected[key]);
 assert.deepEqual(projection(clone(s)),p);
});
test('LS08B current native baseline: ordinary refusal changes directed trust and repeat gifts farm score',()=>{
 const g=newSocialGraph([A,B,C]);markAcquainted(g,A,B,480);
 const p=getPair(g,A,B);assert.equal(p.views[A].trust,45);
 assert.ok(applySocialEvent(g,{type:'gift.refused',actorId:A,targetId:B,at:481,token:'refusal'}));
 assert.equal(p.views[A].trust,42);assert.equal(p.views[B].trust,42);
 for(let i=0;i<5;i++)assert.ok(applySocialEvent(g,{type:'gift.accepted',actorId:A,targetId:B,at:482+i,token:'gift-'+i}));
 assert.equal(p.views[A].trust,62);assert.equal(p.views[B].trust,62);
 assert.equal(getPair(g,A,C),null);
 console.log('LS08_NATIVE_BASELINE',JSON.stringify({refusalTrust:42,afterFiveGifts:62,episode:episodeAppraisal(p,A,490)}));
});
test('LS08B lifecycle survives bounded history eviction, reload and explicit revocation',()=>{
 const events=[ev(1,'propose'),ev(2,'accept',B,A),ev(3,'close',B,A),...Array.from({length:40},(_,i)=>ev(i+4,'ordinary')),ev(44,'breach',A,B,{observed:true})];
 const s=blank();for(const e of events)step(s,e);
 const r=replay(events.slice(-32));
 assert.equal(r.active,false);assert.equal(r.boundary,false);assert.equal(r.trust[B],45);
 assert.equal(s.active,true);assert.equal(s.boundary,true);assert.equal(s.trust[B],37);
 const loaded=clone(s);step(loaded,ev(45,'revoke',B,A));step(loaded,ev(46,'open',B,A));
 step(loaded,ev(47,'breach',A,B,{observed:true}));assert.equal(loaded.trust[B],37);
 assert.equal(loaded.active,false);assert.equal(loaded.boundary,false);
 console.log('LS08_EVICTION',JSON.stringify({replay:projection(r),lifecycle:projection(s),bytes:Buffer.byteLength(JSON.stringify(s))}));
});
test('LS08B controlled 2-4 resident matched pair workload (prototype only)',()=>{
 for(const n of [2,3,4]){
  const pairCount=n*(n-1)/2;const times={replay:[],lifecycle:[]};
  const trace=[...Array.from({length:30},(_,i)=>ev(i+1,'ordinary')),ev(31,'close',B,A),ev(32,'pressure')];
  for(let i=0;i<200;i++){
   let t=performance.now();for(let j=0;j<pairCount;j++)assert.equal(replay(trace).trust[B],39);times.replay.push(performance.now()-t);
   t=performance.now();for(let j=0;j<pairCount;j++){const s=replay(trace.slice(0,-1));const loaded=clone(s);step(loaded,trace.at(-1));assert.equal(loaded.trust[B],39);}times.lifecycle.push(performance.now()-t);
  }
  const p95=x=>x.sort((a,b)=>a-b)[Math.floor(x.length*.95)];
  console.log('LS08_PROTOTYPE_P95',JSON.stringify({n,pairCount,replayMs:p95(times.replay),lifecycleIncludingSetupAndReloadMs:p95(times.lifecycle)}));
 }
});
