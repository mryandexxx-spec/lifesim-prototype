import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';
import {FURNITURE_PRODUCT_BY_ID} from '../src/furniture-products.js';
import {sleepBedProfile,adaptiveSleepRate,SLEEP_STANDARD_PROFILE,SLEEP_PREMIUM_PROFILE,SLEEP_LUXURY_PROFILE} from '../src/need-balance.js';
import {newFurnitureWorld,restoreFurnitureWorld} from '../src/furniture-catalog.js';
import {newFurnitureShop,buyMarketItem,storeMarketItem,sellMarketItem} from '../src/furniture-shop.js';
import {newGame,chooseAction,arrive,tick} from '../src/simulation.js';
import {meshyFurnitureSpec,meshyFurnitureUrl,meshyFurnitureThumbnailUrl,meshyFurnitureFit} from '../src/meshy-furniture-policy.js';
import {bedPartFrame} from '../src/meshy-furniture-visual.js';
const sku='bed.aurora',spec=meshyFurnitureSpec(sku);
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const world=itemDefinitionId=>({furniture:{instances:[{instanceId:'bed1',prefabId:'bed',itemDefinitionId,location:'home'}]}});
test('Aurora is a separate SKU and legacy sleep profiles stay intact',()=>{
  const p=FURNITURE_PRODUCT_BY_ID[sku];assert.equal(p.price,1500);assert.equal(p.prefabId,'bed');assert.equal(p.sleepQuality,'luxury');
  assert.equal(sleepBedProfile(world(sku),'bed1'),SLEEP_LUXURY_PROFILE);
  assert.equal(sleepBedProfile(world('bed.platform'),'bed1'),SLEEP_STANDARD_PROFILE);
  assert.equal(sleepBedProfile(world('legacy.bed'),'bed1'),SLEEP_STANDARD_PROFILE);
  assert.equal(sleepBedProfile(world('bed.canopy'),'bed1'),SLEEP_PREMIUM_PROFILE);
  assert.equal(sleepBedProfile(world(sku),'unknown'),SLEEP_STANDARD_PROFILE);
  assert.equal(adaptiveSleepRate(SLEEP_LUXURY_PROFILE,90,0),.12);
  assert.equal(adaptiveSleepRate(SLEEP_LUXURY_PROFILE,0,359),.30);
});
test('actual Aurora purchase uses existing finance and exact save identity',()=>{
  const empty={...newFurnitureWorld(),instances:[]},shop=newFurnitureShop();
  const residents={residents:[{x:3.4,z:3.5},{x:-3.4,z:3.5}]};
  const b=buyMarketItem(empty,shop,sku,{x:0,z:0,yaw:90},residents);
  assert.equal(b.ok,true,JSON.stringify(b));assert.equal(b.shop.credits,3500);assert.equal(shop.credits,5000);
  const item=b.world.instances.find(i=>i.instanceId===b.instanceId);
  assert.equal(item.itemDefinitionId,sku);assert.equal(item.purchasePriceCredits,1500);
  assert.deepEqual(restoreFurnitureWorld(JSON.parse(JSON.stringify(b.world))),b.world);
  assert.equal(sleepBedProfile({furniture:b.world},b.instanceId),SLEEP_LUXURY_PROFILE);
  assert.equal(storeMarketItem(b.world,b.shop,b.instanceId,{lockedInstanceIds:[b.instanceId]}).reason,'reserved');
  const other=newFurnitureWorld().instances.find(i=>i.prefabId==='bed');
  const withOther={...b.world,instances:[...b.world.instances,other]};
  const sold=sellMarketItem(withOther,b.shop,b.instanceId);
  assert.equal(sold.ok,true,JSON.stringify(sold));assert.equal(sold.shop.credits,4550);
});
test('native sleep reaches full energy within approved budget, manual minimum unchanged',()=>{
  for(const start of [0,10,40,70,80,100]){
    const s=newGame();s.needs.energy=start;s.autonomy.enabled=false;
    assert.ok(chooseAction(s,'bed',false));arrive(s);s.action.targetInstanceId='bed1';
    let minutes=0;while(s.action&&minutes<400){tick(s,1,world(sku));minutes++;}
    assert.equal(s.action,null);assert.ok(minutes<=361);assert.ok(s.needs.energy>=99.97);
    if(start===100)assert.equal(minutes,30);
  }
});
test('exact original game asset, thumbnail, notice and independently addressable GLB nodes',()=>{
  const b=read(meshyFurnitureUrl(sku));assert.equal(b.length,spec.bytes);assert.equal(hash(b),spec.sha256);
  assert.equal(hash(read(meshyFurnitureThumbnailUrl(sku))),spec.thumbnailSha256);
  assert.equal(hash(read('./assets/furniture/meshy-room-v1/'+spec.noticeFile)),spec.noticeSha256);
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);
  const jl=b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,20+jl));
  const names=doc.nodes.map(n=>n.name);
  for(const n of [...spec.bedding.parts.map(p=>p.name),spec.bedding.accent])assert.equal(names.filter(v=>v===n).length,1,n);
  const tris=doc.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+doc.accessors[p.indices].count/3,0);
  assert.equal(tris,29804);assert.ok(b.length<1.5*1024*1024);assert.ok(doc.images.every(i=>!i.uri));
  const fit=meshyFurnitureFit(sku);assert.deepEqual(fit.scale,{x:1,y:1,z:1});assert.deepEqual(fit.offset,{x:0,y:0,z:0});
});
test('per-part transition is reversible, independently addressable, and folded before seat phase',()=>{
  for(const p of spec.bedding.parts){
    const rest=p.name.startsWith('Duvet_')?p.anchor:[0,0,0];
    const idle=bedPartFrame(p,rest,0),sleep=bedPartFrame(p,rest,1);
    assert.deepEqual(idle,bedPartFrame(p,rest,0));
    if(p.kind==='sleep'){assert.equal(idle.enabled,false);assert.equal(sleep.enabled,true);}
    else {assert.deepEqual(idle.position,rest);assert.deepEqual(idle.scale,[1,1,1]);}
    assert.deepEqual(sleep,bedPartFrame(p,rest,.24));
    for(let i=0;i<=100;i++){const f=bedPartFrame(p,rest,i/100);assert.ok([...f.scale,...f.position].every(Number.isFinite));}
  }
});

test('live game.js dispatches exact instance and independent slot progress, including CAS exit',()=>{
  const gameSource=read('src/game.js').toString('utf8');
  const start=gameSource.indexOf('    const quiltStart=perf?performance.now():0;');
  const end=gameSource.indexOf('    if(perf)perf.quilt=performance.now()-quiltStart;',start);
  assert.ok(start>=0&&end>start,'src/game.js native quilt loop');
  const fragment=gameSource.slice(start,end);
  const a={id:'a',findByName:()=>null},b={id:'b',findByName:()=>null};
  const calls=[];
  const ctx={perf:null,game:{world:{furniture:{instances:[
    {instanceId:'a',prefabId:'bed',location:'home'},
    {instanceId:'b',prefabId:'bed',location:'home'},
    {instanceId:'stored',prefabId:'bed',location:'storage'}
  ]}}},decorNodes:new Map([['a',a],['b',b]]),HOUSEHOLD_IDS:['alex','mira'],
    bedVisualTargets:{alex:'a',mira:'a'},bedStates:{alex:{slot:'left',progress:.42},mira:{slot:'right',progress:1}},
    residentCasSceneIds:()=>['cas1'],casCareFrames:new Map([['cas1',{kind:'bed',targetId:'b',slot:'right',progress:.67,exiting:true,sleepSeconds:10}]]),
    bedBeddingPose:()=>({depth:.45}),BED_SLOTS:{left:{x:-3.18},right:{x:-2.06}},
    meshyFurniture:{setCasBedCover:()=>false,setBedCover:()=>true,
      setBedPresentation:(node,progress)=>calls.push([node.id,{...progress}])},
    casQuiltHidden:new WeakSet(),performance:{now:()=>1}};
  runInNewContext('(()=>{'+fragment+'})()',ctx,{timeout:1000});
  assert.deepEqual(JSON.parse(JSON.stringify(calls)),[['a',{left:.42,right:1}],['b',{left:0,right:.67}]]);
  calls.length=0;ctx.bedStates.alex.progress=0;
  runInNewContext('(()=>{'+fragment+'})()',ctx,{timeout:1000});
  assert.deepEqual(JSON.parse(JSON.stringify(calls)),[['a',{left:0,right:1}],['b',{left:0,right:.67}]]);
});
