import assert from 'node:assert/strict';
import {compare,Sparse,restoreSparse} from './ls-14-reputation-b-model.mjs';
import {webkit} from 'playwright';
import {newHousehold,setHouseholdAutonomy,loadHousehold,getActor,tickHousehold} from '../src/household.js';
import {startConversation,arriveSocial,chooseSocialLine,finishSocialConversation,cancelSocial} from '../src/relationships.js';
import {getPair,applySocialEvent,learnSocialPreference,markAcquainted,observePairViews} from '../src/social-graph.js';
import {newGame} from '../src/simulation.js';
import {queueAddressedConversation,finishAddressedConversation,cancelAddressedSocial} from '../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
import {conversationOptions} from '../src/conversation-engine.js';
const clone=x=>JSON.parse(JSON.stringify(x));
function four(){
 let root=newHousehold();const extra=id=>({id,identity:{firstName:id,lastName:'Test',lifeStage:'adult'},actor:newGame()});
 const ids=['alex','mira','resident_3','resident_4'];root.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:extra('resident_3'),resident_4:extra('resident_4')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};root=loadHousehold(clone(root));setHouseholdAutonomy(root,false);root.paused=false;
 for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
 const a={x,z},b={x:x+1.05,z};if(!isWalkable(a.x,a.z,root.world)||!isWalkable(b.x,b.z,root.world)||!isClearLine(a,b,root.world)||!findPath(a,b,root.world)||['alex','mira'].some(id=>[a,b].some(v=>Math.hypot(v.x-getActor(root,id).position.x,v.z-getActor(root,id).position.z)<1.2)))continue;
 getActor(root,'resident_3').position=a;getActor(root,'resident_4').position=b;return root;
 }assert.fail('no physical spot');
}
function addressed(cancel){
 let root=four(),speaker='resident_3',listener='resident_4',subject='alex',model=new Sparse();
 const origin=applySocialEvent(root.socialGraph,{actorId:subject,targetId:speaker,type:'gift.accepted',at:root.minutes});assert.ok(model.direct(root.socialGraph,origin,root.minutes));
 markAcquainted(root.socialGraph,listener,subject,root.minutes);
 markAcquainted(root.socialGraph,speaker,listener,root.minutes);
 assert.ok(observePairViews(root.socialGraph,speaker,listener,{[speaker]:{friendship:90,trust:90,tension:0},[listener]:{friendship:90,trust:90,tension:0}}));
 // The current native evidence-gated gossip act is about preferences, not
 // reputation. Establish real preference discovery through a native receipt.
 const discovery=applySocialEvent(root.socialGraph,{actorId:speaker,targetId:subject,type:'conversation.talk',at:root.minutes});
 const profile={...getActor(root,subject).personality,preferences:{likes:['music'],dislikes:[]}};
 assert.equal(learnSocialPreference(root.socialGraph,discovery,speaker,subject,profile,'music')?.stance,'likes');
 assert.ok(queueAddressedConversation(root,speaker,listener,'gossip'));tickHousehold(root,.1);
 assert.equal(root.additionalSocial?.phase,'using');
 const c=root.additionalSocial.conversation;
 assert.ok(conversationOptions(c,root).some(o=>o.id==='gossip.musicLikes'&&!o.locked),'native third-party evidence act');
 const seq=root.socialGraph.nextSeq;
 assert.ok(chooseSocialLine(root,'gossip.musicLikes')?.accepted,'native accepted response');
 assert.equal(root.socialGraph.nextSeq,seq);
 assert.equal(model.query(listener,subject,root.minutes),0);
 // Diagnostic sidecar selection, not an actual new reputation speech line.
 // Its payload is explicit; never infer a reputation report from music gossip.
 const report={speaker,listener,subject,origin:origin.seq};
 root=loadHousehold(clone(root));
 assert.equal(root.additionalSocial.conversation.turns[0].accepted,true);
 if(cancel){assert.ok(cancelAddressedSocial(root));assert.equal(root.socialGraph.nextSeq,seq);assert.equal(model.query(listener,subject,root.minutes),0);return;}
 assert.ok(finishAddressedConversation(root));assert.equal(root.socialGraph.nextSeq,seq+1);
 const receipt=getPair(root.socialGraph,speaker,listener).events.find(e=>e.seq===seq);assert.equal(receipt.type,'conversation.talk');
 assert.ok(!model.transfer(root.socialGraph,receipt,speaker,'mira',subject,origin.seq,true,root.minutes));
 assert.ok(model.transfer(root.socialGraph,receipt,report.speaker,report.listener,report.subject,report.origin,true,root.minutes));
 assert.ok(!model.transfer(root.socialGraph,receipt,speaker,listener,subject,origin.seq,true,root.minutes));
 const restored=restoreSparse(JSON.parse(model.save()),root.socialGraph,root.minutes);
 assert.equal(restored.query(listener,subject,root.minutes),model.query(listener,subject,root.minutes));
 assert.ok(restored.query(listener,subject,root.minutes)>0);assert.equal(restored.query('mira',subject,root.minutes),0);
}
addressed(true);addressed(false);
console.log('LS14_ADDRESSED_NATIVE_EVIDENCE_ACT_CANCEL_RELOAD PASS (experimental explicit report sidecar; actual reputation wording pending)');

const r=newHousehold();setHouseholdAutonomy(r,false);
function begin(root){assert.ok(startConversation(root,'alex',{x:-.2,z:1.85},'gossip'));assert.ok(arriveSocial(root));assert.ok(chooseSocialLine(root,'gossip.ask'));}
begin(r);let seq=r.socialGraph.nextSeq;assert.ok(cancelSocial(r));assert.equal(r.socialGraph.nextSeq,seq);
begin(r);const restored=loadHousehold(JSON.parse(JSON.stringify(r)));assert.ok(finishSocialConversation(restored));assert.equal(restored.socialGraph.nextSeq,seq+1);
assert.ok(getPair(restored.socialGraph,'alex','mira').events.some(e=>e.seq===seq));
console.log('NATIVE_GOSSIP_SETTLEMENT_CANCEL_RELOAD PASS (generic dialogue, not third-party report)');
const node=compare();console.log('LS14_NODE '+JSON.stringify(node));
const browser=await webkit.launch({headless:true});
try{const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true});await page.goto('http://127.0.0.1:8765/tests/ls-14-reputation-b-model.mjs');const result=await page.evaluate(async()=>{const {compare}=await import('/tests/ls-14-reputation-b-model.mjs');return compare();});console.log('LS14_WEBKIT '+JSON.stringify(result));assert.ok(result.oracleParity&&result.nativeReceiptEviction);assert.equal(result.typicalBytes,node.typicalBytes);}
finally{await browser.close();}
