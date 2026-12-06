/** Disposable GFX-09 fixtures, adapted from the qualified GFX-05 color lab.
 * Uses the unchanged canonical loaders and strict checkpoint migration gate.
 * No real owner save is read or rewritten by this module.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {newHousehold,loadHousehold,setHouseholdAutonomy} from '../src/household.js';
import {createProfile} from '../src/trait-catalog.js';
import {restoreMind} from '../src/psychology.js';
import {proposeCharacterCreation} from '../src/character-library.js';
import {proposeResidentAdmission} from '../src/a5-admission.mjs';
import {prepareIndependentCheckpointMigration} from '../src/independent-migration-stage.js';
import {residentIdsForSimulation} from '../src/resident-activity-runtime.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {previewOutdoorFeatureEdit,commitOutdoorFeatureEdit} from '../src/outdoor-proposals.js';
import {SAVE_KEY} from '../src/simulation.js';
import {UI_TOUR_STORAGE_KEY} from '../src/ui-onboarding.js';

const copy=value=>JSON.parse(JSON.stringify(value));
const sha=value=>createHash('sha256').update(value).digest('hex');

export function gfx09Fixture(count,minutes){
  assert.ok(count===2||count===4,'bounded representative resident count');
  assert.ok(minutes===60||minutes===720,'declared day/night fixture time');
  let root=loadHousehold(copy(newHousehold('2026-11-21')));
  root.minutes=minutes;root.otherSim.minutes=minutes;root.shop.credits=30000;
  setHouseholdAutonomy(root,false);
  const poolStart=outdoorCellAt(18.25,8.25);
  root.world.outdoors={...root.world.outdoors,revision:1,pools:[{poolId:'pool-1',
    cells:Array.from({length:16},(_,i)=>poolStart+Math.floor(i/4)*64+i%4).sort((a,b)=>a-b)}],
    poolFixtures:[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:poolStart,side:'west',purchasePriceCredits:120}],
    nextPoolId:2,nextFixtureId:2,poolTxnSeq:1};
  for(const [itemId,x,z] of [['garden.herb.mint',19,11],['garden.bench',18,-8]]){
    const proposal=previewOutdoorFeatureEdit(root,{operation:'place',itemId,pose:{x,z,yaw:0}});
    assert.ok(proposal.ok,proposal.reason);
    const result=commitOutdoorFeatureEdit(root,proposal);assert.ok(result.ok,result.reason);root=result.root;
  }
  const ids=[];
  if(count===4)for(const [sex,outfitId,firstName] of [
    ['female','female_casualsuit02','Вера'],['male','male_worksuit01','Леон']]){
    const created=proposeCharacterCreation(root,{identity:{firstName,lastName:'Тест',lifeStage:'adult'},
      personality:createProfile(['temperament.calm','habits.neat']),aspirationId:'career',
      appearance:{sex,axes:[0,0,0],outfitId}},loadHousehold);
    assert.ok(created.ok,created.reason);
    const admitted=proposeResidentAdmission(created.root,created.id);
    assert.ok(admitted.ok,admitted.reason);root=admitted.root;ids.push(created.id);
  }
  setHouseholdAutonomy(root,false);root=loadHousehold(copy(root));
  // Only fresh synthetic wishes are adjusted when 01:00 precedes their
  // default 08:00 creation time. The unchanged strict save validator follows.
  for(const id of ids){
    const actor=root.population.residentsById[id].actor;
    assert.equal(actor.minutes,minutes,'fixture resident clock');
    if(actor.mind.wish.since>minutes||actor.mind.wish.until<=minutes){
      const shadow=copy(actor);restoreMind(actor.mind,shadow);actor.mind.wish=shadow.mind.wish;
    }
    assert.ok(actor.mind.wish.since<=minutes&&actor.mind.wish.until>minutes,'canonical synthetic wish');
  }
  root=loadHousehold(copy(root));
  assert.deepEqual(copy(loadHousehold(copy(root))),copy(root),'exact canonical fixture round trip');
  const raw=JSON.stringify(root),prepared=prepareIndependentCheckpointMigration(raw);
  assert.ok(prepared.ok,count+' residents at '+minutes+': '+prepared.reason);
  assert.deepEqual(residentIdsForSimulation(prepared.root),['alex','mira',...ids]);
  return {key:SAVE_KEY,tour:UI_TOUR_STORAGE_KEY,raw,ids,hash:sha(raw),requestedMinutes:minutes,count};
}

