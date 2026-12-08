import assert from 'node:assert/strict';
import {test} from 'node:test';
import {accessorReceipt} from './accessor-receipt.mjs';
function sparseFixture(offset=0){
 const b=Buffer.alloc(offset+80,0);
 b.set([1,3],offset+2);
 for(let i=0;i<6;i++)b.writeFloatLE(i+1,offset+12+i*4);
 return {j:{accessors:[{componentType:5126,type:'VEC3',count:4,sparse:{count:2,indices:{bufferView:0,byteOffset:2,componentType:5121},values:{bufferView:1,byteOffset:4}}}],bufferViews:[{buffer:0,byteOffset:offset,byteLength:8},{buffer:0,byteOffset:offset+8,byteLength:28}]},b};
}
test('sparse implicit-zero base: unrelated absolute offsets do not affect exact receipt',()=>{
 const a=sparseFixture(),b=sparseFixture(13);
 assert.deepEqual(accessorReceipt(a,0),accessorReceipt(b,0));
 assert.equal(accessorReceipt(a,0).base,null);assert.equal(accessorReceipt(a,0).overrides.count,2);
});
test('sparse changed value and index are both detected',()=>{
 const a=sparseFixture(),v=sparseFixture(),i=sparseFixture();
 v.b.writeFloatLE(42,12);i.b[2]=0;
 assert.notDeepEqual(accessorReceipt(a,0),accessorReceipt(v,0));
 assert.notDeepEqual(accessorReceipt(a,0),accessorReceipt(i,0));
});
test('invalid sparse index order and truncated value storage fail closed',()=>{
 const a=sparseFixture(),b=sparseFixture();
 a.b[2]=3;b.j.bufferViews[1].byteLength--;
 assert.throws(()=>accessorReceipt(a,0),/strict ordered sparse indices/);
 assert.throws(()=>accessorReceipt(b,0),/accessor storage range/);
});
test('explicit base bytes, metadata and dense stride are compared',()=>{
 const a=sparseFixture(),b=sparseFixture();
 for(const x of [a,b]){x.j.bufferViews.push({buffer:0,byteOffset:36,byteLength:32});x.j.accessors[0].count=4;x.j.accessors[0].bufferView=2;x.j.accessors[0].type='VEC2'}
 // Both sparse rows are now VEC2, base occupies 32 bytes.
 b.b[36]=1;assert.notDeepEqual(accessorReceipt(a,0),accessorReceipt(b,0));
 b.b[36]=0;b.j.accessors[0].normalized=true;assert.notDeepEqual(accessorReceipt(a,0),accessorReceipt(b,0));
 const dense=()=>({j:{accessors:[{bufferView:0,componentType:5123,count:2,type:'VEC2'}],bufferViews:[{buffer:0,byteLength:12,byteStride:8}]},b:Buffer.from([1,0,2,0,8,8,8,8,3,0,4,0])});
 const x=dense(),y=dense();y.b[4]=99;assert.deepEqual(accessorReceipt(x,0),accessorReceipt(y,0));y.b[8]=7;assert.notDeepEqual(accessorReceipt(x,0),accessorReceipt(y,0));
});
