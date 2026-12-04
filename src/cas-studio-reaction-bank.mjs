/** Lazy, studio-only projection of the existing authored Mixamo bank. */
import {withA5MixamoStanding} from './a5-mixamo-standing.mjs';
import {STUDIO_REACTION_CLIPS} from './cas-studio-reactions.mjs';
export function prepareStudioReactionBank(pc,bank){
 return {bank:withA5MixamoStanding(pc,bank,STUDIO_REACTION_CLIPS),clips:STUDIO_REACTION_CLIPS};
}
