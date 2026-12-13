import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {newSocialGraph,applySocialEvent,restoreSocialGraph,markAcquainted,getPair,setLifeStage} from '../src/social-graph.js';
import {settleReputationReports,REPUTATION_TTL} from '../src/reputation.js';
import {discoverPreference} from '../src/social-compatibility.js';
import {observeSocialCue} from '../src/social-boundaries.js';
import {createProfile} from '../src/trait-catalog.js';
import {assertCanonicalSocialGraph} from '../src/city/social-graph-inverse.js';
import {assertNativeSocialOriginFloor} from '../src/city/social-lineage.js';
import {restoreCityOwnerState,projectCityOwnerLayouts} from '../src/city/city3-owner-state.js';
import {validateCompactOwnerCheckpointBytes} from '../src/independent-migration-stage.js';
import {snapshotIndependentHousehold} from '../src/resident-registry.js';
import {nativeSocialOracle,topology} from './world-04-social-lineage-fixture.mjs';
const copy=x=>JSON.parse(JSON.stringify(x)),hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const ok=x=>{assert.equal(x?.ok,true,x?.reason);return x;};
const report={qualification:'SHARED_GRAPH_BOUNDARY_AND_POLICY_ONLY',nativeTicks:0,graphIssues:0,sharedChecks:0,directGraphRestores:0,floorChecks:0,cases:[],policy:[]};
const save=()=>{if(process.env.WORLD_L1B_S2A_RECEIPTS)writeFileSync(process.env.WORLD_L1B_S2A_RECEIPTS,JSON.stringify(report,null,2));};
function issue(g,a,b,type='gift.accepted',extra={}){
 const event={actorId:a,targetId:b,type,at:480,...extra},receipt=applySocialEvent(g,event);report.graphIssues++;
 if(!receipt||report.graphIssues>2060){report.failure??={stage:'native-graph-issue',event,receipt,graph:g};save();assert.fail('native graph issue/cap');}
 if(report.graphIssues%256===0)save();return receipt;
}
function native(g,now=480,allowed=g.persons){report.directGraphRestores++;return restoreSocialGraph(copy(g),g.persons,null,{now,allowed});}
function shared(g,now=480,allowed=g.persons){report.sharedChecks++;return assertCanonicalSocialGraph(g,now,allowed);}
function floor(layout){report.floorChecks++;return assertNativeSocialOriginFloor(layout,100);}
const rows=g=>Object.values(g.reputation?.byPair??{}).flat();
function merge(a,b){
 const g=newSocialGraph([...a.persons,...b.persons]);g.nextSeq=Math.max(a.nextSeq,b.nextSeq);
 Object.assign(g.pairs,copy(a.pairs),copy(b.pairs));Object.assign(g.lifeStages,copy(a.lifeStages),copy(b.lifeStages));
 g.familyLinks=[...copy(a.familyLinks),...copy(b.familyLinks)];
 if(a.reputation||b.reputation)g.reputation={schema:1,byPair:{...copy(a.reputation?.byPair??{}),...copy(b.reputation?.byPair??{})}};
 return g;
}
function reverseMaps(g){const x=copy(g);x.pairs=Object.fromEntries(Object.entries(x.pairs).reverse());if(x.reputation)x.reputation.byPair=Object.fromEntries(Object.entries(x.reputation.byPair).reverse());return x;}
function run(label,body){try{body();save();}catch(e){report.failure??={stage:label,message:e.message};save();throw e;}}

test('WORLD-04 S2a actual shared graph inverse keeps 2048 facts and rejects native cap loss in both map orders',()=>run('cap',()=>{
 const a=newSocialGraph(Array.from({length:46},(_,i)=>'scopeA'+i)),b=newSocialGraph(Array.from({length:46},(_,i)=>'scopeB'+i));
 const worklist=g=>g.persons.flatMap((x,i)=>g.persons.slice(i+1).map(y=>[x,y]));
 const wa=worklist(a),wb=worklist(b);assert.equal(wa.length,1035);
 for(const [x,y]of wa)issue(a,x,y);b.nextSeq=a.nextSeq;
 for(const [x,y]of wb.slice(0,1013))issue(b,x,y);
 shared(a);shared(b);assert.equal(rows(a).length,1035);assert.equal(rows(b).length,1013);
 const before=merge(a,b),rawBefore=JSON.stringify(before);report.cap={before,worklistHash:hash([wa,wb]),extraPair:wb[1013]};save();
 assert.equal(rows(before).length,2048);shared(before);shared(reverseMaps(before));assert.equal(JSON.stringify(before),rawBefore);
 issue(b,...wb[1013]);shared(b);const over=merge(a,b),rawOver=JSON.stringify(over);report.cap.over=over;save();
 assert.equal(rows(over).length,2049);
 assert.throws(()=>shared(over),/city3-social-combined-inverse/);
 const reverse=reverseMaps(over);assert.throws(()=>shared(reverse),/city3-social-combined-inverse/);
 const restored=native(over),restoredReverse=native(reverse);report.cap.restored=restored;
 assert.equal(rows(restored).length,2048);assert.deepEqual(restoredReverse,restored);
 assert.equal(JSON.stringify(over),rawOver);
 const retained=new Set(rows(restored).map(r=>r[0])),lost=rows(over).filter(r=>!retained.has(r[0]));assert.equal(lost.length,1);
 report.cases.push({label:'native-global-cap',beforeRows:2048,overRows:2049,lost,inputsUnchanged:true});
}));

test('WORLD-04 S2a actual shared inverse distinguishes TTL expiry and explicit history visibility from graph transport',()=>run('ttl-scope',()=>{
 const ttl=newSocialGraph(['ttlA','ttlB']);issue(ttl,...ttl.persons);const rawTTL=JSON.stringify(ttl);
 shared(ttl,480+REPUTATION_TTL-1e-7);assert.throws(()=>shared(ttl,480+REPUTATION_TTL),/city3-social-combined-inverse/);
 const expired=native(ttl,480+REPUTATION_TTL);assert.equal(expired.reputation,undefined);assert.equal(JSON.stringify(ttl),rawTTL);
 const g=newSocialGraph(['knownA','waitingB','graphC']);g.nextSeq=100;
 issue(g,'knownA','waitingB');issue(g,'knownA','graphC');const rawScope=JSON.stringify(g);shared(g);
 const excluded=[];
 for(const [missing,allowed]of [['waitingB',['knownA','graphC']],['graphC',['knownA','waitingB']]]){
  assert.throws(()=>shared(g,480,allowed),/city3-social-combined-inverse/);
  const restored=native(g,480,allowed);assert.equal(Object.keys(restored.reputation.byPair).length,1);
  assert.equal(restored.reputation.byPair[JSON.stringify([missing,'knownA'])],undefined);assert.deepEqual(restored.persons,g.persons);
  excluded.push({missing,allowed,restored});
 }
 assert.equal(JSON.stringify(g),rawScope);
 report.cases.push({label:'ttl-and-allowed',ttl,expired,graph:g,excluded,scope:'Synthetic graph IDs; NOT household evidence or admission'});
}));

function templates(){
 report.templates={};
 const conv=newSocialGraph(['policyA','policyB']);conv.nextSeq=100;report.templates.conv=conv;
 const r=issue(conv,...conv.persons,'conversation.talk',{dialogueActs:['daily.news']}),p=getPair(conv,...conv.persons);
 assert.ok(discoverPreference(p,r,...conv.persons,createProfile(['temperament.calm','habits.neat']),'music'));
 assert.ok(observeSocialCue(p,r,...conv.persons,'support.listen',true));assert.equal(conv.nextSeq,101);shared(conv);
 const comm=newSocialGraph(['commA','commB']);comm.nextSeq=100;report.templates.comm=comm;assert.ok(markAcquainted(comm,...comm.persons,480));
 issue(comm,'commB','commA','boundary.space');issue(comm,...comm.persons,'expectation.space');
 issue(comm,...comm.persons,'gift.refused');issue(comm,...comm.persons,'gift.refused');assert.equal(comm.nextSeq,104);shared(comm);
 const rep=newSocialGraph(['repA','repB','repC']);rep.nextSeq=100;report.templates.rep=rep;
 const origin=issue(rep,'repA','repB');assert.ok(markAcquainted(rep,'repC','repA',480));
 const delivery=issue(rep,'repB','repC','conversation.talk');assert.ok(settleReputationReports(rep,delivery,[{id:'gossip.rep.repA.'+origin.seq+'.gift.accepted',accepted:true}]));
 assert.equal(rep.nextSeq,102);shared(rep);
 return {conv,comm,rep};
}
test('WORLD-04 S2a social floor policy covers native reference paths without claiming sparse metadata is gameplay',()=>run('floor-policy',()=>{
 const t=templates();report.templates=t;save();
 const wrap=g=>({shared:{socialGraph:copy(g)}}),pair=l=>Object.values(l.shared.socialGraph.pairs)[0];
 const bare=()=>{const x={shared:{socialGraph:newSocialGraph([])}};x.shared.socialGraph.nextSeq=1000;return x;};
 const cases=[];
 const add=(label,build,change,nativePositive=false)=>cases.push({label,build,change,nativePositive});
 add('receipt',()=>wrap(t.conv),l=>pair(l).events[0].seq=1,true);
 add('cause-reference-policy-fragment',()=>{const l=wrap(t.conv);pair(l).events[0].causeSeq=100;return l;},l=>pair(l).events[0].causeSeq=1);
 add('episode',()=>wrap(t.conv),l=>pair(l).episodes.policyA[0].seq=1,true);
 add('knowledge',()=>wrap(t.conv),l=>pair(l).knowledge.policyA[0].seq=1,true);
 add('cue',()=>wrap(t.conv),l=>pair(l).cues.policyA[0].lastSeq=1,true);
 add('dialogue',()=>wrap(t.conv),l=>pair(l).dialogueRecent['daily.news'].seq=1,true);
 for(const lane of ['space','refusals'])add('communication-'+lane,()=>wrap(t.comm),l=>pair(l).communication[lane].commB.seq=1,true);
 add('communication-agreement',()=>wrap(t.comm),l=>pair(l).communication.agreement.seq=1,true);
 const repRow=(l,viewer)=>l.shared.socialGraph.reputation.byPair[JSON.stringify([viewer,'repA'])][0];
 add('direct-reputation-origin',()=>wrap(t.rep),l=>repRow(l,'repB')[0]=1,true);
 add('reported-origin',()=>wrap(t.rep),l=>repRow(l,'repC')[0]=1,true);
 add('reported-via-policy-only-ordering-invalid-negative',()=>wrap(t.rep),l=>repRow(l,'repC')[5]=1,true);
 add('reported-annotation',()=>wrap(t.rep),l=>getPair(l.shared.socialGraph,'repB','repC').events[0].reputationProof[0]='gossip.rep.repA.1.gift.accepted',true);
 for(const field of ['lifeStories','lifeChains'])add(field+'-cursor',()=>{const l=bare();l.shared[field]={socialThrough:100};return l;},l=>l.shared[field].socialThrough=1);
 add('family-cursor',()=>{const l=bare();l.shared.familyPlans={lastSocialSeq:100};return l;},l=>l.shared.familyPlans.lastSocialSeq=1);
 for(const lane of ['pending','completed-from','completed-to'])add('story-'+lane,()=>{const l=bare();l.shared.lifeStories={socialThrough:101,pending:[{proof:'social:100'}],completed:[{from:{proof:'social:100'},to:{proof:'social:101'}}]};return l;},l=>{
  const s=l.shared.lifeStories;if(lane==='pending')s.pending[0].proof='social:1';else s.completed[0][lane==='completed-from'?'from':'to'].proof='social:1';
 });
 for(const lane of ['active','completed'])add('chain-'+lane,()=>{const l=bare();l.shared.lifeChains={socialThrough:100,[lane]:[{steps:[{proof:'social:100'}]}]};return l;},l=>l.shared.lifeChains[lane][0].steps[0].proof='social:1');
 add('family-history-proof-fragment',()=>{const l=bare();l.shared.familyPlans={lastSocialSeq:100,history:[{proof:'social:100'}]};return l;},l=>l.shared.familyPlans.history[0].proof='social:1');
 add('family-tradition-fragment',()=>{const l=bare();l.shared.familyPlans={lastSocialSeq:100,traditions:[{source:'social',lastSeq:100}]};return l;},l=>l.shared.familyPlans.traditions[0].lastSeq=1);
 add('opportunity-decision-fragment',()=>{const l=bare();l.shared.lifeOpportunities={decisions:[{proof:'social:100'}]};return l;},l=>l.shared.lifeOpportunities.decisions[0].proof='social:1');
 add('opportunity-notice-fragment',()=>{const l=bare();l.shared.lifeOpportunities={notices:[{key:JSON.stringify(['intro','policyA','policyB','social:100'])}]};return l;},l=>l.shared.lifeOpportunities.notices[0].key=JSON.stringify(['intro','policyA','policyB','social:1']));
 add('biography-live-fragment',()=>{const l=bare();l.shared.lifeBiography={byResident:{policyA:{friendship:{proof:'social:100'}}}};return l;},l=>l.shared.lifeBiography.byResident.policyA.friendship.proof='social:1');
 add('recurring-live-fragment',()=>{const l=bare();l.shared.recurringTasks={byResident:{policyA:{day:{kind:'social',proofs:[{id:'social:100'}]}}}};return l;},l=>l.shared.recurringTasks.byResident.policyA.day.proofs[0].id='social:1');
 for(const field of ['biography','recurringTasks'])add('archive-'+field+'-policy-fragment',()=>{
  const l=bare();l.shared.characterLibrary={profilesById:{policyA:{lifeArchive:{rows:{biography:{friendship:{proof:'social:100'}},recurringTasks:{day:{kind:'social',proofs:[{id:'social:100'}]}}}}}}};return l;
 },l=>{const r=l.shared.characterLibrary.profilesById.policyA.lifeArchive.rows;if(field==='biography')r.biography.friendship.proof='social:1';else r.recurringTasks.day.proofs[0].id='social:1';});
 for(const c of cases){const positive=c.build(),negative=copy(positive);c.change(negative);report.policy.push({label:c.label,nativePositiveGraph:c.nativePositive,negativeWholeNativeValidity:'NOT_CLAIMED',positive,negative});save();floor(positive);assert.throws(()=>floor(negative),/city3-social-origin-floor/,c.label);}
 // Non-social sequence domains, absent/zero sentinels, IDs and actual native
 // pressureDay0 are positives. Sparse rows below are policy fragments only.
 const nonSocial=wrap(t.comm);nonSocial.shared.lifeStories={socialThrough:0};nonSocial.shared.lifeChains={socialThrough:0};
 nonSocial.shared.familyPlans={lastSocialSeq:0,nextMealSeq:2,traditions:[{source:'meal',lastSeq:1}],history:[{proof:'meal:1'}]};
 nonSocial.shared.actionQueues={nextSeq:1};nonSocial.shared.additionalSocial={seq:1};nonSocial.shared.careerSystem={nextEmploymentId:1};nonSocial.shared.financialHistory={nextId:1};floor(nonSocial);
 const names=newSocialGraph(['seq','causeSeq','lastSeq']);names.nextSeq=100;for(const id of names.persons)setLifeStage(names,id,'adult');shared(names);floor(wrap(names));floor(bare());
 report.cases.push({label:'floor-policy',paths:cases.length,nonSocial,names,scope:'Native graph positive templates plus explicitly sparse POLICY fragments; no whole LS completion/lifecycle claim'});
}));

test('WORLD-04 S2a recorded genuine City3 inputs invoke the same shared inverse without new household creation',()=>run('whole-wiring',()=>{
 const text=readFileSync(new URL('./fixtures/world-04-social-lineage-recorded.json',import.meta.url),'utf8'),f=JSON.parse(text);
 report.recordedInput={sha256:hash(text),provenance:f.provenance};save();
 assert.equal(f.provenance.artifactSha256,'4353be78ad5162f6c5884efa0f84fbe600ec78aa6d3d8439cb65247865fc88bb');
 assert.equal(hash(f.source),f.inputSeal.highSourceHash);assert.equal(hash(f.previousState),f.inputSeal.highCityStateHash);
 for(const o of f.owners){assert.equal(hash(o.bytes),o.inputHash);assert.deepEqual(JSON.parse(o.bytes).layout,o.layout);}
 const previous=ok(restoreCityOwnerState(f.selected,JSON.stringify(f.previousState),topology));
 const made=ok(projectCityOwnerLayouts(f.selected,JSON.stringify(f.previousState),f.currentLayouts,topology));
 assert.deepEqual(made.state,JSON.parse(f.currentStateBytes));assert.deepEqual(made.layouts,f.currentLayouts);
 const [a,b]=f.owners,root=nativeSocialOracle(b);root.socialGraph.nextSeq=100;
 issue(root.socialGraph,...b.ids,'gift.accepted',{token:'cas-social:1'});
 const layout=snapshotIndependentHousehold(root),raw=JSON.stringify({kind:'mob-independent-checkpoint',schema:1,layout});
 assert.deepEqual(ok(validateCompactOwnerCheckpointBytes(raw,{topology,address:b.address})).layout,layout);
 const candidate={...f.currentLayouts,[b.address.householdId]:layout};
 report.wiring={previousState:f.previousState,positiveState:made.state,positiveLayouts:made.layouts,collisionLayouts:candidate};save();
 const refused=projectCityOwnerLayouts(f.selected,JSON.stringify(f.previousState),candidate,topology);
 assert.equal(refused.ok,false);assert.equal(refused.reason,'city3-social-receipt-collision');
 assert.deepEqual(previous.state,f.previousState);assert.equal(hash(f.source),f.inputSeal.highSourceHash);
 assert.equal(report.graphIssues,2060);
 report.cases.push({label:'actual-shared-compose-wiring',refused,nativeRootReconstructions:1,newCASProfiles:0,newHouseholds:0,nativeTicks:0});
}));
