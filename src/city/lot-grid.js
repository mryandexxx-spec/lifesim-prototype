/** Immutable lot-local geometry. No scene, save or native-home defaults. */
const finite=Number.isFinite;
const exact=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const EPS=1e-8;
export function normalizeTransform(t){
 if(!exact(t,['x','z','yaw'])||![t.x,t.z,t.yaw].every(finite))return null;
 const tau=2*Math.PI;const yaw=((t.yaw%tau)+tau)%tau;
 return Object.freeze({x:t.x,z:t.z,yaw});
}
export function normalizePoint(p){return exact(p,['x','z'])&&finite(p.x)&&finite(p.z)?Object.freeze({x:p.x,z:p.z}):null;}
export function transformPoint(t,p){
 const c=Math.cos(t.yaw),s=Math.sin(t.yaw);
 const x=t.x+c*p.x-s*p.z,z=t.z+s*p.x+c*p.z;
 return finite(x)&&finite(z)?{x,z}:null;
}
export function inversePoint(t,p){
 const c=Math.cos(t.yaw),s=Math.sin(t.yaw),x=p.x-t.x,z=p.z-t.z;
 const result={x:c*x+s*z,z:-s*x+c*z};
 return finite(result.x)&&finite(result.z)?result:null;
}
export function composeTransforms(outer,inner){
 const p=transformPoint(outer,inner);
 return p?normalizeTransform({...p,yaw:outer.yaw+inner.yaw}):null;
}
export function createLotGrid(bounds,step){
 if(!exact(bounds,['minX','maxX','minZ','maxZ'])||!Object.values(bounds).every(finite)||!finite(step)||step<=0)return null;
 const w=(bounds.maxX-bounds.minX)/step,h=(bounds.maxZ-bounds.minZ)/step;
 const width=Math.round(w),height=Math.round(h);
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||!Number.isSafeInteger(width*height)||Math.abs(w-width)>EPS||Math.abs(h-height)>EPS)return null;
 // Reject grids whose step cannot actually be represented at their coordinates.
 if(bounds.minX+step===bounds.minX||bounds.minZ+step===bounds.minZ||bounds.maxX-step===bounds.maxX||bounds.maxZ-step===bounds.maxZ)return null;
 const b=Object.freeze({...bounds});
 return Object.freeze({bounds:b,step,width,height,cells:width*height});
}
export function cellAt(grid,x,z){
 if(!grid||!finite(x)||!finite(z))return null;
 const {bounds:b,step,width,height}=grid;
 if(x<b.minX||x>=b.maxX||z<b.minZ||z>=b.maxZ)return null;
 // Tolerant grid dimensions must not yield an extra column near max.
 const i=Math.min(width-1,Math.floor((x-b.minX)/step)),j=Math.min(height-1,Math.floor((z-b.minZ)/step));
 return j*width+i;
}
export function cellCenter(grid,index){
 if(!grid||!Number.isSafeInteger(index)||index<0||index>=grid.cells)return null;
 return {x:grid.bounds.minX+(index%grid.width+.5)*grid.step,z:grid.bounds.minZ+(Math.floor(index/grid.width)+.5)*grid.step};
}
export function containsPortal(grid,p){
 // Portal endpoints are geometric vertices; the upper boundary is legal.
 const b=grid.bounds;return p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ;
}
