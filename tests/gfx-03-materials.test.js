import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {surfacePixels,createInteriorMaterialPack,SURFACE_TEXTURE_SIZE,SURFACE_TEXTURE_BYTES,INTERIOR_FINISHES} from '../src/world-material-render.js';
const material=()=>({diffuse:{r:.7,g:.5,b:.3},opacity:1,metalness:0,gloss:.28,
 diffuseMap:null,diffuseMapTiling:{set(x,y){this.x=x;this.y=y;}},updates:0,update(){this.updates++;}});
function harness(){
 const allocated=[];
 class Texture{constructor(device,options){this.options=options;allocated.push(this);this.bytes=new Uint8Array(options.width*options.height*4);}lock(){return this.bytes;}unlock(){this.ready=true;}destroy(){this.destroyed=true;}}
 const pc={Texture,PIXELFORMAT_SRGBA8:20,FILTER_LINEAR_MIPMAP_LINEAR:5,FILTER_LINEAR:1,ADDRESS_REPEAT:0};
 return {allocated,pc,device:{},materials:Object.fromEntries(Object.keys(INTERIOR_FINISHES).filter(k=>k!=='porcelain').map(k=>[k,material()])),starterFloor:material(),porcelain:material()};
}
test('original deterministic seamless-periodic color maps fit bounded mip budget',()=>{
 const wood=surfacePixels('wood'),weave=surfacePixels('weave');
 assert.equal(wood.length,SURFACE_TEXTURE_SIZE**2*4);assert.deepEqual(wood,surfacePixels('wood'));
 assert.notDeepEqual(wood,weave);assert.equal(SURFACE_TEXTURE_BYTES,174760);
 for(const bytes of [wood,weave]){
  let lo=255,hi=0;
  for(let i=0;i<bytes.length;i+=4){assert.equal(bytes[i],bytes[i+1]);assert.equal(bytes[i],bytes[i+2]);assert.equal(bytes[i+3],255);lo=Math.min(lo,bytes[i]);hi=Math.max(hi,bytes[i]);}
  assert.ok(lo>=225&&hi-lo>=10&&hi<=255);
 }
 assert.throws(()=>surfacePixels('unknown'));
});
test('two sRGB maps, shared finishes, unchanged color/opacity and no texture on construction floor',()=>{
 const h=harness(),before={...h.starterFloor.diffuse};
 const r=createInteriorMaterialPack(h);
 assert.deepEqual(r,{enabled:true,textureCount:2,textureBytes:174760,size:128});
 assert.equal(h.allocated.length,2);assert.ok(h.allocated.every(t=>t.ready&&t.options.mipmaps&&t.options.format===20));
 assert.strictEqual(h.starterFloor.diffuseMap,h.allocated[0]);assert.strictEqual(h.materials.rug.diffuseMap,h.allocated[1]);
 assert.equal(h.materials.floor.diffuseMap,null);assert.deepEqual(h.starterFloor.diffuse,before);
 assert.equal(h.starterFloor.opacity,1);assert.equal(h.starterFloor.metalness,0);
 assert.equal(h.starterFloor.useMetalness,true);assert.ok(h.porcelain.gloss>h.starterFloor.gloss&&h.starterFloor.gloss>h.materials.rug.gloss);
});
test('legacy and unsupported engine do not allocate or alter materials',()=>{
 for(const mode of ['legacy','unsupported']){
  const h=harness();if(mode==='unsupported')delete h.pc.PIXELFORMAT_SRGBA8;
  const r=createInteriorMaterialPack({...h,enabled:mode!=='legacy'});
  assert.equal(r.enabled,false);assert.equal(r.reason,mode);assert.equal(h.allocated.length,0);
  assert.equal(h.starterFloor.updates,0);assert.equal(h.materials.rug.updates,0);
 }
});
test('texture upload failure releases partial allocations and preserves legacy finishes',()=>{
 const h=harness(),T=h.pc.Texture;
 h.pc.Texture=class extends T{lock(){if(h.allocated.length===2)throw Error('upload');return super.lock();}};
 const r=createInteriorMaterialPack(h);
 assert.equal(r.reason,'texture-unavailable');assert.ok(h.allocated.every(t=>t.destroyed));
 assert.equal(h.starterFloor.updates,0);assert.equal(h.materials.rug.updates,0);
});
test('src/game.js wires world pack at boot and Pages packages exact new module',()=>{
 const game=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const pages=readFileSync(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
 assert.match(game,/import \{createInteriorMaterialPack\} from '\.\/world-material-render\.js';/);
 assert.match(game,/enabled:materialMode!=='legacy'/);
 assert.match(game,/box\('floor',4\.625,-0\.032,0,19\.25,\.12,8\.65,interiorMaterials\.enabled\?starterFloorMaterial:M\.floor\)/);
 assert.match(game,/buildBox\('F5 floor surface'[^\n]*M\.floor\)/);
 assert.match(pages,/cp src\/world-material-render\.js site\/src\//);
});
