import assert from 'node:assert/strict';
import fc from 'fast-check';
import {writeFileSync} from 'node:fs';
// Experiment only: different identity vs occupancy representations.
const ids=Array.from({length:12},(_,i)=>'p'+i),homes=['a','b'];
const initial=()=>({next:12,people:Object.fromEntries(ids.map(id=>[id,{id,home:null,ever:false,history:[id]}])),dead:[]});
function change(s,c){
 const p=s.people[c.id];if(!p)return false;
 if(c.op==='move'){if(!homes.includes(c.home)||p.home===c.home||Object.values(s.people).filter(x=>x.home===c.home).length>=4)return false;p.home=c.home;p.ever=true;return true;}
 if(c.op==='evict'){if(p.home===null)return false;p.home=null;return true;}
 if(c.op==='delete'){if(p.home!==null)return false;delete s.people[c.id];s.dead.push(c.id);return true;}
 return false;
}
function invariant(s){
 for(const h of homes)assert.ok(Object.values(s.people).filter(x=>x.home===h).length<=4);
 for(const p of Object.values(s.people)){assert.deepEqual(p.history,[p.id]);assert.ok(!s.dead.includes(p.id));}
 assert.equal(new Set([...Object.keys(s.people),...s.dead]).size,ids.length);
}
fc.assert(fc.property(fc.array(fc.record({id:fc.constantFrom(...ids),op:fc.constantFrom('move','evict','delete'),home:fc.constantFrom(...homes),fail:fc.boolean()}),{maxLength:200}),commands=>{
 let state=initial();for(const c of commands){const before=JSON.stringify(state),candidate=JSON.parse(before),ok=change(candidate,c);if(ok&&!c.fail)state=candidate;else assert.equal(JSON.stringify(state),before);invariant(state);}
}),{seed:32004,numRuns:500});
const report={runs:500,seed:32004,scope:'multi-person transactional prototype only; no native eviction, histories or household migration qualified'};
console.log('multi',JSON.stringify(report));writeFileSync('artifacts/mob-03r1/multi.json',JSON.stringify(report,null,2));
