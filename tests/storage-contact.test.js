import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {meshyFurnitureSpec} from '../src/meshy-furniture-policy.js';
import {storageInspectionState,storageHandleFrame,validStorageHandle,solveStorageArm,STORAGE_CONTACT_CYCLE} from '../src/storage-contact.mjs';
const spec=meshyFurnitureSpec('dresser.reed'),profile=spec.articulation;
const action=(elapsed,id='dresser',targetInstanceId='a',phase='using')=>({id,elapsed,targetInstanceId,phase});
test('native elapsed owns a single continuous cycle and the selected top drawer only',()=>{
 assert.equal(profile.contactCycle,STORAGE_CONTACT_CYCLE);
 assert.deepEqual(profile.parts.map(p=>[p.name,p.stationary,p.translation]),[['drawer-0',true,[0,0,0]],['drawer-1',true,[0,0,0]],['drawer-2',false,[0,0,-.31]]]);
 const at=t=>storageInspectionState(action(t*16),'a',profile);
 for(const [t,phase,amount,reachWeight] of [[0,'reach',0,0],[.06,'reach',0,.5],[.12,'opening',0,1],[.22,'opening',.5,1],[.32,'inspect',1,1],[.50,'inspect',1,1],[.68,'closing',1,1],[.78,'closing',.5,1],[.88,'release',0,1],[.94,'release',0,.5],[1,'idle',0,0]]){
  const s=at(t);assert.equal(s.phase,phase);assert.ok(Math.abs(s.amount-amount)<1e-10);assert.ok(Math.abs(s.reachWeight-reachWeight)<1e-10);
 }
 for(let i=0;i<=1000;i++){
  const t=i/1000,s=at(t);assert.ok(Number.isFinite(s.amount+s.reachWeight)&&s.amount>=0&&s.amount<=1&&s.reachWeight>=0&&s.reachWeight<=1);
  if(s.amount>0)assert.equal(s.reachWeight,1);
 }
 for(const a of [null,action(6,'dresser','b'),action(6,'dresser','a','walking'),action(6,'wardrobe'),action(NaN),action(-1)])assert.equal(storageInspectionState(a,'a',profile).amount,0);
 assert.equal(storageInspectionState(action(6),'a',null),null,'existing unqualified furniture keeps its original path');
 const wardrobe={...profile,capability:'clothing.organize'};
 assert.equal(storageInspectionState(action(11,'wardrobe'),'a',wardrobe).amount,1,'same timing normalized to existing wardrobe duration');
});
test('exact Q-D1 surface points lie on the two actual top drawer metal front triangles, not lower handles',()=>{
 const raw=readFileSync('assets/furniture/meshy-room-v1/dresser.reed.q-d1-bc617937.glb');assert.equal(raw.length,43660);assert.equal(createHash('sha256').update(raw).digest('hex'),'bc617937f2ffb232fad62d2b627f91df26f2c24b7d6ad5b4c0160f61ff48c8d8');
 const n=raw.readUInt32LE(12),doc=JSON.parse(raw.toString('utf8',20,20+n)),bin=28+n,node=doc.nodes.find(n=>n.name==='drawer-2');
 const mesh=doc.meshes[node.mesh],pull=mesh.primitives.find(p=>p.material===2),acc=doc.accessors[pull.attributes.POSITION],view=doc.bufferViews[acc.bufferView];
 assert.ok(pull&&!pull.indices&&acc.count%3===0);
 const points=Array.from({length:acc.count},(_,i)=>[0,1,2].map(k=>raw.readFloatLE(bin+view.byteOffset+i*12+k*4)));
 const front=Math.min(...points.map(p=>p[2]));
 for(const h of profile.parts[2].handles){
  assert.ok(validStorageHandle(h));assert.equal(h.status,'surface-preview');assert.ok(Math.abs(h.point[2]-front)<1e-6);
  let hits=0;for(let i=0;i<points.length;i+=3){const [a,b,c]=points.slice(i,i+3);if([a,b,c].some(p=>Math.abs(p[2]-front)>1e-6))continue;
   const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex;if(Math.abs(det)<1e-12)continue;
   const u=((h.point[0]-a[0])*ey-(h.point[1]-a[1])*ex)/det,v=(dx*(h.point[1]-a[1])-dy*(h.point[0]-a[0]))/det;if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)hits++;
  }
  assert.ok(hits>0,h.id+' lies on exact rendered metal face');
 }
 assert.ok(profile.parts.slice(0,2).every(p=>p.handles.length===0));
});
test('contact frames follow the actual local part transform for translations and hinges',()=>{
 const h=profile.parts[2].handles[0];
 for(const amount of [0,.25,.5,1]){
  const frame=storageHandleFrame(h,p=>[p[0],p[1],p[2]-.31*amount],p=>p);
  assert.deepEqual(frame.point,[h.point[0],h.point[1],h.point[2]-.31*amount]);assert.deepEqual(frame.axis,h.axis);assert.deepEqual(frame.outward,h.outward);
 }
 // Mathematical hinge control: actual second real asset still required.
 const rotate=([x,y,z])=>[z,y,-x],hinge=storageHandleFrame(h,p=>rotate(p).map((v,i)=>v+[2,0,1][i]),rotate);
 assert.deepEqual(hinge.point,[h.point[2]+2,h.point[1],-h.point[0]+1]);assert.deepEqual(hinge.axis,[0,0,-1]);assert.deepEqual(hinge.outward,[-1,0,0]);
 for(const bad of [{...h,axis:[0,0,-1]},{...h,point:[NaN,0,0]},{...h,status:'unknown'},{...h,axis:[2,0,0]}])assert.equal(storageHandleFrame(bad,p=>p,p=>p),null);
 assert.equal(storageHandleFrame(h,p=>p,p=>[0,0,0]),null);
});
test('reuse the existing two-bone solver but reject a clamped, unreachable handle target',()=>{
 const shoulder=[0,1.55,-1.06],elbow=[0,1.30,-1.06],wrist=[0,1.05,-1.06],pole=[-.45,1.3,-1.25];
 assert.equal(solveStorageArm({shoulder,elbow,wrist,target:[-.392,.938,-.429],pole}),null,'cannot stretch a half-metre arm to a closed handle');
 const target=[-.10,1.35,-.84],plan=solveStorageArm({shoulder,elbow,wrist,target,pole});assert.ok(plan?.reachable&&plan.margin>=.003);
 const coords=p=>[p.x,p.y,p.z];assert.ok(Math.hypot(...coords(plan.ankle).map((v,i)=>v-target[i]))<1e-8);
 assert.ok(Math.abs(Math.hypot(...coords(plan.knee).map((v,i)=>v-shoulder[i]))-.25)<1e-8);
 assert.ok(Math.abs(Math.hypot(...coords(plan.ankle).map((v,i)=>v-coords(plan.knee)[i]))-.25)<1e-8);
 assert.equal(solveStorageArm({shoulder,elbow:shoulder,wrist,target,pole}),null);
});
