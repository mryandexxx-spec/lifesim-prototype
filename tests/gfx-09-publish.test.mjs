import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const template=readFileSync(new URL('../experiments/gfx-09/sw.js',import.meta.url),'utf8');
const BUILD='a'.repeat(64);
const SCOPE='https://owner.example/lifesim-prototype/gfx09/';
const ROOT='https://owner.example/lifesim-prototype/';
const integrity='sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
const resources={
  'index.html':{root:false,integrity},
  'bootstrap.mjs':{root:false,integrity},
  'build.mjs':{root:false,integrity},
  'src/game.js':{root:false,integrity},
  'a5-preview/editor-body-worker.mjs':{root:false,integrity},
  'assets/characters/meshy-casual-v1.glb':{root:true,integrity},
};
function worker({scope=SCOPE,fetchResult}={}){
  const events=new Map(),calls=[],lifecycle=[];
  const self={
    location:new URL('sw.js',SCOPE),
    registration:{scope},
    skipWaiting:async()=>{lifecycle.push('skipWaiting')},
    clients:{claim:async()=>{lifecycle.push('claim')}},
    addEventListener:(name,fn)=>events.set(name,fn)
  };
  Object.defineProperty(self,'caches',{get(){throw Error('CacheStorage must remain untouched')}});
  const context={self,URL,Response,Headers,Set,Error,decodeURIComponent,encodeURIComponent,
    fetch:async(url,options)=>{
      calls.push({url,options});
      if(fetchResult)return fetchResult(url,options);
      const response=new Response('verified asset',{headers:{
        'Content-Type':'application/octet-stream',
        'Content-Encoding':'gzip','Content-Length':'99','Content-Range':'bytes 0-98/99'
      }});
      Object.defineProperty(response,'url',{value:url});
      return response;
    }};
  Object.defineProperty(context,'caches',{get(){throw Error('CacheStorage must remain untouched')}});
  const source=template
    .replace('__GFX09_BUILD_JSON__',JSON.stringify(BUILD))
    .replace('__GFX09_RESOURCES_JSON__',JSON.stringify(resources))
    .replace('__GFX09_UPDATE_FILES_JSON__',JSON.stringify(['index.html','bootstrap.mjs','build.mjs']));
  runInNewContext(source,context,{filename:'gfx09-sw.js'});
  return {
    calls,lifecycle,
    async request(path,method='GET'){
      let response;
      events.get('fetch')({request:new Request(new URL(path,SCOPE),{method}),respondWith:value=>{response=value}});
      return await response;
    },
    async lifecycleEvent(name){
      let pending;events.get(name)({waitUntil:value=>{pending=value}});await pending;
    },
    message(data){
      let receipt;events.get('message')({data,ports:[{postMessage:value=>{receipt=value}}]});return receipt;
    }
  };
}

test('lab worker cannot be installed with a production or wider scope',()=>{
  assert.throws(()=>worker({scope:ROOT}),/Unexpected laboratory service-worker scope/);
});

test('lab worker claims only its own registration and does not touch CacheStorage',async()=>{
  const w=worker();await w.lifecycleEvent('install');await w.lifecycleEvent('activate');
  assert.deepEqual(w.lifecycle,['skipWaiting','claim']);
  assert.equal(w.calls.length,0);
});

test('unknown, owner, external and write requests fail before any fetch',async()=>{
  const w=worker();
  for(const [path,status,method] of [
    ['unlisted.glb',404,'GET'],
    ['../src/game.js',403,'GET'],
    ['https://outside.example/model.glb',403,'GET'],
    ['src/game.js',405,'POST'],
    ['%5Csrc%5Cgame.js',403,'GET'],
    ['assets%2F..%2Fcharacters%2Fmeshy-casual-v1.glb',403,'GET']
  ]){
    const response=await w.request(path,method);
    assert.equal(response.status,status,path);
    assert.equal(response.headers.get('Cache-Control'),'no-store');
  }
  assert.equal(w.calls.length,0);
});

test('virtual media uses exact sibling bytes with integrity and keeps the lab response URL',async()=>{
  const w=worker();
  const response=await w.request('assets/characters/meshy-casual-v1.glb?v=unchanged');
  assert.equal(response.status,200);assert.equal(await response.text(),'verified asset');
  assert.equal(response.url,'','A root Response URL must never escape into module/worker resolution');
  const {url,options}=w.calls[0];
  assert.equal(url,ROOT+'assets/characters/meshy-casual-v1.glb?v=unchanged');
  assert.equal(options.integrity,integrity);assert.equal(options.cache,'no-store');
  assert.equal(options.redirect,'error');assert.equal(options.mode,'same-origin');
  assert.equal(options.credentials,'same-origin');
  assert.equal(response.headers.get('X-GFX09-Build'),BUILD);
  assert.equal(response.headers.get('Content-Encoding'),null);
  assert.equal(response.headers.get('Content-Length'),null);
  assert.equal(response.headers.get('Content-Range'),null);
});

test('physical game and dedicated-worker modules stay beneath the laboratory scope',async()=>{
  const w=worker();
  for(const path of ['src/game.js','a5-preview/editor-body-worker.mjs']){
    const response=await w.request(path);
    assert.equal(response.status,200);assert.equal(response.url,'');
    assert.equal(w.calls.at(-1).url,SCOPE+path);
    assert.equal(w.calls.at(-1).options.integrity,integrity);
  }
});

test('old worker can load the new bootstrap/build to reach the exact-build handshake',async()=>{
  const w=worker();
  for(const path of ['','bootstrap.mjs','build.mjs']){
    assert.equal((await w.request(path)).status,200);
    assert.equal(w.calls.at(-1).options.integrity,undefined);
    assert.equal(w.calls.at(-1).options.cache,'no-store');
    assert.ok(w.calls.at(-1).url.startsWith(SCOPE));
  }
  await w.request('src/game.js');
  assert.equal(w.calls.at(-1).options.integrity,integrity,'Only bootstrap update files bypass the old identity');
});

test('HEAD reads only an allowlisted verified source and returns no body',async()=>{
  const w=worker();
  const response=await w.request('src/game.js','HEAD');
  assert.equal(response.status,200);assert.equal(await response.text(),'');
  assert.equal(w.calls[0].options.method,'GET');assert.equal(w.calls[0].options.integrity,integrity);
});

test('missing or integrity-rejected sources fail closed without a cached fallback',async()=>{
  for(const fetchResult of [
    ()=>new Response('missing',{status:404}),
    ()=>Promise.reject(new TypeError('Integrity mismatch')),
  ]){
    const w=worker({fetchResult});
    const response=await w.request('assets/characters/meshy-casual-v1.glb');
    assert.equal(response.status,502);assert.equal(w.calls.length,1);
    assert.match(await response.text(),/unavailable|changed/);
  }
});

test('worker handshake reports exact build and scope; a stale build never matches',()=>{
  const w=worker();
  const ready=w.message({type:'gfx09-handshake',build:BUILD});
  assert.equal(ready.type,'gfx09-ready');assert.equal(ready.build,BUILD);
  assert.equal(ready.scope,SCOPE);assert.equal(ready.matches,true);
  assert.equal(w.message({type:'gfx09-handshake',build:'stale'}).matches,false);
  assert.equal(w.message({type:'unrelated',build:BUILD}),undefined);
});
