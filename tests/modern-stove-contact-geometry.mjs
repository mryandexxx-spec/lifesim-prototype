/**
 * B2.2 QA only: actual indexed modern-stove and admitted-pot triangles.
 * Pure arrays/number arithmetic; the same module runs in Node and in a browser.
 * Coordinates must share one metre-scale frame whose Y axis is vertical.
 * Gaps between burner supports are allowed. Penetration and a small isolated
 * contact patch are not: the <=1 mm support hull must surround the pot axis
 * and cover at least 10% of its actual bottom (the measured source covers 34%).
 * The helper never moves geometry or replaces the separate copper contract.
 */
export const MODERN_STOVE_CONTACT_LIMITS=Object.freeze({
 stoveTriangles:2794,potTriangles:228,nearGap:.001,
 minimumSupportCoverage:.10,numericalClearance:1e-7
});
const EPS=MODERN_STOVE_CONTACT_LIMITS.numericalClearance;
const AREA_EPS=1e-12,POINT_EPS=1e-7;
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const cross2=(a,b)=>a[0]*b[1]-a[1]*b[0];
const sub3=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const point3=p=>{
 const a=Array.isArray(p)?p:p&&typeof p==='object'?[p.x,p.y,p.z]:null;
 return a?.length===3&&finite(a[0])&&finite(a[1])&&finite(a[2])?[a[0],a[1],a[2]]:null;
};
function prepare(faces){
 if(!Array.isArray(faces)||!faces.length)return null;
 const out=[];
 for(const face of faces){
  if(!Array.isArray(face)||face.length!==3)return null;
  const p=[point3(face[0]),point3(face[1]),point3(face[2])];if(p.some(x=>!x))return null;
  const e1=sub3(p[1],p[0]),e2=sub3(p[2],p[0]),normal=cross3(e1,e2);
  const det=e1[0]*e2[2]-e1[2]*e2[0];
  const min=[0,1,2].map(k=>Math.min(p[0][k],p[1][k],p[2][k]));
  const max=[0,1,2].map(k=>Math.max(p[0][k],p[1][k],p[2][k]));
  const planar=Math.abs(det)>AREA_EPS;
  const dx=planar?(e1[1]*e2[2]-e2[1]*e1[2])/det:0;
  const dz=planar?(e2[1]*e1[0]-e1[1]*e2[0])/det:0;
  const area3=Math.hypot(...normal)/2;
  if(![...e1,...e2,...normal,det,...min,...max,dx,dz,area3].every(finite))return null;
  out.push({p,e1,e2,min,max,det,dx,dz,planar,area3,
   xz:p.map(v=>[v[0],v[2]])});
 }
 return out.some(f=>f.area3>AREA_EPS)?out:null;
}
const height=(f,p)=>f.p[0][1]+f.dx*(p[0]-f.p[0][0])+f.dz*(p[1]-f.p[0][2]);
const projectedBoxOverlap=(a,b)=>a.max[0]>=b.min[0]-POINT_EPS&&a.min[0]<=b.max[0]+POINT_EPS&&
 a.max[2]>=b.min[2]-POINT_EPS&&a.min[2]<=b.max[2]+POINT_EPS;
function projectedIntersection(a,b){
 let polygon=a.xz.map(p=>[...p]);
 const sign=b.det>0?1:-1;
 for(let i=0;i<3&&polygon.length;i++){
  const start=b.xz[i],end=b.xz[(i+1)%3],edge=[end[0]-start[0],end[1]-start[1]];
  const distance=p=>sign*cross2(edge,[p[0]-start[0],p[1]-start[1]]);
  const prior=polygon;polygon=[];
  let prev=prior.at(-1),pd=distance(prev);
  for(const cur of prior){
   const cd=distance(cur),inside=cd>=-AREA_EPS,wasInside=pd>=-AREA_EPS;
   if(inside!==wasInside){
    const t=Math.max(0,Math.min(1,pd/(pd-cd)));
    polygon.push([prev[0]+(cur[0]-prev[0])*t,prev[1]+(cur[1]-prev[1])*t]);
   }
   if(inside)polygon.push(cur);
   prev=cur;pd=cd;
  }
 }
 return polygon;
}
function segmentCrosses(p,q,face){
 // Bounding rejection and the Moller-Trumbore test retain vertical faces.
 for(let k=0;k<3;k++)if(Math.max(p[k],q[k])<face.min[k]-EPS||Math.min(p[k],q[k])>face.max[k]+EPS)return false;
 const direction=sub3(q,p),h=cross3(direction,face.e2),det=dot3(face.e1,h);
 if(!finite(det))return null;
 if(Math.abs(det)<=1e-13)return false; // coplanar contact is not penetration
 const inverse=1/det,s=sub3(p,face.p[0]),u=dot3(s,h)*inverse;
 if(!finite(u))return null;
 if(u< -1e-9||u>1+1e-9)return false;
 const cross=cross3(s,face.e1),v=dot3(direction,cross)*inverse;
 if(!finite(v))return null;
 if(v< -1e-9||u+v>1+1e-9)return false;
 const t=dot3(face.e2,cross)*inverse;
 if(!finite(t))return null;
 return t>1e-7&&t<1-1e-7;
}
function countCrossings(source,target){
 let count=0;
 for(const face of source)for(let edge=0;edge<3;edge++){
  const p=face.p[edge],q=face.p[(edge+1)%3];
  for(const other of target){const hit=segmentCrosses(p,q,other);if(hit===null)return null;if(hit)count++;}
 }
 return count;
}
function hull(points){
 const sorted=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 if(sorted.length<2)return sorted;
 const turn=(o,a,b)=>cross2([a[0]-o[0],a[1]-o[1]],[b[0]-o[0],b[1]-o[1]]);
 const lower=[],upper=[];
 for(const p of sorted){while(lower.length>=2&&turn(lower.at(-2),lower.at(-1),p)<=AREA_EPS)lower.pop();lower.push(p);}
 for(let i=sorted.length-1;i>=0;i--){const p=sorted[i];while(upper.length>=2&&turn(upper.at(-2),upper.at(-1),p)<=AREA_EPS)upper.pop();upper.push(p);}
 return lower.slice(0,-1).concat(upper.slice(0,-1));
}
function polygonArea(poly){
 if(poly.length<3)return 0;
 // Translate first, so ordinary world offsets do not lose small contact area.
 const origin=poly[0];let sum=0;
 for(let i=1;i<poly.length-1;i++)sum+=cross2([poly[i][0]-origin[0],poly[i][1]-origin[1]],
  [poly[i+1][0]-origin[0],poly[i+1][1]-origin[1]]);
 return Math.abs(sum)/2;
}
function contains(poly,point){
 return poly.length>=3&&poly.every((a,i)=>{
  const b=poly[(i+1)%poly.length];
  return cross2([b[0]-a[0],b[1]-a[1]],[point[0]-a[0],point[1]-a[1]])>=-AREA_EPS;
 });
}
function topAt(faces,p){
 let top=-Infinity;
 for(const f of faces){
  if(!f.planar||p[0]<f.min[0]-POINT_EPS||p[0]>f.max[0]+POINT_EPS||p[1]<f.min[2]-POINT_EPS||p[1]>f.max[2]+POINT_EPS)continue;
  const x=p[0]-f.p[0][0],z=p[1]-f.p[0][2];
  const u=(x*f.e2[2]-z*f.e2[0])/f.det,v=(f.e1[0]*z-f.e1[2]*x)/f.det;
  if(u>=-1e-7&&v>=-1e-7&&u+v<=1.0000001)top=Math.max(top,height(f,p));
 }
 return top;
}

/**
 * @param {Array<Array<Array<number>|{x:number,y:number,z:number}>>} stoveFaces
 * @param {Array<Array<Array<number>|{x:number,y:number,z:number}>>} potFaces
 * @param {Array<number>|{x:number,y:number,z:number}} center Actual pot origin/axis.
 * @returns {object} Fail-closed receipt. A caller must require `ok === true`.
 */
// Default preserves the exact modern gate; QA callers pin their own measured triangle count.
export function measureModernStoveContact(stoveFaces,potFaces,center,expectedStoveTriangles=MODERN_STOVE_CONTACT_LIMITS.stoveTriangles){
 const receipt={ok:false,validInput:false,reasons:[],
  meshes:{stoveTriangles:Array.isArray(stoveFaces)?stoveFaces.length:0,potTriangles:Array.isArray(potFaces)?potFaces.length:0},
  crossings:null,ordering:null,support:null};
 const fail=reason=>{receipt.reasons.push(reason);return receipt;};
 if(!Number.isInteger(expectedStoveTriangles)||expectedStoveTriangles<1||receipt.meshes.stoveTriangles!==expectedStoveTriangles)return fail('stove-triangle-count');
 if(receipt.meshes.potTriangles!==MODERN_STOVE_CONTACT_LIMITS.potTriangles)return fail('pot-triangle-count');
 const axis=point3(center),stove=prepare(stoveFaces),pot=prepare(potFaces);
 if(!axis||!stove||!pot)return fail('missing-nonfinite-or-degenerate-geometry');
 receipt.validInput=true;
 const bottomY=Math.min(...pot.map(f=>f.min[1]));
 const bottom=new Set(pot.filter(f=>f.planar&&f.p.every(p=>Math.abs(p[1]-bottomY)<=EPS)));
 const baseArea=[...bottom].reduce((sum,f)=>sum+Math.abs(f.det)/2,0);
 if(!bottom.size||!finite(baseArea)||baseArea<=AREA_EPS)return fail('missing-actual-flat-bottom');
 if(Math.abs(axis[1]-bottomY)>EPS)return fail('pot-origin-bottom-mismatch');
 const bottomHull=hull([...bottom].flatMap(f=>f.xz));
 if(!contains(bottomHull,[axis[0],axis[2]]))return fail('pot-axis-outside-bottom');

 const potIntoStove=countCrossings(pot,stove),stoveIntoPot=countCrossings(stove,pot);
 if(potIntoStove===null||stoveIntoPot===null)return fail('nonfinite-crossing-arithmetic');
 receipt.crossings={potIntoStove,stoveIntoPot,total:potIntoStove+stoveIntoPot};
 let pairs=0,vertices=0,minClearance=Infinity,penetrating=0;
 const bottomPoints=new Map();
 for(const p of pot){
  if(!p.planar)continue;
  for(const s of stove){
   if(!s.planar||!projectedBoxOverlap(s,p))continue;
   const polygon=projectedIntersection(s,p);if(!polygon.length)continue;
   pairs++;let crosses=false;
   for(const at of polygon){
    const gap=height(p,at)-height(s,at);vertices++;
    if(!finite(gap))return fail('nonfinite-contact-arithmetic');
    minClearance=Math.min(minClearance,gap);if(gap< -EPS)crosses=true;
    if(bottom.has(p)){
     // De-duplicate geometrical locations, not repeated face/UV seam vertices.
     const key=Math.round((at[0]-axis[0])/POINT_EPS)+':'+Math.round((at[1]-axis[2])/POINT_EPS);
     bottomPoints.set(key,at);
    }
   }
   if(crosses)penetrating++;
  }
 }
 receipt.ordering={pairs,vertices,minClearance:finite(minClearance)?minClearance:null,penetrating};
 const measured=[];let missing=0;
 for(const at of bottomPoints.values()){
  const top=topAt(stove,at);
  if(!finite(top)){missing++;continue;}
  const gap=bottomY-top;
  if(!finite(gap))return fail('nonfinite-bottom-contact');
  measured.push({x:at[0],z:at[1],y:top,gap});
 }
 const near=measured.filter(p=>p.gap>=-EPS&&p.gap<=MODERN_STOVE_CONTACT_LIMITS.nearGap);
 const supportHull=hull(near.map(p=>[p.x,p.z])),hullArea=polygonArea(supportHull),coverage=hullArea/baseArea;
 if(!finite(hullArea)||!finite(coverage))return fail('nonfinite-support-arithmetic');
 const axisInside=contains(supportHull,[axis[0],axis[2]]);
 const distributed=near.length>=3&&axisInside&&hullArea>AREA_EPS&&coverage>=MODERN_STOVE_CONTACT_LIMITS.minimumSupportCoverage;
 receipt.support={bottomY,bottomTriangles:bottom.size,baseArea,
  measuredPoints:measured.length,missing,minGap:measured.length?Math.min(...measured.map(p=>p.gap)):null,
  maxGap:measured.length?Math.max(...measured.map(p=>p.gap)):null,
  nearCount:near.length,maxNearGap:near.length?Math.max(...near.map(p=>p.gap)):null,
  points:near,hull:supportHull,hullArea,coverage,axisInside,distributed};
 if(receipt.crossings.total)receipt.reasons.push('whole-mesh-surface-crossing');
 if(!pairs||!vertices||!finite(minClearance))receipt.reasons.push('missing-projected-overlap');
 if(penetrating)receipt.reasons.push('pot-stove-interpenetration');
 if(!measured.length||missing)receipt.reasons.push('missing-bottom-surface');
 if(near.length<3)receipt.reasons.push('insufficient-near-supports');
 if(!axisInside)receipt.reasons.push('pot-axis-outside-support');
 if(!distributed)receipt.reasons.push('support-not-distributed');
 receipt.ok=receipt.reasons.length===0;
 return receipt;
}

