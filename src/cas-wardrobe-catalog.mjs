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
  male_crewneck01:{...wholeSource('male','male_crewneck01','upper','i2/male_crewneck01-garment.glb',614812,'514c53c3aa2276ff099cabc2f9aec2c78baae2c9f2ec8fa750e44b2ced96b15c',390425,'ea1af7d610d9e527c0e2b4a3a1517ff88e425f4cc011653b746722173389c182','Футболка',1368),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_casualsuit02'},
  male_tee_navy01:{...wholeSource('male','male_tee_navy01','upper','i2/male_tee_navy01-garment.glb',614856,'1ebc5222c365cbff4bf779a0121885ab7ae33b85b8fd8bc2b483ec270bb71758',390425,'a4280ceffa3f5729c2fca43433a0f71398a4e14d3f6d484cf374fd94d697e6de','Тёмно-синяя футболка',1368),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_casualsuit02'},
  male_tee_stripe01:{...wholeSource('male','male_tee_stripe01','upper','i2/male_tee_stripe01-garment.glb',615880,'8b019dffe89f0ee38219f3b1eeabe7b5351f27fbd665d1980da9e41b13df7be7',390427,'a35dec7d2a63f975617841783ec96290020ad02e1343d11e63299a5134cdf804','Полосатая футболка',1368),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_casualsuit02'},
  male_tee_relaxed01:{...wholeSource('male','male_tee_relaxed01','upper','i2/male_tee_relaxed01-garment.glb',1158792,'98ffada1e9ca0e132848da0808bf3f04bcecb36996837641e943237344b1f805',390428,'bb750f95d771828049d1da6e1a7ec98fc2519dd3180308f17bca41f1ca2cf7b7','Терракотовая футболка',1368),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_casualsuit02'},
  male_knit_sage01:{...wholeSource('male','male_knit_sage01','upper','i2/male_knit_sage01-garment.glb',2545632,'e98080cb41aa8ff40e1895d2de93754bc1e861c5ffd181ccd6540963ae87d0dc',368980,'2bf830597121a9f4d3cdfabe960558dc54f9c4b9a02d0c77625e9d3b188a3b39','Шалфейный свитер',2264),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_casualsuit02'},
  male_knit_grid01:{...wholeSource('male','male_knit_grid01','upper','i2/male_knit_grid01-garment.glb',2545448,'9073eab5f061d073aa4b5a32655510479781e385dc5594ef31057ed01b3b85d4',368980,'c4065544d9b414bafd7c35c6f46b25cb25aadcc62295fbd18652d4c288b83929','Свитер в клетку',2264),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_casualsuit02'},
  male_knit_relaxed01:{...wholeSource('male','male_knit_relaxed01','upper','i2/male_knit_relaxed01-garment.glb',3394280,'f374be8dc51c15d17ef3e84a43ca4cf16c23713a7935cdff433d2d557351363e',368983,'3648b9d1d8d14fcf3431e3174453afe9ab130c5cad7c69c33212c97bd34dfcde','Бордовый свитер',2264),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_casualsuit02'},
  female_top_plum01:{...wholeSource('female','female_top_plum01','upper','i2/female_top_plum01-garment.glb',1040868,'8b25f4275b6f0c9d698f5be6ff85bdec49f4364e70b357872c259204b580a600',392407,'e5b3b5dd738c31a5d9832c69efb3f8c23e8f506a5a36f8f1816843ba3e6e5f0f','Сливовый топ',2524),coveragePolicy:'template-inherited-upper-v1',templateSource:'female_casualsuit02'},
  female_top_stripe01:{...wholeSource('female','female_top_stripe01','upper','i2/female_top_stripe01-garment.glb',1041892,'d511a19c8483b2bc2cfb184a1171a8b13898aedd3343139df6cefe2171a856c5',392409,'ef78902f61bec885a02dedb4606f1b73a902e5d1ba2e5f39b8cf7b76ae01fab0','Полосатый топ',2524),coveragePolicy:'template-inherited-upper-v1',templateSource:'female_casualsuit02'},
  female_sport_teal01:{...wholeSource('female','female_sport_teal01','upper','i2/female_sport_teal01-garment.glb',747352,'0401a5341badac3091f3cc69a1b9063e9469f6b906b5742e78586e4f8594dd5b',411929,'de35cbbcdaa8a13898ae5dac5557570bff19b3383fd95ed313a94843f44931fe','Бирюзовый спорттоп',1724),coveragePolicy:'template-inherited-upper-v1',templateSource:'female_sportsuit01'},
  female_sport_graphite01:{...wholeSource('female','female_sport_graphite01','upper','i2/female_sport_graphite01-garment.glb',748512,'96d4c08ecedd508eaab6044babaf60d922c543c64a652fb4889cbac72d007ae6',411933,'46c099de5c846bd22db92a26056ee458a37b10ca4a0bbac9b3a286a344aa9007','Графитовый спорттоп',1724),coveragePolicy:'template-inherited-upper-v1',templateSource:'female_sportsuit01'},
  male_jeans_indigo01:{...wholeSource('male','male_jeans_indigo01','lower','i2/male_jeans_indigo01-garment.glb',709632,'ff1061255a54cc34302d9de6c22e9b8a603f66ade2700aac3f02c0cbd06858ac',401716,'8bbe43c2604dd28b28c4804963df241741f886f1a0526628c06da2876779e474','Джинсы индиго',1712),coveragePolicy:'template-inherited-lower-v1',templateSource:'male_casualsuit02',baseSource:'male_casualsuit02'},
  male_trousers_sand01:{...wholeSource('male','male_trousers_sand01','lower','i2/male_trousers_sand01-garment.glb',1046504,'d4875f04726e288949cefaa69acfebffe0b3ff04e34fe172f404ff01c3d8aae5',404313,'1716102eee9a3cbdfd798a2f7bbf1d71b7c2437c30e2f35dbd482e71b35082c2','Песочные брюки',2626),coveragePolicy:'template-inherited-lower-v1',templateSource:'male_elegantsuit01',baseSource:'male_elegantsuit01'},
  female_shorts_olive01:{...wholeSource('female','female_shorts_olive01','lower','i2/female_shorts_olive01-garment.glb',1207076,'baba3a9ec0cf59b03eebbabc3c72e77aeb2b9cc86b545e96ee6edb14609e5893',425743,'159bbedbcf8f82decb2a40b2dbcca094972dec0f87c650255c43bec2683535cc','Оливковые шорты',2964),coveragePolicy:'template-inherited-lower-v1',templateSource:'female_casualsuit02',baseSource:'female_casualsuit02'},
  female_sport_navy01:{...wholeSource('female','female_sport_navy01','lower','i2/female_sport_navy01-garment.glb',708640,'f0044c90f274ff2bb24646d70799eace4c80b954c857e03cdd467c9c915bb6e5',391044,'049bef2a84b44e06ca7ba7874230fdccb14473226f8064e463cb08bcdfa8ce74','Синие спортбрюки',1712),coveragePolicy:'template-inherited-lower-v1',templateSource:'female_sportsuit01',baseSource:'female_sportsuit01'},
  male_mid_sleeve_navy01:{...wholeSource('male','male_mid_sleeve_navy01','upper','i2/male_mid_sleeve_navy01-garment.glb',2426896,'96b1312a68732fead20b67a92ae8c5040d885dc6dabef3b1f7caf0f7b2278b1c',372484,'30dce9d199bd551b691f2e8d8554028507810e55f3f7cbb8011fee833b19c863','Свитер три четверти — синий',1944),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_sweater01'},
  male_mid_sleeve_cream01:{...wholeSource('male','male_mid_sleeve_cream01','upper','i2/male_mid_sleeve_cream01-garment.glb',2428636,'ae61778b60d8c0e50aae16d06995a1dc9fc2c5894fcc63be58997c51fa9ea646',372485,'ca4385dfe28a20efc367aa6e5e5ca5fc21df862016e16b94e0c3a360c66f4104','Свитер три четверти — светлый',1944),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_sweater01'},
  male_mid_sleeve_burgundy01:{...wholeSource('male','male_mid_sleeve_burgundy01','upper','i2/male_mid_sleeve_burgundy01-garment.glb',2430120,'f5eec287759640adba120ce5452e35b7e1d64c48fd6332743ea512a8fb33242e',372488,'042fe20bf39664ec028a8c5abd3109c7e199d127d8eb83b722b6a455d8005698','Свитер три четверти — орнамент',1944),coveragePolicy:'template-inherited-upper-v1',templateSource:'male_sweater01'}
 },
 holds:[{upper:'female_casualsuit02',lower:'female_sportsuit01',reason:'existing-unqualified-pair'},{upper:'female_top_plum01',lower:'female_sportsuit01',reason:'inherited-parent-held-pair'},{upper:'female_top_stripe01',lower:'female_sportsuit01',reason:'inherited-parent-held-pair'}],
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
// Independent lower selections retain an explicitly qualified legacy base.
export function wardrobeBaseSource(sex,lower){
 const sources=WARDROBE_CATALOG.sources;
 if(typeof lower!=='string'||!Object.hasOwn(sources,lower))return null;
 const l=sources[lower];if(l.sex!==sex||!l.parts.lower)return null;
 if(l.baseSource===undefined)return l.partition.kind==='legacy-components-v1'?lower:null;
 const b=Object.hasOwn(sources,l.baseSource)?sources[l.baseSource]:null;
 if(l.partition.kind!=='whole-slot-v1'||l.partition.slot!=='lower'||l.templateSource!==l.baseSource||l.coveragePolicy!=='template-inherited-lower-v1'||!b||b.partition.kind!=='legacy-components-v1'||!b.parts.lower||b.sex!==sex||b.bodyFamily!==l.bodyFamily||b.interface!==l.interface)return null;
 return l.baseSource;
}
export function compatibleWardrobe(sex,upper,lower){
 const sources=WARDROBE_CATALOG.sources,base=wardrobeBaseSource(sex,lower);
 const u=Object.hasOwn(sources,upper)?sources[upper]:null,l=base?sources[lower]:null;
 return !!(u&&l&&u.sex===sex&&u.parts.upper&&u.bodyFamily===l.bodyFamily&&u.interface===l.interface&&!WARDROBE_CATALOG.holds.some(p=>p.upper===upper&&(p.lower===lower||p.lower===base)));
}
export function wardrobeLabel(slot,id){return WARDROBE_CATALOG.sources[id]?.parts[slot]?.label??id}
export function wardrobeSelection(r){
 const upper=r?.slots?.upper?.model,lower=r?.slots?.lower?.model;
 if(upper===undefined&&lower===undefined)return null;
 if(!compatibleWardrobe(r?.base?.sex,upper,lower)||r?.base?.outfitId!==wardrobeBaseSource(r?.base?.sex,lower))throw new TypeError('appearance: unqualified wardrobe selection');
 return upper===lower?null:{schema:1,upper,lower};
}
