import test from 'node:test';
import assert from 'node:assert/strict';
import {
 GRAPHICS_PREFERENCE_KEY,readGraphicsPreference,writeGraphicsPreference,
 changeGraphicsMode,recoverGraphicsMode,restartGraphicsPage
} from '../src/graphics-settings.mjs';

const href='https://mryandexxx-spec.github.io/lifesim-prototype/?world-read=qa&graphics=webgl2#room';
function storage(initial=null,fault=null,events=[]){
 let value=initial;
 return {getItem(key){assert.equal(key,GRAPHICS_PREFERENCE_KEY);events.push('preference-read');
   if(fault==='read-denied')throw Error('denied');return value;},
  setItem(key,next){assert.equal(key,GRAPHICS_PREFERENCE_KEY);events.push('preference-write:'+next);
   if(fault==='quota')throw new DOMException('quota','QuotaExceededError');
   if(fault==='noop')return;value=next;if(fault==='post-write')throw Error('post-write');},
  value:()=>value};
}
function options(overrides={}){
 const events=[],store=storage(null,null,events);
 return {events,store,args:{mode:'webgpu',storage:store,href,
  canChange:()=>{events.push('authority');return '';},
  save:()=>{events.push('owner-save-readback');return true;},
  beforeNavigate:()=>events.push('retire-owner'),
  navigate:next=>events.push('navigate:'+next),...overrides}};
}
test('ordinary default is WebGL2; only explicit preference enables WebGPU',()=>{
 assert.equal(GRAPHICS_PREFERENCE_KEY,'lifesim.graphics.v1');
 for(const initial of [null,'','auto','WEBGPU','webgl2'])assert.equal(readGraphicsPreference(storage(initial)),'webgl2');
 assert.equal(readGraphicsPreference(storage('webgpu')),'webgpu');
 assert.equal(readGraphicsPreference(storage('webgpu'),'graphics=webgl2'),'webgl2');
 assert.equal(readGraphicsPreference(storage(null),'graphics=webgpu'),'webgl2','URL is not an implicit opt-in');
 assert.equal(readGraphicsPreference(storage('webgpu','read-denied')),'webgl2');
});
test('same game URL including a fragment gets a real reload; emergency query gets a new navigation',()=>{
 const calls=[],location={href:'https://mryandexxx-spec.github.io/lifesim-prototype/?world-read=qa#room',
  reload:()=>calls.push('reload'),assign:value=>calls.push(value)};
 restartGraphicsPage(location,location.href);assert.deepEqual(calls,['reload']);calls.length=0;
 restartGraphicsPage(location,'https://mryandexxx-spec.github.io/lifesim-prototype/?world-read=qa#other');
 assert.deepEqual(calls,['reload']);calls.length=0;
 const forced='https://mryandexxx-spec.github.io/lifesim-prototype/?world-read=qa&graphics=webgl2#room';
 restartGraphicsPage(location,forced);assert.deepEqual(calls,[forced]);calls.length=0;
 assert.throws(()=>restartGraphicsPage(location,'https://example.com/lifesim-prototype/'),/same game page/);
 assert.throws(()=>restartGraphicsPage(location,'https://mryandexxx-spec.github.io/lifesim-prototype/gfx09/'),/same game page/);
 assert.deepEqual(calls,[]);
});
test('healthy change saves through the owner before verified preference, retirement and navigation',()=>{
 const {args,events,store}=options();
 assert.deepEqual(changeGraphicsMode(args),{ok:true});
 assert.deepEqual(events,['authority','owner-save-readback','preference-write:webgpu','preference-read','retire-owner',
  'navigate:https://mryandexxx-spec.github.io/lifesim-prototype/?world-read=qa#room']);
 assert.equal(store.value(),'webgpu');
});
test('invalid mode and denied save authority cannot touch preferences or retire the owner',()=>{
 for(const mode of ['auto','',null]){
  const {args,events}=options({mode});assert.equal(changeGraphicsMode(args).ok,false);assert.deepEqual(events,[]);
 }
 for(const reason of ['save-lease-busy','uncertain-write','startup-incomplete','studio-active','graphics-lost']){
  const {args,events}=options({canChange:()=>reason});
  assert.deepEqual(changeGraphicsMode(args),{ok:false,reason});assert.deepEqual(events,[]);
 }
});
test('unconfirmed household save keeps the live document and never writes a preference',()=>{
 const {args,events,store}=options();args.save=()=>{events.push('owner-save-readback');return false;};
 assert.equal(changeGraphicsMode(args).ok,false);
 assert.deepEqual(events,['authority','owner-save-readback']);assert.equal(store.value(),null);
});
test('preference failure after a confirmed owner save never retires or navigates',()=>{
 for(const fault of ['quota','noop','post-write','read-denied']){
  const {args,events}=options();args.storage=storage(null,fault,events);
  const result=changeGraphicsMode(args);
  assert.equal(result.ok,false,fault);assert.equal(events[0],'authority');assert.equal(events[1],'owner-save-readback');
  assert.equal(events.filter(x=>x==='owner-save-readback').length,1,'no second household writer');
  assert.ok(!events.some(x=>x==='retire-owner'||x.startsWith('navigate:')),fault);
 }
 assert.equal(writeGraphicsPreference(storage(),'auto'),false);
});
test('GPU-loss recovery has no save step and falls back to a safe URL when preference cannot be confirmed',()=>{
 for(const fault of [null,'quota','noop','post-write','read-denied']){
  const events=[],store=storage('webgpu',fault,events);
  let destination;
  const result=recoverGraphicsMode({storage:store,href,
   // Deliberately supplied to prove the recovery path never consults a writer.
   save:()=>{throw Error('GPU loss must not save');},
   beforeNavigate:()=>events.push('retire-owner'),navigate:next=>{destination=next;events.push('navigate');}});
  assert.deepEqual(result,{ok:true,preferenceConfirmed:fault===null});
  const url=new URL(destination);
  assert.equal(url.origin,'https://mryandexxx-spec.github.io');assert.equal(url.pathname,'/lifesim-prototype/');
  assert.equal(url.searchParams.get('world-read'),'qa');assert.equal(url.hash,'#room');
  assert.equal(url.searchParams.get('graphics'),fault===null?null:'webgl2');
  assert.deepEqual(events.slice(-2),['retire-owner','navigate']);
  assert.ok(!events.some(x=>x.includes('save')));
 }
});

