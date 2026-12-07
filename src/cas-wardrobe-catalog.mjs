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
  male_sweater01:{...wholeSource('male','male_sweater01','upper','i2/male_sweater01-garment.glb',2544272,'b6deaf302ea8f3570cd1ada466fff6ed51acd0c9ef60f9f9e888253323111e9a',368978,'0040b50a54cf744c019fef55641b3e7245bec57352b77e9c0b48a866e13a715d','Укороченный свитер',2264),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_casualsuit02'},
  male_crewneck01:{...wholeSource('male','male_crewneck01','upper','i2/male_crewneck01-garment.glb',614812,'514c53c3aa2276ff099cabc2f9aec2c78baae2c9f2ec8fa750e44b2ced96b15c',390425,'ea1af7d610d9e527c0e2b4a3a1517ff88e425f4cc011653b746722173389c182','Футболка',1368),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_casualsuit02'}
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
