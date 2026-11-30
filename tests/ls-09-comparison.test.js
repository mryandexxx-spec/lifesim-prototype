import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createMachine,createActor,assign} from 'xstate';
import {createResidentMembership} from '../src/resident-membership.js';
import {createCalendar,calendarAt} from '../src/calendar-core.js';
import {newActionQueues,enqueueAction,pendingActions,MAX_ACTION_QUEUE} from '../src/action-queue.js';

const clone=x=>JSON.parse(JSON.stringify(x));
const ids=['alex','mira','resident_3','resident_4'];
const terminal=['fulfilled','partial','cancelled','expired'];
const make=(n=4)=>({id:1,rev:1,participants:ids.slice(0,n),accepted:['alex'],start:1440,end:1530,status:'proposed',attended:[],proof:null});
const live=(p,e)=>!terminal.includes(p.status)&&e.rev===p.rev&&Number.isInteger(e.at)&&e.at>=0;
const unique=a=>new Set(a).size===a.length;
const validAttendance=(p,e)=>Array.isArray(e.attended)&&unique(e.attended)&&e.attended.length>=2&&e.attended.every(id=>p.accepted.includes(id))&&typeof e.proof==='string'&&e.proof.length>0&&e.verified===true;
const eligible=(p,e)=>e.at>=p.start&&e.at<p.end&&p.accepted.length===p.participants.length&&e.free===true&&e.manual===false&&e.resource===true&&e.present===true;
function direct(p,e){
 if(!live(p,e))return p;
 switch(e.type){
 case 'accept':if(p.status!=='proposed'||!p.participants.includes(e.id)||p.accepted.includes(e.id)||e.at>=p.end)return p;
 {const accepted=[...p.accepted,e.id].sort();return {...p,accepted,status:accepted.length===p.participants.length?'agreed':'proposed'};}
 case 'revise':if(!['proposed','agreed'].includes(p.status)||!p.participants.includes(e.id)||!Number.isInteger(e.start)||!Number.isInteger(e.end)||e.start<e.at||e.end<=e.start)return p;
 return {...p,rev:p.rev+1,start:e.start,end:e.end,accepted:[e.id],status:'proposed'};
 case 'withdraw':case 'move':return p.participants.includes(e.id)?{...p,status:'cancelled'}:p;
 case 'cancel':return {...p,status:'cancelled'};
 case 'tick':return e.at>=p.end?{...p,status:'expired'}:p;
 case 'begin':return p.status==='agreed'&&eligible(p,e)?{...p,status:'running'}:p;
 case 'complete':return p.status==='running'&&e.at>=p.start&&e.at<=p.end&&validAttendance(p,e)?{...p,status:e.attended.length===p.participants.length?'fulfilled':'partial',attended:[...e.attended].sort(),proof:e.proof}:p;
 default:return p;
 }
}
// Independent table-driven statechart prototype, not an XState benchmark.
const machine={
 proposed:{accept:(p,e)=>p.participants.includes(e.id)&&!p.accepted.includes(e.id)&&e.at<p.end?{accepted:[...p.accepted,e.id].sort(),status:p.accepted.length+1===p.participants.length?'agreed':'proposed'}:null,
 revise:revision},
 agreed:{revise:revision,begin:(p,e)=>eligible(p,e)?{status:'running'}:null},
 running:{complete:(p,e)=>e.at>=p.start&&e.at<=p.end&&validAttendance(p,e)?{status:e.attended.length===p.participants.length?'fulfilled':'partial',attended:[...e.attended].sort(),proof:e.proof}:null}
};
function revision(p,e){return p.participants.includes(e.id)&&Number.isInteger(e.start)&&Number.isInteger(e.end)&&e.start>=e.at&&e.end>e.start?{rev:p.rev+1,start:e.start,end:e.end,accepted:[e.id],status:'proposed'}:null;}
const common={tick:(p,e)=>e.at>=p.end?{status:'expired'}:null,cancel:()=>({status:'cancelled'}),withdraw:(p,e)=>p.participants.includes(e.id)?{status:'cancelled'}:null,move:(p,e)=>p.participants.includes(e.id)?{status:'cancelled'}:null};
function table(p,e){if(!live(p,e))return p;const fn=machine[p.status]?.[e.type]??common[e.type];const patch=fn?.(p,e);return patch?{...p,...patch}:p;}

// Actual XState v5 actor with explicit transitions, injected game-time events
// and library-owned persistence. Same policy predicates, not a second AI.
const statuses=['proposed','agreed','running',...terminal];
const eventTypes=['accept','revise','withdraw','move','cancel','tick','begin','complete'];
const graph=createMachine({id:'ls09',initial:'proposed',context:({input})=>make(input.n),
 states:Object.fromEntries(statuses.map(from=>[from,{on:terminal.includes(from)?{}:Object.fromEntries(eventTypes.map(type=>[type,statuses.map(to=>({
  guard:({context,event})=>{const next=table(context,event);return next!==context&&next.status===to;},
  ...(to===from?{}:{target:'#ls09.'+to}),
  actions:assign(({context,event})=>table(context,event))
 }))]))}]))
});
function runX(n,events,reload=false){
 let actor=createActor(graph,{input:{n}}).start();
 for(const event of events){
  actor.send(event);
  assert.equal(actor.getSnapshot().value,actor.getSnapshot().context.status);
  if(reload){const snapshot=clone(actor.getPersistedSnapshot());actor.stop();actor=createActor(graph,{snapshot}).start();}
 }
 const state=actor.getSnapshot().context,bytes=Buffer.byteLength(JSON.stringify(actor.getPersistedSnapshot()));actor.stop();
 return {state,bytes};
}

const evt=(type,fields={})=>({type,rev:1,at:1400,...fields});
const accepts=n=>ids.slice(1,n).map(id=>evt('accept',{id}));
const begin=evt('begin',{at:1450,free:true,manual:false,resource:true,present:true});
const complete=(n=4)=>evt('complete',{at:1480,verified:true,attended:ids.slice(0,n),proof:'actual-session-1'});
const run=(fn,n,events)=>events.reduce(fn,make(n));
for(const n of [2,3,4]){
 const yes=accepts(n);
 const cases=[
 ['accept',yes,'agreed'],
 ['missing response',[...yes.slice(0,-1),begin],'proposed'],
 ['decline/withdraw',[...yes,evt('withdraw',{id:'mira'})],'cancelled'],
 ['manual action',[...yes,{...begin,manual:true}],'agreed'],
 ['busy or queue full',[...yes,{...begin,free:false}],'agreed'],
 ['unavailable object',[...yes,{...begin,resource:false}],'agreed'],
 ['away at work',[...yes,{...begin,present:false}],'agreed'],
 ['before window',[...yes,{...begin,at:1439}],'agreed'],
 ['fulfilled',[...yes,begin,complete(n)],'fulfilled'],
 ['duplicate completion',[...yes,begin,complete(n),complete(n)],'fulfilled'],
 ['false evidence',[...yes,begin,{...complete(n),verified:false}],'running'],
 ['no completion on presence alone',[...yes,begin,evt('tick',{at:1480})],'running'],
 ['uninvited participant',[...yes,begin,{...complete(n),attended:['alex','outsider']}],'running'],
 ['duplicate participant',[...yes,begin,{...complete(n),attended:['alex','alex']}],'running'],
 ['time jump',[...yes,evt('tick',{at:2000})],'expired'],
 ['withdraw while running',[...yes,begin,evt('withdraw',{id:'alex',at:1460}),complete(n)],'cancelled'],
 ['move',[...yes,evt('move',{id:'mira'}),begin],'cancelled'],
 ['revise stale acceptance',[...yes,evt('revise',{id:'mira',start:1600,end:1700}),begin],'proposed'],
 ['cancel',[...yes,evt('cancel'),begin],'cancelled']
 ];
 if(n>2)cases.push(['partial',[...yes,begin,complete(2)],'partial']);
 for(const [name,events,expected] of cases)test(n+' residents: '+name,()=>{
  const a=run(direct,n,events),b=run(table,n,events);
  assert.deepEqual(a,b);assert.equal(a.status,expected);
  assert.deepEqual(runX(n,events).state,a);assert.deepEqual(runX(n,events,true).state,a);
  assert.deepEqual(events.reduce((p,e)=>clone(direct(clone(p),e)),make(n)),a);
  if(expected==='partial')assert.deepEqual(a.attended,ids.slice(0,2).sort());
 });
}
test('revision requires current independent acceptance',()=>{
 const p=run(direct,3,[...accepts(3),evt('revise',{id:'mira',start:1600,end:1700}),evt('accept',{id:'alex',rev:1})]);
 assert.deepEqual(p.accepted,['mira']);
 const q=[evt('accept',{id:'alex',rev:2}),evt('accept',{id:'resident_3',rev:2})].reduce(direct,p);
 assert.equal(q.status,'agreed');
 assert.deepEqual(q,[evt('accept',{id:'alex',rev:2}),evt('accept',{id:'resident_3',rev:2})].reduce(table,p));
});
test('bounded event replay loses active acceptance after unrelated eviction, snapshot retains it',()=>{
 const events=[...accepts(4),...Array.from({length:40},()=>evt('unrelated'))];
 const full=run(direct,4,events);
 assert.equal(full.status,'agreed');assert.equal(run(direct,4,events.slice(-32)).status,'proposed');
 assert.deepEqual(clone(full),full);
 console.log('snapshot bytes',Buffer.byteLength(JSON.stringify(full)),'bounded replay bytes',Buffer.byteLength(JSON.stringify(events.slice(-32))));
});
test('tradition evidence distinct days, exact groups, duplicate protection, dormancy and revival',()=>{
 const add=(rows,r)=>r.verified&&r.ids.length>=2&&unique(r.ids)&&!rows.some(x=>x.proof===r.proof)?[...rows,r].slice(-12):rows;
 const state=(rows,group,now)=>{const matches=rows.filter(r=>r.ids.slice().sort().join('|')===group.slice().sort().join('|'));const days=new Set(matches.map(r=>Math.floor(r.at/1440)));return days.size<3?'forming':now-Math.max(...matches.map(r=>r.at))>=7*1440?'dormant':'active';};
 let r=[];for(const [at,proof,participants] of [[10,'a',ids],[20,'b',ids],[1450,'c',ids],[2890,'d',ids.slice(0,2)],[2900,'e',ids]])r=add(r,{at,proof,ids:participants,verified:true});
 assert.equal(state(r,ids,2900),'active');assert.equal(state(r,ids.slice(0,2),2900),'forming');
 const old=r;r=add(r,{at:3000,proof:'e',ids,verified:true});assert.equal(r,old);
 assert.equal(state(r,ids,14000),'dormant');
 r=add(r,{at:14000,proof:'f',ids,verified:true});assert.equal(state(r,ids,14000),'active');
});
const brute=(busy,lo,hi,d)=>{for(let t=lo;t+d<=hi;t++)if(busy.every(([a,b])=>t+d<=a||t>=b))return t;return null;};
const interval=(busy,lo,hi,d)=>{let t=lo;for(const [a,b] of busy.slice().sort((x,y)=>x[0]-y[0]||x[1]-y[1])){if(b<=t)continue;if(t+d<=a)break;t=Math.max(t,b);}return t+d<=hi?t:null;};
let seed=908;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
test('common interval exact vs minute oracle, 900 deterministic 2/3/4 resident schedules',()=>{
 let measured=[];for(const n of [2,3,4])for(let i=0;i<300;i++){
 const lo=1380+rnd(90),hi=lo+60+rnd(420),d=10+rnd(70);
 const busy=Array.from({length:n*5},()=>{const a=lo-60+rnd(hi-lo+120);return [a,a+1+rnd(100)];});
 const a=brute(busy,lo,hi,d),b=interval(busy,lo,hi,d);assert.equal(b,a);
 measured.push({busy,lo,hi,d});
 }
 for(const [name,fn] of [['minute oracle',brute],['interval union',interval]]){
 const samples=[];for(let pass=0;pass<15;pass++){const t=performance.now();for(const x of measured)fn(x.busy,x.lo,x.hi,x.d);samples.push(performance.now()-t);}
 samples.sort((a,b)=>a-b);console.log(name,'900 queries p50/p95 ms',samples[7],samples[14]);
 }
});
test('two competing plans: earliest-first counterexample, bounded ordering can fit both',()=>{
 const flexible={lo:0,hi:60,d:30},fixed={lo:0,hi:30,d:30};
 const fit=(a,b)=>{const t=interval([],a.lo,a.hi,a.d);return interval([[t,t+a.d]],b.lo,b.hi,b.d);};
 assert.equal(fit(flexible,fixed),null);assert.equal(fit(fixed,flexible),30);
});
test('native CAS membership is not kinship, actual calendar crosses midnight, full FIFO unchanged',()=>{
 const m=createResidentMembership(ids,{resident_4:{familyId:'family_2',dwellingId:'dwelling_1'}});
 assert.equal(m.getFamilyResidents('family_1').length,3);assert.equal(m.getDwellingResidents('dwelling_1').length,4);assert.equal(m.kinshipBetween('alex','mira'),null);
 const c=createCalendar('2026-01-01');assert.equal(calendarAt(c,1439).time,'23:59');assert.equal(calendarAt(c,1440).time,'00:00');assert.equal(calendarAt(c,1440).iso,'2026-01-02');
 const q=newActionQueues(ids);for(let i=0;i<MAX_ACTION_QUEUE;i++)assert.ok(enqueueAction(q,'alex',{type:'social',targetId:'mira',actionId:'talk'}));
 const old=clone(q);assert.ok(!enqueueAction(q,'alex',{type:'social',targetId:'mira',actionId:'talk'}));assert.deepEqual(q,old);assert.equal(pendingActions(q,'alex').length,MAX_ACTION_QUEUE);
});
test('matched transition workload timing, snapshot sizes (Node only, not mobile)',()=>{
 const events=[...accepts(4),begin,complete(4)];const outcomes=[];
 for(const [name,fn] of [['native',direct],['table',table]]){const ms=[];let result;for(let i=0;i<15;i++){const t=performance.now();for(let j=0;j<2000;j++)result=run(fn,4,events);ms.push(performance.now()-t);}ms.sort((a,b)=>a-b);outcomes.push(result);console.log(name,'2000 lifecycles p50/p95 ms',ms[7],ms[14],'bytes',Buffer.byteLength(JSON.stringify(result)));}assert.deepEqual(...outcomes);
});

test('actual XState actor timing and persisted snapshot comparison',()=>{const events=[...accepts(4),begin,complete(4)];const ms=[];let result;for(let i=0;i<15;i++){const t=performance.now();for(let j=0;j<2000;j++)result=runX(4,events);ms.push(performance.now()-t);}ms.sort((a,b)=>a-b);assert.deepEqual(result.state,run(direct,4,events));console.log('XState 5.24.0 2000 lifecycles p50/p95 ms',ms[7],ms[14],'persisted bytes',result.bytes);const active=runX(4,accepts(4),true);console.log('XState active snapshot bytes',active.bytes);assert.equal(active.state.status,'agreed');});
