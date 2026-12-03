/** Exclusive borrowed presentation lease. No save writer or engine creation.
 * Acquisition registers compensation BEFORE each mutation.
 * All device work must be tracked, including work continuing after cancel.
 * A UI deadline is not permission to destroy the borrowed device. */
const leases=new WeakMap();
const message=e=>String(e?.message??e).slice(0,240);
const abortError=()=>Object.assign(new Error('Studio session cancelled'),{name:'AbortError'});
function bounded(p,ms,onTimeout){
 return new Promise(resolve=>{
  const timer=setTimeout(()=>resolve(onTimeout()),ms);
  p.then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);resolve({ok:false,reason:message(e)})});
 });
}
function positive(ms){if(!Number.isFinite(ms)||ms<=0)throw new TypeError('Invalid studio deadline')}
export function openStudioLease(host,{acquire,prepare=()=>{},bootMs=150000,closeMs=5000}={}){
 if(!host||!['object','function'].includes(typeof host)||typeof acquire!=='function')throw new TypeError('Studio host contract');
 positive(bootMs);positive(closeMs);
 if(leases.has(host))throw new Error('Studio presentation lease already held');
 const controller=new AbortController(),owned=[],restore=[],work=new Set(),errors=[];
 let phase='opening',registration=true,acquiring=true,closeJob=null,readyResolve,readyDone=false,readyTimer;
 const ready=new Promise(resolve=>{readyResolve=resolve});
 function settleReady(result){if(readyDone)return;readyDone=true;clearTimeout(readyTimer);readyResolve(result)}
 function state(){return Object.freeze({phase,aborted:controller.signal.aborted,owned:owned.map(x=>x.label),restore:restore.map(x=>x.label),pending:work.size,errors:errors.slice(),leaseHeld:leases.get(host)===api})}
 function register(list,label,release){
  if(!registration||typeof release!=='function'||typeof label!=='string'||!label)throw new Error('Invalid studio ownership registration');
  if(list.some(x=>x.label===label))throw new Error('Duplicate studio ownership: '+label);
  list.push({label,release});
 }
 const scope=Object.freeze({
  signal:controller.signal,assertLive(){if(controller.signal.aborted)throw abortError()},
  own:(label,release)=>register(owned,label,release),
  rollback:(label,release)=>{if(!acquiring)throw new Error('Host mutation outside acquisition');register(restore,label,release)}
 });
 function track(task){
  work.add(task);task.then(()=>work.delete(task),()=>work.delete(task));return task;
 }
 function tracked(fn){
  if(controller.signal.aborted)return Promise.reject(abortError());
  return track(Promise.resolve().then(()=>{scope.assertLive();return fn(scope)}));
 }
 async function releaseAll(list,kind){
  while(list.length){
   const item=list.at(-1);
   try{await item.release();list.pop()}
   catch(e){errors.push(kind+':'+item.label+':'+message(e));return false}
  }
  return true;
 }
 function startClose(reason){
  if(closeJob)return closeJob;
  phase='closing';settleReady({ok:false,reason});
  // Publish before abort listeners run. Pending work may still register its
  // late resources, but no new operation may start.
  closeJob=Promise.resolve().then(async()=>{
   await Promise.allSettled([...work]);
   registration=false;
   if(!await releaseAll(owned,'owned')||!await releaseAll(restore,'restore')){
    phase='recovery-required';return {ok:false,reason:'cleanup-failed',state:state()};
   }
   phase='closed';leases.delete(host);
   return {ok:true,state:state()};
  });
  controller.abort();
  return closeJob;
 }
 function close(reason='closed'){
  return bounded(startClose(reason),closeMs,()=>{
   if(phase!=='closed')phase='recovery-required';
   return {ok:false,reason:'drain-timeout',state:state()};
  });
 }
 const api=Object.freeze({ready,state,close,
  run(fn){
   if(phase!=='ready'||work.size||typeof fn!=='function')return Promise.reject(new Error('Studio not ready for work'));
   return tracked(fn).then(value=>{scope.assertLive();return value});
  }
 });
 leases.set(host,api);
 try{
  const result=acquire(scope);
  if(result&&typeof result.then==='function'){
   track(Promise.resolve(result));throw new Error('Studio acquisition must be synchronous');
  }
  acquiring=false;
  const task=tracked(prepare);
  readyTimer=setTimeout(()=>{if(phase==='opening'){errors.push('boot-timeout');void close('boot-timeout')}},bootMs);
  task.then(()=>{
   if(phase==='opening'&&!controller.signal.aborted){phase='ready';settleReady({ok:true})}
  },e=>{errors.push('prepare:'+message(e));if(!closeJob)void close('prepare-failed')});
 }catch(e){acquiring=false;errors.push('acquire:'+message(e));void close('acquire-failed')}
 return api;
}
