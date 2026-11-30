import test from 'node:test';
import assert from 'node:assert/strict';
import {newSocialGraph,markAcquainted,getPair,applySocialEvent,observePairViews,availableSocialActions,restoreSocialGraph,setLifeStage} from '../src/social-graph.js';
import {relationshipContext,relationshipFacts,relationshipPanelModel} from '../src/relationship-context.js';
const ids=['alex','mira','resident_3','resident_4'],a=ids[2],b=ids[3];
const setup=()=>{const g=newSocialGraph(ids);for(const id of ids)setLifeStage(g,id,'adult');return g;};
const clone=x=>JSON.parse(JSON.stringify(x));
test('LS07 read model is directional, sparse, no hidden partner feelings or graph mutation',()=>{
 const g=setup();const before=JSON.stringify(g);
 const unknown=relationshipContext(g,a,b,480);
 assert.equal(unknown.met,false);assert.equal(unknown.friendship.label,'Незнакомы');assert.deepEqual(unknown.episodes,[]);
 assert.equal(relationshipContext(g,a,a,480),null);assert.equal(relationshipContext(g,a,'ghost',480),null);
 assert.equal(relationshipContext(g,a,b,NaN),null);assert.equal(JSON.stringify(g),before);
 markAcquainted(g,a,b,480);
 const p=getPair(g,a,b);p.romance.views[a].attraction=40;p.romance.views[b].attraction=0;
 const snapshot=JSON.stringify(g),one=relationshipContext(g,a,b,480),two=relationshipContext(g,b,a,480);
 assert.equal(one.romance.ownInterest,'interested');assert.equal(two.romance.ownInterest,'unclear');
 assert.equal(one.romance.status,'none');assert.equal(two.romance.status,'none');
 assert.equal(Object.hasOwn(one.romance,'partnerInterest'),false);
 assert.deepEqual(one.actions,availableSocialActions(g,a,b,480));
 one.actions[0].enabled=false;
 assert.equal(JSON.stringify(g),snapshot);
});
test('LS07 native settled history, existing dynamics and restoration stay pair-specific',()=>{
 const g=setup();markAcquainted(g,a,b,480);
 const views={ [a]:{friendship:90,trust:90,tension:0},[b]:{friendship:90,trust:90,tension:0}};
 for(const [type,at] of [['talk',480],['friend.tease',1920],['leisure.accepted',3360],['friend.confide',4800]])
  assert.ok(applySocialEvent(g,{actorId:a,targetId:b,type,at},{observedViews:views}));
 const now=4800,before=JSON.stringify(g),c=relationshipContext(g,a,b,now);
 assert.equal(c.friendship.status,'friends');assert.ok(c.episodes.length);
 assert.equal(relationshipContext(g,a,'alex',now).met,false);
 assert.deepEqual(relationshipContext(restoreSocialGraph(clone(g),ids),a,b,now),c);
 assert.equal(JSON.stringify(g),before);
 assert.equal(relationshipFacts(g,a,b,479).met,false);
});
test('LS07 shares existing facts and native eligibility, no fabricated romantic commitment',()=>{
 const g=setup();markAcquainted(g,a,b,480);
 const p=getPair(g,a,b);p.friendship='close';
 assert.deepEqual(relationshipFacts(g,a,b,480),{met:true,close:true,committed:false});
 p.romance.bond={status:'dating',since:900,ex:false,lastEndedAt:null};
 assert.equal(relationshipFacts(g,a,b,480).committed,false);
 assert.equal(relationshipFacts(g,a,b,900).committed,true);
 setLifeStage(g,b,'teen');
 assert.equal(relationshipContext(g,a,b,900).actions.find(x=>x.id==='romance.flirt').enabled,false);
});

test('LS07 common card filters suggestions by actual adapter availability and never allocates a new pair',()=>{
 const g=setup();markAcquainted(g,a,b,480);
 const p=getPair(g,a,b);p.romance.views[a].attraction=40;
 observePairViews(g,a,b,{[a]:{friendship:85,trust:85,tension:0},[b]:{friendship:85,trust:85,tension:0}});
 const all=relationshipPanelModel(g,a,b,480);
 assert.ok(all.suggestions.some(s=>s.actionId==='romance.flirt'));
 const before=JSON.stringify(g),limited=relationshipPanelModel(g,a,b,480,[]);
 assert.deepEqual(limited.actions,[]);assert.ok(!limited.suggestions.some(s=>s.actionId==='romance.flirt'));
 assert.equal(JSON.stringify(g),before);
 assert.equal(relationshipPanelModel(g,a,'ghost',480,[]),null);
});
