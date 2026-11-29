// Diagnostic only. Do not merge this branch or import from gameplay.
import assert from 'node:assert/strict';
import test from 'node:test';
import {performance} from 'node:perf_hooks';
import {createMachine,getInitialSnapshot,getNextSnapshot} from 'xstate';
import {newSocialGraph,applySocialEvent,getPair} from '../src/social-graph.js';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
const require=createRequire(import.meta.url), pkg=require('xstate/package.json');
assert.equal(pkg.version,'5.19.2');assert.equal(pkg.license,'MIT');
const clone=x=>JSON.parse(JSON.stringify(x));
const DAY=1440, AGE=30*DAY, MAX_ACTIVE=8, MAX_DONE=64;
const kinds={friend:'intro',conflict:'conflict',art:'interest',career:'hire'};
const terminal=s=>s==='done'||s==='changed';
const ids=['alex','mira','resident_3','resident_4'];
function participants(e){return ['friend','conflict'].includes(e.lane)?[e.actor,e.peer].sort():[e.actor];}
const key=e=>JSON.stringify([e.lane,participants(e)]);
const valid=e=>e&&Object.hasOwn(kinds,e.lane)&&ids.includes(e.actor)&&
 (['friend','conflict'].includes(e.lane)?ids.includes(e.peer)&&e.peer!==e.actor:e.peer===null)&&
 Number.isSafeInteger(e.seq)&&e.seq>0&&Number.isFinite(e.at)&&e.at>=0&&typeof e.context==='string'&&e.context.length>0&&e.context.length<=100&&
 typeof e.kind==='string'&&e.kind.length<=40&&e.committed===true;
function nextNative(lane,s,e){
 const k=e.kind;
 switch(lane){
 case 'friend':
  if(s==='start'&&k==='talk')return 'progress';
  if(s==='progress'&&k==='friendship')return 'done';
  if(k==='conflict')return 'changed';break;
 case 'conflict':
  if(k==='refused'&&(s==='start'||s==='refused'))return 'refused';
  if(k==='truce'&&(s==='start'||s==='refused'))return 'progress';
  if(s==='progress'&&k==='recovery')return 'done';
  if(s==='progress'&&k==='conflict')return 'changed';break;
 case 'art':
  if(s==='start'&&k==='artwork')return 'progress';
  if(s==='progress'&&k==='sale')return 'done';
  if(s==='start'&&k==='removed')return 'changed';break;
 case 'career':
  if(s==='start'&&k==='promotion')return 'progress';
  if(s==='progress'&&(k==='promotion'||k==='specialization'))return 'done';
  if(k==='termination')return 'changed';break;
 }return s;
}
const configs={
 friend:{start:{on:{talk:'progress',conflict:'changed'}},progress:{on:{friendship:'done',conflict:'changed'}}},
 conflict:{start:{on:{refused:'refused',truce:'progress'}},refused:{on:{truce:'progress'}},progress:{on:{recovery:'done',conflict:'changed'}}},
 art:{start:{on:{artwork:'progress',removed:'changed'}},progress:{on:{sale:'done'}}},
 career:{start:{on:{promotion:'progress',termination:'changed'}},progress:{on:{promotion:'done',specialization:'done',termination:'changed'}}}
};
const machines=Object.fromEntries(Object.entries(configs).map(([id,states])=>[id,createMachine({id,initial:'start',states:{...states,done:{type:'final'},changed:{type:'final'}}})]));
for(const m of Object.values(machines))assert.equal(getInitialSnapshot(m).value,'start');
function nextX(lane,s,e){const m=machines[lane];return getNextSnapshot(m,m.resolveState({value:s,context:{}}),{type:e.kind}).value;}
// Same outer contract for both engines: bound, scope, ordered receipt envelope,
// exact IDs, same work/contract. This is diagnostic, not native save authority.
const blank=()=>({version:1,through:0,at:0,active:[],done:[]});
function advance(old,e,next){
 if(!valid(e)||e.seq<=old.through||e.at<old.at)return old;
 const state={...old,through:e.seq,at:e.at,active:old.active.filter(a=>e.at-a.last<=AGE)};
 const k=key(e),p=participants(e),i=state.active.findIndex(a=>a.key===k),a=state.active[i];
 if(!a){
  if(e.kind!==kinds[e.lane]||state.done.length+state.active.length>=MAX_DONE||state.active.length>=MAX_ACTIVE||
    p.some(id=>state.active.filter(t=>t.people.includes(id)).length>=2))return state;
  state.active=[...state.active,{key:k,lane:e.lane,people:p,context:e.context,work:null,phase:'start',last:e.at,steps:[e]}];return state;
 }
 if(a.context!==e.context)return state;
 if(e.lane==='art'&&e.kind==='artwork'&&(!e.work||typeof e.work!=='string'))return state;
 if(e.lane==='art'&&e.kind==='sale'&&(!a.work||e.work!==a.work))return state;
 if(e.lane==='career'&&e.kind==='promotion'&&(!Number.isInteger(e.rank)||e.rank<=0||e.rank<=(a.steps.filter(s=>s.kind==='promotion').at(-1)?.rank??0)))return state;
 const phase=next(e.lane,a.phase,e);if(phase===a.phase)return state;
 const updated={...a,phase,last:e.at,work:e.kind==='artwork'?e.work:a.work,steps:[...a.steps,e]};
 if(terminal(phase)){state.active=state.active.filter((_,j)=>j!==i);state.done=[...state.done,updated];}
 else state.active=state.active.map((x,j)=>j===i?updated:x);
 return state;
}
function restore(raw){
 if(!raw||raw.version!==1||!Number.isSafeInteger(raw.through)||raw.through<0||!Number.isFinite(raw.at)||raw.at<0||
 !Array.isArray(raw.active)||!Array.isArray(raw.done)||raw.active.length>MAX_ACTIVE||raw.done.length+raw.active.length>MAX_DONE)return blank();
 const seen=new Set(),activeKeys=new Set(),people=new Map();
 for(const [list,finished] of [[raw.active,false],[raw.done,true]])for(const t of list){
  if(!Array.isArray(t?.steps)||t.steps.length<1||t.steps.length>5||!t.steps.every(valid)||t.steps.some((e,i)=>e.seq>raw.through||e.at>raw.at||(i>0&&(e.seq<=t.steps[i-1].seq||e.at<t.steps[i-1].at))||seen.has(e.seq)))return blank();
  let s=blank();for(const e of t.steps){seen.add(e.seq);s=advance(s,e,nextNative);}
  const got=(finished?s.done:s.active)[0];if(!got||JSON.stringify(got)!==JSON.stringify(t))return blank();
  if(!finished){if(activeKeys.has(t.key)||raw.at-t.last>AGE)return blank();activeKeys.add(t.key);for(const id of t.people){people.set(id,(people.get(id)||0)+1);if(people.get(id)>2)return blank();}}
 }return clone(raw);
}
const event=(seq,lane,kind,over={})=>({seq,at:seq*10,lane,kind,actor:'alex',peer:['friend','conflict'].includes(lane)?'mira':null,context:lane==='career'?'contract-1':lane==='art'?'drawing':'pair',committed:true,...over});
const cases=[
 ['friend',['intro','talk','friendship'],'done'],
 ['friend',['intro','friendship'],'start'],
 ['friend',['intro','talk','conflict'],'changed'],
 ['conflict',['conflict','refused','recovery'],'refused'],
 ['conflict',['conflict','refused','truce','recovery'],'done'],
 ['conflict',['conflict','truce','conflict'],'changed'],
 ['art',['interest','artwork','sale'],'done'],
 ['art',['interest','removed'],'changed'],
 ['career',['hire','promotion','specialization'],'done'],
 ['career',['hire','promotion','termination'],'changed'],
 ['career',['hire','specialization'],'start']
];
let comparisons=0;
function replay(events){let a=blank(),b=blank();for(const e of events){const before=JSON.stringify(e);a=advance(a,e,nextNative);b=advance(b,e,nextX);assert.deepEqual(a,b);assert.equal(JSON.stringify(e),before);comparisons++;}return a;}
function phase(s){return (s.done.at(-1)||s.active.at(-1))?.phase;}
test('hand-labeled four-lane positive and negative sequences; exact prefix parity',()=>{
 for(const [lane,ks,want] of cases){
  const events=ks.map((k,i)=>event(i+1,lane,k,{...(lane==='art'?{work:'w1'}:{}),...(k==='promotion'?{rank:1}:{})}));
  const s=replay(events);assert.equal(phase(s),want,lane+':'+ks);assert.deepEqual(restore(clone(s)),s);
 }
});
test('same IDs, direction, distinct receipt, rollback, stale time and exact contract/work',()=>{
 const a=event(1,'art','interest'),b=event(2,'art','artwork',{work:'w1'});
 let s=replay([a,b,event(3,'art','sale',{work:'w2'}),event(4,'art','sale',{work:'w1',actor:'mira'}),event(5,'art','sale',{work:'w1',committed:false}),b,event(6,'art','sale',{work:'w1',at:1})]);assert.equal(phase(s),'progress');
 s=replay([a,b,event(3,'art','sale',{work:'w1'})]);assert.equal(phase(s),'done');
 s=replay([event(1,'career','hire'),event(2,'career','promotion',{context:'contract-2',rank:1}),event(3,'career','promotion',{rank:1}),event(4,'career','promotion',{rank:1})]);assert.equal(phase(s),'progress');
 s=replay([event(1,'friend','intro'),event(2,'friend','talk',{actor:'mira',peer:'alex'}),event(3,'friend','friendship',{peer:'resident_3'}),event(4,'friend','friendship',{actor:'mira',peer:'alex',at:30})]);assert.equal(phase(s),'done');
 const restored=restore(clone(s));assert.deepEqual(advance(restored,event(4,'friend','intro'),nextNative),s);
 const corrupt=clone(s);corrupt.done[0].steps[1].peer='resident_4';assert.deepEqual(restore(corrupt),blank());assert.deepEqual(restore(undefined),blank());
});
test('native social graph receipts on two and four identities, actual friendship transition',()=>{
 for(const residents of [ids.slice(0,2),ids]){
  const g=newSocialGraph(residents);const events=[];
  for(let i=0;i<residents.length;i+=2){
   const actor=residents[i],peer=residents[i+1];let at=i*100000;
   for(const type of ['introduced','talk','conversation.talk','talk','conversation.talk','talk','conversation.talk','talk']){
    at+=DAY;const before=getPair(g,actor,peer)?.friendship??'none';
    const receipt=applySocialEvent(g,{type,actorId:actor,targetId:peer,at});assert.ok(receipt);
    const after=getPair(g,actor,peer).friendship;
    const kind=type==='introduced'?'intro':before==='none'&&after!=='none'?'friendship':'talk';
    events.push(event(receipt.seq,'friend',kind,{actor,peer,at:receipt.at,context:'pair'}));
   }
  }
  const s=replay(events);assert.equal(s.done.length,residents.length/2);assert.ok(s.done.every(t=>t.phase==='done'));assert.deepEqual(restore(clone(s)),s);
 }
});
test('expiry, resident budget and no eviction when archive fills',()=>{
 const s=replay([event(1,'friend','intro'),event(2,'conflict','conflict'),event(3,'career','hire'),event(4,'friend','talk',{at:31*DAY})]);assert.equal(s.active.length,0);
 const es=[];let seq=0;for(let i=0;i<70;i++){for(const k of ['hire','promotion','specialization'])es.push(event(++seq,'career',k,{context:'contract-'+i,rank:1}));}
 const cap=replay(es);assert.equal(cap.done.length,64);assert.equal(cap.done[0].context,'contract-0');assert.equal(cap.done.at(-1).context,'contract-63');assert.deepEqual(restore(clone(cap)),cap);
});
function trace(days){let seq=0;const out=[];for(let d=0;d<days;d++)for(let i=0;i<2;i++){
 const actor=ids[i*2],peer=ids[i*2+1],lane=['friend','conflict','art','career'][d%4];
 const steps=lane==='friend'?['intro','talk','friendship']:lane==='conflict'?['conflict','refused','truce','recovery']:lane==='art'?['interest','artwork','sale']:['hire','promotion','specialization'];
 for(let j=0;j<steps.length;j++)out.push(event(++seq,lane,steps[j],{actor,peer:lane==='friend'||lane==='conflict'?peer:null,at:d*DAY+i*100+j,context:lane==='career'?'c'+d:lane==='art'?'drawing':'pair',work:'w'+d,rank:1}));
 }return out;}
function measure(es,next){let s=blank(),timings=[];for(const e of es){const t=performance.now();s=advance(s,e,next);timings.push(performance.now()-t);}timings.sort((a,b)=>a-b);return {p50:timings[Math.floor(timings.length*.5)],p95:timings[Math.floor(timings.length*.95)],state:s};}
test('7/30/365 day controlled traces, storage bounds, exact prefix equivalence',()=>{
 for(const days of [7,30,365]){
 const es=trace(days),truth=replay(es);assert.deepEqual(restore(clone(truth)),truth);
 // Warm-up then alternate order; report medians of batch p95, not mobile performance.
 measure(es,nextNative);measure(es,nextX);
 const a=[],b=[];for(let i=0;i<9;i++){let x,y;if(i%2){y=measure(es,nextX);x=measure(es,nextNative);}else{x=measure(es,nextNative);y=measure(es,nextX);}assert.deepEqual(x.state,truth);assert.deepEqual(y.state,truth);a.push(x.p95);b.push(y.p95);}
 const median=x=>x.sort((a,b)=>a-b)[4];
 console.log('LS03_METRICS '+JSON.stringify({days,events:es.length,active:truth.active.length,completed:truth.done.length,bytes:Buffer.byteLength(JSON.stringify(truth)),nativeP95Ms:median(a),xstateP95Ms:median(b),comparisons}));
 }
 console.log('LS03_DEPENDENCY '+JSON.stringify({version:pkg.version,license:pkg.license,dependencies:pkg.dependencies??{},entryBytes:readFileSync(require.resolve('xstate')).length,comparisonScope:'normalized controlled receipts; native social graph only, not Safari'}));
});
