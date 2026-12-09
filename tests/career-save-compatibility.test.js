// Synthetic historical schema1 saves: old readers omitted fractional proofs.
// Never include a player's recovery export in public fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {acceptCareerOffer} from '../src/career-job-board.js';
import {plannedCareerShift} from '../src/career-scheduler.js';
import {startWorkIncident,decideWorkIncident} from '../src/career-incidents.js';
import {progressCareerWork,finishCareerReturn} from '../src/career-work.js';
import {restoreCareerSystem} from '../src/career-state.js';
import {openIndependentStorageSession,prepareIndependentCheckpointWrite,restoreIndependentCheckpointBytes} from '../src/independent-migration-stage.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {captureCityMigration,prepareCityMigration,commitCityMigration,acquireSaveLease,releaseSaveLease} from '../src/city/persistence-session.js';
import {parseCityEnvelope,encodeCityEnvelope} from '../src/city/persisted-state.js';

const copy=x=>JSON.parse(JSON.stringify(x));
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
function fixture(){
  const seed=loadHousehold(copy(newHousehold('2026-11-23')));
  setHouseholdAutonomy(seed,false);
  const root=seed;
  root.careerSystem=ok(acceptCareerOffer(root,'alex','editorial')).careerSystem;
  const contract=root.careerSystem.byResident.alex;
  let shift;
  for(let day=0;day<20&&!shift;day++){
    const candidate=plannedCareerShift(root.calendar,contract,day);
    if(candidate&&candidate.start>=contract.hiredAt)shift=candidate;
  }
  assert.ok(shift);
  contract.currentShift={...shift,phase:'working',departedAt:shift.start,
    warn15:false,warn60:false,readiness:78,incident:null};
  root.minutes=shift.start+shift.duration/2+.25;
  assert.equal(startWorkIncident(root,'alex',root.minutes),true);
  contract.currentShift.incident.scenarioId='editorial-letter';
  ok(decideWorkIncident(root,'alex','visit'));
  const incident=root.careerSystem.incidentHistory.alex.at(-1);
  assert.ok(incident.performanceDelta>0);
  root.minutes=shift.end;
  const events=progressCareerWork(root,shift.end-1,shift.end);
  assert.equal(events.filter(x=>x.type==='salary').length,1);
  assert.equal(finishCareerReturn(root,'alex'),true);
  root.otherSim.minutes=root.minutes;
  const proof=root.careerSystem.professionalGoals.byResident.alex.editorial.scenes['editorial-letter'];
  assert.equal(proof.at,incident.at);assert.equal(Number.isInteger(proof.at),false);
  const source=JSON.stringify(loadHousehold(copy(root))),map=new Map([['source',source]]);
  const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const session=openIndependentStorageSession(storage,'source','bound');
  assert.equal(session.status,'ready',session.reason);
  return {root:session.root,shift,proof,source,map,storage};
}
function restore(layout){
  return restoreIndependentCheckpointBytes(JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout}));
}

test('historical sparse schema1 proof map survives exact checkpoint inverse and repeated saves without payroll replay',()=>{
  const f=fixture(),layout=snapshotIndependentHousehold(f.root);
  // This is the serialized shape produced before fractional proof support.
  layout.shared.careerSystem.professionalGoals.byResident.alex.editorial.scenes={};
  const original=copy(layout),balance=layout.shared.shop.credits,finance=copy(layout.shared.financialHistory);
  let root=ok(restore(layout)).root;
  for(let n=0;n<3;n++){
    assert.deepEqual(snapshotIndependentHousehold(root),original,'every saved domain remains exact');
    assert.deepEqual(progressCareerWork(root,root.minutes,root.minutes),[]);
    assert.equal(root.shop.credits,balance);assert.deepEqual(root.financialHistory,finance);
    assert.equal(root.careerSystem.settlementIds.filter(x=>x===f.shift.id).length,1);
    root=ok(restoreIndependentCheckpointBytes(ok(prepareIndependentCheckpointWrite(root)).bytes)).root;
  }
  assert.equal(f.map.get('source'),f.source);
});

test('current fractional proofs remain exact; missing schema1 career rows are authoritative too',()=>{
  const f=fixture(),layout=snapshotIndependentHousehold(f.root);
  assert.deepEqual(snapshotIndependentHousehold(ok(restore(layout)).root),layout);
  const sparse=copy(layout);delete sparse.shared.careerSystem.professionalGoals.byResident.alex.editorial;
  assert.deepEqual(snapshotIndependentHousehold(ok(restore(sparse)).root),sparse);
  const loaded=loadHousehold(copy(newHousehold('2026-11-23')));
  loaded.careerSystem=copy(f.root.careerSystem);
  assert.deepEqual(loadHousehold(copy(loaded)).careerSystem.professionalGoals,loaded.careerSystem.professionalGoals);
});

test('pre-goal legacy saves still backfill real fractional history once, without issuing recognition or money',()=>{
  const f=fixture(),raw=copy(f.root.careerSystem);
  delete raw.professionalGoals;
  const restored=restoreCareerSystem(raw);
  assert.deepEqual(restored.professionalGoals.byResident.alex.editorial.scenes['editorial-letter'],f.proof);
  assert.deepEqual(restored.professionalGoals.byResident.alex.editorial.awarded,{});
  assert.deepEqual(restoreCareerSystem(restored),restored);
  assert.deepEqual(restored.settlementIds,raw.settlementIds);
});

test('sparse compatibility does not admit invalid existing proofs, contracts, receipts or unrelated data',()=>{
  const {root}=fixture(),base=snapshotIndependentHousehold(root);
  for(const mutate of [
    x=>{x.shared.careerSystem.professionalGoals.byResident.alex.editorial.scenes['editorial-letter'].at=-1;},
    x=>{x.shared.careerSystem.professionalGoals.byResident.alex.editorial.scenes['editorial-letter'].receiptId='fabricated';},
    x=>{x.shared.careerSystem.professionalGoals.byResident.alex.editorial.scenes.unknown={receiptId:'e1@0@960#work',at:10};},
    x=>{x.shared.careerSystem.professionalGoals.byResident.alex.editorial.awarded.unknown=10;},
    x=>{x.shared.careerSystem.professionalGoals.byResident.alex.editorial.shifts=999;},
    x=>{x.shared.careerSystem.byResident.alex.employmentId='invalid';},
    x=>{x.shared.careerSystem.settlementIds.push('fabricated');},
    x=>{x.shared.shop.credits=-1;},
    x=>{x.people.alex.actor.needs.energy=-1;}
  ]){
    const candidate=copy(base);mutate(candidate);const before=JSON.stringify(candidate);
    assert.equal(restore(candidate).ok,false);
    assert.equal(JSON.stringify(candidate),before);
  }
});

test('historical city schema2 cold boot, unchanged autosave, quota, actual write and reload preserve the complete partition',async t=>{
  const f=fixture(),top=ok(createNeighborhoodTopology());
  const lease=(await acquireSaveLease({request:(_n,_o,fn)=>fn({name:'bound'})},'bound')).lease;
  assert.ok(lease);t.after(()=>releaseSaveLease(lease));
  const capture=ok(captureCityMigration(f.storage,{...top,sourceKey:'source',key:'bound',lease,expectedRuntimeRoot:f.root}));
  ok(commitCityMigration(ok(prepareCityMigration(capture.capture)).proposal,{expectedRuntimeRoot:f.root}));
  const old=JSON.parse(f.map.get('bound'));
  old.state.personRows.careerGoals.alex.editorial.scenes={};
  f.map.set('bound',JSON.stringify(old));
  const before=f.map.get('bound'),parsed=ok(parseCityEnvelope(before,top.catalog,top.mapping,undefined,top.spatial));
  const encoded=ok(encodeCityEnvelope({root:parsed.root,binding:parsed.binding,meta:old.meta,
    recovery:old.recovery,sourceFence:old.sourceFence,intake:parsed.intake}));
  assert.deepEqual(JSON.parse(encoded.bytes),old,'all city data and owners survive strict inverse');
  let quota=false,writes=0;
  const storage={getItem:f.storage.getItem,setItem(k,v){
    writes++;if(quota)throw Object.assign(Error('quota'),{name:'QuotaExceededError'});f.storage.setItem(k,v);
  }};
  const open=()=>{
    const s=openIndependentStorageSession(storage,'source','bound',{...top,lease});
    assert.equal(s.status,'ready',s.reason);return s;
  };
  const session=open();ok(session.write());assert.equal(writes,0);
  const original=snapshotIndependentHousehold(session.root);
  session.root.selectedSim='mira';quota=true;
  assert.equal(session.write().reason,'quota');assert.equal(session.locked,false);
  assert.equal(f.map.get('bound'),before);
  quota=false;ok(session.write());
  const loaded=open();assert.equal(loaded.root.selectedSim,'mira');
  loaded.root.selectedSim=original.selectedId;ok(loaded.write());
  const final=open();assert.deepEqual(snapshotIndependentHousehold(final.root),original);
  assert.deepEqual(JSON.parse(f.map.get('bound')).state,old.state);
  assert.deepEqual(final.root.financialHistory,original.shared.financialHistory);
  assert.equal(f.map.get('source'),f.source);
  const damaged=JSON.parse(f.map.get('bound'));
  damaged.state.personRows.careerGoals.alex.editorial.scenes.unknown={receiptId:'e1@0@960#work',at:10};
  f.map.set('bound',JSON.stringify(damaged));
  assert.equal(openIndependentStorageSession(storage,'source','bound',{...top,lease}).status,'locked');
});
