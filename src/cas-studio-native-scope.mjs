/** Namespace rows of a BORROWED existing native runtime.
 * Node lifetime belongs to scene owner. Remove rows and await audited drain
 * before destroying nodes. A real runtime drain contract is mandatory and
 * remains to be qualified on the current generated runtime. */
const namespaces=new WeakMap();
export function createStudioNativeScope(runtime,{namespace,drain}={}){
 if(!runtime||typeof runtime.update!=='function'||typeof runtime.remove!=='function'||typeof runtime.stats!=='function'||typeof drain!=='function'||typeof namespace!=='string'||!/^[a-z0-9-]{1,48}$/.test(namespace))throw new TypeError('Native studio scope contract');
 let reserved=namespaces.get(runtime);if(!reserved){reserved=new Set();namespaces.set(runtime,reserved)}
 if(reserved.has(namespace))throw new Error('Native studio namespace already held');
 const prefix='__studio:'+namespace+':',rows=new Map(),retired=new WeakSet();
 if(runtime.stats().some(r=>String(r.id).startsWith(prefix)))throw new Error('Native studio row collision');
 reserved.add(namespace);
 let revision=0,closed=false,disposeJob=null;
 function own(handle){const r=rows.get(handle);if(!r)throw new Error('Foreign studio row');return r}
 function create(node){
  if(closed||!node)throw new Error('Native studio scope unavailable');
  const id=prefix+(++revision);
  if(runtime.stats().some(r=>r.id===id))throw new Error('Native studio row collision');
  const handle=Object.freeze({id});rows.set(handle,{id,node,removed:false});return handle;
 }
 function update(handle,...args){
  const r=own(handle);
  if(closed||r.removed)throw new Error('Native studio row closed');
  return runtime.update(r.id,r.node,...args);
 }
 function remove(handle){
  if(retired.has(handle))return;
  const r=own(handle);if(r.removed)return;
  runtime.remove(r.id);r.removed=true;
 }
 async function retire(handle){
  if(retired.has(handle))return;
  const r=own(handle);remove(handle);await drain();
  if(runtime.stats().some(v=>v.id===r.id))throw Error('Retired studio row remains after drain');
  rows.delete(handle);retired.add(handle);
 }
 function stats(){return runtime.stats().filter(r=>String(r.id).startsWith(prefix))}
 function dispose(){
  if(disposeJob)return disposeJob;
  closed=true;
  disposeJob=Promise.resolve().then(async()=>{
   for(const handle of rows.keys())remove(handle);
   await drain();
   if(stats().length)throw new Error('Native studio rows remain after drain');
   rows.clear();reserved.delete(namespace);
   return Object.freeze({rows:0});
  });
  return disposeJob;
 }
 return Object.freeze({create,update,remove,retire,stats,dispose,state:()=>({closed,owned:rows.size,active:[...rows.values()].filter(r=>!r.removed).length,native:stats().length})});
}
