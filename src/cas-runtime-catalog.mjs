/** Exact body/outfit/head combinations present in the pinned runtime release.
 * Restore preserves future recipes; new creation/admission requires these assets.
 */
import {restoreRecipe,migrateLegacy,project} from './appearance-recipe.mjs';
export const CAS_RUNTIME_OUTFITS=Object.freeze({
 male:Object.freeze(['male_casualsuit02','male_worksuit01']),
 female:Object.freeze(['female_casualsuit02','female_sportsuit01'])
});
export const CAS_RUNTIME_HAIR=Object.freeze({male:Object.freeze(['short02','afro01']),female:Object.freeze(['ponytail01','short02'])});
export const CAS_RUNTIME_FOOTWEAR=Object.freeze({male:Object.freeze(['sneakers']),female:Object.freeze(['mary_jane','ballet'])});
export function qualifiedRuntimeAppearance(raw){
 try{
  const r=raw?.schema===2?restoreRecipe(raw):migrateLegacy(raw),{effective,issues}=project(r,{mode:'lab'});
  if(issues.length||!CAS_RUNTIME_OUTFITS[r.base.sex]?.includes(r.base.outfitId))return false;
  if(effective.footwear.kind==='asset'&&!CAS_RUNTIME_FOOTWEAR[r.base.sex].includes(effective.footwear.model))return false;
  return effective.hair.kind!=='asset'||CAS_RUNTIME_HAIR[r.base.sex].includes(effective.hair.model);
 }catch{return false;}
}
