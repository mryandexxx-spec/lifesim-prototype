import assert from 'node:assert/strict';
import {compare} from './ls-14-reputation-b-model.mjs';
import {webkit} from 'playwright';
import {newHousehold,setHouseholdAutonomy,loadHousehold} from '../src/household.js';
import {startConversation,arriveSocial,chooseSocialLine,finishSocialConversation,cancelSocial} from '../src/relationships.js';
import {getPair} from '../src/social-graph.js';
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
