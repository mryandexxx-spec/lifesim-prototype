import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {webkit} from 'playwright';
const root=process.cwd(),modulePath='/diagnostic/world-02-save-p1/host.mjs';
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><meta charset=utf-8><title>Save qualification</title>');return;}
  const file=resolve(root,'.'+path);
  if(!file.startsWith(root+'/')||!['.mjs','.js','.json'].includes(extname(file))){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':extname(file)==='.json'?'application/json':'text/javascript'});res.end(await readFile(file));
 }catch{res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await webkit.launch({headless:true});
let passed=0;
const ok=r=>{assert.equal(r?.ok,true,r?.reason??'expected ok');return r;};
const call=(p,kind,args={},generation)=>p.evaluate(({kind,args,generation})=>window.h.call(kind,args,generation),{kind,args,generation});
const state=p=>p.evaluate(()=>window.h.state());
const boot=p=>p.evaluate(()=>window.h.boot());
const close=p=>p.evaluate(async()=>{await window.h?.close();window.h=null;});
const adopt=(p,options={})=>p.evaluate(async o=>{const r=await window.M.openHost(o);if(r.ok)window.h=r.port;return {ok:r.ok,reason:r.reason};},options);
const fault=(p,v)=>p.evaluate(v=>window.h.inject(v),v);
const raw=p=>p.evaluate(()=>[localStorage.getItem(M.SOURCE),localStorage.getItem(M.BOUND)]);
const fresh=async()=>{const c=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const a=await c.newPage(),b=await c.newPage();
 for(const p of [a,b]){await p.goto(url);await p.evaluate(async path=>{window.M=await import(path);},modulePath);}
 const fixture=await a.evaluate(()=>M.fixture());
 await a.evaluate(raw=>localStorage.setItem(M.SOURCE,raw),fixture.raw);
 return {c,a,b,fixture};};
async function run(name,fn){const x=await fresh();try{await fn(x);passed++;console.log(JSON.stringify({kind:'pass',name}));}finally{await x.c.close();}}
const start=async p=>{ok(await adopt(p));ok(await boot(p));};
const activate=async p=>{ok(await call(p,'activate'));await close(p);await start(p);assert.equal((await state(p)).mode,'bound');};
try{
 await run('V1 common lease, boot gate, queue/tick and authoritative reopen',async({a,b})=>{
  assert.equal((await a.evaluate(()=>typeof navigator.locks?.request)).toString(),'function');
  ok(await adopt(a));assert.equal((await call(a,'autosave')).ok,false);assert.equal((await adopt(b)).reason,'lease-denied');ok(await boot(a));
  const x=ok(await call(a,'enqueue',{actor:'alex',park:true}));ok(await call(a,'retry',{actor:'alex',seq:x.seq}));
  const q=await a.evaluate(()=>h.queued('alex'));assert.equal(q.length,1);assert.ok(q[0].seq>x.seq);
  ok(await call(a,'remove',{actor:'alex',seq:q[0].seq}));const before=await state(a);ok(await call(a,'tick'));assert.ok((await state(a)).minutes>before.minutes);
  const last=await state(a);assert.equal(last.source,last.snapshot);await close(a);assert.equal((await call(a,'autosave').catch(()=>({ok:false}))).ok,false);
  await start(b);assert.equal((await state(b)).credits,last.credits);assert.equal((await state(b)).minutes,last.minutes);assert.deepEqual(await raw(b),[last.source,null]);
 });
 await run('uncooperative V1 overwrite reproduced, cooperative fixture fences before next effect',async({a,b})=>{
  await start(a);ok(await call(a,'enqueue',{actor:'alex'}));const s=await state(a);
  ok(await b.evaluate(()=>M.legacyWrite(123)));const changed=await raw(b);assert.notEqual(changed[0],s.source);
  assert.equal((await call(a,'tick')).ok,false);const after=await state(a);assert.equal(after.snapshot,s.snapshot);assert.equal(after.locked,true);assert.deepEqual(await raw(a),changed);
 });
 await run('native activation and common lock; old source overwrite locks bound without V1 fallback',async({a,b,fixture})=>{
  await start(a);await activate(a);assert.equal((await state(a)).source,fixture.raw);assert.equal((await adopt(b)).reason,'lease-denied');
  ok(await b.evaluate(()=>M.legacyWrite(222)));
  assert.equal((await call(a,'autosave')).ok,false);assert.equal((await state(a)).locked,true);
  await close(a);assert.equal((await adopt(b)).reason,'invalid-bound');assert.ok((await raw(b))[1]);
 });
 await run('native bound lifecycle, candidate edit, portable backup, reset and retired generation',async({a,b,fixture})=>{
  await start(a);await activate(a);let s=await state(a);const old=s.generation;
  ok(await call(a,'residence',{type:'move-out',id:'alex',confirmed:true}));assert.equal((await state(a)).ids.includes('alex'),false);
  assert.equal((await call(a,'tick',{},old)).ok,false);
  ok(await call(a,'residence',{type:'readmit',id:'alex'}));
  const initial=await state(a);
  const incompatible=await call(a,'paint',{kind:'stone'});
  assert.equal(incompatible.reason,'rejected-before-effects');
  assert.equal(incompatible.nativeReason,'invalid-state');
  assert.deepEqual(await state(a),initial);
  console.log(JSON.stringify({kind:'expected-native-blocker',operation:'bound-outdoor-paint',reason:incompatible.nativeReason}));
  const edit=ok(await call(a,'shared-edit'));const edited=await state(a);
  assert.equal(edit.amount,-130);assert.equal(edited.credits,initial.credits-130);
  assert.equal(edited.items,initial.items+1);assert.equal(edited.receipts,initial.receipts+1);
  assert.equal(edited.source,initial.source);assert.notEqual(edited.bound,initial.bound);
  const draft={identity:{firstName:'Новый',lastName:'Тест',lifeStage:'adult'},personality:await a.evaluate(async()=>{const {createProfile}=await import('/src/trait-catalog.js');return createProfile(['temperament.calm','habits.neat']);}),aspirationId:'career',appearance:{sex:'female',axes:[0,0,0],outfitId:'female_casualsuit02'}};
  const profile=await call(a,'profile',{type:'create',draft});ok(profile);
  const invalidBefore=await state(a);assert.equal((await call(a,'residence',{type:'move-out',id:'unknown',confirmed:true})).reason,'rejected-before-effects');assert.deepEqual(await state(a),invalidBefore);
  ok(await call(a,'backup',{text:fixture.raw}));assert.equal((await state(a)).reload,true);assert.equal((await call(a,'tick')).ok,false);
  await close(a);await start(b);assert.equal((await state(b)).source,fixture.raw);ok(await call(b,'reset',{confirmed:true}));assert.equal((await state(b)).reload,true);assert.equal((await state(b)).source,fixture.raw);
 });
 for(const mode of ['v1','bound'])for(const kind of ['quota','after-write','read-error','readback-mismatch'])await run(mode+' live mutation fault '+kind,async({a,b,fixture})=>{
  await start(a);if(mode==='bound')await activate(a);
  const x=ok(await call(a,'enqueue',{actor:'alex'}));const before=await state(a);await fault(a,kind);
  assert.equal((await call(a,'remove',{actor:'alex',seq:x.seq})).reason,'unknown-outcome');const after=await state(a);
  assert.equal(after.locked,true);assert.notEqual(after.snapshot,before.snapshot);
  const key=mode==='v1'?'source':'bound';assert.equal(after[key]!==before[key],kind!=='quota');
  if(mode==='bound')assert.equal(after.source,fixture.raw);
  for(const k of ['tick','autosave','enqueue','paint','reset','backup'])assert.equal((await call(a,k,{actor:'alex'})).ok,false);
  assert.deepEqual(await state(a),after);assert.equal((await adopt(b)).reason,'lease-denied');
  await close(a);await start(b);const durable=await state(b);assert.equal(durable.locked,false);assert.equal(durable[key],after[key]);
  const pending=await b.evaluate(()=>h.queued('alex'));assert.equal(pending.length,kind==='quota'?1:0);
 });
 await run('V1 candidate-first edit fault, dirty durable vs unchanged live root',async({a,b})=>{
  await start(a);const before=await state(a);await fault(a,'after-write');assert.equal((await call(a,'paint',{kind:'stone'})).reason,'unknown-outcome');
  const after=await state(a);assert.equal(after.snapshot,before.snapshot);assert.notEqual(after.source,before.source);assert.equal(after.locked,true);await close(a);await start(b);assert.ok((await state(b)).credits<before.credits);
 });
 await run('missing lease, invalid bound, explicit V1 backup and reload fence',async({a,b,fixture})=>{
  assert.equal((await adopt(a,{noLock:true})).reason,'lock-unavailable');await start(a);ok(await call(a,'enqueue',{actor:'alex'}));
  const before=await state(a);assert.equal((await call(a,'backup',{text:'invalid'})).reason,'rejected-before-effects');assert.deepEqual(await state(a),before);
  ok(await call(a,'backup',{text:fixture.raw}));assert.equal((await state(a)).reload,true);assert.equal((await call(a,'autosave')).ok,false);await close(a);await start(b);assert.equal((await state(b)).source,fixture.raw);
  await close(b);await a.evaluate(()=>localStorage.setItem(M.BOUND,'corrupt'));assert.equal((await adopt(b)).reason,'invalid-bound');
 });
 console.log(JSON.stringify({kind:'summary',passed,engine:'WebKit',nativeStorage:true,cooperativeLease:true,physicalDevice:false}));
}finally{await browser.close();await new Promise(r=>server.close(r));}
