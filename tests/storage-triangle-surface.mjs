const tcSub=(a,b)=>a.map((v,i)=>v-b[i]);
const tcDot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const tcCross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const triangleBounds=tri=>({min:[0,1,2].map(k=>Math.min(...tri.map(p=>p[k]))),max:[0,1,2].map(k=>Math.max(...tri.map(p=>p[k])))});
export const triangleBoundsOverlap=(a,b,eps=1e-6)=>a.min.every((v,k)=>v<=b.max[k]+eps&&a.max[k]>=b.min[k]-eps);
// Noncoplanar transverse surface crossing with positive line length. Pure
// coplanar contact is not penetration. This does not certify solid containment.
export function triangleSurfaceCrossing(a,b,eps=1e-6){
 const norm=t=>tcCross(tcSub(t[1],t[0]),tcSub(t[2],t[0])),na=norm(a),nb=norm(b),la=Math.hypot(...na),lb=Math.hypot(...nb);
 if(la<1e-12||lb<1e-12)return false;
 const A=na.map(v=>v/la),B=nb.map(v=>v/lb),da=b.map(p=>tcDot(A,tcSub(p,a[0]))),db=a.map(p=>tcDot(B,tcSub(p,b[0])));
 if(Math.min(...db)>=-eps||Math.max(...db)<=eps)return false;
 if(Math.min(...da)>eps||Math.max(...da)<-eps)return false;
 const axis=tcCross(A,B),length=Math.hypot(...axis);if(length<1e-8)return false;const u=axis.map(v=>v/length);
 const cut=(tri,d)=>{const pts=[];for(let i=0;i<3;i++){const j=(i+1)%3;if(Math.abs(d[i])<=eps)pts.push(tri[i]);if(d[i]*d[j]<0){const t=d[i]/(d[i]-d[j]);pts.push(tri[i].map((v,k)=>v+t*(tri[j][k]-v)));}}return pts.map(p=>tcDot(p,u));};
 const ca=cut(a,db),cb=cut(b,da);return ca.length>=2&&cb.length>=2&&Math.min(Math.max(...ca),Math.max(...cb))-Math.max(Math.min(...ca),Math.min(...cb))>eps;
}
