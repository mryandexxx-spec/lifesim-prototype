/** Exact body/outfit/head combinations present in the pinned runtime release.
 * Restore preserves future recipes; new creation/admission requires these assets.
 */
import {restoreRecipe,migrateLegacy,project,WARDROBE_SLOT_SOURCES,wardrobeBaseSource} from './appearance-recipe.mjs';
export const CAS_RUNTIME_OUTFITS=Object.freeze({
 male:Object.freeze(['male_casualsuit02','male_worksuit01']),
 female:Object.freeze(['female_casualsuit02','female_sportsuit01'])
});
// A separate-only base is never a full-outfit card or an eligible bare recipe.
export const CAS_RUNTIME_SEPARATE_BASES=Object.freeze(Object.fromEntries(['male','female'].map(sex=>[sex,Object.freeze([...new Set(WARDROBE_SLOT_SOURCES[sex].lower.map(id=>wardrobeBaseSource(sex,id)))].filter(id=>id&&!CAS_RUNTIME_OUTFITS[sex].includes(id)))])));
export const CAS_RUNTIME_HAIR=Object.freeze({male:Object.freeze(['short02','afro01']),female:Object.freeze(['ponytail01','short02'])});
export const CAS_RUNTIME_FOOTWEAR=Object.freeze({male:Object.freeze(['sneakers']),female:Object.freeze(['mary_jane','ballet'])});
export function qualifiedRuntimeAppearance(raw){
 try{
  const r=raw?.schema===2?restoreRecipe(raw):migrateLegacy(raw),{effective,issues}=project(r,{mode:'lab'});
  if(issues.length)return false;
  const full=CAS_RUNTIME_OUTFITS[r.base.sex]?.includes(r.base.outfitId);
  const separates=CAS_RUNTIME_SEPARATE_BASES[r.base.sex]?.includes(r.base.outfitId)&&effective.upper.kind==='asset'&&effective.lower.kind==='asset'&&wardrobeBaseSource(r.base.sex,effective.lower.model)===r.base.outfitId;
  if(!full&&!separates)return false;
  if(effective.footwear.kind==='asset'&&!CAS_RUNTIME_FOOTWEAR[r.base.sex].includes(effective.footwear.model))return false;
  return effective.hair.kind!=='asset'||CAS_RUNTIME_HAIR[r.base.sex].includes(effective.hair.model);
 }catch{return false;}
}
