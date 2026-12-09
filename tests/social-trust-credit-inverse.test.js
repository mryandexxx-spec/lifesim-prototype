import test from 'node:test';
import assert from 'node:assert/strict';
import {newSocialGraph,applySocialEvent,restoreSocialGraph,getPair,markAcquainted,observePairViews,setLifeStage} from '../src/social-graph.js';
import {setRomancePreference} from '../src/romance.js';
const copy=x=>JSON.parse(JSON.stringify(x));
function issue(g,a,b,type,at,options={},extra={}){const receipt=applySocialEvent(g,{actorId:a,targetId:b,type,at,...extra},options);assert.ok(receipt,type);return receipt;}
function exact(g,now){assert.deepEqual(restoreSocialGraph(copy(g),g.persons,null,{now}),g);}
function committed(withoutCredit=false){
 const g=newSocialGraph(['alex','mira','iris']),rich={friendship:92,trust:91,tension:0};
 for(const id of g.persons)assert.ok(setLifeStage(g,id,'adult'));
 for(const [a,b] of [['alex','mira'],['alex','iris']]){assert.ok(markAcquainted(g,a,b,1000));assert.ok(observePairViews(g,a,b,{[a]:rich,[b]:rich}));}
 for(const [a,b,type,at] of [['alex','mira','romance.flirt',1200],['mira','alex','romance.flirt',1500],['alex','mira','romance.flirt',1700],['alex','mira','romance.confess',1800],['alex','mira','romance.date',2000]])issue(g,a,b,type,at,withoutCredit?{observedViews:{[a]:rich,[b]:rich}}:{});
 assert.equal(getPair(g,'alex','mira').romance.bond.status,'dating');assert.ok(setRomancePreference(g,'alex','mira','exclusivity','open'));
 exact(g,2000);return g;
}
test('Native trust credit expires after an actual next-day negative receipt without changing receipt history',()=>{
 const g=newSocialGraph(['alex','mira']),first=issue(g,'alex','mira','talk',1439),saved=copy(first);
 assert.deepEqual(getPair(g,'alex','mira').trustCredit,{conversation:0});exact(g,1439);
 const second=issue(g,'alex','mira','argue',1440),p=getPair(g,'alex','mira');
 assert.equal(Object.hasOwn(p,'trustCredit'),false);assert.equal(p.lastAt,1440);
 assert.deepEqual(p.ids.map(id=>p.views[id].trust),[43,39]);
 assert.deepEqual(p.events,[saved,second]);assert.equal(g.nextSeq,3);exact(g,1440);
});
test('Native trust credit preserves same-day rate limit and absent optional field',()=>{
 const g=newSocialGraph(['alex','mira']);issue(g,'alex','mira','talk',480);issue(g,'alex','mira','argue',500);
 const p=getPair(g,'alex','mira'),trust=Object.fromEntries(p.ids.map(id=>[id,p.views[id].trust]));
 assert.deepEqual(p.trustCredit,{conversation:0});issue(g,'alex','mira','talk',600);
 assert.deepEqual(Object.fromEntries(p.ids.map(id=>[id,p.views[id].trust])),trust);
 assert.deepEqual(p.trustCredit,{conversation:0});exact(g,600);
 const none=newSocialGraph(['resident_3','resident_4']);issue(none,'resident_3','resident_4','argue',1500);
 assert.equal(Object.hasOwn(getPair(none,'resident_3','resident_4'),'trustCredit'),false);exact(none,1500);
});
test('Native trust credit normalizes observed-views path without applying extra trust arithmetic',()=>{
 for(const at of [500,1440]){
  const g=newSocialGraph(['alex','mira']);issue(g,'alex','mira','talk',480);
  const observed={alex:{friendship:18,trust:23,tension:40},mira:{friendship:20,trust:29,tension:42}};
  issue(g,'alex','mira','argue',at,{observedViews:observed});const p=getPair(g,'alex','mira');
  assert.deepEqual(p.views,observed);assert.equal(Object.hasOwn(p,'trustCredit'),at===500);exact(g,at);
 }

});
test('Native witnessed jealousy clears expired original-pair credit and retains both actual allocations in cold inverse',()=>{
 const g=committed(),p=getPair(g,'alex','mira');assert.deepEqual(p.trustCredit,{affection:1,commitment:1});
 const old=copy(p.events),before=g.nextSeq,source=issue(g,'alex','iris','romance.flirt',3200,{}, {witnessIds:['mira']});
 const jealousy=p.events.at(-1);assert.equal(jealousy.type,'romance.jealousy');assert.equal(jealousy.causeSeq,source.seq);
 assert.equal(source.seq,before);assert.equal(jealousy.seq,before+1);assert.equal(g.nextSeq,before+2);
 assert.deepEqual(p.events.slice(0,-1),old);assert.equal(p.lastAt,3200);assert.equal(Object.hasOwn(p,'trustCredit'),false);exact(g,3200);
 const absent=committed(true);assert.equal(Object.hasOwn(getPair(absent,'alex','mira'),'trustCredit'),false);
 issue(absent,'alex','iris','romance.flirt',3200,{}, {witnessIds:['mira']});
 assert.equal(Object.hasOwn(getPair(absent,'alex','mira'),'trustCredit'),false);exact(absent,3200);
});
test('Native derived jealousy uses resulting pair lastAt when source event arrives out of order',()=>{
 const g=committed();issue(g,'alex','mira','talk',4400);const p=getPair(g,'alex','mira');
 assert.deepEqual(p.trustCredit,{conversation:3});exact(g,4400);
 const source=issue(g,'alex','iris','romance.flirt',3200,{}, {witnessIds:['mira']});
 assert.equal(p.events.at(-1).causeSeq,source.seq);assert.equal(p.lastAt,4400);
 assert.deepEqual(p.trustCredit,{conversation:3});exact(g,4400);
});

test('Native zero-credit day transition preserves scores and future daily allowance; refused events remain no-ops',()=>{
 for(const type of ['phone.call','sports.disagree']){
  const g=newSocialGraph(['alex','mira']);issue(g,'alex','mira','talk',1439);
  const before=Object.fromEntries(getPair(g,'alex','mira').ids.map(id=>[id,getPair(g,'alex','mira').views[id].trust]));
  issue(g,'alex','mira',type,1440);const p=getPair(g,'alex','mira');
  assert.equal(Object.hasOwn(p,'trustCredit'),false);
  assert.deepEqual(Object.fromEntries(p.ids.map(id=>[id,p.views[id].trust])),before);exact(g,1440);
  issue(g,'alex','mira','talk',1441);const after=Object.fromEntries(p.ids.map(id=>[id,p.views[id].trust]));
  for(const id of p.ids)assert.equal(after[id],before[id]+3);
  issue(g,'alex','mira','talk',1442);assert.deepEqual(Object.fromEntries(p.ids.map(id=>[id,p.views[id].trust])),after);
  assert.deepEqual(p.trustCredit,{conversation:1});exact(g,1442);
 }
 const g=newSocialGraph(['alex','mira']);issue(g,'alex','mira','talk',480,{}, {token:'cas-social:1'});
 const source=JSON.stringify(g);
 assert.equal(applySocialEvent(g,{actorId:'alex',targetId:'mira',type:'talk',at:1440,token:'cas-social:1'}),null);
 assert.equal(JSON.stringify(g),source);
 assert.equal(applySocialEvent(g,{actorId:'alex',targetId:'alex',type:'talk',at:1440}),null);assert.equal(JSON.stringify(g),source);
 const absent=newSocialGraph(['resident_3','resident_4']);issue(absent,...absent.persons,'sports.disagree',1440);
 assert.equal(Object.hasOwn(getPair(absent,...absent.persons),'trustCredit'),false);exact(absent,1440);
});
