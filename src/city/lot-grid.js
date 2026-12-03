/** Immutable lot-local geometry. Binary lattice, bounded IEEE-754 precision.
 * Limits are numeric contracts, not game content or device capacity promises.
 */
const finite=Number.isFinite;
const exact=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
export const AUTHORED_COORD_LIMIT=100000;
export const MAPPED_COORD_LIMIT=1000000;
export const GRID_LATTICE=1/1024;
export const GRID_MIN_STEP=1/64;
export const GRID_MAX_STEP=64;
export const GRID_MAX_CELLS=2**24;
const TAU=2*Math.PI;
const bounded=(n,limit)=>finite(n)&&Math.abs(n)<=limit;
const zero=n=>n===0?0:n;
const pointIn=(p,limit)=>bounded(p?.x,limit)&&bounded(p?.z,limit);
function normalize(t,limit){
 if(!exact(t,['x','z','yaw'])||!pointIn(t,limit)||!bounded(t.yaw,100*Math.PI))return null;
 let yaw=t.yaw%TAU;if(yaw<0)yaw+=TAU;if(yaw===TAU)yaw=0;
 return Object.freeze({x:zero(t.x),z:zero(t.z),yaw:zero(yaw)});
}
export function normalizeTransform(t){return normalize(t,AUTHORED_COORD_LIMIT);}
export function normalizePoint(p,limit=MAPPED_COORD_LIMIT){return exact(p,['x','z'])&&pointIn(p,limit)?Object.freeze({x:zero(p.x),z:zero(p.z)}):null;}
export function transformPoint(t,p){
 if(!pointIn(t,MAPPED_COORD_LIMIT)||!finite(t.yaw)||!pointIn(p,MAPPED_COORD_LIMIT))return null;
 const c=Math.cos(t.yaw),s=Math.sin(t.yaw);
 const result={x:t.x+c*p.x-s*p.z,z:t.z+s*p.x+c*p.z};
 return pointIn(result,MAPPED_COORD_LIMIT)?result:null;
}
export function inversePoint(t,p){
 if(!pointIn(t,MAPPED_COORD_LIMIT)||!finite(t.yaw)||!pointIn(p,MAPPED_COORD_LIMIT))return null;
 const c=Math.cos(t.yaw),s=Math.sin(t.yaw),x=p.x-t.x,z=p.z-t.z;
 const result={x:c*x+s*z,z:-s*x+c*z};
 return pointIn(result,MAPPED_COORD_LIMIT)?result:null;
}
export function composeTransforms(outer,inner){
 const p=transformPoint(outer,inner);
 return p?normalize({...p,yaw:outer.yaw+inner.yaw},MAPPED_COORD_LIMIT):null;
}
const onLattice=n=>Number.isSafeInteger(n/GRID_LATTICE);
export function createLotGrid(bounds,step){
 if(!exact(bounds,['minX','maxX','minZ','maxZ'])||!Object.values(bounds).every(n=>bounded(n,AUTHORED_COORD_LIMIT)&&onLattice(n))||!finite(step)||step<GRID_MIN_STEP||step>GRID_MAX_STEP||!onLattice(step))return null;
 const width=(bounds.maxX-bounds.minX)/step,height=(bounds.maxZ-bounds.minZ)/step;
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width*height>GRID_MAX_CELLS)return null;
 const b=Object.freeze({minX:zero(bounds.minX),maxX:zero(bounds.maxX),minZ:zero(bounds.minZ),maxZ:zero(bounds.maxZ)});
 return Object.freeze({bounds:b,step,width,height,cells:width*height});
}
// The exact lattice ensures edges/centers are representable. Correct the
// quotient against exact edges when subtract/divide rounds across a boundary.
function axisCell(value,min,step,count){
 let i=Math.max(0,Math.min(count-1,Math.floor((value-min)/step)));
 if(i>0&&value<min+i*step)i--;
 else if(i+1<count&&value>=min+(i+1)*step)i++;
 return i;
}
export function cellAt(grid,x,z){
 if(!grid||!finite(x)||!finite(z))return null;
 const {bounds:b,step,width,height}=grid;
 if(x<b.minX||x>=b.maxX||z<b.minZ||z>=b.maxZ)return null;
 return axisCell(z,b.minZ,step,height)*width+axisCell(x,b.minX,step,width);
}
export function cellCenter(grid,index){
 if(!grid||!Number.isSafeInteger(index)||index<0||index>=grid.cells)return null;
 return {x:grid.bounds.minX+(index%grid.width+.5)*grid.step,z:grid.bounds.minZ+(Math.floor(index/grid.width)+.5)*grid.step};
}
export function containsPortal(grid,p){
 // Portal endpoints are geometric vertices; the upper boundary is legal.
 const b=grid.bounds;return p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ;
}
