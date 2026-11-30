import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {performance} from 'node:perf_hooks';
import {newSocialGraph,markAcquainted,getPair,applySocialEvent,availableSocialActions,relationSummary,restoreSocialGraph,setLifeStage,addFamilyLink} from '../src/social-graph.js';
import {pairDynamic} from '../src/social-dynamics.js';
import {romanceClimate,setRomancePreference} from '../src/romance.js';
import {newHousehold,loadHousehold,tickHousehold,getActor,setHouseholdAutonomy} from '../src/household.js';
import {newGame} from '../src/simulation.js';
import {isWalkable,findPath} from '../src/navigation.js';
import {queueAddressedSocial,cancelAddressedSocial} from '../src/resident-social-runtime.js';
import {startSocial,arriveSocial,cancelSocial,tickSocial} from '../src/relationships.js';
const clone=value=>JSON.parse(JSON.stringify(value));
function makeExtra(id,name){
  const actor=newGame();actor.personality.name=name;
  return {id,identity:{firstName:name,lastName:'Тестовый',lifeStage:'adult'},actor};
}
function household({away=false,kinship=[]}={}){
  const root=newHousehold();
  root.population={schema:1,nextResidentSerial:5,
    residentsById:{resident_3:makeExtra('resident_3','Вера'),
      resident_4:makeExtra('resident_4','Игорь')},
    linksByResident:{
      alex:{familyId:'family_1',dwellingId:'dwelling_1'},
      mira:{familyId:'family_1',dwellingId:'dwelling_1'},
      resident_3:{familyId:'family_1',dwellingId:'dwelling_1'},
      resident_4:{familyId:'family_2',dwellingId:away?'dwelling_2':'dwelling_1'}},
    kinship};
  const restored=loadHousehold(clone(root));
  setHouseholdAutonomy(restored,false);
  return restored;
}
/** Find genuine walkable social spacing on the furnished lot, not a teleport. */
function placePair(root,idA,idB){
  const a=getActor(root,idA),b=getActor(root,idB);
  for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
    const p={x,z},q={x:x+1.05,z};
    const other=['alex','mira','resident_3','resident_4'].filter(id=>
      id!==idA&&id!==idB&&getActor(root,id));
    if(!isWalkable(p.x,p.z,root.world)||!isWalkable(q.x,q.z,root.world)||
      !findPath(p,q,root.world)||other.some(id=>
        [p,q].some(point=>Math.hypot(point.x-getActor(root,id).position.x,
          point.z-getActor(root,id).position.z)<1.2)))continue;
    a.position=p;b.position=q;
    return;
  }
  assert.fail('A physical social spot must exist');
}

const source=readFileSync(process.env.ENSEMBLE_JS,'utf8');
const ids=['alex','mira','resident_3','resident_4'];
const types=['friendship','trust','tension','elapsed','positive','conflicts','refusals','attraction','reciprocal','romanceeligible','repairable'];
const intents=['support','sharedtime','reconnect','repair','flirt'];
// Illustrative candidate rules, not production balance or an autonomous planner.
const rules=[
 ['support', [['trust','>',49],['friendship','>',44]], 4],
 ['sharedtime',[['positive','>',1],['tension','<',50]],3],
 ['reconnect',[['elapsed','>',4320],['friendship','>',55]],5],
 ['repair',[['conflicts','>',0],['repairable','>',0]],6],
 ['flirt',[['attraction','>',25],['romanceeligible','>',0]],4],
 ['flirt',[['reciprocal','>',25],['romanceeligible','>',0]],2],
 ['sharedtime',[['refusals','>',1]],-4]
];
const compare=(a,op,b)=>op==='>'?a>b:a<b;
const native=f=>Object.fromEntries(intents.map(id=>[id,rules.filter(([k,conds])=>id===k&&conds.every(([field,op,v])=>compare(f[field],op,v))).reduce((s,r)=>s+r[2],0)]));
const json=x=>JSON.parse(JSON.stringify(x));
function projection(g,a,b,now){
 const pair=getPair(g,a,b),v=pair.views[a],r=pair.romance.views;
 const events=pair.events.filter(e=>now-e.at<=14*1440);
 const choices=availableSocialActions(g,a,b,now);
 return {friendship:v.friendship,trust:v.trust,tension:v.tension,
 elapsed:Math.min(525600,now-(pair.events.at(-1)?.at??pair.metAt)),
 positive:events.filter(e=>['talk','friend.tease','friend.confide','gift.accepted','leisure.accepted','conversation.talk'].includes(e.type)).length,
 conflicts:events.filter(e=>['argue','conversation.argue','rival.taunt'].includes(e.type)).length,
 refusals:events.filter(e=>e.type.endsWith('.refused')&&e.actorId===a).length,
 attraction:r[a].attraction,reciprocal:r[b].attraction,
 romanceeligible:Number(choices.some(c=>c.id==='romance.flirt'&&c.enabled)),
 repairable:Number(choices.some(c=>['rival.truce','romance.repair'].includes(c.id)&&c.enabled))};
}
function engine(cast){
 const sandbox={console:{log(){},warn(){},error:console.error},setTimeout,clearTimeout};sandbox.window=sandbox;sandbox.self=sandbox;
 const context=createContext(sandbox);runInContext(source,context,{filename:'ensemble.js',timeout:15000});
 const e=runInContext('typeof ensemble !== "undefined" ? ensemble : window.ensemble',context);
 assert.ok(e?.calculateVolition,'standalone Ensemble API not available');
 const realm=x=>runInContext('JSON.parse('+JSON.stringify(JSON.stringify(x))+')',context);
 e.loadSocialStructure(realm({schema:[
 {category:'fact',types,isBoolean:false,directionType:'directed',actionable:false,defaultValue:0,minValue:0,maxValue:525600},
 {category:'intent',types:intents,isBoolean:true,directionType:'directed',actionable:true,defaultValue:false}
 ]}));
 e.addCharacters(realm({cast:Object.fromEntries(cast.map(id=>[id,{name:id}]))}));
 e.addRules(realm({fileName:'diagnostic',type:'volition',rules:rules.map(([id,conds,w],i)=>({name:'rule'+i,conditions:conds.map(([type,operator,value])=>({category:'fact',type,first:'x',second:'y',operator,value})),effects:[{category:'intent',type:id,first:'x',second:'y',intentType:true,weight:w}]}))}));
 return {project(a,b,f){for(const [type,value] of Object.entries(f))e.set(realm({category:'fact',type,first:a,second:b,value}));}, evaluate(){return json(e.calculateVolition(realm(cast)).dump());}};
}
function run(cast,days){
 let g=newSocialGraph(cast);
 for(const id of cast)setLifeStage(g,id,'adult');
 const pairs=cast.flatMap(a=>cast.filter(b=>a!==b).map(b=>[a,b]));
 for(const [a,b] of pairs)markAcquainted(g,a,b,0);
 const adapter=engine(cast);
 let seq=0,comparisons=0;const timings={baseline:[],native:[],ensemble:[]}, states=new Set();
 const events=['talk','friend.tease','leisure.accepted','argue','gift.refused','conversation.talk','friend.confide','romance.flirt','romance.flirt.refused'];
 const sample=now=>{
   const saved=JSON.stringify(g),expected={};let t=performance.now();
   for(const [a,b] of pairs){const pair=getPair(g,a,b);states.add(pairDynamic(pair,a,now).id);relationSummary(g,a,b);romanceClimate(g,a,b,now);availableSocialActions(g,a,b,now);}
   timings.baseline.push(performance.now()-t);
   t=performance.now();
   const facts=pairs.map(([a,b])=>[a,b,projection(g,a,b,now)]);
   for(const [a,b,f] of facts)expected[a+'|'+b]=native(f);
   timings.native.push(performance.now()-t);
   t=performance.now();for(const [a,b] of pairs)adapter.project(a,b,projection(g,a,b,now));
   const out=adapter.evaluate();timings.ensemble.push(performance.now()-t);
   for(const [a,b] of pairs){
     const result=Object.fromEntries(intents.map(k=>[k,0]));
     for(const x of out[a]?.[b]??[])if(x.category==='intent'&&x.intentType===true&&intents.includes(x.type))result[x.type]+=x.weight;
     assert.deepEqual(result,expected[a+'|'+b],a+' '+b+' '+now);comparisons++;
   }
   assert.equal(JSON.stringify(g),saved,'read-only projection mutated graph');
 };
 for(let day=0;day<days;day++){
   const now=day*1440+480;
   if(day%11<7){
     const [a,b]=pairs[day%pairs.length],type=events[day%events.length],token='diag:'+seq++;
     const before=JSON.stringify(g);const receipt=applySocialEvent(g,{actorId:a,targetId:b,type,at:now,token});
     if(receipt){const after=JSON.stringify(g);assert.equal(applySocialEvent(g,{actorId:a,targetId:b,type,at:now,token}),null);assert.equal(JSON.stringify(g),after);}
     else assert.equal(JSON.stringify(g),before);
   }
   if(day%7===0||day===days-1){sample(now);const restored=restoreSocialGraph(json(g),cast);assert.ok(restored);for(const [a,b] of pairs)assert.deepEqual(projection(restored,a,b,now),projection(g,a,b,now));g=restored;}
 }
 const p95=x=>x.sort((a,b)=>a-b)[Math.ceil(x.length*.95)-1];
 return {residents:cast.length,days,comparisons,observedDynamics:[...states],graphBytes:Buffer.byteLength(JSON.stringify(g)),batchP95Ms:Object.fromEntries(Object.entries(timings).map(([k,v])=>[k,p95(v)]))};
}
const g=newSocialGraph(ids);for(const id of ids)setLifeStage(g,id,'adult');
markAcquainted(g,'alex','mira',0);markAcquainted(g,'alex','resident_3',0);
const p=getPair(g,'alex','mira');p.views.alex.friendship=90;p.views.mira.friendship=20;
assert.notEqual(projection(g,'alex','mira',480).friendship,projection(g,'mira','alex',480).friendship);
const unrelated=JSON.stringify(getPair(g,'alex','resident_3'));
applySocialEvent(g,{actorId:'alex',targetId:'mira',type:'talk',at:480,token:'one'});
assert.equal(JSON.stringify(getPair(g,'alex','resident_3')),unrelated);
setRomancePreference(g,'mira','alex','boundary','closed');
assert.equal(projection(g,'alex','mira',480).romanceeligible,0);
setLifeStage(g,'mira','teen');assert.equal(projection(g,'alex','mira',480).romanceeligible,0);
const results=[];for(const n of [2,3,4])for(const days of [7,30,365])results.push(run(ids.slice(0,n),days));
console.log(JSON.stringify({scope:'graph projection and volition only; not full native action parity, physical paths or Safari',ensembleBytes:statSync(process.env.ENSEMBLE_JS).size,results},null,2));

function verifyLive(root,a,b,adapter,label){
 const g=root.socialGraph, before=JSON.stringify(root), now=root.minutes;
 for(const [x,y] of [[a,b],[b,a]])adapter.project(x,y,projection(g,x,y,now));
 const out=adapter.evaluate();
 for(const [x,y] of [[a,b],[b,a]]){
   const result=Object.fromEntries(intents.map(k=>[k,0]));
   for(const v of out[x]?.[y]??[])if(v.category==='intent'&&v.intentType===true&&intents.includes(v.type))result[v.type]+=v.weight;
   assert.deepEqual(result,native(projection(g,x,y,now)),label+' '+x);
 }
 assert.equal(JSON.stringify(root),before,label+' read-only');
 console.log('LIVE PASS '+label);
}
for(const addressed of [false,true]){
 let root=addressed?household():newHousehold();
 setHouseholdAutonomy(root,false);
 const [a,b]=addressed?['resident_3','resident_4']:['alex','mira'];
 markAcquainted(root.socialGraph,a,b,root.minutes);
 const adapter=engine([a,b]);
 verifyLive(root,a,b,adapter,'initial '+a);
 const start=()=>{
   if(addressed){placePair(root,a,b);assert.ok(queueAddressedSocial(root,a,b,'talk'));tickHousehold(root,.1);assert.equal(root.additionalSocial?.phase,'using');}
   else{assert.ok(startSocial(root,'talk',a,{x:-.2,z:1.85}));assert.ok(arriveSocial(root));}
 };
 const cancel=()=>addressed?cancelAddressedSocial(root,a):cancelSocial(root);
 const seq=root.socialGraph.nextSeq;
 start();verifyLive(root,a,b,adapter,'pending '+a);
 assert.ok(cancel());assert.equal(root.socialGraph.nextSeq,seq);
 verifyLive(root,a,b,adapter,'cancelled '+a);
 start();root=loadHousehold(json(root));verifyLive(root,a,b,adapter,'restored pending '+a);
 if(addressed){tickHousehold(root,9);tickHousehold(root,9);}
 else tickSocial(root,19);
 assert.equal(root.socialGraph.nextSeq,seq+1);
 assert.equal(getPair(root.socialGraph,a,b).events.at(-1).type,'talk');
 verifyLive(root,a,b,adapter,'completed '+a);
 root=loadHousehold(json(root));verifyLive(root,a,b,adapter,'restored completed '+a);
 assert.equal(root.socialGraph.nextSeq,seq+1);
}
