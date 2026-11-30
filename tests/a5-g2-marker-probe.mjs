import fs from 'node:fs';
import assert from 'node:assert/strict';
import {parseGlb,configure} from '../a5-preview/configure-avatar.mjs';
import {transferSeatMarker,buildSeatReference,transferCompactSeatMarker} from '../src/a5-g2-marker.mjs';
function body(sex,axes,outfit){
 const read=n=>parseGlb(fs.readFileSync('a5-preview/i2/'+n));
 return configure({body:read(sex+'-d1.glb'),lattice:read(sex+'-c.glb'),garment:read(outfit+'-opaque.glb'),coverage:JSON.parse(fs.readFileSync('a5-preview/i2/'+outfit+'-coverage.json')),rig:JSON.parse(fs.readFileSync('a5-preview/i2/rig.json')),sex,axes});
}
for(const [sex,ref,axes,outfit] of [['female',[1,-1,0],[.13,-.7,.45],'female_casualsuit02'],['male',[-1,1,0],[-.35,.55,.2],'male_worksuit01']]){
 const m=JSON.parse(fs.readFileSync('a5-preview/runtime/'+sex+'-g2-motion.json')),raw=fs.readFileSync('a5-preview/runtime/'+sex+'-g2-motion.bin');
 const bank={meta:m,tracks:m.tracks.map(t=>({...t,channels:t.channels.map(c=>({...c,outputData:{data:new Float32Array(raw.buffer.slice(raw.byteOffset+c.output.offset,raw.byteOffset+c.output.offset+c.output.count*4))}}))}))};
 const marker=JSON.parse(fs.readFileSync('a5-preview/runtime/'+sex+'-g2-seat.json')).contact;
 const r=body(sex,ref,outfit),a=body(sex,axes,outfit);
 assert.deepEqual(transferSeatMarker(r,r,bank,marker),marker);
 const moved=transferSeatMarker(r,a,bank,marker);
 const compact=JSON.parse(JSON.stringify(buildSeatReference(r,bank,marker)));
 assert.deepEqual(transferCompactSeatMarker(compact,a,bank,marker),moved);
 assert.throws(()=>transferCompactSeatMarker({...compact,contact:{...marker,y:marker.y+.01}},a,bank,marker),/identity/);
 assert.throws(()=>transferCompactSeatMarker({...compact,nearest:compact.nearest.slice(1)},a,bank,marker),/count/);
 assert.ok(Object.values(moved).every(Number.isFinite));assert.notDeepEqual(moved,marker);
 console.log('G2 configured marker',sex,JSON.stringify({reference:marker,morphed:moved}));
}
