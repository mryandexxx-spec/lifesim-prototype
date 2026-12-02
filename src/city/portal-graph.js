/** Deterministic directed weighted graph search. No implicit reverse edge. */
// Nonnegative integral abstract cost ticks. At most MAX_PORTALS vertices;
// a simple shortest path costs less than 1e14, exactly representable.
export const MAX_PORTALS=100000;
export const MAX_EDGE_COST=1e9;
export const validEdgeCost=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_EDGE_COST;
class MinHeap{
 #items=[];
 push(v){const a=this.#items;let i=a.length;a.push(v);while(i){const p=(i-1)>>1;if(!less(v,a[p]))break;a[i]=a[p];i=p;}a[i]=v;}
 pop(){const a=this.#items;if(!a.length)return null;const top=a[0],last=a.pop();if(a.length){let i=0;while(true){let c=i*2+1;if(c>=a.length)break;if(c+1<a.length&&less(a[c+1],a[c]))c++;if(!less(a[c],last))break;a[i]=a[c];i=c;}a[i]=last;}return top;}
}
const less=(a,b)=>a.cost<b.cost||(a.cost===b.cost&&a.id<b.id);
export function shortestPath(adjacency,from,to,isOpen){
 const dist=new Map([[from,0]]),previous=new Map(),heap=new MinHeap();
 heap.push({id:from,cost:0});
 while(true){
  const current=heap.pop();if(!current)return null;
  if(current.cost!==dist.get(current.id))continue;
  if(current.id===to){
   const edges=[],portals=[to];let id=to;
   while(id!==from){const e=previous.get(id);if(!e)return null;edges.push(e.id);id=e.from;portals.push(id);}
   return {cost:current.cost,edgeIds:edges.reverse(),portalIds:portals.reverse()};
  }
  for(const e of adjacency.get(current.id)??[]){
   if(!e.enabled||!isOpen(e.to))continue;
   const cost=current.cost+e.cost;
   if(cost>=(dist.get(e.to)??Infinity))continue;
   dist.set(e.to,cost);previous.set(e.to,e);heap.push({id:e.to,cost});
  }
 }
}
