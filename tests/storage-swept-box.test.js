import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {storageBodyProxyClearance} from '../src/storage-contact.mjs';

const profile=JSON.parse(readFileSync(new URL('./b26-wardrobe-control-profile.json',import.meta.url)));
const boxes=profile.articulation.bodyClearance;
const initialBoxes=JSON.parse(readFileSync(new URL('./fixtures/b26-q-w1-r13-profile.json',import.meta.url))).articulation.bodyClearance;
const rotate=(p,a)=>[Math.cos(a)*p[0]+Math.sin(a)*p[2],p[1],-Math.sin(a)*p[0]+Math.cos(a)*p[2]];
const rad=d=>d*Math.PI/180;
const inside=(p,b)=>p.every((v,k)=>v>=b.min[k]&&v<=b.max[k]);

test('upright OBB capsules retain conservative distances under a common rotation',()=>{
 const box={min:[-.1,0,-.8],max:[.1,2,.8]};
 for(const segment of [
  {name:'clear',a:[.4,.4,-1],b:[.4,1.8,1],radius:.12},
  {name:'crossing',a:[-1,1,0],b:[1,1,0],radius:.08},
  {name:'point',a:[.25,1,0],b:[.25,1,0],radius:.1}
 ]){
  const expected=storageBodyProxyClearance([box],[segment]);
  for(const yaw of [-180,-122,-32.5,0,27,90,180]){
   const actual=storageBodyProxyClearance([{...box,yaw}],[{...segment,a:rotate(segment.a,rad(yaw)),b:rotate(segment.b,rad(yaw))}]);
   assert.ok(Math.abs(expected.gap-actual.gap)<1e-12,[yaw,expected,actual]);
   assert.equal(actual.limiting.segment,segment.name);
  }
 }
 const s=[{a:[0,1,0],b:[0,1,0],radius:.1}];
 for(const yaw of [null,NaN,Infinity,'10',181,-181])assert.equal(storageBodyProxyClearance([{...box,yaw}],s),null);
 assert.equal(storageBodyProxyClearance(Array(17).fill(box),s),null);
});

test('all actual cabinet triangles remain enclosed over every complete primitive sweep',()=>{
 const raw=readFileSync(new URL('../assets/qa/b26-q-w2/'+profile.assetFile,import.meta.url));
 const n=raw.readUInt32LE(12),doc=JSON.parse(raw.toString('utf8',20,20+n)),bin=28+n;
 assert.equal(boxes.length,15);let vertices=0,extrema=0,required=0,boxIndex=1;
 for(const node of doc.nodes.filter(n=>n.mesh!==undefined)){
  const primitives=doc.meshes[node.mesh].primitives;
  for(const primitive of primitives){
   const points=[],a=doc.accessors[primitive.attributes.POSITION],v=doc.bufferViews[a.bufferView];
   assert.equal(a.componentType,5126);assert.equal(a.type,'VEC3');
   for(let i=0;i<a.count;i++)points.push([0,1,2].map(k=>raw.readFloatLE(bin+v.byteOffset+12*i+4*k)));
   vertices+=points.length;
   if(node.name!=='carcass')assert.ok(points.every(p=>p[1]<=1.420001),'lower moving leaves preserve open upper head space');
   if(node.name==='carcass'){
    for(const p of points)assert.ok(inside(p,boxes[0]),p);
    continue;
   }
   assert.ok(['door-left','door-right'].includes(node.name));
   assert.ok([1,2].includes(primitive.material));
   // Separate real wood and metal primitives, especially their vertical
   // extents. A shaft must not inflate the entire panel into its empty
   // exterior backing space. This is asset geometry, never actor data.
   const sign=node.name==='door-left'?1:-1,steps=primitive.material===2?1:6;
   required+=points.length*steps*2;
   for(let step=0;step<steps;step++){
    const box=boxes[boxIndex++],expectedYaw=sign*(step+.5)*35/steps;
    assert.equal(box.yaw,expectedYaw);
    const lo=rad(Math.min(sign*step*35/steps,sign*(step+1)*35/steps)),hi=rad(Math.max(sign*step*35/steps,sign*(step+1)*35/steps));
    for(const p of points){
     // Exact independent support of A*cos(angle)+B*sin(angle)+constant.
     // Endpoints and EVERY derivative zero bound the entire continuum;
     // bounding all triangle vertices also bounds their convex interiors.
     const yaw=rad(box.yaw),c=Math.cos(yaw),s=Math.sin(yaw);
     const coeff=[[c*p[0]+s*p[2],c*p[2]-s*p[0]],[-s*p[0]+c*p[2],s*p[2]+c*p[0]]];
     const angles=[lo,hi];
     for(const [a,b] of coeff)for(let k=-2;k<=2;k++){
      const angle=Math.atan2(b,a)+k*Math.PI;if(angle>lo&&angle<hi)angles.push(angle);
     }
     for(const angle of angles){
      const world=rotate(p,angle).map((v,k)=>v+node.translation[k]);
      assert.ok(inside(rotate(world,-yaw),box),JSON.stringify({name:node.name,step,p,angle,box}));extrema++;
     }
    }
   }
  }
 }
 assert.equal(vertices,852);assert.equal(boxIndex,boxes.length);assert.ok(required>0&&extrema>=required);
});

test('a known empty sweep corner is clear while a real swept panel remains blocked',()=>{
 // Exact failing sample from the previous native diagnostic. This only
 // discriminates that frozen head; actual body/skin journeys stay required.
 const point=[2.6702880859375e-5,1.7903612852096558,-.8622353076934814];
 const safe=storageBodyProxyClearance(initialBoxes,[{name:'head',a:point,b:point,radius:.12}]);
 assert.ok(safe.gap>.003&&safe.gap<.021,safe);
 const shoulder=[-.21274757385253906,1.5666816234588623,-.9980069398880005];
 const shoulderSafe=storageBodyProxyClearance(initialBoxes,[{name:'shoulder',a:shoulder,b:shoulder,radius:.09}]);
 assert.ok(shoulderSafe.gap>.003&&shoulderSafe.gap<.071,shoulderSafe);
 const panel=rotate([.5,1,-.006],rad(17.5)).map((v,k)=>v+[-.785,0,-.4][k]);
 assert.ok(storageBodyProxyClearance(boxes,[{name:'actual-panel',a:panel,b:panel,radius:.12}]).gap<0);
 const legacy=initialBoxes.map(b=>({...b,yaw:undefined}));
 assert.ok(storageBodyProxyClearance(legacy,[{name:'head',a:point,b:point,radius:.12}]).gap<0,'ignoring orientation must fail the empty-corner regression');
});
