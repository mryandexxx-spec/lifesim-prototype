/** Stable independent garment contract. No save mutation or renderer ownership. */
const freeze=o=>{if(o&&typeof o==='object'){for(const v of Object.values(o))freeze(v);Object.freeze(o)}return o};
// Every source declares its authored partition. A whole-slot source has exactly
// one parts entry; the intake builder admits only all of that source's triangles.
// No unqualified source or placeholder receipt is added by this adapter.
const source=(sex,id,bytes,sha256,coverageBytes,coverageSHA256,parts,partition,garmentPath='i2/'+id+'-opaque.glb')=>({
 sex,bodyFamily:'cas-i2-'+sex+'-v1',interface:'waist-v1',
 garment:{path:garmentPath,bytes,sha256},
 coverage:{path:'i2/'+id+'-coverage.json',bytes:coverageBytes,sha256:coverageSHA256},
 partition,parts
});
const legacySource=(sex,id,bytes,sha256,coverageBytes,coverageSHA256,upperLabel,lowerLabel,upperTriangles,lowerTriangles)=>source(
 sex,id,bytes,sha256,coverageBytes,coverageSHA256,
 {upper:{label:upperLabel,triangles:upperTriangles},lower:{label:lowerLabel,triangles:lowerTriangles}},
 {kind:'legacy-components-v1'}
);
// Whole authored sources require an explicit qualified asset path. The path
// carries no material/alpha promise; the existing material gate still applies.
const wholeSource=(sex,id,slot,garmentPath,bytes,sha256,coverageBytes,coverageSHA256,label,triangles)=>{
 if(typeof garmentPath!=='string'||!/^i2\/[a-z0-9_-]+\.glb$/.test(garmentPath))throw new TypeError('wardrobe catalog: explicit whole source garment path');
 return source(sex,id,bytes,sha256,coverageBytes,coverageSHA256,{[slot]:{label,triangles}},{kind:'whole-slot-v1',slot},garmentPath);
};
export const WARDROBE_CATALOG=freeze({
 schema:1,
 sources:{
  male_casualsuit02:legacySource('male','male_casualsuit02',3236236,'886282b3d53bdad5eb781e6ca59148f5a37c6fbf41977b44bed06120fb52fdcf',332203,'8439110aaa15290d25feb431a65a06e3073521bda9a47230e84661d0d96c6411','Свитер','Джинсы',2408,1712),
  male_elegantsuit01:legacySource('male','male_elegantsuit01',6336052,'a5f4840fd8cc2e251826a3f28a3bb0c316eac0e9a010cf14877512c88250f18f',328750,'c2ca3379ac56b370604acf885702d0876f36a949fd08e38127d44edee729a1b1','Пиджак','Классические брюки',12330,2626),
  female_casualsuit02:legacySource('female','female_casualsuit02',3678512,'c1d8af4ae7b06a0ce0e8cb338733aa955d9f0fd118f48ba9eedc15aa0213cfb8',383719,'c6ad91be1afb210b91a75d2c01b33481666ee7ceba9e7987edb2374e81c2cc9f','Повседневный топ','Шорты',2524,2964),
  female_sportsuit01:legacySource('female','female_sportsuit01',2164204,'eff0b093a1e5fae594320234fd6db5aeb292c3ec88747d60a0bb4d08824f0271',372837,'228daba7847bc38461068077bacb2b65aca3dcb1bd4c34b136c6673b688f7e79','Спортивный топ','Спортивные брюки',1724,1712),
  male_polo01:wholeSource('male','male_polo01','upper','i2/male_polo01-garment.glb',1956300,'f70c38c829f3a908ed34e696c08deb0f6584c0bf2611ceb981ffb313f6cfdf32',430088,'cee84300a205ff6d0b841439d213acd6f50251c257cb239d057dd78ac15e1e72','Поло',4106),
  female_keyhole01:wholeSource('female','female_keyhole01','upper','i2/female_keyhole01-garment.glb',1910464,'d244ba90c27ff0adb73c7dffd6f1b8186ab3b54c390f952c73cc4f953993fd23',405431,'5b13d77e9a3efbe46a383aa21bfd2929f1af7f20fbb00b55c63e8dd3f59cc551','Топ с вырезом',1352)
 },
 holds:[{upper:'female_casualsuit02',lower:'female_sportsuit01',reason:'existing-unqualified-pair'}],
 // Historical names remain stable for receipts and stale clients. They do not
 // determine compatibility and are never required mixed-asset URLs by the new worker.
 legacyMixes:{
  male_casualsuit02__male_elegantsuit01:'male_mix_casual_elegant',
  male_elegantsuit01__male_casualsuit02:'male_mix_elegant_casual',
  female_sportsuit01__female_casualsuit02:'female_mix_sport_casual'
 }
});
export const WARDROBE_SOURCES=freeze(Object.fromEntries(['male','female'].map(sex=>[sex,Object.keys(WARDROBE_CATALOG.sources).filter(id=>WARDROBE_CATALOG.sources[id].sex===sex)])));
export const WARDROBE_SLOT_SOURCES=freeze(Object.fromEntries(['male','female'].map(sex=>[sex,Object.fromEntries(['upper','lower'].map(slot=>[slot,WARDROBE_SOURCES[sex].filter(id=>WARDROBE_CATALOG.sources[id].parts[slot])]))])));
export const WARDROBE_MIXES=WARDROBE_CATALOG.legacyMixes;
export function compatibleWardrobe(sex,upper,lower){
 const u=WARDROBE_CATALOG.sources[upper],l=WARDROBE_CATALOG.sources[lower];
 return !!(u&&l&&u.sex===sex&&l.sex===sex&&u.parts.upper&&l.parts.lower&&u.bodyFamily===l.bodyFamily&&u.interface===l.interface&&!WARDROBE_CATALOG.holds.some(p=>p.upper===upper&&p.lower===lower));
}
export function wardrobeLabel(slot,id){return WARDROBE_CATALOG.sources[id]?.parts[slot]?.label??id}
export function wardrobeSelection(r){
 const upper=r?.slots?.upper?.model,lower=r?.slots?.lower?.model;
 if(upper===undefined&&lower===undefined)return null;
 if(!compatibleWardrobe(r?.base?.sex,upper,lower)||r?.base?.outfitId!==lower)throw new TypeError('appearance: unqualified wardrobe selection');
 return upper===lower?null:{schema:1,upper,lower};
}
