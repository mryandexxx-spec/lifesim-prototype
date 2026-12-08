import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {meshyFurnitureSpec,meshyFurnitureUrl,meshyFurnitureThumbnailUrl,meshyFurnitureFit} from '../src/meshy-furniture-policy.js';
import {OF_INTERIOR_ENTRIES} from '../src/of-interior-assets.js';
import {FURNITURE_SUPPORT_SURFACES} from '../src/furniture-support-surfaces.js';
const spec=meshyFurnitureSpec('dresser.arch'),digest=b=>createHash('sha256').update(b).digest('hex');
function validate(b){
 assert.equal(digest(b),'9dcd0ab8c6040e4d13a4fdd6ab67b900d7483e905a9dd327e1ef6a479eeb2e9d');
 assert.equal(b.length,595996);assert.equal(b.readUInt32LE(8),b.length);assert.equal(b.toString('ascii',0,4),'glTF');
 const g=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
 assert.equal(g.extensionsRequired?.length??0,0);assert.equal(g.animations?.length??0,0);assert.equal(g.skins?.length??0,0);
 const p=g.meshes.flatMap(m=>m.primitives);assert.equal(p.length,5);assert.equal(g.materials.length,2);assert.equal(g.images.length,3);assert.equal(p.reduce((a,p)=>a+g.accessors[p.indices].count/3,0),3429);
 assert.deepEqual(g.nodes.slice(1).map(n=>n.name),['carcass','drawer-bottom','drawer-middle','drawer-top']);
 assert.deepEqual(spec.articulation.parts.map(p=>[p.name,p.stationary,p.translation]),[['drawer-bottom',true,[0,0,0]],['drawer-middle',true,[0,0,0]],['drawer-top',false,[0,0,-.25]]]);
 return g;
}
test('B2.8 exact commode resource, matching thumbnail and canonical support identity',()=>{
 const url=meshyFurnitureUrl('dresser.arch');assert.equal(url,'./assets/furniture/meshy-room-v1/'+spec.assetFile);validate(readFileSync(url));
 assert.equal(meshyFurnitureThumbnailUrl('dresser.arch'),'./assets/furniture/meshy-room-v1/thumbnails/'+spec.thumbnailFile);
 const thumb=readFileSync(meshyFurnitureThumbnailUrl('dresser.arch'));assert.equal(digest(thumb),spec.thumbnailSha256);assert.equal(thumb.readUInt32BE(16),300);assert.equal(thumb.readUInt32BE(20),225);
 const fit=meshyFurnitureFit('dresser.arch');assert.equal(fit.rotationX,0);assert.equal(fit.rotationY,0);assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});
 const s=FURNITURE_SUPPORT_SURFACES['dresser.arch'][0];assert.equal(s.assetPath,url.slice(2));assert.equal(s.assetSHA256,spec.sha256);assert.equal(s.planeY,1.097499966621399);assert.deepEqual(s.region,[-.78,.78,-.38,.38]);assert.equal(s.edgeInset,.025);assert.equal(s.supportTolerance,.001);assert.equal(s.id,'top');assert.equal(s.version,2);assert.deepEqual(s.reserved,[{id:'front-access',rect:[-.94,.94,-.55,-.42],height:.30}]);
});
test('B2.8 byte corruption fails and every other OF model keeps its original resolution',()=>{
 const b=Buffer.from(readFileSync(meshyFurnitureUrl('dresser.arch')));b[b.length-1]^=1;assert.throws(()=>validate(b));
 for(const e of OF_INTERIOR_ENTRIES.filter(e=>e.sku!=='dresser.arch'))assert.equal(meshyFurnitureUrl(e.sku),'./assets/furniture/of-r2/'+e.sku+'.glb');
 for(const s of ['unknown','__proto__',null]){assert.equal(meshyFurnitureSpec(s),null);assert.equal(meshyFurnitureUrl(s),null);assert.equal(meshyFurnitureThumbnailUrl(s),null);assert.equal(meshyFurnitureFit(s),null);}
});
