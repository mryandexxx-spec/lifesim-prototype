import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {meshyFurnitureSpec} from '../src/meshy-furniture-policy.js';
const spec=meshyFurnitureSpec('wardrobe.classic');
const root=new URL('../assets/furniture/meshy-room-v1/',import.meta.url);
const digest=b=>createHash('sha256').update(b).digest('hex');
const read=()=>readFileSync(new URL(spec.assetFile,root));
function validate(b){
 assert.equal(digest(b),spec.sha256,'exact wardrobe resource');
 assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
 const n=b.readUInt32LE(12),g=JSON.parse(b.subarray(20,20+n).toString());
 assert.equal(g.extensionsRequired?.length??0,0);assert.equal(g.animations?.length??0,0);assert.equal(g.skins?.length??0,0);
 const p=g.meshes.flatMap(m=>m.primitives);assert.equal(p.length,6);
 assert.equal(p.reduce((a,p)=>a+g.accessors[p.indices].count/3,0),7809);
 assert.ok(b.length<=396260);assert.ok(g.materials.length<=6);
 for(const x of p){assert.equal(g.accessors[x.attributes.POSITION].componentType,5126);assert.equal(g.accessors[x.attributes.NORMAL].componentType,5126);if(x.attributes.TEXCOORD_0!==undefined){const uv=g.accessors[x.attributes.TEXCOORD_0];assert.equal(uv.componentType,5123);assert.equal(uv.normalized,true);}}
 assert.deepEqual(g.nodes.slice(1).map(n=>n.name),['carcass','door-right','door-left','drawer']);
 return g;
}
test('B2.7 exact admitted wardrobe GLB and matching real thumbnail stay within measured mobile envelope',()=>{
 validate(read());const thumb=readFileSync(new URL('thumbnails/'+spec.thumbnailFile,root));assert.equal(digest(thumb),spec.thumbnailSha256);assert.equal(thumb.readUInt32BE(16),300);assert.equal(thumb.readUInt32BE(20),225);
});
test('B2.7 corrupted model bytes are rejected before resource admission',()=>{const bad=Buffer.from(read());bad[bad.length-1]^=1;assert.throws(()=>validate(bad),/exact wardrobe resource/);});
