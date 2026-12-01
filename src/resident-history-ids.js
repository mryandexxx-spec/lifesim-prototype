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
 return [...new Set(['alex','mira',...Object.keys(root?.population?.residentsById||{}),...archivedResidentIds(root),...deletedResidentIds(root)])];
}
