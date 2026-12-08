// Diagnostic byte receipts for ordinary and glTF sparse accessors.
// No runtime decoder or geometry changes. Compare referenced logical byte
// ranges, not absolute offsets which can move with the material resources.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sizes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
const widths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const integer=(v,label)=>{assert.ok(Number.isSafeInteger(v)&&v>=0,label);return v};
const positive=(v,label)=>{integer(v,label);assert.ok(v>0,label);return v};
const receipt=b=>({bytes:b.byteLength,sha256:createHash('sha256').update(b).digest('hex')});
function storage(g,viewId,relative,count,rowBytes,packed=false){
 integer(viewId,'bufferView index');integer(relative,'relative offset');positive(count,'row count');positive(rowBytes,'row size');
 const view=g.j.bufferViews[viewId];assert.ok(view&&(view.buffer??0)===0,'one embedded bufferView');
 const start=integer(view.byteOffset??0,'view offset'),length=positive(view.byteLength,'view length');
 assert.ok(start+length<=g.b.byteLength,'view within binary chunk');
 if(packed)assert.equal(view.byteStride,undefined,'sparse storage packed');
 const stride=positive(view.byteStride??rowBytes,'stride');
 assert.ok(stride>=rowBytes&&relative+stride*(count-1)+rowBytes<=length,'accessor storage range');
 const data=Buffer.alloc(count*rowBytes);
 for(let i=0;i<count;i++){const off=start+relative+i*stride;data.set(g.b.subarray(off,off+rowBytes),i*rowBytes)}
 return data;
}
export function accessorReceipt(g,id){
 integer(id,'accessor index');const a=g.j.accessors[id];assert.ok(a,'known accessor');
 const count=positive(a.count,'accessor count'),n=widths[a.type],size=sizes[a.componentType];
 assert.ok(n&&size&&(a.type!=='MAT4'||a.componentType===5126),'supported accessor format');
 const rowBytes=n*size;
 const {bufferView,byteOffset,sparse,...metadata}=a;
 let base=null;
 if(bufferView===undefined){assert.equal(byteOffset??0,0,'implicit zero base offset')}
 else base=receipt(storage(g,bufferView,byteOffset??0,count,rowBytes));
 let overrides=null;
 if(sparse!==undefined){
  const {count:k,indices,values,...extra}=sparse;
  positive(k,'sparse count');assert.ok(k<=count&&indices&&values,'sparse shape');
  assert.ok([5121,5123,5125].includes(indices.componentType),'unsigned sparse indices');
  const indexSize=sizes[indices.componentType],indexBytes=storage(g,indices.bufferView,indices.byteOffset??0,k,indexSize,true);
  let prev=-1;for(let i=0;i<k;i++){const v=indexBytes.readUIntLE(i*indexSize,indexSize);assert.ok(v>prev&&v<count,'strict ordered sparse indices');prev=v}
  const valueBytes=storage(g,values.bufferView,values.byteOffset??0,k,rowBytes,true);
  const {bufferView:iv,byteOffset:io,...indexMeta}=indices;
  const {bufferView:vv,byteOffset:vo,...valueMeta}=values;
  overrides={count:k,extra,indexMeta,valueMeta,indices:receipt(indexBytes),values:receipt(valueBytes)};
 }
 return {metadata,base,overrides};
}
