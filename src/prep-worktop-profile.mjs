// Fitted food.prepare presentation contract, independent of the product SKU.
// Data-only admission of exact measured, instance-local worktop geometry.
// A new asset must pass the same geometry and lifecycle gates before adding its
// pin here. Do not edit the actor, overlay or held-pose controller per SKU.
import {meshyFurnitureSpec} from './meshy-furniture-policy.js';

export const PREP_WORKTOP_PROFILE=Object.freeze({id:'food.prepare.worktop.v1'});
export const PREP_WORKTOP_ASSETS=Object.freeze({
 '81b9e607115463899cc1e0cf3f24de98e476aec767a66a732e909f7e1ef2b0ac':Object.freeze({assetFile:'prep.oak.b1-81b9e607.glb',bytes:303324}),
 '6d5ea218a12e407cdc1ca0d272eb110db89d25a6313e10a86c330fa47b903e33':Object.freeze({assetFile:'prep.stone.q-a1-6d5ea218.glb',bytes:21392})
});

export function prepWorktopProfileForSpec(spec){
 if(!spec||spec.prefabId!=='prep'||spec.authoredSpace!=='instance-local'||
   spec.mount!=='floor'||spec.orientation!=='upright'||spec.rotationY!==0||
   typeof spec.sha256!=='string'||!Object.hasOwn(PREP_WORKTOP_ASSETS,spec.sha256))return null;
 const pin=PREP_WORKTOP_ASSETS[spec.sha256];
 return spec.assetFile===pin.assetFile&&spec.bytes===pin.bytes?PREP_WORKTOP_PROFILE:null;
}

export function fittedPrepProfile(sku){
 return prepWorktopProfileForSpec(meshyFurnitureSpec(sku));
}
