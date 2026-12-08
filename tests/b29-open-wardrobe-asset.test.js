import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {meshyFurnitureSpec,meshyFurnitureUrl,meshyFurnitureThumbnailUrl,meshyFurnitureFit} from '../src/meshy-furniture-policy.js';
import {FURNITURE_PRODUCT_BY_ID} from '../src/furniture-products.js';
import {FURNITURE_SUPPORT_SURFACES} from '../src/furniture-support-surfaces.js';
import {MESHY_ROOM_V3_ENTRIES} from '../src/meshy-room-v3-data.js';
const spec=meshyFurnitureSpec('wardrobe.open'),digest=b=>createHash('sha256').update(b).digest('hex');
function exact(b){
 assert.equal(digest(b),'d46cfa445c8e9e30fb52a72f18b87eb9f72f3058a1f0be41a0a5d848c4a885ca');assert.equal(b.length,535148);assert.equal(b.readUInt32LE(8),b.length);assert.equal(b.toString('ascii',0,4),'glTF');
 const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
 assert.equal(g.extensionsRequired?.length??0,0);assert.equal(g.animations?.length??0,0);assert.equal(g.skins?.length??0,0);
 const primitives=g.meshes.flatMap(m=>m.primitives);assert.equal(primitives.length,9);assert.equal(g.materials.length,8);assert.equal(g.images.length,2);assert.equal(primitives.reduce((a,p)=>a+g.accessors[p.indices].count/3,0),13222);
 assert.deepEqual(g.nodes.map(n=>n.name),['LifeSim_Open_Closet_O1','carcass','storage-tray']);assert.deepEqual(g.nodes[0].children,[1,2]);for(const n of g.nodes)for(const k of ['rotation','translation','scale','matrix'])assert.equal(n[k],undefined);
 assert.deepEqual(spec.articulation.parts.map(p=>[p.name,p.stationary,p.translation]),[['storage-tray',false,[0,0,-.22]]]);assert.equal(spec.articulation.contactCycle,'storage.contact.v1');assert.equal(spec.articulation.capability,'clothing.organize');assert.equal(spec.articulation.parts[0].handles.length,2);
 for(const p of primitives){const a=g.accessors[p.attributes.POSITION];assert.ok(a.count>0);assert.ok(a.min[0]>=-.910001&&a.max[0]<=.910001&&a.min[1]>=-1e-7&&a.max[1]<=2.200001&&a.min[2]>=-.510001&&a.max[2]<=.510001);if(p.material!==0)assert.ok(Number.isInteger(p.attributes.COLOR_0),'merged source colours must remain in actual GLB');}
 assert.match(g.asset.copyright,/vinish\.dev/);assert.match(g.asset.copyright,/CC BY 4\.0/);return g;
}
test('B2.9 exact open wardrobe preserves SKU/action price, independent tray and source manifest',()=>{
 const url=meshyFurnitureUrl('wardrobe.open');assert.equal(url,'./assets/furniture/meshy-room-v1/'+spec.assetFile);exact(readFileSync(url));
 assert.equal(FURNITURE_PRODUCT_BY_ID['wardrobe.open'].price,540);assert.equal(spec.prefabId,'wardrobe');assert.equal(FURNITURE_SUPPORT_SURFACES['wardrobe.open'],undefined);
 const source=MESHY_ROOM_V3_ENTRIES.find(x=>x.sku==='wardrobe.open');assert.equal(source.sha256,'7bd1077ab6e315920dc38a92b46092ac97cabf1bb23e2948415708c6d9747990');assert.equal(digest(readFileSync('./assets/furniture/meshy-room-v3/wardrobe.open.glb')),source.sha256);
 const fit=meshyFurnitureFit('wardrobe.open');assert.equal(fit.rotationX,0);assert.equal(fit.rotationY,0);assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});
});
test('B2.9 matching exact-model thumbnail and attributable published notice',()=>{
 assert.equal(meshyFurnitureThumbnailUrl('wardrobe.open'),'./assets/furniture/meshy-room-v1/thumbnails/'+spec.thumbnailFile);const thumb=readFileSync(meshyFurnitureThumbnailUrl('wardrobe.open'));assert.equal(digest(thumb),spec.thumbnailSha256);assert.equal(thumb.readUInt32BE(16),300);assert.equal(thumb.readUInt32BE(20),225);
 const notice=readFileSync('./assets/furniture/meshy-room-v1/'+spec.noticeFile);assert.equal(digest(notice),spec.noticeSha256);assert.match(notice.toString(),/vinish\.dev/);assert.match(notice.toString(),/creativecommons\.org\/licenses\/by\/4\.0/);assert.match(notice.toString(),/Modified for LifeSim/);
 const html=readFileSync('./index.html','utf8');assert.ok(html.includes('href="./assets/furniture/meshy-room-v1/'+spec.noticeFile+'"'));assert.ok(readFileSync('./.github/workflows/pages.yml','utf8').includes('cp assets/furniture/meshy-room-v1/'+spec.noticeFile+' site/assets/furniture/meshy-room-v1/'));
});
test('B2.9 corrupt asset rejected; previous storage resource identities retained',()=>{
 const b=Buffer.from(readFileSync(meshyFurnitureUrl('wardrobe.open')));b[b.length-1]^=1;assert.throws(()=>exact(b));
 assert.equal(meshyFurnitureSpec('wardrobe.classic').sha256,'e07d808f50f020a3993562cb9df4e3fa0dceff36a5e0190e59c37295a8fc5b53');assert.equal(meshyFurnitureSpec('dresser.arch').sha256,'9dcd0ab8c6040e4d13a4fdd6ab67b900d7483e905a9dd327e1ef6a479eeb2e9d');
 for(const key of ['unknown','__proto__',null])assert.equal(meshyFurnitureSpec(key),null);
});
