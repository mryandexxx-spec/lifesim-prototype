// Exact extraction of the native A* and clearance primitives; no new solver.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const source=readFileSync('src/navigation.js','utf8');
function section(start,end){
 const i=source.indexOf(start),j=source.indexOf(end,i+start.length);
 assert.ok(i>=0&&j>i,start);return source.slice(i,j).trimEnd();
}
const deltas=section('const DELTAS =','function gridFor');
const simplify=section('function simplify(','/** Returns safe world waypoints');
const nearest=section('function dynamicNearest(','function dynamicFindPath');
const segment=section('function segmentHitsObstacle(','/** Conservative segment test');
const a=source.slice(source.indexOf('function dynamicFindPath(')).trimEnd();
assert.ok(a.startsWith('function dynamicFindPath(')&&a.endsWith('}')&&a.includes('const heap=[],pos=new Int32Array'));
const header='// Generated from pinned native navigation.js, do not commit.\nconst ACTOR_RADIUS=.26;\nconst DSTEP=.22;\n';
const injected='export function bindNativeSolver({isClearLine,isWalkable,nearestWalkable,dynamicGrid}){\n'+a+'\nreturn dynamicFindPath;\n}\n';
const out=header+[deltas,simplify,nearest,segment].join('\n')+'\nexport {dynamicNearest,segmentHitsObstacle};\n'+injected;
writeFileSync('diagnostic/world-02-geo-p2/native-solver.generated.mjs',out);
console.log(JSON.stringify({kind:'extraction',sha256:createHash('sha256').update(out).digest('hex'),nativeAStarBytes:Buffer.byteLength(a)}));
