// food.cook admission follows measured geometry, independently of product SKU.
// Every new pin requires actual support/contact and native lifecycle evidence.
// Pose, grip, utensils and lifecycle controllers are shared and stay unchanged.
import {meshyFurnitureSpec} from './meshy-furniture-policy.js';

export const COOK_WORKSPACE_PROFILE=Object.freeze({id:'food.cook.workspace.v1'});
export const COOK_WORKSPACE_ASSETS=Object.freeze({
 '30c26bc725abb0f3aef5eb2b0ae3da0e2e47eb1370e2e1004e74302c4bed67ae':Object.freeze({assetFile:'stove.copper.a2-30c26bc7.glb',bytes:266080}),
 'f6ce72bdcca97c7187b073ec49c38b22f2ae1c4965968adb90315ea18d858b59':Object.freeze({assetFile:'stove.modern.b2-proportions-f6ce72bd.glb',bytes:302048})
});

export function cookWorkspaceProfileForSpec(spec){
 if(!spec||spec.prefabId!=='stove'||spec.authoredSpace!=='instance-local'||
   spec.mount!=='floor'||spec.orientation!=='upright'||spec.rotationY!==0||
   typeof spec.sha256!=='string'||!Object.hasOwn(COOK_WORKSPACE_ASSETS,spec.sha256))return null;
 const pin=COOK_WORKSPACE_ASSETS[spec.sha256];
 return spec.assetFile===pin.assetFile&&spec.bytes===pin.bytes?COOK_WORKSPACE_PROFILE:null;
}

export function fittedCookProfile(sku){
 return cookWorkspaceProfileForSpec(meshyFurnitureSpec(sku));
}
