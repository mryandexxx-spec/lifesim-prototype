import * as pc from 'playcanvas';
import {parseGlb,dense} from '../a5-preview/configure-avatar.mjs';
const check=(v,m)=>{if(!v)throw Error('G2 marker '+m)};
function heldBody(bytes,bank){
 const g=parseGlb(bytes),j=g.j,skin=j.skins[0],nodes=j.nodes;
 const track=bank.tracks.find(t=>t.name==='Toyxyz_Sit_to_Stand_Transition_M');
 check(track?.channels.length===105,'source pose');
 const rot=new Map(track.channels.filter(c=>c.property==='rotation').map(c=>[c.bone,c.outputData.data.subarray(0,4)]));
 const tr=track.channels.find(c=>c.bone==='root'&&c.property==='translation')?.outputData.data;
 check(rot.size===104&&tr?.length>=3,'source joints');
 const parents=new Map(nodes.flatMap((n,i)=>(n.children||[]).map(c=>[c,i]))),world=new Map();
 const root=skin.joints[0];check(nodes[root].name==='root','root');
 function matrix(i){if(world.has(i))return world.get(i);const n=nodes[i],p=new pc.Vec3(...(n.translation||[0,0,0]));if(i===root)p.y+=tr[1]-bank.meta.rootRest[1];const m=new pc.Mat4().setTRS(p,new pc.Quat(...(rot.get(n.name)||n.rotation||[0,0,0,1])),new pc.Vec3(...(n.scale||[1,1,1])));if(parents.has(i))m.mul2(matrix(parents.get(i)),m.clone());world.set(i,m);return m;}
 const inverseRoot=matrix(root).clone().invert(),ib=dense(g,skin.inverseBindMatrices);
 const transforms=skin.joints.map((id,i)=>inverseRoot.clone().mul(matrix(id)).mul(new pc.Mat4().set(ib.subarray(i*16,i*16+16))));
 const mesh=j.meshes[0],meshNode=nodes.find(n=>n.mesh===0&&n.skin===0),weights=meshNode.weights||mesh.weights||[];
 const point=new pc.Vec3(),tmp=new pc.Vec3(),sum=new pc.Vec3();
 return mesh.primitives.map(p=>{const pos=dense(g,p.attributes.POSITION),js=dense(g,p.attributes.JOINTS_0),ws=dense(g,p.attributes.WEIGHTS_0);check(weights.length===p.targets.length,'morph layout');for(let i=0;i<weights.length;i++)if(weights[i]){const d=dense(g,p.targets[i].POSITION);for(let k=0;k<pos.length;k++)pos[k]+=weights[i]*d[k];}for(let i=0;i<pos.length/3;i++){point.set(pos[i*3],pos[i*3+1],pos[i*3+2]);sum.set(0,0,0);for(let k=0;k<4;k++){const w=ws[i*4+k];if(w){transforms[js[i*4+k]].transformPoint(point,tmp);sum.add(tmp.mulScalar(w));}}pos.set([sum.x,sum.y,sum.z],i*3);}return pos;});
}
export function transferSeatMarker(referenceBytes,actualBytes,bank,contact){
 const ref=heldBody(referenceBytes,bank),actual=heldBody(actualBytes,bank),nearest=[];
 check(ref.length===actual.length,'body topology');
 for(let p=0;p<ref.length;p++){const r=ref[p],a=actual[p];check(r.length===a.length,'vertex correspondence');for(let i=0;i<r.length;i+=3){const d2=(r[i]-contact.x)**2+(r[i+1]-contact.y)**2+(r[i+2]-contact.z)**2;if(nearest.length===8&&d2>=nearest[7].d2)continue;nearest.push({d2,delta:[a[i]-r[i],a[i+1]-r[i+1],a[i+2]-r[i+2]]});nearest.sort((x,y)=>x.d2-y.d2);if(nearest.length>8)nearest.pop();}}
 check(nearest.length===8&&nearest[0].d2<.15**2,'reference surface proximity');
 const w=nearest.map(n=>1/Math.max(n.d2,1e-8)),total=w.reduce((x,y)=>x+y,0),d=[0,1,2].map(k=>nearest.reduce((s,n,i)=>s+w[i]*n.delta[k],0)/total);
 check(d.every(Number.isFinite),'finite displacement');
 return {x:contact.x+d[0],y:contact.y+d[1],z:contact.z+d[2]};
}

export function buildSeatReference(referenceBytes,bank,contact){
 const ref=heldBody(referenceBytes,bank),nearest=[];
 for(let p=0;p<ref.length;p++){const r=ref[p];for(let i=0;i<r.length;i+=3){
  const xyz=[r[i],r[i+1],r[i+2]],d2=(xyz[0]-contact.x)**2+(xyz[1]-contact.y)**2+(xyz[2]-contact.z)**2;
  if(nearest.length===8&&d2>=nearest[7].d2)continue;
  nearest.push({p,i,xyz,d2});nearest.sort((a,b)=>a.d2-b.d2);if(nearest.length>8)nearest.pop();
 }}
 check(nearest.length===8&&nearest[0].d2<.15**2,'reference surface proximity');
 return {version:1,contact:{x:contact.x,y:contact.y,z:contact.z},lengths:ref.map(a=>a.length),nearest};
}
export function transferCompactSeatMarker(reference,actualBytes,bank,contact){
 check(reference?.version===1&&['x','y','z'].every(k=>Number.isFinite(contact[k])&&reference.contact?.[k]===contact[k]),'reference contact identity');
 const actual=heldBody(actualBytes,bank);
 check(Array.isArray(reference.lengths)&&actual.length===reference.lengths.length&&actual.every((a,p)=>a.length===reference.lengths[p]),'reference topology');
 check(Array.isArray(reference.nearest)&&reference.nearest.length===8,'reference vertex count');
 const seen=new Set(),nearest=reference.nearest.map((n,j)=>{
  const {p,i,xyz,d2}=n,key=p+':'+i;
  check(Number.isInteger(p)&&p>=0&&p<actual.length&&Number.isInteger(i)&&i>=0&&i%3===0&&i+2<actual[p].length&&!seen.has(key),'reference index');
  seen.add(key);
  check(Array.isArray(xyz)&&xyz.length===3&&xyz.every(Number.isFinite)&&Number.isFinite(d2)&&d2>=0&&d2===(xyz[0]-contact.x)**2+(xyz[1]-contact.y)**2+(xyz[2]-contact.z)**2&&(j===0||d2>=reference.nearest[j-1].d2),'reference distance');
  return {d2,delta:xyz.map((v,k)=>actual[p][i+k]-v)};
 });
 check(nearest[0].d2<.15**2,'reference surface proximity');
 const w=nearest.map(n=>1/Math.max(n.d2,1e-8)),total=w.reduce((x,y)=>x+y,0),d=[0,1,2].map(k=>nearest.reduce((s,n,i)=>s+w[i]*n.delta[k],0)/total);
 check(d.every(Number.isFinite),'finite displacement');
 return {x:contact.x+d[0],y:contact.y+d[1],z:contact.z+d[2]};
}
