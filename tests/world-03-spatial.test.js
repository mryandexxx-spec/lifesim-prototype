import test from 'node:test';
import assert from 'node:assert/strict';
import {createCityCatalog} from '../src/city/catalog.js';
import {createSpatialGeometry,canEnterSpatialLot,spatialPortalPoint,positionInSpatialPlace,spatialPositionToCity,planSpatialRoute,spatialRouteMeters} from '../src/city/spatial.js';
import {newGame,tick,tickSpatialNeeds} from '../src/simulation.js';
import {newFurnitureWorld} from '../src/furniture-catalog.js';
import {socialNeedDecayRate} from '../src/social-need.js';
const copy=x=>JSON.parse(JSON.stringify(x));
const ok=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r;};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const xy=(x,z)=>({x,z});
const tr=(x,z,yaw=0)=>({x,z,yaw});
function fixture(){
 const district=(id,x,z,yaw=0)=>({id,nameKey:id,transform:tr(x,z,yaw),available:true});
 const lot=(id,districtId,x,z,yaw=0)=>({id,districtId,addressKey:id,kind:'residential',transform:tr(x,z,yaw),bounds:{minX:-2,maxX:2,minZ:-2,maxZ:2},step:.5,available:true,manifestId:'fixture'});
 const lp=(id,lotId,x,z)=>({id,lotId,point:xy(x,z)});
 const dp=(id,districtId,x,z)=>({id,districtId,point:xy(x,z)});
 const edge=(id,from,to,cost)=>({id,from,to,cost,enabled:true});
 const walk=(edgeId,...points)=>({edgeId,kind:'walk',halfWidth:1,points});
 const catalog={schema:1,cityId:'fixture-city',revision:2,
  districts:[district('d-a',0,0),district('d-b',40,10,Math.PI/2),district('d-c',-40,30,Math.PI)],
  lots:[lot('l-home','d-a',0,0),lot('l-preview','d-a',10,0),lot('l-closed','d-a',4,0),
    lot('l-held','d-b',4,0,Math.PI/2),lot('l-third','d-c',3,0)],
  portals:[lp('p-home','l-home',1,0),dp('p-out','d-a',1,0),lp('p-preview','l-preview',1,0),
    lp('p-closed','l-closed',1,0),lp('p-held','l-held',1,0),lp('p-third','l-third',1,0)],
  edges:[edge('e-exit','p-home','p-out',0),edge('e-return','p-out','p-home',0),
    edge('e-direct','p-out','p-preview',5),edge('e-short1','p-out','p-closed',1),
    edge('e-short2','p-closed','p-preview',1),edge('e-held','p-preview','p-held',3),
    edge('e-third','p-held','p-third',3)],legacyMappings:[{sourceSchema:1,lotId:'l-home'}]};
 const spatial={schema:1,revision:2,lotAccess:[{lotId:'l-home',access:'home'},{lotId:'l-preview',access:'preview'},
   {lotId:'l-closed',access:'closed'},{lotId:'l-held',access:'preview'},{lotId:'l-third',access:'preview'}],
  corridors:[{edgeId:'e-exit',kind:'threshold'},{edgeId:'e-return',kind:'threshold'},
    walk('e-direct',xy(1,0),xy(1,3),xy(11,3),xy(11,0)),
    walk('e-short1',xy(1,0),xy(5,0)),walk('e-short2',xy(5,0),xy(11,0)),
    walk('e-held',xy(11,0),xy(39,14)),walk('e-third',xy(39,14),xy(-44,30))]};
 return {catalog,spatial};
}
const make=(f=fixture())=>ok(createSpatialGeometry(ok(createCityCatalog(f.catalog)).catalog,f.spatial)).spatial;
const route=(s,from,to)=>planSpatialRoute(s,{from,to,expectedRevision:2});
test('spatial graph uses explicit access, directed routes and authored geometry, not graph cost',()=>{
 const s=make(),r=ok(route(s,'p-home','p-preview'));
 assert.deepEqual(r.edgeIds,['e-exit','e-direct']);assert.equal(r.cost,5);
 assert.equal(ok(spatialRouteMeters(s,r.edgeIds)).meters,16);
 assert.equal(route(s,'p-home','p-closed').reason,'closed-portal');
 assert.equal(route(s,'p-preview','p-home').reason,'unreachable');
 assert.deepEqual(ok(route(s,'p-out','p-home')).edgeIds,['e-return']);
 assert.equal(planSpatialRoute(s,{from:'p-home',to:'p-preview',expectedRevision:1}).reason,'stale-catalog');
 const f=fixture();f.spatial.lotAccess.find(x=>x.lotId==='l-closed').access='preview';
 assert.deepEqual(ok(route(make(f),'p-home','p-preview')).edgeIds,['e-exit','e-short1','e-short2']);
 assert.equal(spatialRouteMeters(s,['e-direct','e-return']).ok,false);
 assert.equal(canEnterSpatialLot(s,'l-closed'),false);
});
test('one coordinate with explicit frame: transformed held-out and third district, segment boundaries',()=>{
 const s=make();
 for(const [id,x,z] of [['p-home',1,0],['p-preview',11,0],['p-held',39,14],['p-third',-44,30]]){
  const p=ok(spatialPortalPoint(s,id)).point;near(p.x,x);near(p.z,z);
 }
 assert.deepEqual(ok(route(s,'p-home','p-third')).edgeIds,['e-exit','e-direct','e-held','e-third']);
 const a=ok(spatialPositionToCity(s,{kind:'lot',lotId:'l-held'},xy(1,0))).point;near(a.x,39);near(a.z,14);
 assert.equal(positionInSpatialPlace(s,{kind:'lot',lotId:'l-held'},xy(39,14)),false);
 const street={kind:'street',edgeId:'e-direct',segmentIndex:1};
 assert.equal(positionInSpatialPlace(s,street,xy(6,3.8)),true);
 assert.equal(positionInSpatialPlace(s,street,xy(6,4.1)),false);
 assert.equal(positionInSpatialPlace(s,{...street,segmentIndex:0},xy(6,3)),false);
 assert.deepEqual(ok(spatialPositionToCity(s,street,xy(6,3))).point,xy(6,3));
 assert.equal(positionInSpatialPlace(s,{kind:'street',edgeId:'e-exit',segmentIndex:0},xy(1,0)),false);
 assert.equal(positionInSpatialPlace(s,{kind:'lot',lotId:'l-closed'},xy(0,0)),true,'existing place is not an entry permission');
 assert.equal(positionInSpatialPlace(s,{kind:'lot',lotId:'l-home',extra:true},xy(0,0)),false);
});
test('immutable geometry; data-only rename and reorder',()=>{
 const f=fixture(),s=make(f),before=JSON.stringify(s);
 f.spatial.corridors[2].points[0].x=500;assert.equal(JSON.stringify(s),before);
 assert.throws(()=>{s.corridors.find(x=>x.kind==='walk').points[0].x=12;},TypeError);
 const shuffled=fixture();for(const k of ['districts','lots','portals','edges'])shuffled.catalog[k].reverse();
 shuffled.spatial.lotAccess.reverse();shuffled.spatial.corridors.reverse();
 assert.equal(JSON.stringify(make(shuffled)),before);
 const renamed=fixture();
 for(const d of renamed.catalog.districts){d.id='new-'+d.id;d.nameKey=d.id;}
 for(const l of renamed.catalog.lots){l.id='new-'+l.id;l.districtId='new-'+l.districtId;}
 for(const p of renamed.catalog.portals){p.id='new-'+p.id;if(p.lotId)p.lotId='new-'+p.lotId;else p.districtId='new-'+p.districtId;}
 for(const e of renamed.catalog.edges){e.id='new-'+e.id;e.from='new-'+e.from;e.to='new-'+e.to;}
 for(const m of renamed.catalog.legacyMappings)m.lotId='new-'+m.lotId;
 for(const a of renamed.spatial.lotAccess)a.lotId='new-'+a.lotId;
 for(const c of renamed.spatial.corridors)c.edgeId='new-'+c.edgeId;
 const r=make(renamed);assert.deepEqual(ok(route(r,'new-p-home','new-p-third')).edgeIds,
  ['new-e-exit','new-e-direct','new-e-held','new-e-third']);
});
test('malformed, incomplete and forged spatial content fails closed',()=>{
 const mutations=[
  f=>f.spatial.corridors.pop(),f=>f.spatial.corridors[0].edgeId='missing',
  f=>f.spatial.corridors[0].edgeId=f.spatial.corridors[1].edgeId,
  f=>f.spatial.corridors[2].points[0].x=9,f=>f.spatial.corridors[2].points[1]=xy(1,0),
  f=>f.spatial.corridors[2].points[1].z=NaN,f=>f.spatial.corridors[2].halfWidth=.01,
  f=>f.spatial.corridors[2].kind='threshold',f=>f.spatial.corridors[2].extra=true,
  f=>f.spatial.lotAccess[0].access='preview',f=>f.spatial.lotAccess[1].access='home',
  f=>f.spatial.lotAccess.pop(),f=>f.spatial.revision=1];
 for(const mutate of mutations){const f=fixture();mutate(f);
  assert.equal(createSpatialGeometry(ok(createCityCatalog(f.catalog)).catalog,f.spatial).ok,false,mutate.toString());}
 assert.equal(createSpatialGeometry({},fixture().spatial).ok,false);
 assert.equal(planSpatialRoute(copy(make()),{from:'p-home',to:'p-preview',expectedRevision:2}).ok,false);
});
test('native passive decay and explicit empty environment; no action settlement',()=>{
 const a=newGame(),b=copy(a),before=copy(a),empty={furniture:{instances:[]},outdoors:{pools:[]}};
 a.position=b.position={x:3.65,z:3.31};
 a.action={id:'travel',phase:'walking',automatic:false,elapsed:0};
 b.action=null;
 const action=copy(a.action);
 assert.equal(tickSpatialNeeds(a,30,{kind:'empty'}),true);
 tick(b,30,empty);
 assert.deepEqual(a.needs,b.needs);assert.deepEqual(a.mind,b.mind);
 assert.equal(a.minutes,b.minutes);assert.deepEqual(a.action,action);
 assert.equal(a.event,before.event);assert.deepEqual(a.autonomy,before.autonomy);
 for(const [key,rate] of Object.entries({hunger:.023,energy:.028,hygiene:.020,fun:.026,bladder:.030}))
  near(a.needs[key],before.needs[key]-30*rate);
 near(a.needs.social,before.needs.social-30*socialNeedDecayRate(a.personality));
 const home=newGame();home.position={...a.position};
 tick(home,30,{furniture:newFurnitureWorld(),outdoors:{pools:[]}});
 assert.ok(home.mind.mood.value>a.mind.mood.value,'no phantom home plant comfort');
});
test('home context uses same native needs; pause, home action and ambiguous environment reject without writes',()=>{
 const a=newGame(),b=copy(a),world={furniture:newFurnitureWorld(),outdoors:{pools:[]}};
 assert.equal(tickSpatialNeeds(a,.3,{kind:'home',world}),true);tick(b,.3,world);
 assert.deepEqual(a,b);
 for(const setup of [s=>{s.paused=true;},s=>{s.action={id:'fridge',phase:'using',elapsed:0,automatic:false};}]){
  const s=newGame();setup(s);const before=copy(s);
  assert.equal(tickSpatialNeeds(s,.3,{kind:'empty'}),false);assert.deepEqual(s,before);
 }
 for(const context of [null,{kind:'home',world:null},{kind:'empty',world},{kind:'other'}]){
  const s=newGame(),before=copy(s);assert.equal(tickSpatialNeeds(s,.3,context),false);assert.deepEqual(s,before);
 }
});
