import test from 'node:test';
import assert from 'node:assert/strict';
import {createOwnerIndex,createIssuer} from './owner-seam.mjs';
function fixture(){
 const housed=(id,householdId,dwellingId,presence='home')=>({id,status:'housed',familyId:'family-other',householdId,dwellingId,presence});
 const dormant=(id,status)=>({id,status,familyId:null,householdId:null,dwellingId:null,presence:null});
 const raw={schema:1,catalogRevision:7,lots:['lot-a','lot-b','lot-c'],households:[{id:'house-a'},{id:'house-b'},{id:'house-c'}],dwellings:[{id:'dw-a',householdId:'house-a',lotId:'lot-a'},{id:'dw-b',householdId:'house-b',lotId:'lot-b'},{id:'dw-c',householdId:'house-c',lotId:'lot-c'}],people:[housed('p-a','house-a','dw-a'),housed('p-b','house-a','dw-a','work'),housed('p-c','house-b','dw-b'),housed('p-d','house-b','dw-b'),housed('p-e','house-b','dw-b'),dormant('p-wait','waiting'),dormant('p-arch','archived'),dormant('p-del','deleted')],control:{householdId:'house-a',dwellingId:'dw-a',lotId:'lot-a',selectedId:'p-a'}};
 const observation={mode:'legacy-v1',catalogRevision:7,dwellingId:'dw-a',members:['p-a','p-b']};
 return {raw,observation};
}
const build=f=>createOwnerIndex(f.raw,f.observation);
function setup(options={}){
 const f=fixture(),index=build(f).index,state={authority:{},epoch:1,generation:1,index,proof:1,now:0,count:0,mode:'confirmed'};
 const bill={kind:'bill.pay',actorId:null,householdId:'house-a',lotId:'lot-a',cycle:1};
 const buy={kind:'home.buy',actorId:'p-a',householdId:'house-a',lotId:'lot-a',itemId:'chair',quoteGeneration:1};
 const object={kind:'object.use',actorId:'p-a',householdId:'house-a',lotId:'lot-a',resourceKind:'furniture',instanceId:'same-id',incarnation:1};
 const queue={kind:'queue.retry',actorId:'p-a',householdId:'house-a',lotId:'lot-a',seq:7,lane:'blocked',incarnation:1};
 const cancel={kind:'action.cancel',actorId:'p-a',householdId:'house-a',lotId:'lot-a',sessionId:'session-a',incarnation:1,phase:'using'};
 let issuer;
 const handler=x=>{if(options.onEffect)return options.onEffect(state,issuer,x);if(state.mode==='confirmed')state.count++;return state.mode;};
 issuer=createIssuer({observe:()=>state,probe:()=>state.proof,handlers:Object.fromEntries([bill,buy,object,queue,cancel].map(x=>[x.kind,handler])),clock:()=>state.now,capacity:options.capacity??64,ttl:options.ttl??30000});
 const issue=x=>{const r=issuer.issue(x);assert.equal(r.ok,true,JSON.stringify(r));return r.token;};
 return {f,state,issuer,issue,bill,buy,object,queue,cancel};
}
test('detached owner projection: independent IDs, local set, remote, waiting and empty dwelling',()=>{
 const f=fixture(),r=build(f);assert.equal(r.ok,true);const i=r.index;
 assert.deepEqual(i.localIds,['p-a','p-b']);assert.equal(i.person('p-c').dwellingId,'dw-b');assert.equal(i.person('p-wait').dwellingId,null);assert.equal(i.person('p-arch').householdId,null);assert.equal(i.person('p-del').presence,null);assert.equal(i.dwelling('dw-c').lotId,'lot-c');
 f.raw.people[0].householdId='house-b';f.raw.control.lotId='lot-b';assert.equal(i.person('p-a').householdId,'house-a');assert.equal(i.control.lotId,'lot-a');assert.throws(()=>i.person('p-a').presence='away');assert.throws(()=>i.localIds.push('bad'));
});
test('reordered and explicitly remapped IDs, bound synthetic observation',()=>{
 const f=fixture();f.raw.people.reverse();f.raw.dwellings.reverse();f.raw.households.reverse();f.raw.lots.reverse();f.observation.mode='branded-bound';f.observation.members.reverse();assert.equal(build(f).ok,true);
 f.raw.lots[2]='lot-new';f.raw.dwellings.find(d=>d.id==='dw-a').lotId='lot-new';f.raw.control.lotId='lot-new';assert.equal(build(f).index.control.lotId,'lot-new');
});
test('strict owner graph and observation negatives',()=>{
 for(const change of [
  f=>f.raw.people.push({...f.raw.people[0]}),
  f=>f.raw.people[0].householdId='house-b',
  f=>f.raw.people[0].dwellingId='missing',
  f=>f.raw.dwellings[1].lotId='lot-a',
  f=>f.raw.dwellings[1].householdId='house-a',
  f=>f.raw.dwellings[0].lotId='missing',
  f=>f.raw.control.selectedId='p-c',
  f=>f.raw.control.lotId='lot-b',
  f=>f.raw.people[5].dwellingId='dw-a',
  f=>f.observation.members=['p-a','p-c'],
  f=>f.observation.members=['p-a','p-a'],
  f=>f.observation.catalogRevision=8,
  f=>f.observation.mode='unbranded',
  f=>f.raw.people[0].actor={},
  f=>{for(let n=0;n<3;n++)f.raw.people.push({...f.raw.people[0],id:'extra-'+n});}
 ]){const f=fixture();change(f);assert.equal(build(f).ok,false);}
 assert.equal(createOwnerIndex(fixture().raw,null).ok,false);
});
test('foreign household/lot/actor and unsupported payload have no effects',()=>{
 const s=setup();
 for(const i of [{...s.object,lotId:'lot-b'},{...s.object,householdId:'house-b'},{...s.object,actorId:'p-c'},{...s.object,actorId:'p-wait'},{...s.object,actorId:'p-b'},{...s.object,actorId:'missing'},{...s.buy,wallet:99},{...s.buy,callback:()=>{}},{...s.object,resourceKind:'invalid'}])assert.equal(s.issuer.issue(i).ok,false);
 assert.equal(s.state.count,0);
});
test('opaque token, normalized key order, one effect and legitimate repeated distinct intents',()=>{
 const s=setup(),t=s.issue(s.buy);assert.equal(s.issuer.execute({},s.buy).ok,false);
 const reordered=Object.fromEntries(Object.entries(s.buy).reverse());assert.equal(s.issuer.execute(t,reordered).ok,true);assert.equal(s.issuer.execute(t,s.buy).ok,false);assert.equal(s.state.count,1);
 assert.equal(s.issuer.execute(s.issue(s.buy),s.buy).ok,true);assert.equal(s.state.count,2);
});
test('same token different payload or owner rejected and retired',()=>{
 const s=setup(),t=s.issue(s.bill);assert.equal(s.issuer.execute(t,{...s.bill,cycle:2}).reason,'intent-mismatch');assert.equal(s.issuer.execute(t,s.bill).ok,false);
 const t2=s.issue(s.buy);assert.equal(s.issuer.execute(t2,{...s.buy,householdId:'house-b'}).reason,'intent-mismatch');assert.equal(s.state.count,0);
});
test('root replacement, epoch change and membership/control generation revoke even with same IDs',()=>{
 for(const change of [s=>s.state.authority={},s=>s.state.epoch++,s=>s.state.generation++]){const s=setup(),t=s.issue(s.queue);change(s);assert.equal(s.issuer.execute(t,s.queue).reason,'stale-authority');assert.equal(s.issuer.issue(s.queue).ok,false);assert.equal(s.state.count,0);}
});
test('stale target, queue and session proof, including same ID ABA',()=>{
 for(const name of ['object','queue','cancel']){const s=setup(),i=s[name],t=s.issue(i);s.state.proof++;assert.equal(s.issuer.execute(t,i).reason,'stale-proof');assert.equal(s.state.count,0);}
});
test('bounded pending rejects new without eviction; independent out-of-order completion',()=>{
 const s=setup({capacity:2}),a=s.issue(s.bill),b=s.issue(s.buy);assert.equal(s.issuer.issue(s.buy).reason,'capacity');assert.equal(s.issuer.execute(b,s.buy).ok,true);assert.equal(s.issuer.execute(a,s.bill).ok,true);assert.equal(s.state.count,2);
});
test('expiry retires token without blocking valid outstanding work',()=>{
 const s=setup({capacity:2,ttl:10}),a=s.issue(s.bill);s.state.now=5;const b=s.issue(s.buy);s.state.now=10;assert.equal(s.issuer.execute(a,s.bill).reason,'expired-token');assert.equal(s.issuer.execute(b,s.buy).ok,true);assert.equal(s.state.count,1);
});
test('rejected before effects permits distinct new intent; unknown outcome fences all',()=>{
 const s=setup(),a=s.issue(s.bill);s.state.mode='rejected-before-effects';assert.equal(s.issuer.execute(a,s.bill).reason,'rejected-before-effects');s.state.mode='confirmed';assert.equal(s.issuer.execute(s.issue(s.bill),s.bill).ok,true);
 const b=s.issue(s.buy),c=s.issue(s.object);s.state.mode='unknown';assert.equal(s.issuer.execute(b,s.buy).reason,'unknown-outcome');assert.equal(s.issuer.execute(c,s.object).reason,'unknown-outcome');assert.equal(s.issuer.issue(s.bill).ok,false);assert.equal(s.state.count,1);
});
test('throw, ambiguous Boolean and async result are unknown, never retried',()=>{
 for(const onEffect of [()=>{throw Error('ambiguous');},()=>false,()=>Promise.resolve('confirmed')]){const s=setup({onEffect}),t=s.issue(s.buy);assert.equal(s.issuer.execute(t,s.buy).reason,'unknown-outcome');assert.equal(s.issuer.issue(s.buy).ok,false);}
});
test('handler cannot reenter issuer or use same token twice',()=>{
 let t;const s=setup({onEffect:(state,issuer,x)=>{assert.equal(issuer.execute(t,x).reason,'reentrant');assert.equal(issuer.issue(x).reason,'reentrant');state.count++;return 'confirmed';}});
 t=s.issue(s.buy);assert.equal(s.issuer.execute(t,s.buy).ok,true);assert.equal(s.issuer.execute(t,s.buy).ok,false);assert.equal(s.state.count,1);
});
test('old issuer token cannot be used by new issuer',()=>{const a=setup(),b=setup(),t=a.issue(a.bill);assert.equal(b.issuer.execute(t,b.bill).reason,'invalid-token');assert.equal(b.state.count,0);});
