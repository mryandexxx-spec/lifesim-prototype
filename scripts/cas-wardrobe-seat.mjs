/** Derive one new lower-base contact reference after verified wardrobe staging.
 * Uses the unchanged I2 composer and G2 marker; no body, pose or solver edits.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=resolve(process.argv[2]),scriptRoot=dirname(fileURLToPath(import.meta.url));
const get=path=>readFileSync(resolve(root,path));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const receipt=bytes=>({bytes:bytes.length,sha256:sha(bytes)});
const inputs={};
function verified(path,expected){
 assert.ok(expected&&Number.isSafeInteger(expected.bytes)&&/^[a-f0-9]{64}$/.test(expected.sha256),'input receipt '+path);
 const bytes=get(path),actual=receipt(bytes);
 assert.deepEqual(actual,{bytes:expected.bytes,sha256:expected.sha256},'input digest '+path);
 inputs[path]=actual;return bytes;
}
const runtimeRaw=get('RELEASE-MANIFEST.json');
assert.equal(sha(runtimeRaw),'3b4fe93dd8325b7c25c0b2340b522f63a841d3d9661f53e63a4894ba3b5752e3','pinned runtime manifest');
inputs['RELEASE-MANIFEST.json']=receipt(runtimeRaw);
const runtime=JSON.parse(runtimeRaw),released=path=>verified(path,runtime.files[path]);
const elegantPath='licenses/cas-elegant-v1/MANIFEST.json',elegantRaw=get(elegantPath);
assert.equal(sha(elegantRaw),'8eb356d878d72ddece13f5b225e858b451a26ada9aa73a646398e1ebbdfd7871','pinned elegant manifest');
inputs[elegantPath]=receipt(elegantRaw);
const elegant=JSON.parse(elegantRaw),outfit='male_elegantsuit01',mixed='male_mix_casual_elegant';
assert.equal(elegant.asset,outfit);
const generated=JSON.parse(process.argv[3]);

// Verify the executable staged inputs before importing the same production code.
released('configure-avatar.mjs');released('build/playcanvas.mjs');
const {parseGlb,configure}=await import(pathToFileURL(resolve(root,'configure-avatar.mjs')).href);
const bodyRaw=released('i2/male-d1.glb');
assert.equal(sha(bodyRaw),elegant.bodySourceSHA256,'elegant body identity');
const body=parseGlb(bodyRaw),lattice=parseGlb(released('i2/male-c.glb')),rig=JSON.parse(released('i2/rig.json'));
const garmentPath='i2/'+outfit+'-opaque.glb',coveragePath='i2/'+outfit+'-coverage.json';
const garment=verified(garmentPath,elegant.files['models/'+outfit+'-morph.glb']);
const coverage=verified(coveragePath,elegant.files['coverage/'+outfit+'-coverage.json']);
const mixedGarmentPath='i2/'+mixed+'-opaque.glb',mixedCoveragePath='i2/'+mixed+'-coverage.json';
const mixedGarment=verified(mixedGarmentPath,generated[mixedGarmentPath]);
const mixedCoverage=verified(mixedCoveragePath,generated[mixedCoveragePath]);
const variants=new Map([
 [outfit,{garment:parseGlb(garment),coverage:JSON.parse(coverage),indices:[14956*3]}],
 [mixed,{garment:parseGlb(mixedGarment),coverage:JSON.parse(mixedCoverage),indices:[2408*3,2626*3]}]
]);
function compose(name,axes){
 const {indices,...source}=variants.get(name);
 const bytes=configure({body,lattice,...source,rig,sex:'male',axes}),j=parseGlb(bytes).j,gm=j.meshes[1];
 assert.equal(j.skins.length,1);assert.equal(j.skins[0].joints.length,104);
 assert.equal(gm.weights.length,26);assert.equal(gm.extras.targetNames.length,26);
 assert.deepEqual(gm.primitives.map(p=>j.accessors[p.indices].count),indices,'original garment index witness '+name);
 return bytes;
}

const markerSource=readFileSync(resolve(scriptRoot,'../src/a5-g2-marker.mjs'),'utf8');
assert.equal(markerSource.split("'playcanvas'").length-1,1,'marker engine import anchor');
assert.equal(markerSource.split("'../a5-preview/configure-avatar.mjs'").length-1,1,'marker composer import anchor');
const markerCode=markerSource.replace("'playcanvas'","'./build/playcanvas.mjs'").replace("'../a5-preview/configure-avatar.mjs'","'./configure-avatar.mjs'");
const markerPath=resolve(root,'.wardrobe-seat-marker-build.mjs');
writeFileSync(markerPath,markerCode,{flag:'wx'});
let markerModule;
try{markerModule=await import(pathToFileURL(markerPath).href)}finally{unlinkSync(markerPath)}
const {buildSeatReference,transferCompactSeatMarker,transferSeatMarker}=markerModule;
const motionMeta=JSON.parse(released('runtime/male-g2-motion.json')),raw=released('runtime/male-g2-motion.bin');
const bank={meta:motionMeta,tracks:motionMeta.tracks.map(t=>({...t,channels:t.channels.map(c=>({...c,outputData:{data:new Float32Array(raw.buffer.slice(raw.byteOffset+c.output.offset,raw.byteOffset+c.output.offset+c.output.count*4))}}))}))};
const contact=JSON.parse(released('runtime/male-g2-seat.json')).contact;
const referenceAxes=[-1,1,0],reference=compose(outfit,referenceAxes);
const compact=Buffer.from(JSON.stringify(buildSeatReference(reference,bank,contact)));
assert.ok(compact.length>0&&compact.length<4000,'compact contact data budget');
const roundtrip=JSON.parse(compact),cases=[];
const axesSets=[referenceAxes,[.25,0,0],[.5,-.4,.35],[-.65,.3,-.25]];
for(const name of variants.keys())for(const axes of axesSets){
 const actual=name===outfit&&axes===referenceAxes?reference:compose(name,axes);
 const full=transferSeatMarker(reference,actual,bank,contact);
 assert.deepEqual(transferCompactSeatMarker(roundtrip,actual,bank,contact),full,'compact/full marker parity '+name+' '+axes);
 cases.push({outfit:name,axes:axes.slice(),composedBody:receipt(actual),contact:full});
}
assert.equal(cases.length,8,'two new pairs, reference plus three existing off-grid samples');
const corrupt=()=>JSON.parse(compact),negativeControls=[];
let bad=corrupt();bad.contact.x+=1;
assert.throws(()=>transferCompactSeatMarker(bad,reference,bank,contact),/reference contact identity/);
negativeControls.push('changed contact rejected');
bad=corrupt();bad.nearest[0].i=bad.lengths[bad.nearest[0].p];
assert.throws(()=>transferCompactSeatMarker(bad,reference,bank,contact),/reference index/);
negativeControls.push('out-of-range vertex rejected');
bad=corrupt();bad.nearest[1]=JSON.parse(JSON.stringify(bad.nearest[0]));
assert.throws(()=>transferCompactSeatMarker(bad,reference,bank,contact),/reference index/);
negativeControls.push('duplicate vertex rejected');

// Equal bytes to another outfit are permitted only as this actual derivation's
// result: the marker uses body vertex arrays, not garment or coverage indices.
const path='i2/mobile/'+outfit+'-seat.json',output=receipt(compact);
writeFileSync(resolve(root,path),compact,{flag:'wx'});
const assets={[garmentPath]:inputs[garmentPath],[coveragePath]:inputs[coveragePath],[path]:output};
const addedAssetPaths=[mixedGarmentPath,mixedCoveragePath,path];
const addedAssetBytes=inputs[mixedGarmentPath].bytes+inputs[mixedCoveragePath].bytes+output.bytes;
const sourcePaths=['scripts/cas-wardrobe-seat.mjs','scripts/cas-wardrobe-derive.py','src/a5-g2-marker.mjs'];
const sources=Object.fromEntries(sourcePaths.map(path=>[path,receipt(readFileSync(resolve(scriptRoot,'..',path)))]));
const report={schema:1,outfit,reference:{sex:'male',axes:referenceAxes,composedBody:receipt(reference)},inputs,sources,
 output:{path,...output},assets,seatParity:cases.length,cases,negativeControls,addedAssetPaths,addedAssetBytes};
writeFileSync(resolve(root,'wardrobe-seat-build.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log('CAS_WARDROBE_SEAT',JSON.stringify({outfit,referenceAxes,seatParity:cases.length,negativeControls,output:{path,...output},addedAssetBytes}));
