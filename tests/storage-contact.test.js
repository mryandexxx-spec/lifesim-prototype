import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {meshyFurnitureSpec} from '../src/meshy-furniture-policy.js';
import {storageInspectionState,storageHandleFrame,validStorageHandle,solveStorageArm,solveStorageArmTransition,STORAGE_CONTACT_CYCLE,storageBodyProxyClearance,STORAGE_STANCE_CANDIDATES,storageSourceReadiness,STORAGE_SOURCE_FRAMES,storageSegmentBoxGap,storageDigitEvidence,fitStorageDigit} from '../src/storage-contact.mjs';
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
test('exact Q-D2 retains lower geometry and supplies a real behind-bar finger corridor',()=>{
 const dir='assets/furniture/meshy-room-v1/',raw=readFileSync(dir+'dresser.reed.q-d2-5f6d0817.glb');
 assert.equal(raw.length,47412);assert.equal(createHash('sha256').update(raw).digest('hex'),'5f6d08177ed9fb5ffc824806a9bdd65692389c77334fafcf89a859d2d4be2cd3');
 function parse(b){const n=b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,20+n)),bin=28+n;return {doc,stream(id){const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];assert.equal(a.componentType,5126);return b.subarray(bin+(v.byteOffset||0),bin+(v.byteOffset||0)+v.byteLength);}};}
 // Frozen lower POSITION/NORMAL streams from approved Q-D1 SHA256 bc617937f2ffb232fad62d2b627f91df26f2c24b7d6ad5b4c0160f61ff48c8d8. Obsolete asset is not shipped.
 const approved=["44202145fefa1ff3a84bc67d623d56f98a9527a5a6b24bda4d8a8c9d3dc1e67a","27811d67257dd5105b6f2dc76b3ced662058cd313c57eecb4616a0691d260f26","0e0675575377daf06126924c9667923008ebbb4a39827f183ac6d0bd0107cdd1","3b23c04843cab0f0e1e55985eff38cda356ea2fbe87fdb73117760108173f8e6","247b4a8f021831b3ccb78206c0c070fc098b6ed0570ea03026fd8bd86284fddc","5175c227919ae48b2274795325853b93e2af0752bfadf268506debecdc0e9350","abe55ddc7a504c073a11a53cf4e45ff4a4d725e6ad07b06328b076d110a2962c","ab110cdfd8eec2df8b6e92c386a20560a88f1a4c181b3701bd6a3dd4018497af","2fe3c6eb48e78eb0802838b5a6b4401fa4e183a5ea9d83e073103e1a404eddac","842c5191fdd037754558fe75d646561e93b09d34ab87aa6b7f41f6beb6894960","274f5db6d67ea6ae12b783777fc031948cdfbd62cd9e47703c97b5e58be5bae7","d3207d409e7117b3b462a82c22119f902ee64c8d52abe1f267edd6f502a48e0b","c38fc5c3d2fc9ede193254dc6e5e5a0abee11d2d01667e3c9ebb3a10f8131213","cd2b15a0c84c6284d69240fdb9a88fe341d1a45fecb6d14acaa3b1e1f70ef798","ae6ea7d3bd8de93c1032f53583593df8d1f450cfcbfde7338f330c7b67bd6f8d","ab110cdfd8eec2df8b6e92c386a20560a88f1a4c181b3701bd6a3dd4018497af","e2e4d6aa97017425321fa05a2621e28134a50622828621cc0997746cf2971a48","842c5191fdd037754558fe75d646561e93b09d34ab87aa6b7f41f6beb6894960","91fc6ed4a5b638d401887284e67ae9251fc7ae2888b23c4263514322ab9a37df","d3207d409e7117b3b462a82c22119f902ee64c8d52abe1f267edd6f502a48e0b"];
 const B=parse(raw);assert.equal(B.doc.meshes.length,4);let unchanged=0;
 for(let m=0;m<3;m++)for(let p=0;p<B.doc.meshes[m].primitives.length;p++)for(const attr of ['POSITION','NORMAL']){
  assert.equal(createHash('sha256').update(B.stream(B.doc.meshes[m].primitives[p].attributes[attr])).digest('hex'),approved[unchanged++]);
 }
 assert.equal(unchanged,20);
 const tris=[];for(const p of B.doc.meshes[3].primitives){const b=B.stream(p.attributes.POSITION);
  for(let i=0;i<b.length;i+=36)tris.push({material:p.material,pts:[0,12,24].map(j=>[0,4,8].map(k=>b.readFloatLE(i+j+k)))});
 }
 function ray(x,y){const out=[];for(const {material,pts:[a,b,c]} of tris){const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex;if(Math.abs(det)<1e-12)continue;const u=((x-a[0])*ey-(y-a[1])*ex)/det,v=(dx*(y-a[1])-dy*(x-a[0]))/det;if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001)out.push({material,z:a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])});}return out;}
 let rays=0;for(const h of profile.parts[2].handles){
  assert.ok(validStorageHandle(h));assert.equal(h.status,'grasp-preview');assert.deepEqual(h.section,[.020,.020]);assert.equal(h.backClearance,.074);assert.equal(h.clearSpan,.132);
  for(let i=-5;i<=5;i++)for(let j=-4;j<=4;j++){const hit=ray(h.point[0]+i*.01,h.point[1]+j*.008);assert.ok(!hit.some(v=>v.z>-.407&&v.z<-.337));
   if(j===0){const metal=hit.filter(v=>v.material===2).map(v=>v.z),wood=hit.filter(v=>v.material!==2&&v.z>-.407).map(v=>v.z);assert.ok(Math.abs(Math.min(...metal)+.429)<1e-6&&Math.abs(Math.max(...metal)+.409)<1e-6&&Math.abs(Math.min(...wood)+.335)<1e-6);assert.ok(Math.abs(Math.min(...wood)-Math.max(...metal)-.074)<1e-6);}
   rays++;
  }
 }
 assert.equal(rays,198);assert.ok(profile.parts.slice(0,2).every(p=>p.handles.length===0));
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
 for(const bad of [{...h,axis:[0,0,-1]},{...h,point:[NaN,0,0]},{...h,status:'unknown'},{...h,axis:[2,0,0]},{...h,backClearance:.005},{...h,side:'X'},{...h,section:null}])assert.equal(storageHandleFrame(bad,p=>p,p=>p),null);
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

test('Q-D2 conservative body envelopes enclose all actual closed geometry and the entire upper drawer sweep',()=>{
 const raw=readFileSync('assets/furniture/meshy-room-v1/dresser.reed.q-d2-5f6d0817.glb');
 const n=raw.readUInt32LE(12),doc=JSON.parse(raw.toString('utf8',20,20+n)),bin=28+n,boxes=profile.bodyClearance;
 assert.equal(boxes.length,2);
 const inside=(p,b)=>p.every((v,i)=>v>=b.min[i]&&v<=b.max[i]);
 let samples=0;
 for(let m=0;m<doc.meshes.length;m++)for(const p of doc.meshes[m].primitives){
  const a=doc.accessors[p.attributes.POSITION],v=doc.bufferViews[a.bufferView];assert.equal(a.componentType,5126);
  for(let i=0;i<a.count;i++){
   const point=[0,1,2].map(k=>raw.readFloatLE(bin+v.byteOffset+i*12+k*4));assert.ok(inside(point,boxes[0]),point);
   if(m===3)for(let j=0;j<=16;j++){assert.ok(inside([point[0],point[1],point[2]-.31*j/16],boxes[1]),point);samples++;}
  }
 }
 assert.equal(samples,498*17);
});
test('bounded common stance search and conservative proxy do not miss a segment passing through cabinet',()=>{
 assert.ok(STORAGE_STANCE_CANDIDATES.length>0&&STORAGE_STANCE_CANDIDATES.length<=240);
 assert.ok(STORAGE_STANCE_CANDIDATES.every((c,i)=>c.lean<=50&&c.down<=.32&&c.forward<=.16&&(!i||c.cost>=STORAGE_STANCE_CANDIDATES[i-1].cost)));
 const box=[{min:[-.1,0,-.1],max:[.1,1,.1]}];
 const clear=storageBodyProxyClearance(box,[{name:'body',a:[0,1.3,0],b:[0,1.5,0],radius:.1}]);assert.ok(clear.gap>.18);
 const hit=storageBodyProxyClearance(box,[{name:'leg',a:[-1,.5,0],b:[1,.5,0],radius:.09}]);assert.ok(hit.gap<-.09);assert.equal(hit.limiting.segment,'leg');
 assert.equal(storageBodyProxyClearance([],[{a:[0,0,0],b:[1,0,0],radius:.1}]),null);
});

test('storage source admission waits for settled native arrival and rejects accumulated or invalid landmark drift',()=>{
 const initial=[[0,0,-1.06],[0,1.1,-1.06],[.30,.12,-.94]];
 let state=storageSourceReadiness(null,initial,false);assert.equal(state.frames,0);assert.equal(state.ready,false);
 state=storageSourceReadiness(state,initial,true);assert.equal(state.frames,1);assert.equal(state.ready,false);
 // Reproduces an authoritative action that has arrived while the visible
 // body is still easing to the action point.
 const shifted=initial.map(p=>[p[0],p[1],p[2]-.0135]);
 state=storageSourceReadiness(state,shifted,true);assert.equal(state.frames,1);assert.equal(state.ready,false);
 state=storageSourceReadiness(state,initial,true);assert.equal(state.frames,1);
 for(let i=1;i<STORAGE_SOURCE_FRAMES;i++)state=storageSourceReadiness(state,initial,true);
 assert.equal(state.ready,true);
 const slightly=initial.map(p=>[p[0]+.00004,p[1],p[2]]);
 state=storageSourceReadiness(state,slightly,true);assert.equal(state.ready,true);
 const cumulatively=initial.map(p=>[p[0]+.00012,p[1],p[2]]);
 state=storageSourceReadiness(state,cumulatively,true);assert.equal(state.frames,1);assert.equal(state.ready,false);
 state=storageSourceReadiness(state,initial,false);assert.equal(state.reference,null);
 assert.equal(storageSourceReadiness(state,[[NaN,0,0]],true).ready,false);
});

test('storage digit geometry uses the whole measured segment, including a crossing between safe endpoints',()=>{
 assert.equal(storageSegmentBoxGap([0,.03,0],[0,-.03,0],[.066,.01,.01]),0);
 assert.ok(Math.abs(storageSegmentBoxGap([0,.02,-.03],[0,.02,.03],[.066,.01,.01])-.01)<1e-10);
 const section=[.020,.020],span=.132,back=.074;
 const wrap=[[0,.022,-.025],[0,.022,.020],[0,-.020,.020]];
 assert.ok(storageDigitEvidence(wrap,section,span,back).ready);
 assert.equal(storageDigitEvidence([[0,.022,-.025],[0,0,0],[0,-.020,.020]],section,span,back).ready,false);
 assert.equal(storageDigitEvidence(wrap.map(p=>[.065,p[1],p[2]]),section,span,back).ready,false);
 assert.equal(storageDigitEvidence([[0,.022,-.025],[0,.022,.09],[0,-.020,.09]],section,span,back).ready,false);
 const fit=fitStorageDigit({base:[0,.022,-.025],lengths:[.045,.042],section,span,back});
 assert.ok(fit?.evidence.ready);
 assert.ok(Math.abs(fit.evidence.lengths[0]-.045)<1e-8&&Math.abs(fit.evidence.lengths[1]-.042)<1e-8);
 assert.equal(fitStorageDigit({base:[0,.022,-.025],lengths:[.004,.004],section,span,back}),null);
});

test('near-straight source transition uses only real limb length and never admits an unreachable grip',()=>{
 const p={shoulder:[0,0,0],elbow:[.26,0,0],wrist:[.519,.0227815715,0],target:[.535,0,0],pole:[.2,.2,0]};
 assert.equal(solveStorageArm(p),null,'the full-contact margin is unchanged');
 const r=solveStorageArmTransition({...p,reachWeight:.3});assert.ok(r?.projected);assert.ok(r.pathResidual>0&&r.pathResidual<.04);
 const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);assert.ok(Math.abs(d({x:0,y:0,z:0},r.knee)-r.lengthUpper)<1e-10);assert.ok(Math.abs(d(r.knee,r.ankle)-r.lengthLower)<1e-10);
 assert.equal(solveStorageArmTransition({...p,target:[.8,0,0],reachWeight:.3}),null,'large intermediate corrections fail closed');
 for(const reachWeight of [0,1,.9999,NaN,-.1])assert.equal(solveStorageArmTransition({...p,reachWeight}),null,'partial helper cannot admit contact or idle');
});

test('partial arm returns continuously to its actual source bend without extending it straighter',()=>{
 const p={shoulder:[0,0,0],elbow:[.26,0,0],wrist:[.519,.0227815715,0],pole:[.2,.2,0]},w=1e-8;
 const target=p.wrist.map((v,i)=>v+w*([.535,0,0][i]-v));
 const r=solveStorageArmTransition({...p,target,reachWeight:w});assert.ok(r);
 assert.ok(Math.hypot(r.knee.x-p.elbow[0],r.knee.y-p.elbow[1],r.knee.z-p.elbow[2])<1e-7);
 assert.ok(Math.hypot(r.ankle.x,r.ankle.y,r.ankle.z)<=Math.hypot(...p.wrist)+1e-10);
 assert.equal(solveStorageArmTransition({...p,elbow:[.001,0,0],target,reachWeight:.5}),null);
});

test('a bent source arm can extend continuously toward an admitted contact without a late projection',()=>{
 const p={shoulder:[0,0,0],elbow:[.26,0,0],wrist:[.26,.26,0],target:[.5,0,0],pole:[.2,.2,0]};
 assert.ok(solveStorageArm(p),'the actual target is admitted by the unchanged contact solve');
 const r=solveStorageArmTransition({...p,reachWeight:.98876953125});assert.ok(r?.reachable);assert.equal(r.projected,false);assert.ok(r.pathResidual<1e-12);
});
