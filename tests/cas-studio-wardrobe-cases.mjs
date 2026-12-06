/** Independent qualification goldens pinned to original W03 and W05 source assets.
 * This is test data, not the runtime's compatibility or asset manifest.
 */
const freeze=value=>{if(value&&typeof value==='object'){for(const v of Object.values(value))freeze(v);Object.freeze(value)}return value};
export const SOURCE_GOLDEN=freeze({
 male_casualsuit02:{sex:'male',path:'i2/male_casualsuit02-opaque.glb',bytes:3236236,sha256:'886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf',upperIndices:7224,lowerIndices:5136},
 male_elegantsuit01:{sex:'male',path:'i2/male_elegantsuit01-opaque.glb',bytes:6336052,sha256:'a5f4840fd8cc2e251826a3f28a3bb0c316eac0e9a010cf14877512c88250f18f',upperIndices:36990,lowerIndices:7878},
 female_casualsuit02:{sex:'female',path:'i2/female_casualsuit02-opaque.glb',bytes:3678512,sha256:'c1d8af4ae7b06a0ce0e8cb338733aa955d9f0fd118f48ba9eedc15aa0213cfb8',upperIndices:7572,lowerIndices:8892},
 female_sportsuit01:{sex:'female',path:'i2/female_sportsuit01-opaque.glb',bytes:2164204,sha256:'eff0b093a1e5fae594320234fd6db5aeb292c3ec88747d60a0bb4d08824f0271',upperIndices:5172,lowerIndices:5136},
 male_polo01:{"sex":"male","path":"i2/male_polo01-garment.glb","bytes":1956300,"sha256":"f70c38c829f3a908ed34e696c08deb0f6584c0bf2611ceb981ffb313f6cfdf32","upperIndices":12318,"coverage":{"path":"i2/male_polo01-coverage.json","bytes":430088,"sha256":"cee84300a205ff6d0b841439d213acd6f50251c257cb239d057dd78ac15e1e72"}},
 female_keyhole01:{"sex":"female","path":"i2/female_keyhole01-garment.glb","bytes":1910464,"sha256":"d244ba90c27ff0adb73c7dffd6f1b8186ab3b54c390f952c73cc4f953993fd23","upperIndices":4056,"coverage":{"path":"i2/female_keyhole01-coverage.json","bytes":405431,"sha256":"5b13d77e9a3efbe46a383aa21bfd2929f1af7f20fbb00b55c63e8dd3f59cc551"}}
});
// Frozen W04 published descriptor 465ccd1cfc1ffe4d5dac6c2aca8555d3d10a3d2db6845a704505e86e4430c5f0;
// selected original lower index bytes are little-endian uint32, independent of W05.
export const LOWER_PART_GOLDEN=freeze({
 "male_casualsuit02": {
  "indices": 5136,
  "selectedIndicesLE32SHA256": "bedd40d496829920c560934ea7cc9693a6e676afa49e4673942299c7beb359b4",
  "triangleIdsJSONSHA256": "23ea8e39e98b39cc44a002e6204c2f756c8dea618bd6d33c2a8b191e928be454",
  "hiddenTriangleIdsJSONSHA256": "f6301abf2da34a29036fc9566122d70bf2ccb00a287b460a70c3b6ab6cf38e61"
 },
 "male_elegantsuit01": {
  "indices": 7878,
  "selectedIndicesLE32SHA256": "f4342511119898da1e1bbdf2ff7616f4d9edb63981b950c600fd24be5e47fdcd",
  "triangleIdsJSONSHA256": "6b75f47620d645c1e77131288becb18154f0e3b85e5e798fe93246fc32589c44",
  "hiddenTriangleIdsJSONSHA256": "029d6fb8286c968f7e88efcd0aa0d3a8e8301b96140e9cfcc7f587b83baf19dc"
 },
 "female_casualsuit02": {
  "indices": 8892,
  "selectedIndicesLE32SHA256": "eb23d3cea3a61c87b0fb2adc249c4b581b83ad9c50fadb65abe8ecfec6046ccb",
  "triangleIdsJSONSHA256": "e5a11f3f3c8c57522decdae6bad29ae914df8f52c7ea1e73a6331c3d551488be",
  "hiddenTriangleIdsJSONSHA256": "6b42ae2bae13d0173fb49c90d6e679b255326491ba4b55ad2bec79e4b516039c"
 },
 "female_sportsuit01": {
  "indices": 5136,
  "selectedIndicesLE32SHA256": "2f9280dec7d6fdfa7da57256931782aed34ae9b217d88d732688eed1d69fce90",
  "triangleIdsJSONSHA256": "f26a339cd71ff37c695ec63cc3abe8f8c8254cd9c26658d84d6e7e39d339098e",
  "hiddenTriangleIdsJSONSHA256": "65db03f9acea0a6f80eb9aa2004419f5426efb701c04611d78a5c45437284235"
 }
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
 {sex:'female',upper:'female_sportsuit01',lower:'female_casualsuit02',legacy:'female_mix_sport_casual'},
 {"sex":"male","upper":"male_polo01","lower":"male_casualsuit02","legacy":null},
 {"sex":"male","upper":"male_polo01","lower":"male_elegantsuit01","legacy":null},
 {"sex":"female","upper":"female_keyhole01","lower":"female_casualsuit02","legacy":null},
 {"sex":"female","upper":"female_keyhole01","lower":"female_sportsuit01","legacy":null}
]);
export const WARDROBE_CASES=freeze([
 {id:'male-jacket-jeans',sex:'male',upper:'male_elegantsuit01',lower:'male_casualsuit02',initial:'male_casualsuit02',footwear:'sneakers',indices:[36990,5136],bodyAxes:[.5,-.4,.35],seatSource:'male_casualsuit02',failureSource:'male_elegantsuit01'},
 {id:'male-sweater-trousers',sex:'male',upper:'male_casualsuit02',lower:'male_elegantsuit01',initial:'male_casualsuit02',footwear:'sneakers',indices:[7224,7878],bodyAxes:[.5,-.4,.35],seatSource:'male_elegantsuit01',failureSource:null},
 {id:'female-sport-shorts',sex:'female',upper:'female_sportsuit01',lower:'female_casualsuit02',initial:'female_sportsuit01',footwear:'mary_jane',indices:[5172,8892],bodyAxes:[.5,-.4,.35],seatSource:'female_casualsuit02',failureSource:null},
 {"id":"male-polo-jeans","sex":"male","upper":"male_polo01","lower":"male_casualsuit02","initial":"male_casualsuit02","footwear":"sneakers","indices":[12318,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_casualsuit02","failureSource":"male_polo01"},
 {"id":"male-polo-trousers","sex":"male","upper":"male_polo01","lower":"male_elegantsuit01","initial":"male_casualsuit02","footwear":"sneakers","indices":[12318,7878],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"male_elegantsuit01","failureSource":null},
 {"id":"female-keyhole-shorts","sex":"female","upper":"female_keyhole01","lower":"female_casualsuit02","initial":"female_sportsuit01","footwear":"mary_jane","indices":[4056,8892],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"female_casualsuit02","failureSource":null},
 {"id":"female-keyhole-sport","sex":"female","upper":"female_keyhole01","lower":"female_sportsuit01","initial":"female_sportsuit01","footwear":"mary_jane","indices":[4056,5136],"bodyAxes":[0.5,-0.4,0.35],"seatSource":"female_sportsuit01","failureSource":null}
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
  /^tests\/(?:cas-studio-production-browser\.mjs|cas-studio-wardrobe-[^/]+\.(?:mjs|js)|test_cas_wardrobe_(?:items|transport)\.py)$/,
  /^assets\/cas-(?:elegant|studio|footwear|wardrobe-batch)[^/]*\//,
  /^scripts\/cas-footwear-compose\.mjs$/,
  /^\.github\/workflows\/(?:ci-targeted|pages)\.yml$/
 ];
 const affected=paths.filter(path=>owners.some(pattern=>pattern.test(path)));
 return {required:!knownBase||affected.length>0,reason:!knownBase?'unknown base: fail closed':affected.length?'wardrobe-owned input changed':'no wardrobe-owned input changed',affectedPaths:affected,caseIds:!knownBase||affected.length?WARDROBE_CASES.map(v=>v.id):[]};
}


