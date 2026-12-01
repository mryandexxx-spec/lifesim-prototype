/** Native shared household time phases. Actor execution is deliberately not
 * here: stock, deliveries, plant time and bill receipts belong to the home,
 * not to an arbitrary resident or an actor's number of simulation ticks. */
import {replenishKitchen} from './kitchen.js';
import {settleReadyMealDeliveries} from './ready-food.js';
import {settlePantryDeliveries} from './kitchen-market.js';
import {settleHomeDeliveries} from './marketplace-home.js';
import {advanceGardens} from './gardening.js';
import {progressHouseholdBills} from './household-bills.js';

export function beginHouseholdStockTime(root){
 replenishKitchen(root.kitchen,root.minutes);
}
export function settleHouseholdStockTime(root){
 replenishKitchen(root.kitchen,root.minutes);
 settleReadyMealDeliveries(root);
 settlePantryDeliveries(root);
 settleHomeDeliveries(root);
}
export function settleHouseholdGardenTime(root){
 advanceGardens(root.world.outdoors,root.minutes);
}
export function settleHouseholdBillTime(root,before){
 return progressHouseholdBills(root,before,root.minutes);
}
