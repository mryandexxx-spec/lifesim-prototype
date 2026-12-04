import {captureLocalCommandOwner,qualifyLocalInteraction} from '../src/city/command-owner.js';
import {newGardenRecord} from '../src/gardening.js';
import {outdoorCellAt} from '../src/lot-surface.js';
import {readFileSync} from 'node:fs';
import {newHousehold,loadHousehold} from '../src/household.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILD_LOT,BUILD_STEP} from '../src/construction.js';
import {findPath} from '../src/navigation.js';
import {createCityCatalog,localToCity} from '../src/city/catalog.js';
import {createLegacyLocalOwnerTopology} from '../src/city/live-owner-read.js';
import {nativeLotView,localNativeLot,captureNativeLotEdit,matchesNativeLotEdit} from '../src/city/native-lot.js';
const seed=()=>loadHousehold(JSON.parse(JSON.stringify(newHousehold('2026-11-26'))));
const make=()=>{const r=createCityCatalog({schema:1,cityId:'town',revision:1,
 districts:[{id:'district',nameKey:'district.name',available:true,transform:{x:0,z:0,yaw:0}}],
 lots:['a','b'].map((id,i)=>({id,districtId:'district',addressKey:'address.'+id,kind:'residential',available:true,
 manifestId:'home',bounds:BUILD_LOT,step:BUILD_STEP,transform:{x:i*40,z:0,yaw:i*Math.PI/2}})),
 portals:[],edges:[],legacyMappings:[{sourceSchema:1,lotId:'a'}]});
 assert.ok(r.ok);return r.catalog;};
test('LOT uses independent native layouts with scoped duplicate object ids and transformed routes',()=>{
 const c=make(),a=seed(),b=seed(),item=a.world.furniture.instances[0],id=item.instanceId;
 b.world.furniture.instances=b.world.furniture.instances.map(x=>x.instanceId===id?{...x,x:x.x+.5}:x);
 const va=nativeLotView(c,'a',a.world),vb=nativeLotView(c,'b',b.world);
 assert.ok(va&&vb);assert.equal(va.object({lotId:'b',instanceId:id}),null);
 assert.equal(va.object({lotId:'a',instanceId:id}).x,item.x);
 assert.equal(vb.object({lotId:'b',instanceId:id}).x,item.x+.5);
 const from={x:-7,z:-9},to={x:-7,z:-8};
 const expected=findPath(from,to,b.world);assert.ok(expected);
 assert.deepEqual(vb.localRoute(from,to),expected);
 const city=p=>localToCity(c,'b',p).point;
 const route=vb.cityRoute(city(from),city(to));assert.ok(route);
 assert.equal(route.length,expected.length);
 for(let i=0;i<route.length;i++)assert.ok(Math.hypot(route[i].x-city(expected[i]).x,route[i].z-city(expected[i]).z)<1e-8);
 const foreign=p=>localToCity(c,'a',p).point;
 assert.equal(vb.cityRoute(foreign(from),city(to)),null);
 assert.equal(vb.cityRoute(city(from),foreign(to)),null);
 assert.equal(nativeLotView(c,'missing',a.world),null);
});
test('LOT legacy mapping retains actual native bounds and rejects a different residence',()=>{
 const r=seed(),topology=createLegacyLocalOwnerTopology(),v=localNativeLot(r,topology);
 assert.ok(v);assert.deepEqual(v.bounds,BUILD_LOT);
 assert.equal(localNativeLot(r,{...topology,mapping:{...topology.mapping,dwellingId:'foreign'}}),null);
});

test('LOT live game ingress uses the mapped native lot for editors and walk admission',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(source,/const currentNativeLot=\(\)=>localNativeLot\(game,legacyOwnerTopology\)/);
 for(const name of ['enterFurniture','enterBuild','enterOutdoor']){
   const start=source.indexOf('const '+name+'=()=>{');
   assert.ok(start>=0,name);
   const body=source.slice(start,start+2800);
   assert.match(body,/const lot=currentNativeLot\(\);if\(!lot\)\{[^}]*return;\}/);
   assert.match(body,/setCameraBuildBounds\(\{minX:lotBounds\.minX\+1,maxX:lotBounds\.maxX-1,\s*minZ:lotBounds\.minZ\+1,maxZ:lotBounds\.maxZ-1/);
 }
 assert.match(source,/!currentNativeLot\(\)\?\.localRoute\(person\.position,\{x:command\.x,z:command\.z\}\)/);
 assert.match(source,/!currentNativeLot\(\)\?\.localRoute\(actor\.position,nearest\)/);
});

test('LOT editor admission survives native component edits but denies reused IDs on another root or mapping',()=>{
 const a=seed(),b=seed(),topology=createLegacyLocalOwnerTopology(),token=captureNativeLotEdit(a,topology);
 assert.ok(token);assert.ok(matchesNativeLotEdit(token,a,topology));
 a.world={...a.world,furniture:{...a.world.furniture}};
 assert.ok(matchesNativeLotEdit(token,a,topology));
 assert.equal(matchesNativeLotEdit(token,b,topology),false);
 assert.equal(matchesNativeLotEdit(token,a,createLegacyLocalOwnerTopology()),false);
 assert.equal(matchesNativeLotEdit(null,a,topology),false);
 assert.equal(captureNativeLotEdit(a,{...topology,mapping:{...topology.mapping,dwellingId:'foreign'}}),null);
});
test('LOT commit and history ingress keep the opened editor owner',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 for(const name of ['furniture','build','outdoor']){
  assert.ok(s.includes(name+'LotEdit=captureNativeLotEdit(game,legacyOwnerTopology)'));
  assert.ok(s.includes(name+'LotEdit=null'));
 }
 assert.match(s,/const currentFurnitureEconomy=[\s\S]{0,250}lotEditCurrent\(furnitureLotEdit\)/);
 assert.match(s,/const buildEdit=cmd=>\{\s*if\(!buildSession\|\|!lotEditCurrent\(buildLotEdit\)\)/);
 assert.match(s,/!lotEditCurrent\(buildLotEdit\)[^\n]*\n\s*const result=buildSession\[type\]\(\)/);
 assert.match(s,/const applyCommittedPool=[^\n]*\n\s*if\(!lotEditCurrent\(outdoorLotEdit\)\)/);
 assert.match(s,/if\(!outdoorMode\|\|!outdoorPending\?\.ok\)return;\s*if\(!lotEditCurrent\(outdoorLotEdit\)\)/);
 assert.match(s,/const navigateOutdoorHistory=direction=>\{\s*if\(!outdoorMode\)return;\s*if\(!lotEditCurrent\(outdoorLotEdit\)\)/);
});

test('LOT typed native targets distinguish identical plot, pool and fixture IDs on separate lots',()=>{
 const c=make(),a=seed(),b=seed();
 for(const [root,x] of [[a,18.25],[b,20.25]]){
  const cell=outdoorCellAt(x,8.25),out=root.world.outdoors;
  out.features=[{instanceId:'out-1',itemId:'garden.herb.mint',x,z:5,yaw:0}];
  out.gardens={'out-1':newGardenRecord(root.minutes)};
  out.pools=[{poolId:'pool-1',cells:[cell]},{poolId:'pool-2',cells:[cell+64]}];
  out.poolFixtures=[{fixtureId:'fixture-1',poolId:'pool-1',kind:'ladder',edgeCell:cell,side:'west'}];
 }
 const before=JSON.stringify([a,b]),va=nativeLotView(c,'a',a.world),vb=nativeLotView(c,'b',b.world);
 const plot=lotId=>({lotId,kind:'garden',id:'out-1'});
 assert.equal(va.target(plot('a')).x,18.25);assert.equal(vb.target(plot('b')).x,20.25);
 assert.equal(va.target(plot('b')),null);
 for(const view of [va,vb]){
  const lotId=view.lotId;
  assert.ok(view.target({lotId,kind:'pool',id:'pool-1'}));
  assert.ok(view.target({lotId,kind:'poolFixture',id:'fixture-1',poolId:'pool-1'}));
  assert.equal(view.target({lotId,kind:'poolFixture',id:'fixture-1',poolId:'pool-2'}),null);
  assert.equal(view.target({lotId,kind:'furniture',id:'out-1'}),null);
  assert.ok(Object.isFrozen(view.target(plot(lotId))));
 }
 assert.equal(JSON.stringify([a,b]),before);
 const mapping=createLegacyLocalOwnerTopology().mapping;
 const token=captureLocalCommandOwner(a,'mira',mapping);
 const garden={type:'garden',actionId:'water',instanceId:'out-1'};
 assert.ok(token);
 const admitted=qualifyLocalInteraction(token,a,mapping,garden);
 assert.equal(admitted.ok,true,admitted.reason);
 assert.equal(qualifyLocalInteraction(token,b,mapping,garden).reason,'stale-local-owner');
 delete a.world.outdoors.gardens['out-1'];
 assert.equal(qualifyLocalInteraction(token,a,mapping,garden).reason,'foreign-outdoor-target');
 assert.ok(vb.target(plot('b')));
});

test('LOT unified parcel editor and cross-section history share the same native lot admission',()=>{
 const s=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(s,/const lotEdit=parcel\?\.lotEdit\|\|captureNativeLotEdit\(game,legacyOwnerTopology\)/);
 assert.match(s,/if\(fresh\)parcel=\{lotEdit,/);
 assert.match(s,/function navigateParcelJournal\(direction\)\{\s*const p=parcel;\s*if\(!p\|\|!lotEditCurrent\(p.lotEdit\)\)[^\n]*\n\s*const step=p.journal.preview/);
 assert.match(s,/if\(action!=='exit'&&!lotEditCurrent\(p.lotEdit\)\)/);
 assert.match(s,/function parcelTap\(pos\)\{\s*if\(!parcel\|\|!lotEditCurrent\(parcel.lotEdit\)\)return/);
});
