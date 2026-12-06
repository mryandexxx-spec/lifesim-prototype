/** Diagnostic cases only: exact R3.1 assets, original lower options and native UI. */
import {SOURCE_GOLDEN as original,FOOTWEAR_GOLDEN,STANDING_ENDPOINTS,SUPPORTED_PAIR_GOLDEN} from '../../tests/cas-studio-wardrobe-cases.mjs';
export {FOOTWEAR_GOLDEN,STANDING_ENDPOINTS,SUPPORTED_PAIR_GOLDEN};
export const SOURCE_GOLDEN=Object.freeze({...original,
 w06r3_long:{sex:'male',sha256:'b6deaf302ea8f3570cd1ada466fff6ed51acd0c9ef60f9f9e888253323111e9a',upperIndices:6792},
 w06r3_short:{sex:'male',sha256:'514c53c3aa2276ff099cabc2f9aec2c78baae2c9f2ec8fa750e44b2ced96b15c',upperIndices:4104}
});
export const WARDROBE_CASES=Object.freeze(['long','short'].flatMap(kind=>['jeans','trousers'].map(bottom=>{
 const upper='w06r3_'+kind,lower=bottom==='jeans'?'male_casualsuit02':'male_elegantsuit01';
 return Object.freeze({id:'w06-'+kind+'-'+bottom,sex:'male',upper,lower,initial:'male_casualsuit02',footwear:'sneakers',
  indices:[SOURCE_GOLDEN[upper].upperIndices,SOURCE_GOLDEN[lower].lowerIndices],bodyAxes:bottom==='jeans'?[.5,-.4,.35]:[.9,.9,.9],seatSource:lower,failureSource:null});
})));
export function wardrobeCase(id){const v=WARDROBE_CASES.find(c=>c.id===id);if(!v)throw Error('unknown W06 native case '+id);return v;}
