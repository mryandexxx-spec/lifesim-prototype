import test from 'node:test';
import assert from 'node:assert/strict';
import {newHousehold,loadHousehold,chooseResidentAction,setHouseholdAutonomy} from '../src/household.js';
import {activeResidentActor} from '../src/resident-registry.js';
import {furnitureActionApproach} from '../src/furniture-catalog.js';
import {findMarketPlacement,buyMarketItem,newFurnitureShop} from '../src/furniture-shop.js';
import {createFurnitureEditor} from '../src/furniture-editor.js';
import {storageExitElapsed,storageInspectionState} from '../src/storage-contact.mjs';
import {meshyFurnitureSpec} from '../src/meshy-furniture-policy.js';
import {commitV1OrdinaryPersonalStop} from '../src/resident-activity-runtime.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';
const copy=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 const root=newHousehold('2026-11-21');setHouseholdAutonomy(root,false);
 const pose=findMarketPlacement(root.world.furniture,root.shop,'dresser.reed');assert.ok(pose);
 const tx=buyMarketItem(root.world.furniture,root.shop,'dresser.reed',pose);assert.ok(tx.ok,tx.reason);
 root.world.furniture=tx.world;root.shop=tx.shop;
 assert.ok(chooseResidentAction(root,'dresser',false,'mira',tx.instanceId));
 const action=activeResidentActor(root,'mira').action;action.phase='using';action.elapsed=8;
 activeResidentActor(root,'mira').position=furnitureActionApproach(root.world,'dresser',tx.instanceId);
 return {root:loadHousehold(copy(root)),id:tx.instanceId,profile:meshyFurnitureSpec('dresser.reed').articulation};
}
test('B3 V1 owner stop persists safe cabinet release before live adoption; quota refuses without mutation',()=>{
 for(const fail of [true,false]){
  const {root,id,profile}=fixture(),actor=activeResidentActor(root,'mira'),action=actor.action,before=copy(root);
  const exit=storageExitElapsed(action,id,profile);assert.ok(exit>action.elapsed);
  let written,writes=0;
  const result=commitV1OrdinaryPersonalStop(root,'mira',action,next=>{writes++;written=copy(next);return {ok:!fail,reason:fail?'quota':undefined};},()=>assert.fail('confirmed adoption should not fence'));
  assert.equal(writes,1);assert.equal(result.ok,!fail);
  const expected=copy(before);expected.otherSim.action.elapsed=exit;
  assert.deepEqual(written,expected);
  assert.deepEqual(copy(root),fail?before:expected);
  if(!fail){assert.equal(actor.action,action);assert.equal(storageInspectionState(action,id,profile).phase,'closing');}
 }
});
test('B3 actual bound stop preserves cabinet release, immutable V1 lineage, quota retry and uncertainty fence',()=>{
 for(const fault of ['none','quota','after-throw']){
  const {root,id,profile}=fixture(),source=JSON.stringify(root),map=new Map([['source',source]]);let armed='none',writes=0;
  const storage={getItem:k=>map.get(k)??null,setItem(k,v){writes++;if(armed==='quota')throw Object.assign(Error('quota'),{name:'QuotaExceededError'});map.set(k,v);if(armed==='after-throw')throw Error('after write');}};
  const session=openIndependentStorageSession(storage,'source','bound');assert.equal(session.status,'ready',session.reason);assert.ok(session.write().ok);
  const live=session.root,actor=activeResidentActor(live,'mira'),action=actor.action,before=copy(live),prior=map.get('bound');
  assert.equal(action.id,'dresser');const exit=storageExitElapsed(action,id,profile);assert.ok(exit>action.elapsed);
  armed=fault;writes=0;
  assert.equal(session.stopOrdinaryPersonalAction(live,'alex',action).ok,false);
  assert.equal(session.stopOrdinaryPersonalAction(live,'mira',{...action}).ok,false);assert.equal(writes,0);
  const result=session.stopOrdinaryPersonalAction(live,'mira',action);assert.equal(writes,1);
  const expected=copy(before);expected.people.mira.actor.action.elapsed=exit;
  if(fault==='quota'){
   assert.equal(result.reason,'quota');assert.deepEqual(copy(live),before);assert.equal(map.get('bound'),prior);
   armed='none';assert.ok(session.stopOrdinaryPersonalAction(live,'mira',action).ok);assert.deepEqual(copy(live),expected);
  }else if(fault==='after-throw'){
   assert.equal(result.reason,'uncertain-write');assert.equal(session.locked,true);assert.deepEqual(copy(live),before);
   writes=0;assert.equal(session.stopOrdinaryPersonalAction(live,'mira',action).ok,false);assert.equal(writes,0);
  }else{assert.ok(result.ok,result.reason);assert.deepEqual(copy(live),expected);assert.equal(actor.action,action);}
  assert.equal(map.get('source'),source);
  const reopened=openIndependentStorageSession(storage,'source','bound');assert.equal(reopened.status,'ready',reopened.reason);assert.deepEqual(copy(reopened.root),expected);
 }
});
test('B3 both editor persistence APIs refuse mutations and history advance on failed confirmation',()=>{
 const {root}=fixture(),world=root.world.furniture,editor=createFurnitureEditor(world,newFurnitureShop()),item=world.instances.find(i=>i.prefabId==='dresser');
 const before=editor.state();let called=0;
 const pose={x:item.x+.25,z:item.z,yaw:item.yaw};
 const refused=editor.commit(item.instanceId,pose,{}, {beforeCommit:()=>{called++;return false;}});
 assert.equal(refused.reason,'save-failed');assert.equal(called,1);assert.deepEqual(editor.state(),before);
 const accepted=editor.commit(item.instanceId,pose,{}, {beforeCommit:()=>true});assert.ok(accepted.ok,accepted.reason);
 assert.ok(editor.matches(accepted.world,accepted.shop));assert.equal(editor.matches(accepted.world,{...accepted.shop,credits:0}),false);
 const changed=editor.state();assert.equal(editor.undo(()=>false).reason,'save-failed');assert.deepEqual(editor.state(),changed);
 assert.ok(editor.undo(()=>true).ok);assert.equal(editor.redo({beforeCommit:()=>false}).reason,'save-failed');
});
