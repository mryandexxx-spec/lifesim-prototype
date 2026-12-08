// W10 R2: remove four existing authored rows from each original cuff.
// No fitting, position edits, weights, resampling, or arbitrary plane clipping.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const edge=(a,b)=>a<b?a+':'+b:b+':'+a;
const num=(a,b)=>a-b;
function components(graph,vertices){
 const left=new Set(vertices),out=[];
 while(left.size){
  const found=new Set(),todo=[left.values().next().value];
  while(todo.length){const v=todo.pop();if(found.has(v))continue;found.add(v);for(const n of graph.get(v)??[])if(!found.has(n))todo.push(n)}
  for(const v of found)left.delete(v);out.push(found);
 }
 return out;
}
function link(g,a,b){if(!g.has(a))g.set(a,new Set());if(!g.has(b))g.set(b,new Set());g.get(a).add(b);g.get(b).add(a)}
function loopGraph(es){const g=new Map();for(const e of es){const [a,b]=e.split(':').map(Number);link(g,a,b)}return g}
function closedLoop(es,expected){
 const g=loopGraph(es);assert.equal(g.size,expected);assert.equal(es.length,expected);
 assert.ok([...g.values()].every(s=>s.size===2),'closed degree-two contour');
 assert.equal(components(g,g.keys()).length,1,'one connected contour');
 return new Set(g.keys());
}
export function selectCuffRows(pos,idx){
 assert.equal(pos.length,1288*3);assert.equal(idx.length,2264*3);
 // Neutral-coordinate welding is for adjacency only; actual UV seam vertices
 // are preserved and ALL coincident source vertices enter the cuff witness.
 const keys=[],weld=new Map(),vertices=[];
 for(let i=0;i<pos.length/3;i++){
  const p=Array.from(pos.subarray(i*3,i*3+3));assert.ok(p.every(Number.isFinite));
  const k=p.join(',');if(!weld.has(k)){weld.set(k,vertices.length);vertices.push(p)}keys.push(weld.get(k));
 }
 const tris=Array.from({length:idx.length/3},(_,i)=>Array.from(idx.subarray(3*i,3*i+3),v=>keys[v]));
 const original=new Map(),adj=new Map();
 for(const [i,t] of tris.entries()){
  assert.equal(new Set(t).size,3);
  for(let k=0;k<3;k++){
   const a=t[k],b=t[(k+1)%3],e=edge(a,b);if(!original.has(e))original.set(e,[]);original.get(e).push(i);link(adj,a,b);
  }
 }
 assert.ok([...original.values()].every(a=>a.length===1||a.length===2),'manifold source');
 const open=[...original].filter(([,owners])=>owners.length===1).map(([e])=>e),openGraph=loopGraph(open);
 assert.ok([...openGraph.values()].every(s=>s.size===2),'source openings closed');
 const loops=components(openGraph,openGraph.keys());assert.deepEqual(loops.map(s=>s.size).sort(num),[20,20,20,36]);
 const pins={
  L:{removed:'8b0698bc3c15387f225f984cc59cd4e5cf49f40f1f57ebb6b1b307e943af4cb1',ring:'23cd5f718d2a8697d6bdb142acc3f04cd8df09060c08ea86ef8939625a5cee2f'},
  R:{removed:'d65eeb69c176eef29f006036e4d9dbdaa39768ed255f5d69f22e415604784572',ring:'13d941494e2649ed5b5fe52376b42674e06e235c93f78806d8bfb9876ae5f462'}
 };
 const removed=new Set(),cuffVertices={},sides={};
 for(const [side,sign] of [['L',1],['R',-1]]){
  const mean=s=>[...s].reduce((a,v)=>a+sign*vertices[v][0],0)/s.size;
  const cuff=[...loops].sort((a,b)=>mean(b)-mean(a))[0];
  assert.equal(cuff.size,20);assert.ok([...cuff].every(v=>sign*vertices[v][0]>.45),'original distal cuff');
  const depth=new Map([...cuff].map(v=>[v,0])),queue=[...cuff];
  for(let i=0;i<queue.length;i++){const a=queue[i];if(depth.get(a)>=4)continue;for(const b of adj.get(a)??[])if(!depth.has(b)){depth.set(b,depth.get(a)+1);queue.push(b)}}
  const ids=new Set(tris.flatMap((t,i)=>t.some(v=>(depth.get(v)??Infinity)<4)?[i]:[]));
  assert.equal(ids.size,160);assert.ok([...ids].every(i=>!removed.has(i)));
  const boundary=[...original].filter(([,owners])=>owners.length===2&&owners.filter(i=>ids.has(i)).length===1).map(([e])=>e);
  const ring=closedLoop(boundary,20);assert.ok([...ring].every(v=>depth.get(v)===4),'exact authored fourth row');
  // Removed strip touches only its original cuff, not neck/hem/other sleeve.
  const touched=open.filter(e=>ids.has(original.get(e)[0]));
  assert.equal(touched.length,20);assert.ok(touched.every(e=>e.split(':').map(Number).every(v=>cuff.has(v))));
  const faceGraph=new Map();for(const owners of original.values())if(owners.length===2&&owners.every(i=>ids.has(i)))link(faceGraph,owners[0],owners[1]);
  assert.equal(components(faceGraph,ids).length,1,'connected removed strip');
  const rr=keys.flatMap((v,i)=>ring.has(v)?[i]:[]);
  assert.equal(rr.length,21,'all 20 welded vertices plus UV seam');
  assert.equal(hash([...ids].sort(num)),pins[side].removed,'independently inspected exact strip IDs');
  assert.equal(hash(rr),pins[side].ring,'independently inspected exact cuff source vertices');
  for(const i of ids)removed.add(i);
  cuffVertices[side]=rr;sides[side]={removedTriangleIds:[...ids].sort(num),ringSourceVertices:rr,weldedEdges:20,rows:4};
 }
 assert.equal(removed.size,320);
 const retained=tris.flatMap((_,i)=>removed.has(i)?[]:[i]);assert.equal(retained.length,1944);
 assert.equal(hash(retained),'30451f5f10fd7bc273775f99522b15104a7285458104fb98d639b29f74ced0d7','exact retained source IDs');
 const reGraph=new Map();for(const owners of original.values())if(owners.length===2&&owners.every(i=>!removed.has(i)))link(reGraph,owners[0],owners[1]);
 assert.equal(components(reGraph,retained).length,1,'retained shell connected');
 const newEdges=[...original].filter(([,owners])=>owners.length===2&&owners.filter(i=>removed.has(i)).length===1).map(([e])=>e);
 const newGraph=loopGraph(newEdges),rings=components(newGraph,newGraph.keys());
 assert.deepEqual(rings.map(s=>s.size).sort(num),[20,20]);assert.equal(newEdges.length,40);assert.ok([...newGraph.values()].every(s=>s.size===2));
 return {retained,cuffVertices,report:{method:'four existing cuff rows',retainedTriangleIds:retained,removedTriangles:320,sides}};
}
