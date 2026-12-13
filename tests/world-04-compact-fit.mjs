import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createProspectiveResidentialGeometry,createCompactResidentialWorld,restoreCompactResidentialWorld,compactNativeLotView} from '../src/city/native-lot.js';
import {proposeFurnitureMove,furnitureSolidBounds} from '../src/furniture-layout.js';
import {isCompactConstruction,BUILD_STEP} from '../src/construction.js';
import {validateCompactOwnerCheckpointBytes} from '../src/independent-migration-stage.js';
import {topology,ok,copy,raw as checkpoint,hash} from './world-04-social-lineage-fixture.mjs';

test('WORLD-04 three compact shells keep saved furniture and refuse wall and portal obstructions',()=>{
 const packet=JSON.parse(readFileSync(new URL('./fixtures/world-04-native-social-default-recorded.json',import.meta.url),'utf8')).packet;
 const pre=JSON.parse(readFileSync(new URL('./fixtures/world-04-native-social-continuation-recorded.json',import.meta.url),'utf8')).preCompletion;
 const report={lots:[],quotes:0,reads:[]};
 const save=()=>{if(process.env.WORLD_BANK_REPORT)writeFileSync(process.env.WORLD_BANK_REPORT,JSON.stringify(report));};
 try{
  for(const id of ['birch-court','sage-cottage','sun-court']){
   const geometry=ok(createProspectiveResidentialGeometry(topology,id)).geometry;
   const row={id,shell:geometry.shell,placements:[]};report.lots.push(row);save();
   const built=createCompactResidentialWorld(geometry);row.construction=built.ok?'valid':built.reason;save();
   const world=ok(built).world;
   const prior=packet.owners.find(x=>x.address.lotId===id);
   if(prior)assert.deepEqual(world,prior.layout.shared.world);
   const raw=copy(prior?.layout.shared.world??world),bytes=JSON.stringify(raw);
   const restored=ok(restoreCompactResidentialWorld(raw,geometry)).world;
   assert.deepEqual(restored,raw);assert.equal(JSON.stringify(raw),bytes);
   const {construction,furniture,outdoors}=restored;
   assert.ok(isCompactConstruction(construction));assert.ok(compactNativeLotView(geometry,restored));
   const find=key=>furniture.instances.find(x=>x.prefabId===key);
   function quote(item,x,z,context=construction){
    const pose={x,z,yaw:item.yaw};report.quotes++;
    const placement=proposeFurnitureMove(furniture,item.instanceId,pose,{construction:context,outdoors});
    row.placements.push({id:item.instanceId,branded:isCompactConstruction(context),pose,bounds:furnitureSolidBounds({...item,...pose}),ok:placement.ok,reason:placement.reason});save();
    return placement;
   }
   for(const item of furniture.instances)ok(quote(item,item.x,item.z));
   const shower=find('shower'),toilet=find('toilet'),west=geometry.shell.west*BUILD_STEP,north=geometry.shell.north*BUILD_STEP;
   const width=shower.x-furnitureSolidBounds(shower).minX;
   assert.equal(quote(shower,west+width+.03,shower.z).reason,'wall');
   const east=geometry.shell.east*BUILD_STEP,south=geometry.shell.south*BUILD_STEP;
   const box=furnitureSolidBounds(toilet),depth=toilet.z-box.minZ;
   assert.equal(quote(toilet,east-(box.maxX-toilet.x)-.03,1).reason,'wall');
   assert.equal(quote(toilet,0,north+depth+.03).reason,'wall');
   assert.equal(quote(toilet,0,south-(box.maxZ-toilet.z)-.03).reason,'wall');
   for(const x of [-2.4,2.4])assert.equal(quote(toilet,x,north+depth+.25).reason,'blocked-opening');
   // Pose misses the midpoint +/- radius, but clips a body at the actual crossing.
   for(const sign of [-1,1])assert.equal(quote(toilet,sign*(2.64+(box.maxX-toilet.x)),north+depth+.25).reason,'blocked-opening');
   assert.equal(quote(shower,shower.x,shower.z,raw.construction).reason,'compact-construction-context');
   assert.equal(quote(shower,west+width-.10,shower.z).reason,'room-bounds');
   assert.deepEqual(restored,raw);assert.equal(JSON.stringify(raw),bytes);
   if(prior)for(const [stage,layouts] of [['default',packet.layouts],['pre64',pre.layouts]]){
    const address=prior.address,layout=layouts[address.householdId],input=checkpoint(layout);
    const decoded=validateCompactOwnerCheckpointBytes(input,{topology,address});
    report.reads.push({id,stage,hash:hash(input),ok:decoded.ok,reason:decoded.reason});save();
    assert.deepEqual(ok(decoded).layout,layout);
    assert.equal(checkpoint(layout),input);
   }
  }
  assert.equal(report.reads.length,4);assert.equal(report.quotes,45);report.result='COMPACT_FIT';save();
 }catch(e){report.failure=e.stack;save();throw e;}
});
