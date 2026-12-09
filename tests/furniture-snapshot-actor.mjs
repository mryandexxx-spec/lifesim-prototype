/** Read-only QA address over the actual native snapshot, never a save parser.
 * Deliberately discriminate formats: a malformed City owner cannot fall back
 * to an old V1 slot. Durable envelope/fence assertions remain in the drivers.
 */
export function furnitureSnapshotActor(root,id){
 const own=(v,k)=>Object.hasOwn(v??{},k);
 let actor;
 if(root?.kind==='independent-solo-household-candidate'){
  if(own(root,'version')||own(root,'population')||!own(root.people,id))throw Error('Invalid City QA owner');
  const row=root.people[id];
  if(row?.id!==id||row.actor?.version!==1)throw Error('Invalid City QA resident');
  actor=row.actor;
 }else{
  if(root?.version!==1||own(root,'kind')||own(root,'people'))throw Error('Invalid V1 QA owner');
  if(id==='alex')actor=root;
  else if(id==='mira')actor=root.otherSim;
  else{
   const row=own(root.population?.residentsById,id)?root.population.residentsById[id]:null;
   if(root.population?.schema!==1||row?.id!==id)throw Error('Missing V1 QA resident');
   actor=row.actor;
  }
  if(actor?.version!==1)throw Error('Invalid V1 QA resident');
 }
 if(!actor.position||!Number.isFinite(actor.position.x)||!Number.isFinite(actor.position.z)||!own(actor,'action'))throw Error('Invalid QA actor state');
 return actor;
}
