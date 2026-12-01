import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PAINT_CONTENT_IDS,PAINT_SUBJECTS,PAINT_COMPOSITION_SHAPES} from '../src/painting.js';
test('each original subject has a safe declarative composition and palette',()=>{
 for(const id of PAINT_CONTENT_IDS){
  const subject=PAINT_SUBJECTS[id],parts=PAINT_COMPOSITION_SHAPES[id];assert.ok(subject&&parts.length);
  for(const [kind,x,y,w,h,color] of parts){
   assert.ok(['sphere','box'].includes(kind));assert.ok([x,y,w,h].every(Number.isFinite));
   assert.ok(w>0&&h>0);assert.match(subject.palette[color],/^#[0-9a-f]{6}$/i);
  }
 }
});
test('exact artwork scope guard uses both ids, existing renderer and transaction',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(s,/w\.id===ref\.workId&&w\.ownerId===ref\.ownerId/);
 assert.match(s,/if\(contextGuard&&!contextGuard\(\)\)return/);
 assert.match(s,/renderPaintingPortfolio\(host,actor,ref\.ownerId,canControl,\(\)=>renderUx3Artwork\(true\),ref\.workId,guard\)/);
 assert.match(s,/selected==='artwork'&&ux3ArtworkRef===ref&&Boolean\(resolveUx3Artwork\(ref\)\)/);
});
