/** CAS-01.7: read-only same-dwelling N-person presentation; no new save schema. */
import {residentIdsForSimulation,savedAdditionalActor} from './resident-activity-runtime.js';
import {savedResidentActor,residentStorageIdentity,isIndependentSoloHousehold,activeResidentEntries} from './resident-registry.js';
import {pendingActions} from './action-queue.js';
import {residentWorkPhase,residentWorkStatus,residentAwayAtWork} from './career-work.js';
import {careerDefinition} from './career-catalog.js';
import {careerRankForContract} from './career-specializations.js';
import {spatialContext,residentAtHome} from './city/spatial-context.js';
import {spatialPositionToCity} from './city/spatial.js';
const LEGACY=Object.freeze({alex:'Алекс',mira:'Мира'});
const NEEDS=['hunger','energy','hygiene','fun','social','bladder'];
const finite=n=>Number.isFinite(n);
export const CAS_ACTIONS=Object.freeze([['fridge','Поесть'],['bed','Спать'],['shower','Душ'],['toilet','Туалет'],['sofa','Отдых'],['tv','ТВ'],['seat','Посидеть на стуле'],['lamp','Переключить свет'],['prep','Осмотреть рабочую поверхность'],['wash','Вымыть посуду'],['dresser','Осмотреть комод'],['wardrobe','Разобрать гардероб']]);
export function validHudSelection(root,id){return residentIdsForSimulation(root).includes(id);}
export function effectiveHudSelection(root,id){return validHudSelection(root,id)?id:validHudSelection(root,root?.selectedSim)?root.selectedSim:residentIdsForSimulation(root)[0]??null;}
export function residentDisplayName(root,id){
 if(!validHudSelection(root,id))return null;
 return residentStorageIdentity(root,id)?.firstName??null;
}
export function residentScenePose(root,id){
 if(!validHudSelection(root,id)||!isIndependentSoloHousehold(root)&&Object.hasOwn(LEGACY,id)||residentAwayAtWork(root,id))return null;
 const a=savedAdditionalActor(root,id);
 return residentRenderPoint(root,id,a?.position);
}
export function residentRoster(root,selectedId){
 const selected=effectiveHudSelection(root,selectedId);
 return residentIdsForSimulation(root).map(id=>{
  const actor=savedResidentActor(root,id);
  const contract=root.careerSystem?.byResident?.[id]||null;
  const career=contract?careerDefinition(contract.careerId):null;
  const work=residentWorkStatus(root,id);
  const needs=Object.fromEntries(NEEDS.map(key=>[key,finite(actor?.needs?.[key])?Math.max(0,Math.min(100,Math.round(actor.needs[key]))):0]));
  const priority=NEEDS.reduce((a,b)=>needs[b]<needs[a]?b:a,NEEDS[0]);
  return Object.freeze({id,name:residentDisplayName(root,id),selected:id===selected,
   legacy:Object.hasOwn(LEGACY,id),away:residentAwayAtWork(root,id),
   workPhase:residentWorkPhase(root,id),workLabel:work?.label||'',
   career:career?.title||null,rank:contract?careerRankForContract(contract)?.title||null:null,
   needs,priorityNeed:priority,priorityValue:needs[priority],
   queued:pendingActions(root.actionQueues,id).length});
 });
}

/** Update the existing picker buttons from canonical presence only. No selection,
 * camera, focus, queue or save changes; unchanged attributes are not rewritten.
 * Called by the existing HUD cadence, including when a non-selected resident
 * returns (additional adults finish inside the simulation tick).
 */
export function syncResidentPickerWorkStatus(root,buttonFor){
 for(const id of residentIdsForSimulation(root)){
  const button=buttonFor(id);
  if(!button)continue;
  const away=residentAwayAtWork(root,id);
  const value=String(away);
  const label='Выбрать '+residentDisplayName(root,id)+(away?' · на работе':'');
  if(button.dataset.away!==value)button.dataset.away=value;
  if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
 }
}


/** Read-only actual scene occupants. A saved but unhoused or neighboring
 * person is never an editor collider, door trigger or light sensor. Away
 * workers retain a HUD row, not a physical scene occupant. */
export function residentSceneOccupants(root){
 return activeResidentEntries(root).filter(([id,a])=>residentAtHome(root,id)&&!residentAwayAtWork(root,id)&&
   finite(a.position?.x)&&finite(a.position?.z)).map(([id,a])=>({id,x:a.position.x,z:a.position.z}));
}

/** Renderer city frame, not the home-only collision/interaction projection. */
export function residentRenderPoint(root,id,p=savedResidentActor(root,id)?.position){
 if(!finite(p?.x)||!finite(p?.z))return null;
 const s=spatialContext(root);
 if(!s)return {x:p.x,z:p.z};
 const a=savedResidentActor(root,id),r=a&&spatialPositionToCity(s,a.place,{x:p.x,z:p.z});
 return r?.ok?r.point:null;
}
