/** Derive one new lower-base contact reference after verified wardrobe staging.
 * Keeps the I2 marker gates and qualifies the canonical flat-foot sampler.
 * No body, pose, solver, mask or tolerance changes.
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

// Qualify the amended sampler from the whole staged production phase. Reversing
// exactly the three authorised edits must reproduce the frozen legacy module.
const phasePath='world-g2-seat-phase.mjs';
const phaseRaw=verified(phasePath,{bytes:12461,sha256:'bf99c10a18297ebb00297e5460a068869235f0437a8330f27379688c83d95beb'});
const phaseSource=phaseRaw.toString('utf8');
function once(source,from,to,label){
 assert.equal(source.split(from).length-1,1,label+' anchor');
 return source.replace(from,to);
}
assert.ok(!phaseSource.includes(',active=new Set(dense(g,p.indices))'),'canonical sampler has no render-index domain');
let legacySource=once(phaseSource,'ws=dense(g,p.attributes.WEIGHTS_0)','ws=dense(g,p.attributes.WEIGHTS_0),active=new Set(dense(g,p.indices))','legacy active domain');
legacySource=once(legacySource,'for(let i=0;i<pos.length/3;i++){const links=','for(const i of active){const links=','legacy iteration');
legacySource=once(legacySource,"'canonical foot geometry'","'visible foot geometry'",'legacy geometry guard');
const legacyPhase=receipt(Buffer.from(legacySource));
assert.equal(legacyPhase.sha256,'039005974de19b74579553b7582a9eace99b62542eaeb82a01b9ce861b26d24e','only the authorised sampler amendment');
const markerProbe='.wardrobe-seat-marker-probe.mjs';
function probeSource(source){
 source=once(source,"'playcanvas'","'./build/playcanvas.mjs'",'phase engine import');
 source=once(source,"'../src/a5-g2-marker.mjs?mob=2e'","'./"+markerProbe+"'",'phase marker import');
 for(const name of ['a5-g2-phase.mjs','meshy-seat-runtime.js','interaction-anchors.js']){
  source=once(source,"'../src/"+name+"'",JSON.stringify(pathToFileURL(resolve(scriptRoot,'../src',name)).href),'phase source import '+name);
 }
 assert.equal(source.split('function deriveFlatFeet(bytes){').length-1,1,'actual production sampler');
 return source+'\nexport {deriveFlatFeet};\n';
}
const temporary=[];
let canonicalFeet,legacyFeet;
try{
 for(const [name,text] of [[markerProbe,markerCode],['.wardrobe-seat-phase-canonical.mjs',probeSource(phaseSource)],['.wardrobe-seat-phase-legacy.mjs',probeSource(legacySource)]]){
  const path=resolve(root,name);writeFileSync(path,text,{flag:'wx'});temporary.push(path);
 }
 const [current,previous]=await Promise.all([
  import(pathToFileURL(resolve(root,'.wardrobe-seat-phase-canonical.mjs')).href),
  import(pathToFileURL(resolve(root,'.wardrobe-seat-phase-legacy.mjs')).href)
 ]);
 canonicalFeet=current.deriveFlatFeet;legacyFeet=previous.deriveFlatFeet;
}finally{for(const path of temporary.reverse())unlinkSync(path)}

// These additional cases use the editor's actual barefoot/footwear assembly,
// while the original marker qualification above retains its frozen composer.
verified('editor-configure-avatar.mjs',{bytes:7399,sha256:'722f704f24cf9a20c7e60f0b770a9be564cd1e021b9b69fa6780e178a71ae63f'});
const footwearSource=readFileSync(resolve(scriptRoot,'cas-footwear-compose.mjs'));
verified('footwear-compose.mjs',receipt(footwearSource));
const {configure:configureProduction}=await import(pathToFileURL(resolve(root,'editor-configure-avatar.mjs')).href);
const {composeFootwear}=await import(pathToFileURL(resolve(root,'footwear-compose.mjs')).href);
const footwearManifest=JSON.parse(readFileSync(resolve(scriptRoot,'../assets/cas-footwear-v1/manifest.json')));
const shoePath='footwear/male_sneakers.glb',shoeCoveragePath='footwear/male_sneakers-coverage.json';
const sneakers=parseGlb(verified(shoePath,footwearManifest.files[shoePath]));
const sneakerCoverage=JSON.parse(verified(shoeCoveragePath,footwearManifest.files[shoeCoveragePath]));
const femaleBody=parseGlb(released('i2/female-d1.glb')),femaleLattice=parseGlb(released('i2/female-c.glb'));
const previousOutfits=[
 {sex:'male',name:'male_casualsuit02',body,lattice,referenceAxes},
 {sex:'female',name:'female_sportsuit01',body:femaleBody,lattice:femaleLattice,referenceAxes:[1,-1,0]}
];
const legacyCases=[],footwearCases=[],flatNegatives=[];
const refReceipt=refs=>receipt(Buffer.from(JSON.stringify(refs)));
for(const previous of previousOutfits){
 const garment=parseGlb(released('i2/'+previous.name+'-opaque.glb')),coverage=JSON.parse(released('i2/'+previous.name+'-coverage.json'));
 for(const axes of [previous.referenceAxes,...axesSets.slice(1)]){
  const bytes=configureProduction({body:previous.body,lattice:previous.lattice,garment,coverage,rig,sex:previous.sex,axes});
  const current=canonicalFeet(bytes),legacy=legacyFeet(bytes);
  assert.deepEqual(current,legacy,'complete legacy foot reference parity '+previous.name+' '+axes);
  legacyCases.push({outfit:previous.name,sex:previous.sex,axes:axes.slice(),composedBody:receipt(bytes),reference:refReceipt(current),vertexCounts:current.map(f=>f.vertexCount)});
 }
}
let maskedLegacyRejected=0,negativeFixture;
for(const name of variants.keys())for(const axes of axesSets){
 const {indices,...source}=variants.get(name),args={body,lattice,...source,rig,sex:'male',axes};
 const barefoot=configureProduction(args),shod=composeFootwear(args,sneakers,sneakerCoverage);
 const j=parseGlb(shod).j,gm=j.meshes[1],shoe=j.meshes[2];
 assert.equal(j.skins.length,1);assert.equal(j.skins[0].joints.length,104);
 assert.deepEqual(gm.primitives.map(p=>j.accessors[p.indices].count),indices,'foot qualification garment witness '+name);
 assert.equal(shoe.extras.targetNames.length,26);
 assert.deepEqual(shoe.primitives.map(p=>j.accessors[p.indices].count).sort((a,b)=>a-b),[12978,29757,29757],'actual three sneaker primitives');
 const barefootRefs=canonicalFeet(barefoot),shodRefs=canonicalFeet(shod);
 assert.deepEqual(shodRefs,barefootRefs,'complete canonical footwear reference parity '+name+' '+axes);
 assert.throws(()=>legacyFeet(shod),/visible foot geometry/,'legacy sampler rejects the masked sneaker body '+name+' '+axes);
 maskedLegacyRejected++;
 footwearCases.push({outfit:name,axes:axes.slice(),barefoot:receipt(barefoot),shod:receipt(shod),reference:refReceipt(shodRefs),vertexCounts:shodRefs.map(f=>f.vertexCount),legacyRejected:true});
 if(name===outfit&&axes===axesSets[2])negativeFixture=barefoot;
}
assert.equal(legacyCases.length,8);assert.equal(footwearCases.length,8);assert.equal(maskedLegacyRejected,8);

// JSON-only corruptions retain the original binary data and exercise the real
// guards. They cannot change the sampler, solver, thresholds or rendered masks.
function changedGlb(bytes,change){
 const {j,b}=parseGlb(bytes);change(j);
 const json=Buffer.from(JSON.stringify(j)),n=(json.length+3)&~3,out=Buffer.alloc(28+n+b.length,32);
 [0x46546c67,2,out.length,n,0x4e4f534a].forEach((v,i)=>out.writeUInt32LE(v,i*4));
 json.copy(out,20);out.writeUInt32LE(b.length,20+n);out.writeUInt32LE(0x004e4942,24+n);out.set(b,28+n);
 return out;
}
assert.ok(negativeFixture,'qualified off-grid negative fixture');
const missingFoot=changedGlb(negativeFixture,j=>{
 const node=j.nodes.find(n=>n.name==='foot.L');assert.ok(node);node.name='missing-foot-control';
});
assert.throws(()=>canonicalFeet(missingFoot),/foot bone/);
flatNegatives.push('missing foot bone rejected');
const shiftedFrame=changedGlb(negativeFixture,j=>{
 const node=j.nodes.find(n=>n.mesh===0&&n.skin===0);assert.ok(node);node.translation=[.1,0,0];
});
assert.throws(()=>canonicalFeet(shiftedFrame),/mesh coordinate frame/);
flatNegatives.push('transformed mesh frame rejected');
const noFootGeometry=changedGlb(negativeFixture,j=>{
 const eyes=j.meshes[0].primitives.filter(p=>j.materials[p.material].name==='eyes');
 assert.equal(eyes.length,1,'actual eye primitive control');j.meshes[0].primitives=eyes;
});
assert.throws(()=>canonicalFeet(noFootGeometry),/canonical foot geometry/);
flatNegatives.push('missing canonical foot geometry rejected');
assert.equal(flatNegatives.length,3);
const flatFootQualification={
 schema:1,success:true,productionPhase:{path:phasePath,...receipt(phaseRaw)},legacyPhase,
 legacyReferenceParity:legacyCases.length,footwearParity:footwearCases.length,maskedLegacyRejected,
 negativeControls:flatNegatives,legacyCases,footwearCases
};

// Equal bytes to another outfit are permitted only as this actual derivation's
// result: the marker uses body vertex arrays, not garment or coverage indices.
const path='i2/mobile/'+outfit+'-seat.json',output=receipt(compact);
writeFileSync(resolve(root,path),compact,{flag:'wx'});
const assets={[garmentPath]:inputs[garmentPath],[coveragePath]:inputs[coveragePath],[path]:output};
const addedAssetPaths=[mixedGarmentPath,mixedCoveragePath,path];
const addedAssetBytes=inputs[mixedGarmentPath].bytes+inputs[mixedCoveragePath].bytes+output.bytes;
const sourcePaths=['scripts/cas-wardrobe-seat.mjs','scripts/cas-wardrobe-derive.py','scripts/cas-footwear-compose.mjs',
 'assets/cas-footwear-v1/manifest.json','src/a5-g2-marker.mjs','src/a5-g2-phase.mjs','src/meshy-seat-runtime.js','src/interaction-anchors.js'];
const sources=Object.fromEntries(sourcePaths.map(path=>[path,receipt(readFileSync(resolve(scriptRoot,'..',path)))]));
const report={schema:1,outfit,reference:{sex:'male',axes:referenceAxes,composedBody:receipt(reference)},inputs,sources,
 output:{path,...output},assets,seatParity:cases.length,cases,negativeControls,flatFootQualification,addedAssetPaths,addedAssetBytes};
writeFileSync(resolve(root,'wardrobe-seat-build.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log('CAS_WARDROBE_SEAT',JSON.stringify({outfit,referenceAxes,seatParity:cases.length,negativeControls,
 flatFootQualification:{legacyReferenceParity:legacyCases.length,footwearParity:footwearCases.length,maskedLegacyRejected,negativeControls:flatNegatives},
 output:{path,...output},addedAssetBytes}));
