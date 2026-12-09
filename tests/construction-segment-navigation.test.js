import test from 'node:test';
import assert from 'node:assert/strict';
import {newConstructionWorld,proposeConstructionEdit,constructionWallAt,constructionWallAlongSegment,constructionWallSegments,constructionOpeningEdgeIds,starterShellSegments} from '../src/construction.js';
import {newFurnitureWorld} from '../src/furniture-catalog.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {createProspectiveResidentialGeometry,createCompactResidentialWorld,compactNativeLotView} from '../src/city/native-lot.js';
import {isWalkable,isClearLine,findPath} from '../src/navigation.js';
const copy=x=>JSON.parse(JSON.stringify(x)),ok=r=>{assert.equal(r.ok,true,r.reason);return r;};
const edit=(w,c)=>ok(proposeConstructionEdit(w,c)).world;
const room=()=>edit(newConstructionWorld(),{type:'room',from:{x:14,z:-2},to:{x:18,z:2}});
const top=ok(createNeighborhoodTopology()),nativeRadius=.26,half=nativeRadius+.055;
const compact=lot=>{const geometry=ok(createProspectiveResidentialGeometry(top,lot)).geometry;return {geometry,world:ok(createCompactResidentialWorld(geometry)).world};};
let pureQueries=0,pointQueries=0;
function wall(w,a,b){assert.ok(++pureQueries<=16000,'frozen pure-query ceiling');return constructionWallAlongSegment(w,a,b);}
function clear(a,b,w){assert.ok(++pureQueries<=16000);return isClearLine(a,b,w);}
function route(a,b,w){assert.ok(++pureQueries<=16000);const r=findPath(a,b,w);assert.ok(r?.length&&r.length<=32,'bounded native alternative');return r;}
function safeRoute(start,goal,world){
 let previous=start;const points=route(start,goal,world);
 for(const next of points){
  assert.equal(clear(previous,next,world),true);assert.equal(clear(next,previous,world),true);
  const d=Math.hypot(next.x-previous.x,next.z-previous.z),t=Math.min(1,.165/d);
  assert.equal(clear(previous,{x:previous.x+(next.x-previous.x)*t,z:previous.z+(next.z-previous.z)*t},world),true,'actual movement prefix');
  for(let i=0;i<=16;i++){const t=i/16,p={x:previous.x+(next.x-previous.x)*t,z:previous.z+(next.z-previous.z)*t};assert.equal(clear(previous,p,world),true,'fixed prefix');}
  previous=next;
 }
 assert.deepEqual(previous,goal);return points;
}
test('native wall clip rejects the actual recorded doorway corner and finds a safe original-goal route',()=>{
 const {world}=compact('birch-court'),before=JSON.stringify(world),p={x:1.7186557892777807,z:-1.113446526054611},q={x:1.9000000000000004,z:-1.5999999999999996};
 const prefix={x:1.7762808748076797,z:-1.2680568410975337};
 assert.ok([p,q,prefix].every(p=>isWalkable(p.x,p.z,world)));
 for(const [a,b] of [[p,q],[q,p],[p,prefix],[prefix,p]]){assert.equal(wall(world,a,b),true);assert.equal(clear(a,b,world),false);}
 const path=safeRoute(p,{x:1.95,z:-2.5},world);assert.notDeepEqual(path,[q,{x:1.95,z:-2.5}]);assert.equal(JSON.stringify(world),before);
});
test('native wall zero-length intervals agree with the unchanged point predicate at frozen cell boundaries',()=>{
 const base=room(),door=edit(base,{type:'door',edgeId:'v:28,0'}),arch=edit(base,{type:'arch',edgeId:'v:28,0'}),window=edit(base,{type:'window',edgeId:'v:28,0'});
 const floor=edit(newConstructionWorld(),{type:'floor',from:{x:14,z:-2},to:{x:16,z:2}}),solid=edit(floor,{type:'door',edgeId:'starter:east:0'}),closed=edit(solid,{type:'remove-opening',id:solid.openings[0].id});
 const removed=edit(base,{type:'erase-wall',edgeId:'starter:east:0'});
 const worlds=[newConstructionWorld(),base,door,arch,window,floor,solid,closed,removed,compact('sage-cottage').world.construction,compact('birch-court').world.construction];
 for(const world of worlds){
  const cells=constructionWallSegments(world),selected=[cells.find(w=>w.axis==='h'),cells.find(w=>w.axis==='v')];
  for(const w of selected){assert.ok(w);const h=w.axis==='h',start=(h?w.i:w.j)*.5,n=(h?w.j:w.i)*.5;
   for(const tangent of [start-nativeRadius,start-nativeRadius+1e-9,start+.25,start+.5+nativeRadius,start+.5+nativeRadius+1e-9])
    for(const normal of [n-half-1e-9,n-half,n-half+1e-9,n,n+half-1e-9,n+half,n+half+1e-9]){
     const p=h?{x:tangent,z:normal}:{x:normal,z:tangent};assert.ok(++pointQueries<=2048);
     assert.equal(wall(world,p,p),constructionWallAt(world,p.x,p.z),'same native point semantics '+JSON.stringify(p));
    }
  }
 }
 assert.equal(pointQueries,770);
});
test('native wall normal faces remain open for exact parallel and endpoint-only contact',()=>{
 const w=edit(newConstructionWorld(),{type:'room',from:{x:14,z:0},to:{x:18,z:4}}),a={x:15,z:half},b={x:17,z:half};
 assert.equal(constructionWallAt(w,a.x,a.z),false);assert.equal(wall(w,a,b),false);assert.equal(wall(w,b,a),false);
 assert.equal(wall(w,{x:15,z:half-1e-9},{x:17,z:half-1e-9}),true);
 assert.equal(wall(w,{x:16,z:half+1},{x:16,z:half}),false,'normal face contact only');
  assert.equal(wall(w,{x:16,z:half},{x:16,z:half+1}),false,'reverse normal face contact');
 assert.equal(wall(w,{x:16,z:half},{x:16,z:half-.1}),true,'entering open interior');
 assert.equal(wall(w,a,a),false);
 const horizontal=room(),vertical=edit(room(),{type:'wall',from:{x:16,z:-.5},to:{x:16,z:.5}});
 for(const [owner,p,q] of [[horizontal,{x:16,z:-2+half+1},{x:16,z:-2+half}],
  [vertical,{x:16+half+1,z:0},{x:16+half,z:0}]]){
  const expected=constructionWallAt(owner,q.x,q.z); // Native float point, not an idealized decimal boundary.
  assert.equal(wall(owner,p,q),expected,'nonzero wall normal endpoint');assert.equal(wall(owner,q,p),expected,'nonzero reverse endpoint');
 }
 const interior=edit(room(),{type:'wall',from:{x:15,z:0},to:{x:15.5,z:0}});
 for(const [p,q,expected] of [[{x:14.5,z:1},{x:16,z:-1},true],[{x:14.5,z:half},{x:16,z:half},false]]){
  assert.equal(wall(interior,p,q),expected,'interior tangent cuts');assert.equal(wall(interior,q,p),expected,'reverse interior cuts');
 }
});
test('native horizontal vertical and co-located structural cells retain their collision ownership',()=>{
 const base=room();
 for(const [a,b] of [[{x:16,z:-3},{x:16,z:-1}],[{x:13,z:.25},{x:15,z:.25}]]){assert.equal(wall(base,a,b),true);assert.equal(wall(base,b,a),true);}
 const removed=edit(base,{type:'erase-wall',edgeId:'starter:east:0'});
 assert.ok(removed.starterRemoved.includes('starter:east:0'));assert.ok(removed.wallEdges.some(w=>w.id==='v:28,0'));
 assert.equal(constructionWallAt(removed,14,.25),true);assert.equal(wall(removed,{x:13,z:.25},{x:15,z:.25}),true);
});
test('native doors arches windows and aliased jamb endpoints preserve exact opening semantics',()=>{
 const base=room();
 for(const [type,blocked] of [['door',false],['arch',false],['window',true]]){
  const w=edit(base,{type,edgeId:'v:28,0'}),a={x:13,z:.25},b={x:15,z:.25};
  assert.equal(wall(w,a,b),blocked,type);assert.equal(wall(w,b,a),blocked,type);
  if(type==='window')continue;
  const ids=constructionOpeningEdgeIds(w,['door','arch']);assert.ok(ids.has('v:28,0')&&ids.has('starter:east:0'));
  const opened=w.wallEdges.filter(e=>ids.has(e.id)&&e.axis==='v'&&e.i===28),lower=Math.min(...opened.map(e=>e.j))*.5;
  const on={x:14,z:lower+nativeRadius},inside={x:14,z:lower+nativeRadius+1e-9};
  assert.equal(constructionWallAt(w,on.x,on.z),true);assert.equal(wall(w,on,on),true,'tangent end inclusive');
  assert.equal(constructionWallAt(w,inside.x,inside.z),false);assert.equal(wall(w,inside,inside),false);
  const closed=edit(w,{type:'remove-opening',id:w.openings[0].id});assert.equal(wall(closed,a,b),true);
 }
});
test('native starter removal and deliberate solid sides preserve historic cosmetic cutaways',()=>{
 const floor=edit(newConstructionWorld(),{type:'floor',from:{x:14,z:-2},to:{x:16,z:2}}),a={x:13,z:2},b={x:15,z:2};
 assert.equal(wall(floor,a,b),false);const solid=edit(floor,{type:'door',edgeId:'starter:east:0'});assert.equal(wall(solid,a,b),true);
 let w=newConstructionWorld();for(const i of [20,21,22])w=edit(w,{type:'erase-wall',edgeId:'starter:north:'+i});
 const north=w.starterShell.north*.5;assert.equal(wall(w,{x:10.75,z:north-1},{x:10.75,z:north+1}),false);
});
test('native segment contexts keep legacy missing compact brands and same-revision replacements distinct',()=>{
 for(const w of [null,undefined,{},newConstructionWorld(),{construction:newConstructionWorld()}])assert.equal(wall(w,{x:0,z:0},{x:100,z:100}),false);
 const furniture=newFurnitureWorld(),a={x:0,z:.5},b={x:.2,z:.5};assert.equal(clear(a,b,{furniture}),clear(a,b,{furniture,construction:newConstructionWorld()}));
 const original=compact('birch-court').world,raw=copy(original);assert.equal(raw.construction.schema,2);
 assert.equal(wall(raw,{x:0,z:1.5},{x:.1,z:1.5}),true);assert.equal(clear({x:0,z:1.5},{x:.1,z:1.5},raw),false);
 const base=room(),door=edit(base,{type:'door',edgeId:'v:28,0'}),window=edit(base,{type:'window',edgeId:'v:28,0'});
 assert.equal(door.revision,window.revision);
 for(let i=0;i<3;i++){assert.equal(wall(window,{x:13,z:.25},{x:15,z:.25}),true);assert.equal(wall(door,{x:13,z:.25},{x:15,z:.25}),false);}
});
test('native original compact stage and both opposing lanes retain safe geometry without actor simulation',()=>{
 for(const lot of ['sage-cottage','birch-court']){
  const {geometry,world}=compact(lot),before=JSON.stringify(world),interior=compactNativeLotView(geometry,world).sites.find(s=>s.id==='interior').point,front=geometry.shell.north*.5;
  const outside={x:1.95,z:front-1},inside={x:1.95,z:front+1},otherIn={x:2.55,z:front+1},otherOut={x:2.55,z:front-1};
  for(const [a,b] of [[interior,outside],[outside,inside],[otherIn,otherOut]])safeRoute(a,b,world);
  assert.equal(JSON.stringify(world),before);
 }
 console.log('NATIVE_WALL_PURE '+JSON.stringify({pureQueries,pointQueries,nativeQuanta:0}));
});
