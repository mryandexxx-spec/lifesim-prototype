// Disconnected synthetic evidence only. No imports from or writes to the game.
const rec=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const exact=(x,keys)=>rec(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9._-]{0,95}$/.test(x);
const gen=x=>Number.isSafeInteger(x)&&x>=1;
const nullable=x=>x===null||id(x);
const fail=reason=>Object.freeze({ok:false,reason});
const ok=x=>Object.freeze({ok:true,...x});
const modes=['legacy-v1','branded-bound'];
const statuses=['housed','waiting','archived','deleted'];
const presences=['home','work','away','unknown'];
const assert=(condition,reason)=>{if(!condition)throw Error(reason);};
function unique(rows,keys,valid){
 assert(Array.isArray(rows),'invalid-rows');const map=new Map();
 for(const r of rows){assert(exact(r,keys)&&id(r.id)&&valid(r),'invalid-row');assert(!map.has(r.id),'duplicate-id');map.set(r.id,Object.freeze({...r}));}
 return map;
}
export function createOwnerIndex(raw,observation){
 try{
  assert(exact(raw,['schema','catalogRevision','lots','households','dwellings','people','control'])&&raw.schema===1&&gen(raw.catalogRevision),'invalid-shape');
  assert(Array.isArray(raw.lots)&&raw.lots.every(id)&&new Set(raw.lots).size===raw.lots.length,'invalid-lots');
  const lots=new Set(raw.lots),households=unique(raw.households,['id'],()=>true);
  const dwellings=unique(raw.dwellings,['id','householdId','lotId'],r=>households.has(r.householdId)&&lots.has(r.lotId));
  assert(new Set([...dwellings.values()].map(r=>r.lotId)).size===dwellings.size,'duplicate-lot');
  assert(new Set([...dwellings.values()].map(r=>r.householdId)).size===dwellings.size,'duplicate-household');
  const people=unique(raw.people,['id','status','familyId','householdId','dwellingId','presence'],r=>{
   if(!statuses.includes(r.status)||!nullable(r.familyId))return false;
   if(r.status!=='housed')return r.householdId===null&&r.dwellingId===null&&r.presence===null;
   const d=dwellings.get(r.dwellingId);return !!d&&d.householdId===r.householdId&&presences.includes(r.presence);
  });
  const residents=new Map();
  for(const p of people.values())if(p.status==='housed'){
   const list=residents.get(p.dwellingId)||[];list.push(p.id);assert(list.length<=4,'dwelling-capacity');residents.set(p.dwellingId,list);
  }
  const c=raw.control;
  assert(exact(c,['householdId','dwellingId','lotId','selectedId']),'invalid-control');
  const d=dwellings.get(c.dwellingId),selected=people.get(c.selectedId);
  assert(d&&d.householdId===c.householdId&&d.lotId===c.lotId&&selected?.dwellingId===d.id,'invalid-control');
  assert(exact(observation,['mode','catalogRevision','dwellingId','members'])&&modes.includes(observation.mode)&&observation.catalogRevision===raw.catalogRevision&&observation.dwellingId===d.id,'invalid-observation');
  const observed=observation.members,local=residents.get(d.id)||[];
  assert(Array.isArray(observed)&&new Set(observed).size===observed.length&&observed.length===local.length&&observed.every(x=>local.includes(x)),'native-membership-mismatch');
  const control=Object.freeze({...c}),localIds=Object.freeze([...local]);
  const index=Object.freeze({schema:1,mode:observation.mode,catalogRevision:raw.catalogRevision,control,localIds,person:key=>people.get(key)||null,dwelling:key=>dwellings.get(key)||null});
  return ok({index});
 }catch(e){return fail(e.message);}
}
const normalize=x=>{
 if(!rec(x)||!id(x.kind)||!id(x.householdId)||!id(x.lotId)||!nullable(x.actorId))return null;
 const common=['kind','householdId','lotId','actorId'];
 let keys,valid;
 if(x.kind==='bill.pay'){keys=['cycle'];valid=x.actorId===null&&gen(x.cycle);}
 else if(x.kind==='home.buy'){keys=['itemId','quoteGeneration'];valid=id(x.itemId)&&gen(x.quoteGeneration);}
 else if(x.kind==='queue.remove'||x.kind==='queue.retry'){keys=['seq','lane','incarnation'];valid=id(x.actorId)&&gen(x.seq)&&gen(x.incarnation)&&['active','blocked'].includes(x.lane)&&(x.kind!=='queue.retry'||x.lane==='blocked');}
 else if(x.kind==='action.cancel'){keys=['sessionId','incarnation','phase'];valid=id(x.actorId)&&id(x.sessionId)&&gen(x.incarnation)&&id(x.phase);}
 else if(x.kind==='object.use'){keys=['resourceKind','instanceId','incarnation'];valid=id(x.actorId)&&['furniture','pool','garden'].includes(x.resourceKind)&&id(x.instanceId)&&gen(x.incarnation);}
 else return null;
 const ordered=[...common,...keys];
 return valid&&exact(x,ordered)?Object.freeze(Object.fromEntries(ordered.map(k=>[k,x[k]]))):null;
};
const key=x=>JSON.stringify(x);
// Trusted fixture adapter supplied at construction, not by command callers.
// The prototype does not implement native observation, persistence or recovery.
export function createIssuer({observe,probe,handlers,clock,capacity=64,ttl=30000}){
 if(typeof observe!=='function'||typeof probe!=='function'||typeof clock!=='function'||!rec(handlers)||!Number.isInteger(capacity)||capacity<1||capacity>64||!Number.isInteger(ttl)||ttl<1||ttl>30000)throw Error('invalid-issuer');
 const operations=new Map(Object.entries(handlers));
 for(const [name,handler] of operations)if(!['bill.pay','home.buy','queue.remove','queue.retry','action.cancel','object.use'].includes(name)||typeof handler!=='function')throw Error('invalid-handler');
 const initial=observe();
 const validObservation=o=>rec(o)&&rec(o.authority)&&gen(o.epoch)&&gen(o.generation)&&o.index?.schema===1;
 if(!validObservation(initial))throw Error('invalid-authority');
 const authority=initial.authority,epoch=initial.epoch,generation=initial.generation;
 let closed=null,busy=false,lastTime=-Infinity;
 const pending=new Map();
 const fence=reason=>{closed=reason;pending.clear();return fail(reason);};
 function time(){const now=clock();if(!Number.isFinite(now)||now<lastTime)throw Error('invalid-clock');lastTime=now;return now;}
 function context(){
  if(closed)return fail(closed);
  const o=observe();
  if(!validObservation(o)||o.authority!==authority||o.epoch!==epoch||o.generation!==generation)return fence('stale-authority');
  return ok({index:o.index});
 }
 function sweep(now){for(const [token,r] of pending)if(now>=r.expires)pending.delete(token);}
 function resolve(intent,index){
  if(intent.householdId!==index.control.householdId||intent.lotId!==index.control.lotId)return fail('foreign-owner');
  if(intent.actorId!==null){
   const person=index.person(intent.actorId);
   if(!person||person.status!=='housed'||person.dwellingId!==index.control.dwellingId||!index.localIds.includes(person.id))return fail('foreign-actor');
   if(person.id!==index.control.selectedId)return fail('not-controlled');
  }
  if(!operations.has(intent.kind))return fail('unsupported-operation');
  const proof=probe(intent,index);
  if(!gen(proof))return fail('stale-proof');
  return ok({proof});
 }
 function enter(fn){if(busy)return fail('reentrant');if(closed)return fail(closed);busy=true;try{return fn();}catch{return fence('unknown-outcome');}finally{busy=false;}}
 return Object.freeze({
  issue(input){return enter(()=>{
   const c=context();if(!c.ok)return c;
   const now=time();sweep(now);
   const intent=normalize(input);if(!intent)return fail('invalid-intent');
   const r=resolve(intent,c.index);if(!r.ok)return r;
   if(pending.size>=capacity)return fail('capacity');
   const token=Object.freeze(Object.create(null));
   pending.set(token,{intent,proof:r.proof,expires:now+ttl});return ok({token});
  });},
  execute(token,input){return enter(()=>{
   const c=context();if(!c.ok)return c;
   const now=time(),r=pending.get(token);sweep(now);
   if(!r)return fail('invalid-token');
   if(now>=r.expires)return fail('expired-token');
   pending.delete(token); // consume even on a mismatched attempted use
   const intent=normalize(input);
   if(!intent||key(intent)!==key(r.intent))return fail('intent-mismatch');
   const resolved=resolve(r.intent,c.index);
   if(!resolved.ok||resolved.proof!==r.proof)return fail(resolved.ok?'stale-proof':resolved.reason);
   const outcome=operations.get(r.intent.kind)(r.intent);
   if(outcome==='confirmed')return ok({outcome});
   if(outcome==='rejected-before-effects')return fail(outcome);
   return fence('unknown-outcome');
  });}
 });
}
