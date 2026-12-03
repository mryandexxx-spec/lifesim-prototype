/** READ-P2: read-only observation of the current native session.
 * The compatibility descriptor describes the existing lot only; not city canon,
 * persistence, physical presence or authority over a second household.
 */
import {BUILD_LOT,BUILD_STEP} from '../construction.js';
import {DEFAULT_DWELLING_ID} from '../resident-membership.js';
import {isIndependentIntegratedHousehold,savedResidentActor} from '../resident-registry.js';
import {residentIdsForSimulation} from '../resident-activity-runtime.js';
import {createCityCatalog} from './catalog.js';
import {readLocalOwners} from './owner-read.js';

const fail=reason=>Object.freeze({ok:false,reason});
export function createLegacyLocalOwnerTopology(){
 const lotId='legacy-local-lot',districtId='legacy-local-district';
 const transform={x:0,z:0,yaw:0};
 const made=createCityCatalog({schema:1,cityId:'legacy-local-city',revision:1,
  districts:[{id:districtId,nameKey:'district.legacy-local',transform,available:true}],
  lots:[{id:lotId,districtId,addressKey:'address.legacy-local',kind:'residential',transform,
   bounds:{...BUILD_LOT},step:BUILD_STEP,available:true,manifestId:'legacy-local-home'}],
  portals:[],edges:[],legacyMappings:[{sourceSchema:1,lotId}]});
 if(!made.ok)return made;
 return Object.freeze({ok:true,catalog:made.catalog,mapping:Object.freeze({sourceSchema:1,
  dwellingId:DEFAULT_DWELLING_ID,householdId:'legacy-local-household',lotId})});
}

// Only the actual native lifecycle may adopt; the observer accepts no supplied
// root, context or handle. All current references are obtained synchronously
// from that same trusted closure. No snapshot or actor references retained.
export function createLiveOwnerReader(current){
 let adopted=null;
 const valid=s=>s?.ready===true&&s.root&&s.catalog&&s.mapping&&
  (s.session===null?!isIndependentIntegratedHousehold(s.root):
   isIndependentIntegratedHousehold(s.root)&&s.session?.status==='ready'&&s.session.locked===false&&s.session.root===s.root);
 function revoke(){adopted=null;}
 function adopt(){
  revoke();
  try{
   const s=current();if(!valid(s))return false;
   adopted={root:s.root,session:s.session,catalog:s.catalog,mapping:s.mapping};return true;
  }catch{return false;}
 }
 function read(){
  try{
   if(!adopted)return fail('read-session-not-adopted');
   const s=current();if(!valid(s)){revoke();return fail('read-session-unavailable');}
   if(['root','session','catalog','mapping'].some(k=>s[k]!==adopted[k])){revoke();return fail('stale-read-session');}
   const {root,catalog,mapping,hudId,queueActorId}=s;
   return readLocalOwners({root,catalog,mapping,expectedRevision:catalog.revision,
    worldRef:root.world,localActorRefs:residentIdsForSimulation(root).map(id=>({id,actor:savedResidentActor(root,id)})),
    hudId,queueActorId});
  }catch{revoke();return fail('invalid-live-read-context');}
 }
 return Object.freeze({adopt,revoke,read,isAdopted:()=>adopted!==null});
}
