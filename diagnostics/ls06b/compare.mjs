// Isolated comparison; not production code. Actual game state supplies facts.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync,statSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {join,dirname} from 'node:path';
import {newHousehold,loadHousehold,chooseResidentAction,tickHousehold,enableArtMarketPilot,setHouseholdAutonomy,getActor} from '../../src/household.js';
import {newGame,arrive} from '../../src/simulation.js';
import {CONVERSATION_TOPICS,CONVERSATION_ACTS,CONVERSATION_MAX_TURNS,createConversation,restoreConversation,conversationOptions,evaluateResponse} from '../../src/conversation-engine.js';
import {hireCareer} from '../../src/career-state.js';
import {promoteCareer,careerPromotionRule} from '../../src/career-progression.js';
import {recordBiographyCareer,biographyRows,biographyPairBefore,recordBiographySocial} from '../../src/life-biography.js';
import {newSocialGraph,applySocialEvent,getPair} from '../../src/social-graph.js';
import {recallContext} from '../../src/life-memory.js';
import {findMarketPlacement,buyMarketItem} from '../../src/furniture-shop.js';
import {furnitureActionApproach} from '../../src/furniture-catalog.js';
import {PAINT_ACTIVITY_ID} from '../../src/painting.js';
import {startConversation,arriveSocial,chooseSocialLine,finishSocialConversation,cancelSocial} from '../../src/relationships.js';
import {queueAddressedConversation,finishAddressedConversation,cancelAddressedSocial} from '../../src/resident-social-runtime.js';
import {isWalkable,isClearLine,findPath} from '../../src/navigation.js';
import {pathToFileURL} from 'node:url';
const require=createRequire(join(process.env.LS06_PREFIX,'package.json'));
const {Compiler,Story}=require('inkjs/full');
const inkRoot=join(process.env.LS06_PREFIX,'node_modules','inkjs');
const inkPackage=JSON.parse(readFileSync(join(inkRoot,'package.json'),'utf8'));
const clone=x=>JSON.parse(JSON.stringify(x));
const D=1440,topics=Object.keys(CONVERSATION_TOPICS);
assert.equal(topics.length,15);
assert.equal(inkPackage.version,'2.4.0');
const out={baseline:{topics:topics.length,turnLimit:CONVERSATION_MAX_TURNS},fixtureCases:0,candidates:{direct:{},rules:{},ink:{}}};
function four(){
 let r=newHousehold();const extra=(id,firstName)=>{const a=newGame();a.personality.name=firstName;return{id,identity:{firstName,lastName:'Ладный',lifeStage:'adult'},actor:a};};
 const ids=['alex','mira','resident_3','resident_4'];r.population={schema:1,nextResidentSerial:5,residentsById:{resident_3:extra('resident_3','Вера'),resident_4:extra('resident_4','Игорь')},linksByResident:Object.fromEntries(ids.map((id,i)=>[id,{familyId:'family_'+(i+1),dwellingId:'dwelling_1'}])),kinship:[]};
 r=loadHousehold(clone(r));r.socialGraph=newSocialGraph(ids);return r;
}
function promote(r,id){
 r.careerSystem=hireCareer(r.careerSystem,id,'city-services',r.minutes);
 assert.ok(recordBiographyCareer(r,id,'hire'));
 const c=r.careerSystem.byResident[id],rule=careerPromotionRule(c.careerId,c.level);
 c.rankShifts=rule.shifts;c.workedShifts+=rule.shifts;c.performance=100;r.minutes+=D;r.otherSim.minutes=r.minutes;
 assert.ok(promoteCareer(r,id).ok);return r;
}
function artwork(){
 const r=newHousehold('2026-11-23');setHouseholdAutonomy(r,false);r.paused=false;
 const pose=findMarketPlacement(r.world.furniture,r.shop,'easel.starter');assert.ok(pose);
 const b=buyMarketItem(r.world.furniture,r.shop,'easel.starter',pose);assert.ok(b.ok);r.world.furniture=b.world;r.shop=b.shop;assert.ok(enableArtMarketPilot(r));
 assert.ok(chooseResidentAction(r,'paint',false,'alex',b.instanceId,PAINT_ACTIVITY_ID,'painting.hills',null,null,null,false,false,'speculative',20));
 r.position=furnitureActionApproach(r.world,'paint',b.instanceId);arrive(r);
 for(let i=0;i<45&&r.action;i++)tickHousehold(r,1);
 assert.ok(biographyRows(r,'alex').some(x=>x.key==='artwork'));return r;
}
function conflict(r,a,b){const before=biographyPairBefore(r,a,b);const e=applySocialEvent(r.socialGraph,{actorId:a,targetId:b,type:'argue',at:r.minutes});assert.ok(e);recordBiographySocial(r,e,before);return r;}
function facts(r,a,b){
 const recent=t=>Number.isFinite(t)&&t>=0&&t<=r.minutes&&r.minutes-t<=7*D;
 const rows=biographyRows(r,a).filter(x=>x.owner===a&&recent(x.at));
 return {career:rows.some(x=>x.key==='promotion'),art:rows.some(x=>x.key==='artwork'),
 conflict:recallContext(r,a,'social',b).some(x=>['hurt','regret','resentment'].includes(x.kind)&&recent(x.at))};
}
// Three fact-specific examples, generic fallback for all 15 themes, independent
// truth gate. No effects or new world state in any candidate.
const contexts=[
 {topic:'career',id:'career.promotion',flag:'career'},
 {topic:'hobbies',id:'hobbies.artwork',flag:'art'},
 {topic:'conflict',id:'conflict.shared',flag:'conflict'}
];
const generic=t=>t+'.generic';
const direct=(t,f,refused=false,used=[])=>{
 let extra=null;
 switch(t){case 'career':if(f.career)extra='career.promotion';break;case 'hobbies':if(f.art)extra='hobbies.artwork';break;case 'conflict':if(f.conflict)extra='conflict.shared';break;}
 return [...(extra&&!refused&&!used.includes(extra)?[extra]:[]),generic(t),...(refused?['repair']:[]),'switch','end'];
};
const rules=(t,f,refused=false,used=[])=>[
 ...contexts.filter(c=>c.topic===t&&f[c.flag]&&!refused&&!used.includes(c.id)).map(c=>c.id),
 generic(t),...(refused?['repair']:[]),'switch','end'
];
const varDecl=['VAR topic = "daily"','VAR career = false','VAR art = false','VAR conflict = false','VAR refused = false','VAR seenCareer = false','VAR seenArt = false','VAR seenConflict = false'];
const names={career:'seenCareer',art:'seenArt',conflict:'seenConflict'};
const source=[...varDecl,'-> hub','=== hub ===',
 ...contexts.flatMap(c=>['+ {topic == "'+c.topic+'" && '+c.flag+' && not refused && not '+names[c.flag]+'} ['+c.id+']','    ~ '+names[c.flag]+' = true','    '+c.id,'    -> hub']),
 ...topics.flatMap(t=>['+ {topic == "'+t+'"} ['+generic(t)+']','    '+generic(t),'    -> hub']),
 '+ {refused} [repair]','    repair','    -> hub',
 '+ [switch]','    -> pick',
 '+ [end]','    -> END',
 '=== pick ===',...topics.flatMap(t=>['+ ['+t+']','    ~ topic = "'+t+'"','    -> hub'])].join('\n');
const compiled=new Compiler(source).Compile().ToJson();
function configure(s,t,f,refused=false,used=[]){
 s.variablesState.$('topic',t);for(const k of ['career','art','conflict'])s.variablesState.$(k,f[k]);
 s.variablesState.$('refused',refused);for(const c of contexts)s.variablesState.$(names[c.flag],used.includes(c.id));
}
function ready(t,f,refused=false,used=[]){const s=new Story(compiled);configure(s,t,f,refused,used);s.ContinueMaximally();return s;}
const choices=s=>s.currentChoices.map(c=>c.text.trim());
const ink=(...args)=>choices(ready(...args));
function choose(s,id){const c=choices(s).indexOf(id);assert.notEqual(c,-1,'missing '+id);s.ChooseChoiceIndex(c);s.ContinueMaximally();}
const variants={direct,rules,ink};
const fixtureInputs=[];
function check(r,a,b,expected){
 const before=JSON.stringify(r),f=facts(r,a,b);assert.deepEqual(f,expected);
 for(const t of topics)for(const refusal of [false,true])for(const used of [[],contexts.map(c=>c.id)]){
  const wanted=[...contexts.filter(c=>c.topic===t&&expected[c.flag]&&!refusal&&!used.includes(c.id)).map(c=>c.id),generic(t),...(refusal?['repair']:[]),'switch','end'];
  for(const [name,fn] of Object.entries(variants))assert.deepEqual(fn(t,f,refusal,used),wanted,name+' '+t);
  out.fixtureCases++;fixtureInputs.push({t,f,refusal,used,wanted});
 }
 assert.equal(JSON.stringify(r),before,'selector mutated native state');
}
const no={career:false,art:false,conflict:false},job={...no,career:true},art={...no,art:true},fight={...no,conflict:true};
const empty=four();check(empty,'alex','mira',no);
const jobRoot=promote(four(),'resident_3');check(jobRoot,'resident_3','resident_4',job);check(jobRoot,'resident_4','resident_3',no);check(loadHousehold(clone(jobRoot)),'resident_3','alex',job);
const aged=clone(jobRoot);aged.minutes+=8*D;check(aged,'resident_3','resident_4',no);
const future=clone(jobRoot);future.minutes-=2*D;check(future,'resident_3','resident_4',no);
const picture=artwork();check(picture,'alex','mira',art);check(picture,'mira','alex',no);check(loadHousehold(clone(picture)),'alex','mira',art);
const quarrel=conflict(four(),'alex','mira');check(quarrel,'mira','alex',fight);check(quarrel,'alex','mira',fight);check(quarrel,'resident_3','alex',no);check(quarrel,'alex','resident_3',no);
const f=facts(jobRoot,'resident_3','resident_4');
// Baseline cannot resume a fourth turn; real legacy save remains valid.
const legacy=createConversation('daily');
assert.ok(restoreConversation(legacy));
const l={topic:'daily',phase:'followUp',turns:[{id:'daily.listen',accepted:true},{id:'daily.news',accepted:true},{id:'daily.critic',accepted:true}],score:6};
assert.equal(restoreConversation(l),null);
assert.ok(conversationOptions(legacy).length);
const reaction=evaluateResponse(jobRoot,'resident_3','career','career.ask','resident_4');
assert.equal(typeof reaction?.accepted,'boolean');
// Uncapped choice navigation in both native candidate sessions and Ink VM.
// Native remains authority: this loop only demonstrates flow, not game XP.
for(const [name,fn] of Object.entries({direct,rules})){
 let s={topic:'career',used:[],tail:[],turns:0};
 for(let i=0;i<1000;i++){
  if(i%11===0)s.topic=topics[(i/11)%topics.length|0];
  const options=fn(s.topic,f,false,s.used);assert.ok(options.includes('end'));assert.ok(options.includes('switch'));
  const id=options[0];if(contexts.some(c=>c.id===id))s.used.push(id);
  s.tail=[...s.tail,id].slice(-24);s.turns++;
  if(i===499){const before=fn(s.topic,f,false,s.used);s=clone(s);assert.deepEqual(fn(s.topic,f,false,s.used),before);}
 }
 assert.equal(s.turns,1000);assert.ok(s.used.length<=3);
 out.candidates[name].longTurns=s.turns;out.candidates[name].sessionBytes=Buffer.byteLength(JSON.stringify(s));out.candidates[name].factMentions=s.used.length;
}
let s=ready('career',f);choose(s,'career.promotion');assert.ok(!choices(s).includes('career.promotion'));
let switches=0;
for(let i=0;i<1000;i++){
 if(i%11===0){choose(s,'switch');choose(s,topics[(i/11)%topics.length|0]);switches++;}
 const topic=s.variablesState.$('topic');choose(s,generic(topic));
 assert.ok(choices(s).includes('end'));
 if(i===499){const expected=choices(s),saved=s.state.ToJson();s=new Story(compiled);s.state.LoadJson(saved);assert.deepEqual(choices(s),expected);}
}
out.candidates.ink.longTurns=1000;out.candidates.ink.switches=switches;out.candidates.ink.sessionBytes=Buffer.byteLength(s.state.ToJson());choose(s,'end');assert.equal(s.currentChoices.length,0);
for(const [name,fn] of Object.entries(variants)){
 const count=1000;let n=0;const start=performance.now();for(let i=0;i<count;i++)n+=fn(topics[i%topics.length],f,i%2===0,[]).length;
 out.candidates[name].calls=count;out.candidates[name].options=n;out.candidates[name].ms=+(performance.now()-start).toFixed(3);
}
out.ink={version:inkPackage.version,license:inkPackage.license,runtimeBytes:statSync(require.resolve('inkjs')).size,compiledBytes:Buffer.byteLength(compiled),sourceBytes:Buffer.byteLength(source)};

// R2: warm flow timing on equivalent navigation, not a cold VM comparison.
const warm={};
for(const [name,fn] of Object.entries({direct,rules})){
 let topic='career',used=['career.promotion'],n=0;const start=performance.now();
 for(let i=0;i<1000;i++){if(i%11===0)topic=topics[(i/11)%topics.length|0];const opts=fn(topic,f,false,used);assert.ok(opts.includes(generic(topic)));n+=opts.length;}
 warm[name]={ms:+(performance.now()-start).toFixed(3),options:n};
}
let inkWarm=ready('career',f);choose(inkWarm,'career.promotion');let nWarm=0;const warmStart=performance.now();
for(let i=0;i<1000;i++){if(i%11===0){choose(inkWarm,'switch');choose(inkWarm,topics[(i/11)%topics.length|0]);}const opts=choices(inkWarm);nWarm+=opts.length;choose(inkWarm,generic(inkWarm.variablesState.$('topic')));}
warm.ink={ms:+(performance.now()-warmStart).toFixed(3),options:nWarm};assert.equal(warm.ink.options,warm.rules.options);
out.warm=warm;
const mapped=new Set(topics.flatMap(t=>Object.keys(CONVERSATION_ACTS).filter(id=>id.startsWith(t+'.'))));
assert.equal(mapped.size,Object.keys(CONVERSATION_ACTS).length);out.nativeCatalog={mapped:mapped.size,topics:topics.length};
// Candidate semantic projection: duplicate wording must not execute a second
// canonical semantic act. Use actual existing native legacy/addressed finish.
// This is a feasibility witness, not a replacement integrated in game.
function placePair(root,a,b){
 const pa=getActor(root,a),pb=getActor(root,b);
 for(let x=-4;x<=3;x+=.5)for(let z=-3;z<=3;z+=.5){
 const p={x,z},q={x:x+1.05,z};
 const other=['alex','mira','resident_3','resident_4'].filter(id=>id!==a&&id!==b&&getActor(root,id));
 if(!isWalkable(p.x,p.z,root.world)||!isWalkable(q.x,q.z,root.world)||!isClearLine(p,q,root.world)||!findPath(p,q,root.world)||other.some(id=>[p,q].some(v=>Math.hypot(v.x-getActor(root,id).position.x,v.z-getActor(root,id).position.z)<1.2)))continue;
 pa.position=p;pb.position=q;return;
 }assert.fail('physical social spot');
}
function beginNative(extra){
 const root=extra?four():newHousehold('2026-11-23');setHouseholdAutonomy(root,false);root.paused=false;
 if(extra){placePair(root,'resident_3','resident_4');assert.ok(queueAddressedConversation(root,'resident_3','resident_4','support'));tickHousehold(root,.1);assert.equal(root.additionalSocial?.phase,'using');}
 else{assert.ok(startConversation(root,'alex',{x:-.2,z:1.85},'support'));assert.ok(arriveSocial(root));}
 return root;
}
function settle(extra,repeat,cancel=false){
 const r=beginNative(extra),a=extra?'resident_3':'alex',b=extra?'resident_4':'mira';
 const before=JSON.stringify(r),seen=new Set();
 for(let i=0;i<repeat;i++){const reaction=evaluateResponse(r,a,'support','support.listen',b);assert.equal(typeof reaction?.accepted,'boolean');seen.add('support.listen');}
 assert.equal(JSON.stringify(r),before);assert.equal(seen.size,1);
 for(const id of seen)assert.ok(chooseSocialLine(r,id));
 const seq=r.socialGraph.nextSeq;
 const finish=extra?finishAddressedConversation:finishSocialConversation;
 if(cancel){assert.ok((extra?cancelAddressedSocial:cancelSocial)(r));assert.equal(r.socialGraph.nextSeq,seq);return {receipts:0};}
 assert.ok(finish(r));assert.equal(r.socialGraph.nextSeq,seq+1);
 assert.equal(finish(r),null);assert.equal(r.socialGraph.nextSeq,seq+1);
 const aa=getActor(r,a),bb=getActor(r,b),p=getPair(r.socialGraph,a,b);
 return {receipts:p.events.length,types:p.events.map(x=>x.type),affinity:r.relationship.affinity,needs:[aa.needs,bb.needs],skills:[aa.skills,bb.skills],memories:[aa.mind.memories,bb.mind.memories]};
}
out.settlement={};
for(const extra of [false,true]){const one=settle(extra,1),long=settle(extra,1000);assert.deepEqual(long,one);assert.equal(settle(extra,1000,true).receipts,0);out.settlement[extra?'addressed':'legacy']={repeat:1000,receipts:long.receipts,identicalNativeResult:true,cancelReceipts:0};}
// Optional third-party (not official Yarn Spinner) runtime trial. Its public
// repository exposes no VM snapshot API and global once-state; test actual
// installed package as a separate candidate, not an official implementation.
try{
 const yr=join(process.env.LS06_PREFIX,'node_modules','yarn-spinner-runner-ts');
 const yp=JSON.parse(readFileSync(join(yr,'package.json'),'utf8'));
 assert.equal(yp.version,'0.1.5-c');assert.equal(yp.license,'MIT');
 const imp=p=>import(pathToFileURL(join(yr,'dist',p)).href);
 const {parseYarn}=await imp('parse/parser.js'),{compile}=await imp('compile/compiler.js'),{YarnRunner}=await imp('runtime/runner.js');
 const ys=['title: Hub','---',
 ...contexts.flatMap(c=>['-> '+c.id+' [if $topic == "'+c.topic+'" and 'All candidates use shared native fact extraction; isolated content/flow, not gameplay settlement or Safari evidence. Ink timings include constructing story and setting variables each call; not steady-state VM latency. Generic lines are IDs only, not full migrated catalog.';
console.log('LS06B_RESULT '+JSON.stringify(out));mkdirSync('artifacts/ls06b',{recursive:true});writeFileSync('artifacts/ls06b/result.json',JSON.stringify(out,null,2));
+c.flag+' and not $refused and not 'All candidates use shared native fact extraction; isolated content/flow, not gameplay settlement or Safari evidence. Ink timings include constructing story and setting variables each call; not steady-state VM latency. Generic lines are IDs only, not full migrated catalog.';
console.log('LS06B_RESULT '+JSON.stringify(out));mkdirSync('artifacts/ls06b',{recursive:true});writeFileSync('artifacts/ls06b/result.json',JSON.stringify(out,null,2));
+names[c.flag]+']','    <<set 'All candidates use shared native fact extraction; isolated content/flow, not gameplay settlement or Safari evidence. Ink timings include constructing story and setting variables each call; not steady-state VM latency. Generic lines are IDs only, not full migrated catalog.';
console.log('LS06B_RESULT '+JSON.stringify(out));mkdirSync('artifacts/ls06b',{recursive:true});writeFileSync('artifacts/ls06b/result.json',JSON.stringify(out,null,2));
+names[c.flag]+' = true>>','    Speaker: '+c.id,'    <<jump Hub>>']),
 ...topics.flatMap(t=>['-> '+generic(t)+' [if $topic == "'+t+'"]','    Speaker: '+generic(t),'    <<jump Hub>>']),
 '-> repair [if $refused]','    Speaker: repair','    <<jump Hub>>','-> switch','    <<jump Pick>>','-> end','    <<jump End>>','===','title: Pick','---',
 ...topics.flatMap(t=>['-> '+t,'    <<set $topic = "'+t+'">>','    <<jump Hub>>']),
 '===','title: End','---','Speaker: end','==='].join('\n');
 const ypgr=compile(parseYarn(ys));
 const yrReady=(t,f,refused=false,used=[])=>new YarnRunner(ypgr,{startAt:'Hub',variables:{topic:t,...f,refused,...Object.fromEntries(contexts.map(c=>[names[c.flag],used.includes(c.id)]))}});
 const yrChoices=y=>y.currentResult?.type==='options'?y.currentResult.options.map(o=>o.text.trim()):[];
 const yrChoose=(y,id)=>{const index=yrChoices(y).indexOf(id);assert.notEqual(index,-1,'Yarn missing '+id);y.advance(index);for(let n=0;n<20&&y.currentResult&&y.currentResult.type!=='options'&&!y.currentResult.isDialogueEnd;n++)y.advance();};
 let matched=0;for(const x of fixtureInputs){assert.deepEqual(yrChoices(yrReady(x.t,x.f,x.refusal,x.used)),x.wanted);matched++;}
 let y=yrReady('career',f);yrChoose(y,'career.promotion');assert.ok(!yrChoices(y).includes('career.promotion'));
 for(let i=0;i<1000;i++){if(i%11===0){yrChoose(y,'switch');yrChoose(y,topics[(i/11)%topics.length|0]);}yrChoose(y,generic(y.getVariable('topic')));assert.ok(yrChoices(y).includes('end'));}
 out.yarnThirdParty={version:yp.version,license:yp.license,matched,longTurns:1000,historyEntries:y.history.length,snapshotAPI:['snapshot','restore','serialize','loadState','saveState'].filter(k=>typeof y[k]==='function'),variablesBytes:Buffer.byteLength(JSON.stringify(y.getVariables())),note:'Unofficial implementation; no full VM reload attempted.'};
}catch(e){out.yarnThirdParty={status:'not qualified',error:String(e).slice(0,500)};}

out.note='All candidates use shared native fact extraction; isolated content/flow, not gameplay settlement or Safari evidence. Ink timings include constructing story and setting variables each call; not steady-state VM latency. Generic lines are IDs only, not full migrated catalog.';
console.log('LS06B_RESULT '+JSON.stringify(out));mkdirSync('artifacts/ls06b',{recursive:true});writeFileSync('artifacts/ls06b/result.json',JSON.stringify(out,null,2));
