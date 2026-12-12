/** LOT-D2c: read-only iPhone pool action availability and explanatory UX.
 * Enqueue remains in the existing persisted D2a action queue. This policy
 * never starts, pays for, or simulates a swimming action.
 */
import {poolHasExit} from './pool-equipment.js';
import {planPoolEntry,poolResident,poolHouseholdActors} from './pool-navigation.js';
import {MAX_ACTION_QUEUE} from './action-queue.js';
import {POOL_ACTIVITIES,poolProfile,poolThreshold,newPoolMode} from './pool-activities.js';
import {activityAdmission} from './pool-swim-runtime.js';

const STAGE_TEXT=Object.freeze({
  approaching:'Идёт к бассейну',waiting:'Ждёт свободную лестницу',
  entering:'Входит в воду',swimming:'Плавает',exiting:'Плывёт к выходу',
  recovering:'Безопасно выбирается из воды'
});

export function poolActionStatus(root,id,poolId,{actionId='swim',fixtureId=null,targetId=null}={}){
  const actor=poolResident(root,id);
  const pool=root?.world?.outdoors?.pools?.find(p=>p.poolId===poolId);
  const result=(available,reason='',info='')=>({available,reason,info});
  if(!actor)return result(false,'Персонаж не найден');
  if(!pool)return result(false,'Этот бассейн удалён');
  if(actor.action?.id==='swim'&&actor.action.poolId===poolId&&!newPoolMode(actionId))
    return result(false,'Персонаж уже плавает или идёт к этому бассейну');
  if(!poolHasExit(root.world.outdoors,poolId))
    return result(false,'Сначала установи лестницу или ступени для выхода');
  if(actionId!=='swim'&&actionId!=='jump'&&!newPoolMode(actionId))
    return result(false,'Неизвестное действие');
  if(actionId==='jump'&&!root.world.outdoors.poolFixtures?.some(f=>
    f.fixtureId===fixtureId&&f.poolId===poolId&&f.kind==='board'))
    return result(false,'Трамплин убран или перемещён');
  const min=poolThreshold(actionId);
  if(actor.needs.energy<min.energy)
    return result(false,'Мало сил: нужно не меньше '+min.energy);
  if(actor.needs.bladder<min.bladder)
    return result(false,'Сначала в туалет: потребность ниже '+min.bladder);
  if((root.actionQueues?.byResident?.[id]||[]).length>=MAX_ACTION_QUEUE)
    return result(false,'План заполнен: сначала освободи место');
  if(newPoolMode(actionId)){
    const plan=activityAdmission(root,id,{actionId,poolId,targetId},{preview:true});
    const reason={train:'Нужен свободный отрезок длиной от 3 м',float:'Нужно свободное место для головы и ног',
      rest:'У края нет свободного места для отдыха',chat:'Нужны готовый собеседник и два места со свободным выходом'};
    return result(Boolean(plan),plan?'':reason[actionId],POOL_ACTIVITIES[actionId].minutes+' мин в воде');
  }
  // Ignore temporary shared-ladder/slot reservations when offering a future
  // FIFO command: D2b will reserve only when the command actually starts.
  const plan=planPoolEntry(root.world,actor.position,poolId,{
    jump:actionId==='jump',fixtureId
  });
  if(!plan)return result(false,
    actionId==='jump'?'Нет безопасного прыжка или подхода к трамплину':
      'Нет безопасного подхода, свободного водного маршрута или выхода');
  const busy=poolHouseholdActors(root).some(([key,a])=>key!==id&&a.action?.id==='swim'&&a.action.poolId===poolId);
  return result(true,'',busy?'Вход занят: действие подождёт в общей очереди.':
    '45 игровых минут в воде · действия можно отменить в плане.');
}

/** Existing wish button issues one normal typed v1 FIFO command. */
export function poolWishCommand(root,id){
  const actor=poolResident(root,id);
  if(actor?.mind?.wish?.id!=='pool.swim')return null;
  for(const pool of root.world?.outdoors?.pools||[])
    if(poolActionStatus(root,id,pool.poolId).available)
      return {type:'pool',poolId:pool.poolId,actionId:'swim'};
  return null;
}
export function poolActivityLabel(action){
  if(action?.id!=='swim')return null;
  if(action.stage==='swimming'&&action.waterPair&&action.waitElapsed>0)return 'Ждёт собеседника в воде';
  const profile=poolProfile(action);
  const label=action.stage==='swimming'?profile.active:STAGE_TEXT[action.stage]||'Плавание';
  return action.stage==='swimming'
    ?label+' · '+Math.min(100,Math.round((action.waterElapsed||0)/profile.minutes*100))+'%'
    :label;
}
