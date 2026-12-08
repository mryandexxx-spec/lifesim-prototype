/** Ephemeral trusted geometry bound to an existing native root. No position
 * or actor copy, no scheduler and no independent persistence authority. */
import {spatialHomeLotId} from './spatial.js';
const contexts=new WeakMap();
export const spatialContext=root=>contexts.get(root)??null;
export function bindSpatialContext(root,spatial){
 if(!root||typeof root!=='object'||contexts.has(root)||!spatialHomeLotId(spatial))return false;
 contexts.set(root,spatial);return true;
}
export function residentAtHome(root,id){
 const spatial=spatialContext(root);
 if(!spatial)return true;
 const place=root.people?.[id]?.actor?.place;
 return place?.kind==='lot'&&place.lotId===spatialHomeLotId(spatial);
}
export const EMPTY_SPATIAL_WORLD=Object.freeze({
 furniture:Object.freeze({instances:Object.freeze([])}),
 outdoors:Object.freeze({pools:Object.freeze([])})
});
export function residentEnvironment(root,id){
 return residentAtHome(root,id)?root.world:EMPTY_SPATIAL_WORLD;
}
