// Lossless subset of the I2 lattice: only fields used by configure().
export const neededGridKeys=w=>Object.keys(w).filter(k=>k!=='grid_111');
export function assembleLattice(meta,chunks){
 const j={accessors:[],bufferViews:[],meshes:[{extras:{targetNames:meta.names},primitives:[]}]};
 const addCount=count=>j.accessors.push({count})-1;
 const order=['POSITION','NORMAL'];
 for(const counts of meta.counts){
  const attributes=Object.fromEntries(order.map(k=>[k,addCount(counts[k])]));
  j.meshes[0].primitives.push({attributes,targets:meta.names.map(()=>({}))});
 }
 const length=meta.counts.reduce((n,c)=>n+(c.POSITION+c.NORMAL)*12,0);
 const b=new Uint8Array(length*chunks.size);
 let offset=0;
 for(const [key,raw] of chunks){
  const ix=meta.names.indexOf(key),a=raw instanceof Uint8Array?raw:new Uint8Array(raw);
  if(ix<0||key==='grid_111'||a.byteLength!==length)throw Error('invalid lattice field '+key);
  b.set(a,offset);
  for(let i=0;i<meta.counts.length;i++)for(const k of order){
   const count=meta.counts[i][k],byteLength=count*12;
   const bufferView=j.bufferViews.push({buffer:0,byteOffset:offset,byteLength})-1;
   const accessor=j.accessors.push({bufferView,componentType:5126,type:'VEC3',count})-1;
   j.meshes[0].primitives[i].targets[ix][k]=accessor;offset+=byteLength;
  }
 }
 if(offset!==b.length)throw Error('lattice length');
 return {j,b};
}
