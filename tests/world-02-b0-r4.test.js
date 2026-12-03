import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCityCatalog,getLot,getDistrict,resolveLegacyLot,localToCity,cityToLocal,lotCellAt,lotCellCenter,planPortalRoute,resolveLotObject,catalogSnapshot} from '../src/city/catalog.js';
import {createLotGrid,cellAt,cellCenter,AUTHORED_COORD_LIMIT,GRID_MIN_STEP,GRID_MAX_STEP,GRID_MAX_CELLS} from '../src/city/lot-grid.js';
import {MAX_EDGE_COST,MAX_PORTALS} from '../src/city/portal-graph.js';
const bytes=readFileSync(new URL('./fixtures/world-02-b0-r4.json',import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'),'7afae295207eb0ffcc29c19c2c579795af1bb26addb142cdde2154e67f092b4a');
const raw=()=>JSON.parse(bytes),ok=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r;},make=(r=raw())=>ok(createCityCatalog(r)).catalog;
const route=(c,from='p-z',to='p-third')=>planPortalRoute(c,{from,to,expectedRevision:c.revision});
const near=(a,b)=>assert.ok(Math.abs(a-b)<=1e-8,a+' != '+b);
const snap=c=>ok(catalogSnapshot(c)).value;
const clone=x=>JSON.parse(JSON.stringify(x));
const f64=new DataView(new ArrayBuffer(8));
function nextUp(x){
 if(x===0)return Number.MIN_VALUE;if(x===Infinity)return x;
 f64.setFloat64(0,x);const bits=f64.getBigUint64(0);f64.setBigUint64(0,x>0?bits+1n:bits-1n);return f64.getFloat64(0);
}
const nextDown=x=>-nextUp(-x);
function edgesAndCenters(g,exhaust=true){
 const {bounds:b,step:s,width:w,height:h,cells:n}=g;
 const samples=exhaust?Array.from({length:n},(_,i)=>i):[0,w-1,w,Math.floor(n/2),n-1].filter(i=>i<n);
 for(const i of samples){const p=cellCenter(g,i);assert.equal(cellAt(g,p.x,p.z),i);}
 const z=b.minZ+s/2,x=b.minX+s/2;
 for(const i of new Set([0,1,Math.floor(w/2),w-1,w].filter(i=>i>=0&&i<=w))){
  const edge=b.minX+i*s;
  assert.equal(cellAt(g,nextDown(edge),z),i===0?null:i-1);
  assert.equal(cellAt(g,edge,z),i===w?null:i);
  assert.equal(cellAt(g,nextUp(edge),z),i===w?null:i);
 }
 for(const i of new Set([0,1,Math.floor(h/2),h-1,h].filter(i=>i>=0&&i<=h))){
  const edge=b.minZ+i*s;
  assert.equal(cellAt(g,x,nextDown(edge)),i===0?null:(i-1)*w);
  assert.equal(cellAt(g,x,edge),i===h?null:i*w);
  assert.equal(cellAt(g,x,nextUp(edge)),i===h?null:i*w);
 }
}
test('numeric envelope rejects counterexamples and exact lattice preserves adjacent edges',()=>{
 const bad=[
 [{minX:1e16,maxX:1e16+4,minZ:0,maxZ:4},2],
 [{minX:0,maxX:1,minZ:0,maxZ:1},.1],
 [{minX:0,maxX:1.000000000001,minZ:0,maxZ:1},.25],
 [{minX:0,maxX:1,minZ:0,maxZ:1},1/128],
 [{minX:0,maxX:128,minZ:0,maxZ:128},128],
 [{minX:0,maxX:1024,minZ:0,maxZ:1024},1/64],
 [{minX:0,maxX:1,minZ:0,maxZ:1},.375]
 ];
 for(const [b,s] of bad){assert.equal(createLotGrid(b,s),null);const r=raw();r.lots[0].bounds=b;r.lots[0].step=s;assert.equal(createCityCatalog(r).reason,'invalid-topology');}
 for(const s of [GRID_MIN_STEP,.375,GRID_MAX_STEP]){
  const m=AUTHORED_COORD_LIMIT;
  for(const low of [-m,m-4*s]){
   const g=createLotGrid({minX:low,maxX:low+4*s,minZ:low,maxZ:low+3*s},s);
   assert.ok(g);edgesAndCenters(g);
  }
 }
 const max=createLotGrid({minX:0,maxX:64,minZ:0,maxZ:64},GRID_MIN_STEP);assert.equal(max.cells,GRID_MAX_CELLS);edgesAndCenters(max,false);
 const cross=createLotGrid({minX:-100000,maxX:100000,minZ:-1,maxZ:1},.25);assert.ok(cross);edgesAndCenters(cross,false);
 const r=raw();r.districts[0].transform.x=1e16;assert.equal(createCityCatalog(r).reason,'invalid-topology');
 const q=raw();q.lots[0].transform.yaw=101*Math.PI;assert.equal(createCityCatalog(q).reason,'invalid-topology');
 const q2=raw();q2.portals[0].point.x=100001;assert.equal(createCityCatalog(q2).reason,'invalid-topology');
 const ext=raw();ext.districts[0].transform={x:100000,z:-100000,yaw:99*Math.PI};ext.lots[0].transform={x:100000,z:-100000,yaw:-100*Math.PI};
 const c=make(ext);for(const p of [{x:100000,z:-100000},{x:-9,z:12},{x:1.234,z:5.678}]){
  const back=ok(cityToLocal(c,'lot-z',ok(localToCity(c,'lot-z',p)).point)).point;near(back.x,p.x);near(back.z,p.z);
 }
 assert.equal(localToCity(c,'lot-z',{x:1000001,z:0}).reason,'invalid-point');
 assert.equal(cityToLocal(c,'lot-z',{x:Infinity,z:0}).reason,'invalid-point');
});
test('integral route costs prevent overflow; stable fixed-ID ties and finite alternatives',()=>{
 for(const bad of [Number.MAX_VALUE,Infinity,NaN,-1,1.5,MAX_EDGE_COST+1]){
  for(const alternate of [false,true]){const r=raw();r.edges[0].cost=bad;r.edges[1].cost=Number.MAX_VALUE;r.edges[2].enabled=alternate;
   const rejected=createCityCatalog(r);assert.equal(rejected.reason,'invalid-topology');assert.match(rejected.detail,/edge-cost-range/);}
 }
 const tooMany=raw();tooMany.portals=new Array(MAX_PORTALS+1).fill(tooMany.portals[0]);assert.equal(createCityCatalog(tooMany).detail,'portal-count-limit');
 const r=raw();r.edges[0].cost=MAX_EDGE_COST;r.edges[1].cost=MAX_EDGE_COST;r.edges[2].enabled=false;
 assert.equal(ok(route(make(r))).cost,2*MAX_EDGE_COST);r.edges[2].enabled=true;assert.equal(ok(route(make(r))).cost,9);
 const tie=raw();tie.edges.push({id:'e-za-parallel',from:'p-z',to:'p-a',cost:4,enabled:true},{id:'e-cycle',from:'p-a',to:'p-z',cost:0,enabled:true},{id:'e-zpub',from:'p-z',to:'p-public',cost:4,enabled:true},{id:'e-pubt',from:'p-public',to:'p-third',cost:2,enabled:true});
 const result=ok(route(make(tie)));assert.equal(result.cost,6);assert.deepEqual(result.edgeIds,['e-za','e-at']);
 tie.edges.reverse();tie.portals.reverse();assert.deepEqual(route(make(tie)),result);
});
test('supplemental held-out stride, all centers, and complete ID bijection',()=>{
 const original=raw(),c=make(original);
 assert.equal(getLot(c,'lot-third').step,.25);assert.equal(getLot(c,'lot-third').grid.width,59);assert.equal(getLot(c,'lot-third').grid.height,33);
 for(const l of c.lots){
  edgesAndCenters(l.grid);
  for(let i=0;i<l.grid.cells;i++){const p=lotCellCenter(c,l.id,i);assert.equal(lotCellAt(c,l.id,p.x,p.z),i);}
  for(const p of [{x:l.bounds.minX,z:l.bounds.maxZ},{x:l.bounds.maxX,z:l.bounds.minZ},{x:0,z:0}]){
   const back=ok(cityToLocal(c,l.id,ok(localToCity(c,l.id,p)).point)).point;near(back.x,p.x);near(back.z,p.z);
  }
 }
 const renamed=clone(original),maps={};for(const k of ['districts','lots','portals','edges']){
  maps[k]=new Map(renamed[k].map((x,i)=>[x.id,'new-'+k+'-'+(renamed[k].length-i)]));
  for(const x of renamed[k])x.id=maps[k].get(x.id);
  renamed[k].reverse();
 }
 renamed.cityId='renamed-city';
 for(const d of renamed.districts)d.nameKey='label.'+d.id;
 for(const l of renamed.lots)l.districtId=maps.districts.get(l.districtId);
 for(const p of renamed.portals){if(p.lotId)p.lotId=maps.lots.get(p.lotId);else p.districtId=maps.districts.get(p.districtId);}
 for(const e of renamed.edges){e.from=maps.portals.get(e.from);e.to=maps.portals.get(e.to);}
 for(const m of renamed.legacyMappings)m.lotId=maps.lots.get(m.lotId);
 const other=make(renamed),first=ok(route(c)),second=ok(route(other,maps.portals.get('p-z'),maps.portals.get('p-third')));
 assert.equal(first.cost,second.cost);assert.deepEqual(second.portalIds,first.portalIds.map(id=>maps.portals.get(id)));assert.deepEqual(second.edgeIds,first.edgeIds.map(id=>maps.edges.get(id)));
 assert.equal(ok(resolveLegacyLot(other,1)).lot.id,maps.lots.get('lot-z'));
 for(const l of c.lots){const n=maps.lots.get(l.id);assert.deepEqual(getLot(other,n).grid,l.grid);const p=lotCellCenter(c,l.id,0);assert.deepEqual(localToCity(other,n,p),localToCity(c,l.id,p));}
 const obj=Object.freeze({kind:'fixture'}),index=new Map([[maps.lots.get('lot-a'),new Map([['item-1',obj]])]]);
 assert.equal(ok(resolveLotObject(other,index,{lotId:maps.lots.get('lot-a'),instanceId:'item-1'})).value,obj);
 assert.equal(resolveLotObject(other,index,{lotId:'lot-a',instanceId:'item-1'}).reason,'unknown-lot');
});
test('canonical snapshot rebuild, typed requests, strict shape',()=>{
 const first=make(),serialized=JSON.stringify(snap(first)),next=make(JSON.parse(serialized));assert.equal(JSON.stringify(snap(next)),serialized);
 for(const l of first.lots){
  assert.deepEqual(getLot(next,l.id).grid,l.grid);
  for(let i=0;i<l.grid.cells;i++){assert.deepEqual(lotCellCenter(next,l.id,i),lotCellCenter(first,l.id,i));}
  assert.deepEqual(localToCity(next,l.id,{x:1,z:2}),localToCity(first,l.id,{x:1,z:2}));
 }
 for(const a of first.portals)for(const b of first.portals)assert.deepEqual(route(next,a.id,b.id),route(first,a.id,b.id));
 assert.deepEqual(resolveLegacyLot(next,1),resolveLegacyLot(first,1));
 const detached=snap(first);detached.cityId='other';detached.lots[0].addressKey='changed';detached.lots.pop();assert.equal(JSON.stringify(snap(first)),serialized);
 const z=raw();z.districts[0].transform.yaw=-Number.MIN_VALUE;z.lots[0].transform.yaw=-0;const cc=make(z);assert.equal(JSON.stringify(snap(make(clone(snap(cc))))),JSON.stringify(snap(cc)));
 for(const request of [null,undefined,[],1,{}, {from:'p-z',to:'p-third',expectedRevision:8,extra:true},{from:1,to:'p-third',expectedRevision:8}])assert.equal(planPortalRoute(first,request).reason,'invalid-request');
 const mutations=[r=>r.extra=1,r=>r.schema=2,r=>r.districts[0].available=1,r=>r.lots[0].available='true',r=>r.portals[0].point={x:0},r=>r.portals[0].point.extra=1,r=>r.edges[0].enabled=0,r=>r.edges[0].cost=Infinity,r=>r.legacyMappings.push(r.legacyMappings[0])];
 for(const m of mutations){const q=raw();m(q);assert.equal(createCityCatalog(q).reason,'invalid-topology');}
});
