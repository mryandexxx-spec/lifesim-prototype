import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {BUILD_LOT,BUILD_STEP} from '../src/construction.js';
import {outdoorCellAt,outdoorCellCenter,OUTDOOR_GRID_WIDTH,OUTDOOR_GRID_HEIGHT} from '../src/lot-surface.js';
import {createCityCatalog,getLot,getDistrict,getPortal,resolveLegacyLot,localToCity,cityToLocal,lotCellAt,lotCellCenter,planPortalRoute,resolveLotObject,catalogSnapshot} from '../src/city/catalog.js';
const bytes=readFileSync(new URL('./fixtures/world-02-b0.json',import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'),'dfcf7d7d49b0a35658b8a2e632f2d539aa1fb14ede71f653ccb012f66df539ce');
const raw=()=>JSON.parse(bytes),ok=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r;},make=(r=raw())=>ok(createCityCatalog(r)).catalog;
const route=(c,from,to,expectedRevision=c.revision)=>planPortalRoute(c,{from,to,expectedRevision});
const near=(a,b)=>assert.ok(Math.abs(a-b)<=1e-8,a+' != '+b);
test('starter grid: every native center and boundary samples',()=>{
 const c=make(),l=ok(resolveLegacyLot(c,1)).lot;
 assert.deepEqual(l.bounds,BUILD_LOT);assert.equal(l.step,BUILD_STEP);
 assert.equal(l.grid.width,OUTDOOR_GRID_WIDTH);assert.equal(l.grid.height,OUTDOOR_GRID_HEIGHT);
 for(let i=0;i<3072;i++){const p=outdoorCellCenter(i);assert.deepEqual(lotCellCenter(c,l.id,i),p);assert.equal(lotCellAt(c,l.id,p.x,p.z),outdoorCellAt(p.x,p.z));assert.equal(lotCellAt(c,l.id,p.x,p.z),i);}
 for(const x of [-9.00001,-9,-8.5,0,22.99999,23,23.00001,NaN])for(const z of [-12.00001,-12,-11.5,0,11.99999,12,12.00001,Infinity])assert.equal(lotCellAt(c,l.id,x,z),outdoorCellAt(x,z));
 for(const i of [-1,3072,1.5,NaN])assert.equal(lotCellCenter(c,l.id,i),outdoorCellCenter(i));
 assert.equal(resolveLegacyLot(c,2).reason,'unknown-legacy-mapping');
});
test('held-out geometry and explicit composed yaw convention',()=>{
 const c=make(),l=getLot(c,'lot-third'),d=getDistrict(c,l.districtId);
 assert.equal(l.grid.width,36);assert.equal(l.grid.height,14);assert.equal(l.grid.cells,504);
 for(let i=0;i<504;i++){const p=lotCellCenter(c,l.id,i);assert.equal(lotCellAt(c,l.id,p.x,p.z),i);}
 const f=(t,p)=>({x:t.x+Math.cos(t.yaw)*p.x-Math.sin(t.yaw)*p.z,z:t.z+Math.sin(t.yaw)*p.x+Math.cos(t.yaw)*p.z});
 for(const lot of c.lots)for(const p of [{x:0,z:0},{x:lot.bounds.minX,z:lot.bounds.minZ},{x:lot.bounds.maxX,z:lot.bounds.maxZ},{x:1.234,z:-.789}]){
  const expected=f(getDistrict(c,lot.districtId).transform,f(lot.transform,p)),actual=ok(localToCity(c,lot.id,p)).point;
  near(actual.x,expected.x);near(actual.z,expected.z);
  const restored=ok(cityToLocal(c,lot.id,actual)).point;near(restored.x,p.x);near(restored.z,p.z);
 }
 assert.equal(localToCity(c,'missing',{x:0,z:0}).reason,'unknown-lot');assert.equal(localToCity(c,l.id,{x:NaN,z:0}).reason,'invalid-point');
 assert.equal(lotCellAt(c,l.id,11,0),null);assert.equal(lotCellAt(c,l.id,-7,-3),0);
});
test('immutable catalog, deterministic data-only reorder and names',()=>{
 const r=raw(),c=make(r),before=JSON.stringify(ok(catalogSnapshot(c)).value);
 r.lots[0].bounds.minX=999;r.districts[0].transform.x=999;r.portals[0].point.x=999;
 assert.equal(JSON.stringify(ok(catalogSnapshot(c)).value),before);
 assert.throws(()=>{c.lots[0].grid.width=1;},TypeError);
 assert.throws(()=>{getPortal(c,'p-z').point.x=12;},TypeError);
 const shuffled=raw();for(const k of ['districts','lots','portals','edges','legacyMappings'])shuffled[k].reverse();
 assert.equal(JSON.stringify(ok(catalogSnapshot(make(shuffled))).value),before);
 shuffled.districts.forEach((d,i)=>d.nameKey='renamed.'+i);
 const other=make(shuffled);assert.deepEqual(route(other,'p-z','p-third'),route(c,'p-z','p-third'));
 assert.equal(ok(resolveLegacyLot(other,1)).lot.id,'lot-z');
 assert.equal(getLot(c,'constructor'),null);
});
test('route direction, costs, closed and stale revisions',()=>{
 const c=make(),r=ok(route(c,'p-z','p-third'));
 assert.equal(r.cost,6);assert.deepEqual(r.edgeIds,['e-za','e-at']);assert.deepEqual(r.portalIds,['p-z','p-a','p-third']);
 assert.equal(route(c,'p-third','p-z').reason,'unreachable');
 assert.equal(route(c,'p-third','p-public').reason,'unreachable');
 assert.equal(route(c,'p-z','p-third',6).reason,'stale-catalog');
 assert.equal(route(c,'p-z','missing').reason,'unknown-portal');
 assert.equal(ok(route(c,'p-z','p-z')).cost,0);
 const x=raw();x.lots.find(l=>l.id==='lot-a').available=false;
 const closed=make(x);assert.equal(route(closed,'p-a','p-third').reason,'closed-portal');assert.equal(ok(route(closed,'p-z','p-third')).cost,9);
 x.districts.find(d=>d.id==='d-third').available=false;
 assert.equal(route(make(x),'p-z','p-third').reason,'closed-portal');
 assert.equal(planPortalRoute({},{}).reason,'invalid-topology');
 const cyc=raw();cyc.edges.push({id:'e-az',from:'p-a',to:'p-z',cost:0,enabled:true});
 assert.equal(ok(route(make(cyc),'p-z','p-third')).cost,6);
});
test('scoped object references never fall back to another lot',()=>{
 const c=make(),a=Object.freeze({owner:'lot-a'}),z=Object.freeze({owner:'lot-z'});
 const index=new Map([['lot-z',new Map([['item-1',z]])],['lot-a',new Map([['item-1',a]])]]);
 assert.equal(ok(resolveLotObject(c,index,{lotId:'lot-a',instanceId:'item-1'})).value,a);
 assert.equal(ok(resolveLotObject(c,index,{lotId:'lot-z',instanceId:'item-1'})).value,z);
 assert.equal(resolveLotObject(c,index,{instanceId:'item-1'}).reason,'invalid-object-reference');
 assert.equal(resolveLotObject(c,index,{lotId:'lot-third',instanceId:'item-1'}).reason,'unknown-object');
 assert.equal(resolveLotObject(c,index,{lotId:'missing',instanceId:'item-1'}).reason,'unknown-lot');
});
test('reject invalid topology without normalization that loses values',()=>{
 const mutations=[
 r=>r.districts.push(r.districts[0]),r=>r.lots.push(r.lots[0]),r=>r.portals.push(r.portals[0]),r=>r.edges.push(r.edges[0]),
 r=>r.lots[1].districtId=r.lots[0].districtId,r=>r.lots[0].districtId='missing',r=>r.lots[0].transform.x=Infinity,r=>r.lots[0].transform.scale=2,
 r=>r.lots[0].step=.7,r=>r.portals[0].point.x=999,r=>r.edges[0].to='missing',r=>r.edges[0].cost=-1,
 r=>r.legacyMappings[0].lotId='missing',r=>r.legacyMappings.push(r.legacyMappings[0]),r=>r.revision=0,r=>r.portals[0].districtId='d-z',
 r=>r.lots[0].bounds.maxX=r.lots[0].bounds.minX,r=>r.lots[0].step=0,r=>r.lots[0].bounds.minX=NaN
 ];
 for(const mutate of mutations){const r=raw();mutate(r);assert.equal(createCityCatalog(r).reason,'invalid-topology',mutate.toString());}
});
function scale(n){
 const r={schema:1,cityId:'scale-city',revision:1,districts:[],lots:[],portals:[],edges:[],legacyMappings:[]};
 for(let i=0;i<n;i++){
  const id='d-'+i;r.districts.push({id,nameKey:'district.'+i,transform:{x:i*80,z:i*3,yaw:i*.02},available:true});
  for(let j=0;j<4;j++){const k=i*4+j,l='lot-'+k,p='p-'+k;r.lots.push({id:l,districtId:id,addressKey:'address.'+j,kind:'residential',transform:{x:j*20,z:0,yaw:0},bounds:{minX:0,maxX:12,minZ:0,maxZ:8},step:.5,available:true,manifestId:'fixture'});r.portals.push({id:p,lotId:l,point:{x:1,z:1}});if(k)r.edges.push({id:'e-'+k,from:'p-'+(k-1),to:p,cost:1,enabled:true});}
 }
 return r;
}
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
test('bounded static scale: 10/50/100 districts, 5 warm samples',()=>{
 for(const n of [10,50,100]){
  const r=scale(n);make(r);
  const builds=[],lookups=[];let heap=0,bytes=0;
  for(let i=0;i<5;i++){
   globalThis.gc?.();const before=process.memoryUsage().heapUsed,t=performance.now(),c=make(r);builds.push(performance.now()-t);
   const start=performance.now();
   for(let j=0;j<1000;j++){
    const id='lot-'+(j%(n*4));
    assert.equal(getLot(c,id).id,id);
   }
   lookups.push(performance.now()-start);
   assert.equal(ok(route(c,'p-0','p-'+(n*4-1))).cost,n*4-1);
   bytes=Buffer.byteLength(JSON.stringify(ok(catalogSnapshot(c)).value));heap=Math.max(heap,process.memoryUsage().heapUsed-before);
  }
  const metrics={districts:n,lots:n*4,buildMedianMs:median(builds),buildMaxMs:Math.max(...builds),lookupMedianMs:median(lookups),lookupMaxMs:Math.max(...lookups),serializedBytes:bytes,heapDeltaEstimateBytes:heap};
  console.log('WORLD_B0_SCALE '+JSON.stringify(metrics));
  if(n===100){assert.ok(metrics.buildMedianMs<=100);assert.ok(metrics.lookupMedianMs<=50);}
 }
});
