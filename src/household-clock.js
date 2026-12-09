/** Native shared household time phases. Actor execution is deliberately not
 * here: stock, deliveries, plant time and bill receipts belong to the home,
 * not to an arbitrary resident or an actor's number of simulation ticks. */
import {replenishKitchen,restoreKitchen} from './kitchen.js';
import {settleReadyMealDeliveries} from './ready-food.js';
import {settlePantryDeliveries} from './kitchen-market.js';
import {settleHomeDeliveries,restoreHomeMarket} from './marketplace-home.js';
import {requireNativeEffectOwner} from './city/native-effect-owner.js';
import {hasOwnedRows} from './city/effect-address.js';
import {advanceGardens} from './gardening.js';
import {progressHouseholdBills} from './household-bills.js';
import {progressWorkNeeds} from './career-work-needs.js';
import {progressCareerWork,progressProtectedCareerWork,protectedCareerStepAllowed} from './career-work.js';
import {progressCareerRecruitment} from './career-recruitment.js';
import {advanceSportsWorld,sportsFixtures} from './sports-league.js';
import {readSportsNews} from './sports-fandom.js';
import {residentIdsForSimulation} from './resident-activity-runtime.js';

// The caller owns the admitted native household and one tick. Work care
// precedes shift settlement, then recruitment, all against the pre-tick
// interval. Neither this phase nor the sports phase owns the global clock.
export function beginHouseholdCareerTime(root,before,after){
 return careerTime(root,before,after,progressCareerWork);
}
/** Explicit detached protected-family phase, not installed scheduler wiring.
 * Reject the entire call before work-needs/recruitment can change anything.
 */
export function beginProtectedHouseholdCareerTime(root,before,after){
 if(arguments.length!==3||!protectedCareerStepAllowed(root,before,after))throw new TypeError('protected-career-scope');
 return careerTime(root,before,after,progressProtectedCareerWork);
}
function careerTime(root,before,after,work){
 progressWorkNeeds(root,before,after);
 return [...work(root,before,after),...progressCareerRecruitment(root,before,after)];
}

// The league advances once. Viewer reactions are person-owned effects of
// the already sampled TV interval, not another league advancement.
// Bound mode supplies its frozen admitted IDs; V1 resolves its native IDs
// at each completed match as before. No waiting or remote actor is admitted.
export function settleHouseholdSportsTime(root,before,minutes,watching,ids=null){
 const completed=advanceSportsWorld(root);
 applyHouseholdSportsResults(root,before,minutes,watching,completed,ids);
}
/** Local native reactions to this transaction's ordered completion packet.
 * The caller owns the common post-advance league and sampled watch interval.
 * This helper neither advances time nor grants owner/write/replay authority.
 */
export function applyHouseholdSportsResults(root,before,minutes,watching,completed,ids=null){
 if(!completed.length)return;
 const fixtures=new Map(sportsFixtures(root.sportsWorld).map(m=>[m.id,m]));
 for(const matchId of completed){
  const match=fixtures.get(matchId);if(!match)continue;
  for(const id of ids??residentIdsForSimulation(root)){
   const remaining=watching[id];
   if(remaining>0&&match.end>before&&match.end<=before+Math.min(minutes,remaining))
    readSportsNews(root,id,matchId);
  }
 }
}

/** Reject new ownership errors before career, stock or clock can change. */
export function prepareHouseholdEffectStep(root,ownerToken){
 if(requireNativeEffectOwner(root,ownerToken)===undefined)return;
 if(hasOwnedRows(root.kitchen?.deliveries)||hasOwnedRows(root.kitchen?.pantryDeliveries))
  restoreKitchen(root.kitchen);
 if(hasOwnedRows(root.homeMarket?.orders))restoreHomeMarket(root.homeMarket);
}

export function beginHouseholdStockTime(root){
 replenishKitchen(root.kitchen,root.minutes);
}
export function settleHouseholdStockTime(root,ownerToken=undefined){
 prepareHouseholdEffectStep(root,ownerToken);
 replenishKitchen(root.kitchen,root.minutes);
 settleReadyMealDeliveries(root,ownerToken);
 settlePantryDeliveries(root,ownerToken);
 settleHomeDeliveries(root,ownerToken);
}
export function settleHouseholdGardenTime(root){
 advanceGardens(root.world.outdoors,root.minutes);
}
export function settleHouseholdBillTime(root,before){
 return progressHouseholdBills(root,before,root.minutes);
}
