/** Independent qualification goldens pinned to W03's original source assets.
 * This is test data, not the runtime's compatibility or asset manifest.
 */
const freeze=value=>{if(value&&typeof value==='object'){for(const v of Object.values(value))freeze(v);Object.freeze(value)}return value};
export const SOURCE_GOLDEN=freeze({
 male_casualsuit02:{sex:'male',sha256:'886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf',upperIndices:7224,lowerIndices:5136},
 male_elegantsuit01:{sex:'male',sha256:'a5f4840fd8cc2e251826a3f28a3bb0c316eac0e9a010cf14877512c88250f18f',upperIndices:36990,lowerIndices:7878},
 female_casualsuit02:{sex:'female',sha256:'c1d8af4ae7b06a0ce0e8cb338733aa955d9f0fd118f48ba9eedc15aa0213cfb8',upperIndices:7572,lowerIndices:8892},
 female_sportsuit01:{sex:'female',sha256:'eff0b093a1e5fae594320234fd6db5aeb292c3ec88747d60a0bb4d08824f0271',upperIndices:5172,lowerIndices:5136}
});
export const FOOTWEAR_GOLDEN=freeze({
 sneakers:{model:'sneakers',sha256:'718258333f73f0c5f9fbc6b2b91d196cd70829c2cdc0f2a811a9081e26572a99',indices:[12978,29757,29757]},
 mary_jane:{model:'mary_jane',sha256:'692a2cdff0c53bba5b135203e5c75d29ca8f99b9dc6c16348da29108cc7a6f6a',indices:[3012]}
});
export const SUPPORTED_PAIR_GOLDEN=freeze([
 {sex:'male',upper:'male_casualsuit02',lower:'male_casualsuit02',legacy:null},
 {sex:'male',upper:'male_elegantsuit01',lower:'male_casualsuit02',legacy:'male_mix_elegant_casual'},
 {sex:'male',upper:'male_casualsuit02',lower:'male_elegantsuit01',legacy:'male_mix_casual_elegant'},
 {sex:'male',upper:'male_elegantsuit01',lower:'male_elegantsuit01',legacy:null},
 {sex:'female',upper:'female_casualsuit02',lower:'female_casualsuit02',legacy:null},
 {sex:'female',upper:'female_sportsuit01',lower:'female_sportsuit01',legacy:null},
 {sex:'female',upper:'female_sportsuit01',lower:'female_casualsuit02',legacy:'female_mix_sport_casual'}
]);
export const WARDROBE_CASES=freeze([
 {id:'male-jacket-jeans',sex:'male',upper:'male_elegantsuit01',lower:'male_casualsuit02',initial:'male_casualsuit02',footwear:'sneakers',indices:[36990,5136],bodyAxes:[.5,-.4,.35],seatSource:'male_casualsuit02',failureSource:'male_elegantsuit01'},
 {id:'male-sweater-trousers',sex:'male',upper:'male_casualsuit02',lower:'male_elegantsuit01',initial:'male_casualsuit02',footwear:'sneakers',indices:[7224,7878],bodyAxes:[.5,-.4,.35],seatSource:'male_elegantsuit01',failureSource:null},
 {id:'female-sport-shorts',sex:'female',upper:'female_sportsuit01',lower:'female_casualsuit02',initial:'female_sportsuit01',footwear:'mary_jane',indices:[5172,8892],bodyAxes:[.5,-.4,.35],seatSource:'female_casualsuit02',failureSource:null}
]);
export const STANDING_ENDPOINTS=freeze([[-1,-1,-1],[1,1,1]]);
export function wardrobeCase(id){
 const result=WARDROBE_CASES.find(v=>v.id===id);
 if(!result)throw new Error('Unknown wardrobe qualification case: '+String(id));
 return result;
}
/** Narrow case selection inside the existing candidate job; no CI job routing. */
export function wardrobeCasePlan(changedPaths,{knownBase=true}={}){
 if(!Array.isArray(changedPaths)||changedPaths.some(v=>typeof v!=='string'))throw new TypeError('Expected changed repository paths');
 const paths=[...new Set(changedPaths.map(v=>v.replaceAll('\\','/').replace(/^\.\//,'')))].sort();
 const owners=[
  /^src\/(?:appearance-recipe|cas-runtime-catalog|cas-wardrobe-catalog|cas-studio-creator-model)\.mjs$/,
  /^scripts\/(?:stage-cas-[^/]+\.py|cas-wardrobe-[^/]+\.(?:mjs|py)|cas-pages-layout\.py|cas-studio-pages-candidate\.py)$/,
  /^tests\/(?:cas-studio-production-browser\.mjs|cas-studio-wardrobe-[^/]+\.(?:mjs|js))$/,
  /^assets\/cas-(?:elegant|studio|footwear)[^/]*\//,
  /^scripts\/cas-footwear-compose\.mjs$/,
  /^\.github\/workflows\/(?:ci-targeted|pages)\.yml$/
 ];
 const affected=paths.filter(path=>owners.some(pattern=>pattern.test(path)));
 return {required:!knownBase||affected.length>0,reason:!knownBase?'unknown base: fail closed':affected.length?'wardrobe-owned input changed':'no wardrobe-owned input changed',affectedPaths:affected,caseIds:!knownBase||affected.length?WARDROBE_CASES.map(v=>v.id):[]};
}

