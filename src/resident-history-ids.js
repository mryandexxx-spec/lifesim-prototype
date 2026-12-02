import {residentStorageIdentity,isIndependentSoloHousehold,admittedResidentIds} from './resident-registry.js';
/** History visibility is not simulation eligibility. Only explicit canonical
 * admitted or archived IDs qualify; graph-only references and never-admitted
 * drafts are not evidence of prior life. Called after the strict save loader.
 */
export function archivedResidentIds(root){
 return Object.entries(root?.characterLibrary?.profilesById||{}).filter(([id,p])=>
   /^resident_(?:[3-9]|[1-9][0-9]{1,7})$/.test(id)&&p?.id===id&&p.lifeArchive&&[1,2,3].includes(p.lifeArchive.schema)).map(([id])=>id);
}
export function deletedResidentIds(root){
 return Object.entries(root?.deletedCharacters?.byId||{}).filter(([id,p])=>
   /^resident_(?:[3-9]|[1-9][0-9]{1,7})$/.test(id)&&p?.id===id&&p.hasLived===true).map(([id])=>id);
}
export function residentHistoryIds(root){
 return [...new Set([...(isIndependentSoloHousehold(root)?admittedResidentIds(root):['alex','mira',...Object.keys(root?.population?.residentsById||{})]),...archivedResidentIds(root),...deletedResidentIds(root)])];
}

/** Names of actual past residents survive move-out and permanent deletion.
 * No draft or graph-only identity is a historical participant. Loaded v1
 * canonical owner records have already passed the strict parser. */
export function residentHistoryIdentity(root,id){
 const active=residentStorageIdentity(root,id);
 if(active)return active;
 if(archivedResidentIds(root).includes(id))return root.characterLibrary.profilesById[id].identity;
 if(deletedResidentIds(root).includes(id))return root.deletedCharacters.byId[id].identity;
 return null;
}
