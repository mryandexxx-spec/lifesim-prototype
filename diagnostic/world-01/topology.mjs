import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {newHousehold,loadHousehold} from '../../src/household.js';
import {findPath,isWalkable,isClearLine} from '../../src/navigation.js';
import {createPopulationDirectory} from '../../src/population-directory.js';
const raw=readFileSync(new URL('./fixture.json',import.meta.url),'utf8'), fixture=JSON.parse(raw);
const clone=x=>JSON.parse(JSON.stringify(x));
const report={sha:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),fixtureSha256:createHash('sha256').update(raw).digest('hex'),checks:[],physicalIPhone:false};
const out='artifacts/world-01';mkdirSync(out,{recursive:true});
function catalog(data){
 const lots=new Map(),districts=new Set(),adj=new Map();
 for(const d of data.districts){
  assert.ok(d.id&&!districts.has(d.id),'duplicate district');districts.add(d.id);
  for(const l of d.lots){assert.ok(l.id&&!lots.has(l.id),'duplicate lot');assert.ok([l.x,l.z,l.yaw].every(Number.isFinite),'transform');lots.set(l.id,{...l,districtId:d.id});adj.set(l.id,[]);}
 }
 for(const [a,b,w] of data.edges){assert.ok(lots.has(a)&&lots.has(b)&&a!==b&&Number.isFinite(w)&&w>0,'invalid edge');adj.get(a).push([b,w]);adj.get(b).push([a,w]);}
 return {lots,adj};
}
function route(c,from,to){
 if(!c.lots.has(from)||!c.lots.has(to))return null;
 const dist=new Map([[from,0]]),prev=new Map(),done=new Set();
 while(true){let u=null,best=Infinity;for(const [id,d] of dist)if(!done.has(id)&&d<best){u=id;best=d;}
  if(u===null)return null;if(u===to){const nodes=[u];while(prev.has(nodes[0]))nodes.unshift(prev.get(nodes[0]));return {nodes,cost:best};}
  done.add(u);for(const [v,w] of c.adj.get(u)){const n=best+w;if(n<(dist.get(v)??Infinity)){dist.set(v,n);prev.set(v,u);}}
 }
}
function oracle(data,from,to){const ids=data.districts.flatMap(d=>d.lots.map(l=>l.id)),d=new Map(ids.map(id=>[id,Infinity]));d.set(from,0);for(let i=1;i<ids.length;i++){let changed=false;for(const [a,b,w] of data.edges){for(const [u,v] of [[a,b],[b,a]])if(d.get(u)+w<d.get(v)){d.set(v,d.get(u)+w);changed=true;}}if(!changed)break;}return Number.isFinite(d.get(to))?d.get(to):null;}
function witness(data){const c=catalog(data),ids=[...c.lots.keys()];for(const a of ids)for(const b of ids){const r=route(c,a,b);assert.equal(r?.cost??null,oracle(data,a,b));if(r){assert.equal(r.nodes[0],a);assert.equal(r.nodes.at(-1),b);let cost=0;for(let i=1;i<r.nodes.length;i++)cost+=Math.min(...c.adj.get(r.nodes[i-1]).filter(x=>x[0]===r.nodes[i]).map(x=>x[1]));assert.equal(cost,r.cost);}}return ids.length;}
const data={districts:fixture.districts,edges:fixture.edges};
try{
 const c=catalog(data);assert.equal(witness(data),6);assert.equal(route(c,'l_a7','l_q5').cost,188);assert.equal(route(c,'unknown','l_a7'),null);
 const renamed={districts:data.districts.map(d=>({...d,id:'ren_'+d.id,lots:d.lots.map(l=>({...l,id:'ren_'+l.id})).reverse()})).reverse(),edges:data.edges.map(([a,b,w])=>['ren_'+a,'ren_'+b,w]).reverse()};assert.equal(witness(renamed),6);for(const a of c.lots.keys())for(const b of c.lots.keys())assert.equal(route(c,a,b).cost,route(catalog(renamed),'ren_'+a,'ren_'+b).cost);
 const extended={districts:[...data.districts,fixture.heldOut.district],edges:[...data.edges,...fixture.heldOut.edges]};assert.equal(witness(extended),9);assert.equal(route(catalog(extended),'l_a7','l_t3').cost,338);
 const closed={...data,edges:data.edges.filter(([a,b])=>!(b==='l_p8'&&['l_d4','l_a7'].includes(a)))};assert.equal(route(catalog(closed),'l_a7','l_q5'),null);
 const missing=clone(data);missing.edges.push(['l_a7','absent',1]);assert.throws(()=>catalog(missing),/invalid edge/);
 const dup=clone(data);dup.districts[1].lots.push(dup.districts[0].lots[0]);assert.throws(()=>catalog(dup),/duplicate lot/);
 assert.throws(()=>assert.equal(route(c,[...c.lots.keys()][0],'l_q5').nodes[0],'l_b9')); // deliberate first-lot mutant
 report.checks.push({name:'topology rename/reorder, held-out, unreachable, invalid edges and first-lot mutant',status:'PASS'});
 const root=newHousehold('2026-12-01'), before=JSON.stringify(root),dir=createPopulationDirectory(root);assert.equal(dir.ids.length,2);
 const a=root.position;let target=null;
 for(let dx of [0.6,-0.6,1,-1,1.5,-1.5]){const p={x:a.x+dx,z:a.z};if(isWalkable(p.x,p.z,root.world)&&isClearLine(a,p,root.world)){target=p;break;}}
 assert.ok(target,'native local destination');const transforms=[];
 const scoped=new Map();
 for(const lot of catalog(extended).lots.values()){
  const nativeWorld=loadHousehold(clone(root)).world,path=findPath(a,target,nativeWorld);assert.ok(path?.length);let prev=a;
  for(const p of path){assert.ok(isClearLine(prev,p,nativeWorld));prev=p;}assert.deepEqual(path.at(-1),target);
  const ang=lot.yaw*Math.PI/180,wx=lot.x+Math.cos(ang)*target.x-Math.sin(ang)*target.z,wz=lot.z+Math.sin(ang)*target.x+Math.cos(ang)*target.z;
  const x=Math.cos(ang)*(wx-lot.x)+Math.sin(ang)*(wz-lot.z),z=-Math.sin(ang)*(wx-lot.x)+Math.cos(ang)*(wz-lot.z);assert.ok(Math.hypot(x-target.x,z-target.z)<1e-8);
  const obj=nativeWorld.furniture.instances[0];assert.ok(obj?.instanceId);scoped.set(JSON.stringify([lot.id,obj.instanceId]),obj);transforms.push(lot.id);
 }
 assert.equal(scoped.size,9);assert.equal(JSON.stringify(root),before);report.checks.push({name:'native local A* and transform roundtrip; same local furniture ID scoped by lot (diagnostic only)',lots:transforms,status:'PASS'});
 for(const count of [10,50,100]){
  const districts=Array.from({length:count},(_,i)=>({id:'district_'+i,lots:Array.from({length:2+i%4},(_,j)=>({id:'lot_'+i+'_'+j,x:i*110+j*36,z:j*40,yaw:(i+j)*45}))}));
  const ids=districts.flatMap(d=>d.lots.map(l=>l.id)),edges=ids.slice(1).map((id,i)=>[ids[i],id,1+i%7]);const graph={districts,edges},index=catalog(graph),samples=[];
  for(let i=0;i<120;i++){const a=ids[(i*101)%ids.length],b=ids[(i*53+7)%ids.length],t=performance.now(),r=route(index,a,b);samples.push(performance.now()-t);assert.equal(r.cost,oracle(graph,a,b));}
  samples.sort((a,b)=>a-b);report.checks.push({name:'scale',districts:count,lots:ids.length,queries:120,p95Ms:samples[Math.ceil(samples.length*.95)-1],status:'PASS'});
 }
 report.status='PASS';console.log('WORLD_TOPOLOGY '+JSON.stringify(report));
}catch(e){report.status='FAIL';report.error=String(e.stack||e);throw e;}finally{writeFileSync(out+'/topology.json',JSON.stringify(report,null,2));}
