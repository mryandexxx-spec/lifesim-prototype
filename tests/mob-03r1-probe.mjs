// Isolated population research. No production imports from this file.
import {newHousehold,loadHousehold,tickHousehold} from '../src/household.js';
import {characterDirectory,proposeCharacterCreation,restoreCharacterLibrary} from '../src/character-library.js';
import {proposeResidentAdmission,commitResidentAdmission} from '../src/a5-admission.mjs';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {createProfile} from '../src/trait-catalog.js';
import {newSocialGraph,registerPerson,MAX_PEOPLE,MAX_PAIRS} from '../src/social-graph.js';
import {createEntityAdapter} from '@reduxjs/toolkit';
import {createMachine,getInitialSnapshot,getNextSnapshot} from 'xstate';
import fc from 'fast-check';
const check=(condition,message)=>{if(!condition)throw Error(message);};
const clone=x=>JSON.parse(JSON.stringify(x));
const equal=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m);
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
const stat=(fn,n=30)=>{for(let i=0;i<5;i++)fn();const t=[];for(let i=0;i<n;i++){const start=performance.now();fn();t.push(performance.now()-start);}t.sort((a,b)=>a-b);return {p50:t[Math.floor(n*.5)],p95:t[Math.ceil(n*.95)-1]};};
const machine=createMachine({initial:'unassigned',states:{unassigned:{on:{admit:'resident',remove:'deleted'}},resident:{on:{evict:'unhoused',move:'neighbor'}},neighbor:{on:{admit:'resident',evict:'unhoused'}},unhoused:{on:{admit:'resident',move:'neighbor',remove:'deleted'}},deleted:{}}});
const transitions={unassigned:{admit:'resident',remove:'deleted'},resident:{evict:'unhoused',move:'neighbor'},neighbor:{admit:'resident',evict:'unhoused'},unhoused:{admit:'resident',move:'neighbor',remove:'deleted'},deleted:{}};
const step=(s,event)=>transitions[s][event]||s;
const events=['admit','evict','move','remove'];
const adapter=createEntityAdapter();
export async function run(){
 const initial=loadHousehold(clone(newHousehold()));
 const p=proposeCharacterCreation(initial,{identity:{firstName:'Research',lastName:'',lifeStage:'adult'},personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}},loadHousehold);
 check(p.ok,'native profile creation '+p.reason);
 const template=p.root.characterLibrary.profilesById[p.id], report={samples:[],graph:{maxPeople:MAX_PEOPLE,maxPairs:MAX_PAIRS},limits:[],scope:'native 2/3/4 active residents; synthetic registry; prototype lifecycle only; no renderer'};
 let root=p.root;
 for(let i=0;i<2;i++){
  const proposal=proposeResidentAdmission(root,'resident_'+(3+i));
  check(proposal.ok,'native admission '+proposal.reason);
  const old=JSON.stringify(root);
  check(!commitResidentAdmission(root,proposal,()=>{throw new Error('quota');}).ok,'quota rollback');
  equal(JSON.stringify(root),old,'mutated live root');
  const stale=clone(root);stale.minutes++;
  check(!commitResidentAdmission(stale,proposal,()=>{throw Error('must not write');}).ok,'stale proposal');
  root=loadHousehold(JSON.parse(proposal.serialized));check(residentIdsForSimulation(root).length===3+i,'resident count');
  if(i===0){const next=proposeCharacterCreation(root,{identity:template.identity,personality:template.personality,aspirationId:template.aspirationId,appearance:template.appearance},loadHousehold);check(next.ok,'second profile');root=next.root;}
 }
 for(const n of [10,100,500,1000]){
  const data=Array.from({length:n},(_,i)=>({...clone(template),id:'resident_'+(i+5),identity:{...template.identity,firstName:'Research '+i}}));
  const lib={schema:p.root.characterLibrary.schema,nextResidentSerial:n+5,profilesById:Object.fromEntries(data.map(x=>[x.id,x]))};
  const fixture=clone(root);fixture.characterLibrary=lib;
  const restored=loadHousehold(clone(fixture));equal(residentIdsForSimulation(restored),residentIdsForSimulation(root),'dormant profiles active');
  check(characterDirectory(restored).ids.length===n+4,'native directory cardinality');
  const profileBefore=JSON.stringify(restored.characterLibrary);
  tickHousehold(restored,.25);equal(JSON.stringify(restored.characterLibrary),profileBefore,'dormant tick mutation');
  const indexed=Object.fromEntries(data.map(x=>[x.id,x])), redux=adapter.setAll(adapter.getInitialState(),data);
  const selectors=adapter.getSelectors();const keys=data.map(x=>x.id);
  const nativeQuery=()=>keys.map(id=>indexed[id].identity.firstName);
  const reduxQuery=()=>keys.map(id=>selectors.selectById(redux,id).identity.firstName);
  equal(nativeQuery(),reduxQuery(),'lookup parity');
  const filter=x=>x.identity.firstName.includes('1');
  equal(Object.values(indexed).filter(filter).map(x=>x.id),selectors.selectAll(redux).filter(filter).map(x=>x.id),'filter parity');
  const graph=newSocialGraph(['alex','mira']);let accepted=0;for(const id of keys)if(registerPerson(graph,id))accepted++;
  if(n+2>MAX_PEOPLE)check(accepted<n,'graph cap negative control');
  report.samples.push({n,rootBytes:bytes(fixture),rootUtf16Units:JSON.stringify(fixture).length,libraryBytes:bytes(lib),nativeIndexBytes:bytes(indexed),reduxIndexBytes:bytes(redux),load:stat(()=>loadHousehold(clone(fixture)),12),nativeBuild:stat(()=>Object.fromEntries(data.map(x=>[x.id,x]))),reduxBuild:stat(()=>adapter.setAll(adapter.getInitialState(),data)),nativeLookup:stat(nativeQuery),reduxLookup:stat(reduxQuery),acceptedSocialIds:accepted,active:residentIdsForSimulation(restored).length});
 }
 fc.assert(fc.property(fc.array(fc.constantFrom(...events),{maxLength:100}),sequence=>{
  let s='unassigned',xs=getInitialSnapshot(machine);
  for(const event of sequence){s=step(s,event);xs=getNextSnapshot(machine,xs,{type:event});check(xs.value===s,'transition parity');}
 }),{seed:32003,numRuns:250});
 check(step('resident','remove')==='resident','active deletion guard');
 check(step('deleted','admit')==='deleted','deleted resurrection guard');
 report.lifecycle={sequences:250,seed:32003,scope:'single identity transition oracle; not eviction implementation'};
 report.timing={native:stat(()=>{let s='unassigned';for(let i=0;i<1000;i++)s=step(s,events[i%4]);}),xstate:stat(()=>{let s=getInitialSnapshot(machine);for(let i=0;i<1000;i++)s=getNextSnapshot(machine,s,{type:events[i%4]});})};
 return report;
}
