import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {openStudioLease} from '../src/cas-studio-lifecycle.mjs';
import {createStudioAppearanceSession,studioAppearanceReduce as reduce} from '../src/cas-studio-session.mjs';
import {createStudioNativeScope} from '../src/cas-studio-native-scope.mjs';
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const base={sex:'female',axes:[.5,-.4,.35],outfitId:'female_sportsuit01'};
const alternate={...base,outfitId:'female_casualsuit02'};
const verify=(s,recipe=s.pending.recipe)=>reduce(s,{type:'verify',ticket:s.pending.ticket,receipt:{ready:true,bones:104,visible:true,fallback:false,recipe}});
test('exclusive lease and reverse ownership/compensation; exactly one close',async()=>{
 const host={},events=[];
 const l=openStudioLease(host,{acquire(s){
  s.rollback('world',()=>events.push('world'));events.push('freeze');
  s.rollback('camera',()=>events.push('camera'));events.push('capture');
 },prepare(s){s.own('room',()=>events.push('room'));s.own('rig',()=>events.push('rig'))}});
 assert.throws(()=>openStudioLease(host,{acquire(){}}),/already held/);
 assert.deepEqual(await l.ready,{ok:true});
 const [a,b]=await Promise.all([l.close(),l.close()]);
 assert.ok(a.ok&&b.ok);assert.deepEqual(events,['freeze','capture','rig','room','camera','world']);
 assert.equal(l.state().leaseHeld,false);
 const again=openStudioLease(host,{acquire(){}});assert.ok((await again.ready).ok);assert.ok((await again.close()).ok);
});
test('partial acquisition restores exact previous values without boot',async()=>{
 const host={frozen:false,camera:'world'};let boot=false;
 const l=openStudioLease(host,{acquire(s){
  const frozen=host.frozen;s.rollback('freeze',()=>{host.frozen=frozen});host.frozen=true;
  const camera=host.camera;s.rollback('camera',()=>{host.camera=camera});host.camera='studio';
  throw Error('acquire fault');
 },prepare(){boot=true}});
 assert.equal((await l.ready).reason,'acquire-failed');
 assert.ok((await l.close()).ok);assert.deepEqual(host,{frozen:false,camera:'world'});assert.equal(boot,false);
});
test('rejected boot releases allocated resources before world resume',async()=>{
 const order=[];
 const l=openStudioLease({},{
  acquire(s){s.rollback('world',()=>order.push('resume'))},
  async prepare(s){s.own('partial',()=>order.push('destroy'));throw Error('boot reject')}
 });
 assert.equal((await l.ready).reason,'prepare-failed');assert.ok((await l.close()).ok);
 assert.deepEqual(order,['destroy','resume']);
});
test('never-settled boot bounds UI result and quarantines late resource',async()=>{
 const host={},hold=deferred(),order=[];
 const l=openStudioLease(host,{bootMs:15,closeMs:20,acquire(s){s.rollback('world',()=>order.push('resume'))},
 async prepare(s){await hold.promise;s.own('late',()=>order.push('destroy'));s.assertLive()}});
 assert.equal((await l.ready).reason,'boot-timeout');
 assert.equal((await l.close()).reason,'drain-timeout');assert.equal(l.state().phase,'recovery-required');
 assert.equal(l.state().pending,1);assert.deepEqual(order,[]);
 assert.throws(()=>openStudioLease(host,{acquire(){}}),/already held/);
 hold.resolve();assert.ok((await l.close()).ok);assert.deepEqual(order,['destroy','resume']);
});
test('close during pending native work never publishes late result or allows concurrent work',async()=>{
 const hold=deferred(),order=[];
 const l=openStudioLease({}, {closeMs:20,acquire(s){s.rollback('world',()=>order.push('resume'))}});
 assert.ok((await l.ready).ok);
 const result=l.run(async s=>{await hold.promise;s.own('candidate',()=>order.push('dispose'));return 'late'});
 const rejected=assert.rejects(result,{name:'AbortError'});
 await tick();await assert.rejects(l.run(()=>{}),/not ready/);
 assert.equal((await l.close()).reason,'drain-timeout');assert.deepEqual(order,[]);
 hold.resolve();await rejected;assert.ok((await l.close()).ok);assert.deepEqual(order,['dispose','resume']);
});
test('cleanup fault retains lease and ownership; never reports world safe',async()=>{
 const host={},calls=[];
 const l=openStudioLease(host,{acquire(s){s.rollback('world',()=>calls.push('resume'))},prepare(s){
  s.own('bad',()=>{calls.push('bad');throw Error('GPU cleanup fault')});
 }});
 assert.ok((await l.ready).ok);assert.equal((await l.close()).reason,'cleanup-failed');
 assert.deepEqual(l.state().owned,['bad']);assert.equal(l.state().leaseHeld,true);assert.deepEqual(calls,['bad']);
 assert.equal((await l.close()).reason,'cleanup-failed');assert.deepEqual(calls,['bad']);
});
test('drain timeout never authorizes destroying borrowed device',async()=>{
 const hold=deferred(),events=[];
 const l=openStudioLease({}, {closeMs:20,acquire(s){s.rollback('world',()=>events.push('resume'))},
 prepare(s){s.own('native-rows',async()=>{await hold.promise;events.push('drained')})}});
 await l.ready;assert.equal((await l.close()).reason,'drain-timeout');assert.deepEqual(events,[]);
 hold.resolve();assert.ok((await l.close()).ok);assert.deepEqual(events,['drained','resume']);
});
test('appearance commits only verified canonical recipe; immutable input and no-op',()=>{
 const raw=structuredClone(base);let s=createStudioAppearanceSession(raw);raw.axes[0]=0;
 assert.equal(s.committed,null);assert.equal(s.pending.recipe.base.axes[0],.5);
 assert.throws(()=>reduce(s,{type:'verify',ticket:1,receipt:{ready:true,bones:103,visible:true,fallback:false,recipe:base}}),/Unverified/);
 assert.throws(()=>verify(s,alternate),/mismatch/);
 s=verify(s);assert.ok(Object.isFrozen(s.committed.base.axes));assert.equal(s.history.length,0);
 assert.equal(reduce(s,{type:'request',recipe:base}),s);
 assert.throws(()=>reduce(s,{type:'request',recipe:{...base,outfitId:'female_missing'}}),/Unqualified/);
});
test('cancel/retry/error/undo preserve committed recipe; stale tickets cannot publish',()=>{
 let s=verify(createStudioAppearanceSession(base));const original=s.committed;
 s=reduce(s,{type:'request',recipe:alternate});const stale=s.pending.ticket;
 assert.equal(reduce(s,{type:'request',recipe:base}),s);
 s=reduce(s,{type:'cancel'});assert.equal(s.committed,original);
 s=reduce(s,{type:'request',recipe:alternate});assert.ok(s.pending.ticket>stale);
 const receipt={ready:true,bones:104,visible:true,fallback:false,recipe:alternate};
 assert.equal(reduce(s,{type:'verify',ticket:stale,receipt}),s);
 s=reduce(s,{type:'fail',ticket:s.pending.ticket,reason:'network'});assert.equal(s.committed,original);assert.equal(s.history.length,0);
 s=reduce(s,{type:'retry'});s=verify(s);assert.equal(s.committed.base.outfitId,alternate.outfitId);assert.deepEqual(s.history,[original]);
 s=reduce(s,{type:'undo'});const undo=s.pending.ticket;
 s=reduce(s,{type:'fail',ticket:undo,reason:'network'});assert.equal(s.history.length,1);
 s=reduce(s,{type:'retry'});s=verify(s);assert.deepEqual(s.committed,original);assert.equal(s.history.length,0);
});
test('canonical equivalence ignores slot order and rejects unqualified slots',()=>{
 const a={schema:2,base,slots:{hair:{model:'ponytail01',color:'original'},skin:{model:'reference_skin',color:'fair'}}};
 const b={...a,slots:{skin:a.slots.skin,hair:a.slots.hair}};
 const s=verify(createStudioAppearanceSession(a),b);assert.equal(reduce(s,{type:'request',recipe:b}),s);
 assert.throws(()=>reduce(s,{type:'request',recipe:{...a,slots:{hair:{model:'long01',color:'original'}}}}),/Unqualified/);
});
function runtimeFixture(){
 const rows=new Map([['resident_3',{id:'resident_3',bones:104}],['resident_4',{id:'resident_4',bones:104}]]),calls=[];
 return {rows,calls,runtime:{stats:()=>[...rows.values()],update(id,node,...args){calls.push(['update',id,node,args]);rows.set(id,{id,bones:104})},remove(id){calls.push(['remove',id]);rows.delete(id)}}};
}
test('borrowed native scope isolates IDs and waits for drain',async()=>{
 const {rows,calls,runtime}=runtimeFixture(),hold=deferred(),drained=deferred();
 const s=createStudioNativeScope(runtime,{namespace:'case-a',drain:()=>{drained.resolve();return hold.promise}});
 assert.throws(()=>createStudioNativeScope(runtime,{namespace:'case-a',drain:()=>{}}),/already held/);
 const n={},a=s.create(n),b=s.create({});s.update(a,{x:0,z:0},{},base,false,.016,null,{clip:'idle'},null);s.update(b);
 assert.throws(()=>s.remove({id:'resident_3'}),/Foreign/);assert.equal(s.stats().length,2);
 s.remove(a);s.remove(a);assert.equal(calls.filter(c=>c[0]==='remove'&&c[1]===a.id).length,1);
 const pending=s.dispose();assert.equal(s.dispose(),pending);await drained.promise;
 assert.equal(s.state().owned,2);assert.throws(()=>s.update(b),/closed/);
 assert.throws(()=>createStudioNativeScope(runtime,{namespace:'case-a',drain:()=>{}}),/already held/);
 hold.resolve();assert.deepEqual(await pending,{rows:0});assert.deepEqual([...rows.keys()],['resident_3','resident_4']);
 assert.equal(s.state().owned,0);
 const fresh=createStudioNativeScope(runtime,{namespace:'case-a',drain:()=>{}});await fresh.dispose();
});
test('negative control: late retained row prevents successful disposal',async()=>{
 const {rows,runtime}=runtimeFixture();let row;
 const s=createStudioNativeScope(runtime,{namespace:'leak',drain:()=>{rows.set(row.id,{id:row.id,bones:104})}});
 row=s.create({});s.update(row);await assert.rejects(s.dispose(),/remain after drain/);
 assert.equal(s.state().native,1);
 assert.throws(()=>createStudioNativeScope(runtime,{namespace:'leak',drain:()=>{}}),/already held/);
 assert.equal(rows.get('resident_3').bones,104);
});
test('approved room module is byte-identical to frozen actual H1 scene',()=>{
 const bytes=readFileSync(new URL('../src/cas-studio-room.mjs',import.meta.url));
 const sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 assert.equal(sha,'27c1a7e3e393a1a537a0262b23f9582c6c4ab110');
});

test('Live native studio entry is available normally; diagnostics stay explicit QA only',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 assert.match(source,/const studioQA=mobDiagnostic&&new URLSearchParams\(location.search\).get\('cas-studio'\)==='qa'/);
 assert.match(source,/if\(studioEnabled\)\{[\s\S]*?studioHost=createNativeStudioHost\(\{pc,app,canvas,worldCamera:camera,document,/);
 assert.match(source,/onStudioPreview:studioQA&&studioHost\?/);
 assert.match(source,/const studioEnabled=studioQA\|\|\(!mobDiagnostic&&casCreationEnabled\(location.search\)&&new URLSearchParams\(location.search\).get\('cas-studio'\)!=='legacy'\)/);
 assert.match(source,/if\(studioQA\)\{[\s\S]*?window\.__CASStudioQA=Object.freeze/);
 assert.match(source,/readRuntime:\(\)=>a5World/);
 assert.match(source,/app\.on\('update',dt=>\{\s*if\(studioSuspended\|\|graphicsRestartRequired\)return;\s*const trace=bootReadyToSave/);
 assert.match(source,/app\.on\('prerender',\(\)=>\{\s*if\(studioSuspended\)return;/);
 assert.match(source,/app\.on\('postrender',\(\)=>\{\s*if\(studioSuspended\|\|graphicsRestartRequired\)return;\s*const now=performance\.now\(\);viewportHealth\.markRender/);
 assert.match(source,/async function captureWorldPortrait\(id,\{explicit=false\}=\{\}\)\{\s*if\(studioSuspended\)return null;/);
 assert.match(source,/canvas\.addEventListener\('pointerdown',event=>\{\s*if\(studioSuspended\|\|world03MapPause\|\|world03VisualFault\)return;/);
 assert.match(source,/const endPointer=event=>\{\s*if\(studioSuspended\)return;/);
 assert.match(source,/const retireGraphicsDocument=\(\)=>\{\s*retireOwnerReadForReload\(\);independentStorageSession\?\.retire\?\.\(\);retireSaveLease\(\);\s*\};/);
 assert.match(source,/recover:\(\)=>\{if\(graphicsRestartRequired\)return graphicsSettings\.recoverWithoutWrite\(\);if\(!save\(true\)\)return false;retireGraphicsDocument\(\);location\.reload\(\);return true\}/);
 assert.match(source,/reloadWithoutWrite:\(\)=>\{if\(graphicsRestartRequired\)\{graphicsSettings\.recoverWithoutWrite\(\);return;\}retireGraphicsDocument\(\);location\.reload\(\);\}/);
});
test('F2 actual host borrows app/runtime and registers real teardown before world restoration',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const host=read('src/cas-studio-host.mjs'),preview=read('src/cas-studio-preview.mjs');
 assert.doesNotMatch(host+preview,/new pc\.Application|createWorldRuntime\(|createElement\(['"]iframe['"]\)|\.appendChild\(canvas\)|\.append\(canvas\)|app\.destroy\(/);
 assert.match(host,/lease=openStudioLease\(app,/);
 assert.match(host,/await runtime\.whenIdle\(\);sc\.assertLive\(\);\s*if\(graphicsLost\(app\.graphicsDevice\)\)throw Error\('Studio graphics device lost'\);\s*s\.pauseAnimations\(\)/);
 assert.match(host,/worldCamera\.camera\.enabled=false/);
 assert.match(host,/const stopped=app\.graphicsDevice\.isWebGPU&&graphicsLost\(app\.graphicsDevice\);/);
 assert.match(host,/worldCamera\.camera\.enabled=stopped\?false:oldCamera;app\.autoRender=stopped\?false:auto;app\.renderNextFrame=!stopped;/);
 assert.match(preview,/createStudioNativeScope\(runtime,\{namespace,drain:\(\)=>runtime\.whenIdle\(\)\}\)/);
 assert.match(preview,/scope\.own\('studio-layer'[\s\S]*?scope\.own\('room-materials'[\s\S]*?scope\.own\('studio-root'[\s\S]*?scope\.own\('native-rows'[\s\S]*?scope\.own\('studio-callbacks'/);
 assert.match(preview,/camera\.addComponent\('camera',\{layers:\[layer\.id\]/);
 assert.match(read('scripts/stage-cas-runtime.py'),/whenIdle\(\)\{return queue;\}/);
 const registry=read('src/cas-create-ui.js');
 assert.match(registry,/if\(onStudioPreview\)actions\.append\(button\('Проверка 3D-студии','cas-studio-qa-open'/);
 const pages=read('.github/workflows/pages.yml');
 for(const name of ['lifecycle','session','native-scope','room','preview','host'])assert.ok(pages.includes('src/cas-studio-'+name+'.mjs'));
});
test('F2 native retirement releases only removed handles after real drain contract',async()=>{
 const {rows,runtime,calls}=runtimeFixture(),hold=deferred(),started=deferred();
 const s=createStudioNativeScope(runtime,{namespace:'retire',drain:()=>{started.resolve();return hold.promise}});
 const old=s.create({}),next=s.create({});s.update(old);s.update(next);
 const done=s.retire(old);await started.promise;
 assert.equal(s.state().owned,2);assert.equal(s.state().active,1);
 assert.ok(rows.has(next.id));assert.ok(rows.has('resident_3'));
 hold.resolve();await done;assert.equal(s.state().owned,1);
 s.remove(old);assert.equal(calls.filter(c=>c[0]==='remove'&&c[1]===old.id).length,1);
 await s.dispose();assert.deepEqual([...rows.keys()],['resident_3','resident_4']);
});

test('F3 actual registry creation callback uses only the existing canonical writer and portrait owner',()=>{
 const source=readFileSync(new URL('../src/game.js',import.meta.url),'utf8');
 const registry=readFileSync(new URL('../src/cas-create-ui.js',import.meta.url),'utf8');
 assert.match(source,/onStudioCreate:studioHost\?async callbacks=>\{[\s\S]*?if\(!callbacks.isLive\(\)\)return false;[\s\S]*?await ensureA5World\(\);[\s\S]*?return callbacks.isLive\(\)&&studioHost.open\('female',callbacks\)/);
 assert.match(registry,/if\(!onStudioCreate\)\{reset\(\);return;\}/);
 assert.match(registry,/if\(token.saved\)return token.saved;[\s\S]*?result=onCreate\(payload\)[\s\S]*?if\(!result\?\.ok\)return result;[\s\S]*?token.saved=result;/);
 assert.match(registry,/token.saved=result;[\s\S]*?portraitKey\(result.id\)[\s\S]*?portraits.write\(key,url\)/);
 assert.match(source,/studioEnabled&&casCreation\?\.isOpen\(\)/);
 assert.match(source,/function ensureA5World\(\)\{[\s\S]*?if\(a5WorldLoading\)return a5WorldLoading;[\s\S]*?a5WorldLoading=import\(/);
 assert.match(registry,/token.cancel=\(\)=>closed\(token.resume\);token.timer=setTimeout\(failed,60000\)/);
 assert.match(registry,/if\(studioSession\?\.opening\)studioSession.cancel\(\)/);
 assert.match(registry,/Promise.resolve\(onStudioCreate\(\{commit,closed,isLive,resume:token.resume\}\)\)/);
 assert.match(registry,/const failed=\(\)=>\{if\(studioSession!==token\)return;closed\(token.resume\)/);
 assert.match(registry,/studioRecovery=token.saved\?null:recovered/);
 assert.match(registry,/dialog.close\(\);draft=null;studioRecovery=null/);
});

import {createStudioReactionController,STUDIO_REACTION_CLIPS,STUDIO_WAVE_DURATION} from '../src/cas-studio-reactions.mjs';
import {prepareStudioReactionBank} from '../src/cas-studio-reaction-bank.mjs';
import {A5_MIXAMO_UPPER_BONES,a5MixamoStandingReceipt,withA5MixamoStanding} from '../src/a5-mixamo-standing.mjs';
test('studio reaction controller uses real native clock, interruption, cooldown and reduced motion',()=>{
 let now=0;const r=createStudioReactionController(()=>now);
 assert.equal(r.begin('wave',false),false);assert.equal(r.begin('wave',true),true);
 assert.equal(r.select({mode:'Toyxyz_Idle_relaxed',time:8},true),'Mixamo_Waving');
 assert.equal(r.select({mode:'Mixamo_Waving',time:.2},true),'Mixamo_Waving');
 assert.equal(r.select({mode:'Mixamo_Waving',time:STUDIO_WAVE_DURATION},true),null);
 assert.equal(r.state().last.reason,'completed');assert.equal(r.state().busy,true);
 r.select({mode:'Toyxyz_Idle_relaxed',time:.25},true);assert.equal(r.state().busy,false);
 assert.equal(r.begin('outfit',true),true);assert.equal(r.select(null,true),'Mixamo_Idle_2');
 r.interrupt();assert.equal(r.state().last.reason,'interrupted');r.select({mode:'Toyxyz_Idle_relaxed',time:.3},true);
 assert.equal(r.begin('outfit',true),false);now=9000;assert.equal(r.begin('outfit',true),true);
 assert.equal(r.select(null,false),null);assert.equal(r.state().last.reason,'suppressed');assert.equal(r.state().busy,false);
 assert.equal(r.begin('wave',true),true);now+=16000;assert.equal(r.select(null,true),null);assert.equal(r.state().last.reason,'clock-timeout');
});
test('existing bank decoder selects exactly two authored tracks without changing shared source bank',()=>{
 class AnimData{constructor(components,data){this.components=components;this.data=data}}
 const pc={AnimData};
 for(const sex of ['male','female']){
  const names=[...A5_MIXAMO_UPPER_BONES,'root'];while(names.length<104)names.push('support'+names.length);
  const inputData=new AnimData(1,new Float32Array([0,1])),rotation=new AnimData(4,new Float32Array([0,0,0,1,0,0,0,1]));
  const channels=names.map(bone=>({bone,property:'rotation',inputData,outputData:rotation}));channels.push({bone:'root',property:'translation',inputData,outputData:new AnimData(3,new Float32Array(6))});
  const idle={name:'Toyxyz_Idle_relaxed',duration:1,channels},bank={meta:{sex,jointNames:names},tracks:[idle]};
  const a=prepareStudioReactionBank(pc,bank);assert.deepEqual(a.clips,STUDIO_REACTION_CLIPS);
  assert.deepEqual(a.bank.tracks.slice(1).map(t=>t.name),STUDIO_REACTION_CLIPS);assert.equal(bank.tracks.length,1);assert.equal(a.bank.tracks[0],idle);
  assert.equal(prepareStudioReactionBank(pc,bank).bank,a.bank);
  for(const t of a.bank.tracks.slice(1)){assert.equal(t.channels.length,105);assert.equal(t.duration,(a5MixamoStandingReceipt(sex,t.name).frames-1)/30)}
  const other=withA5MixamoStanding(pc,bank,['Mixamo_Waving']);assert.equal(other.tracks.length,2);assert.notEqual(other,a.bank);
 }
});
test('studio bank is lazy and gated at actual native row creation, not the world motion policy',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),s=read('scripts/stage-cas-runtime.py');
 assert.match(s,/const studio=typeof row\.id==='string'&&\/\^__studio:/);
 assert.ok(s.includes("&&row.motion?.studioPreview===true"));assert.ok(s.includes("studio?await (await import('../src/cas-studio-reaction-bank.mjs'))"));
 assert.ok(s.includes('const assigned=studioBank?[...clips,...studioBank.clips]:clips'));
 assert.ok(s.includes('a.studioReactions?.includes(row.motion?.studioReaction)'));
 assert.doesNotMatch(read('src/a5-world-motion-policy.mjs'),/studioReaction|Mixamo_Waving|Mixamo_Idle_2/);
});

