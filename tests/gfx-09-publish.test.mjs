import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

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



test('canonical GPU staging reuses adaptations and leaves every production input byte unchanged',()=>{
  const paths=['src/game.js','index.html','src/cas-portrait-capture.mjs','src/cas-studio-host.mjs','src/cas-studio-preview.mjs'];
  const digest=path=>createHash('sha256').update(readFileSync(new URL('../'+path,import.meta.url))).digest('hex');
  const before=Object.fromEntries(paths.map(path=>[path,digest(path)]));
  const program=String.raw`
import importlib.util
import json
from pathlib import Path
import sys
root=Path(sys.argv[1])
spec=importlib.util.spec_from_file_location('gfx09_publish',root/'scripts/gfx-09-publish.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
changes=[]
cases=[
 ('src/cas-portrait-capture.mjs',module.stage_portrait,'  releasePortrait();'),
 ('src/cas-studio-preview.mjs',module.stage_preview,'   const captured=active,recipeKey=captured.recipeKey;'),
 ('src/cas-studio-host.mjs',module.stage_host,'  async function captureCurrentPortrait(){'),
 ('src/game.js',module.owner_game,"import {prepareGraphicsApplication,watchGraphicsContext} from './graphics-runtime.mjs';")
]
for path,stage,guard in cases:
 source=(root/path).read_text(encoding='utf-8')
 staged=stage(source,changes)
 assert staged!=source,path
 assert "from './graphics-runtime.mjs'" not in staged,path
 assert staged.count("from '../runtime.mjs'")==1,path
 for bad in [source.replace(guard,'/* missing canonical contract */',1),source+'\n'+source,staged]:
  try:stage(bad,[])
  except RuntimeError:pass
  else:raise AssertionError('missing/duplicate/already-staged shape admitted: '+path)
 if path=='src/game.js':
  assert staged.count("import {prepareGraphicsApplication} from '../adapter.mjs';")==1
  assert "const graphicsRequested=new URLSearchParams(location.search).get('gfx09')||'webgpu';" in staged
  assert "const graphicsRequested=readGraphicsPreference(saveStorage,location.search);" not in staged
  assert "if(app.graphicsDevice.isWebGPU)fenceGraphicsLoss();" not in staged
  assert "onRestored:()=>{viewportHealth.restoreContext(performance.now());refreshViewportPanel();}" in staged
  assert "app.once('destroy',stopGraphicsContext);" in staged
  assert "app.on('framerender',()=>{" in staged
  assert "graphics-startup-webgl2" not in staged
  assert "window.addEventListener('resize',gfx09Resize);" in staged
  assert "portrait:studioHost.portrait" in staged
source=(root/'index.html').read_text(encoding='utf-8')
shell=(root/'experiments/gfx-09/lab-shell.html').read_text(encoding='utf-8')
staged=module.stage_html(source,shell,changes)
assert '<button id="menu-settings-btn" type="button" aria-controls="graphics-settings" hidden>' in staged
assert '"playcanvas": "./adapter.mjs"' in staged
assert '<script type="module" src="./bootstrap.mjs"></script>' in staged
for bad in [source.replace('id="menu-settings-btn"','id="changed-settings-btn"',1),staged]:
 try:module.stage_html(bad,shell,[])
 except RuntimeError:pass
 else:raise AssertionError('missing/already-staged UI contract admitted')
print(json.dumps({'files':len(cases)+1,'changes':changes}))
`;
  const result=JSON.parse(execFileSync('python3',['-c',program,fileURLToPath(new URL('../',import.meta.url))],{encoding:'utf8'}));
  assert.equal(result.files,5);
  assert.ok(result.changes.some(change=>change.id==='reuse-adapter-prepared-application'));
  assert.ok(result.changes.some(change=>change.id==='canonical-portrait-release'&&change.canonicalAnchorSha256));
  assert.ok(result.changes.some(change=>change.id==='lab-header-only-renderer-control'));
  assert.deepEqual(Object.fromEntries(paths.map(path=>[path,digest(path)])),before);
});

test('laboratory adapter hands main the already prepared binding without allocating another device',async()=>{
  let source=readFileSync(new URL('../experiments/gfx-09/adapter.mjs',import.meta.url),'utf8');
  const replace=(old,next='')=>{
    assert.equal(source.split(old).length-1,1,'adapter import/export test seam changed');
    source=source.replace(old,next);
  };
  replace("import * as PC from './vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b';");
  replace("import {prepareLabApplication} from './runtime.mjs';");
  replace("export * from './vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b';");
  replace('export const Application=binding.Application;','const Application=binding.Application;');
  replace('export async function prepareGraphicsApplication(','async function prepareGraphicsApplication(');
  const canvas={},PC={version:'2.24.1'};let preparations=0;
  const binding={device:{wgpu:null,on(){}},Application:class Application{},
    receipt:()=>({requested:'webgpu',actual:'webgpu',isWebGPU:true}),disposeUnclaimed(){}};
  const win={addEventListener(){},dispatchEvent(){}};
  const context={PC,URLSearchParams,Event:class Event{},window:win,
    document:{getElementById:id=>id==='game-canvas'?canvas:null},
    location:{search:'?gfx09=webgpu'},performance:{now:()=>10},
    prepareLabApplication:async args=>{
      preparations++;assert.equal(args.pc,PC);assert.equal(args.canvas,canvas);assert.equal(args.requested,'webgpu');
      return binding;
    }};
  const exports=await runInNewContext('(async()=>{'+source+'\nreturn {prepareGraphicsApplication,Application};})()',context);
  assert.equal(preparations,1,'adapter import owns the sole device allocation');
  for(let i=0;i<2;i++)assert.equal(await exports.prepareGraphicsApplication({
    pc:{createGraphicsDevice(){assert.fail('main must not allocate another device');}},canvas,requested:'webgpu'
  }),binding);
  assert.equal(preparations,1);
  assert.equal(exports.Application,binding.Application);
  assert.equal(win.__GFX09().actual,'webgpu');
  await assert.rejects(exports.prepareGraphicsApplication({canvas:{},requested:'webgpu'}),/request changed/);
  await assert.rejects(exports.prepareGraphicsApplication({canvas,requested:'webgl2'}),/request changed/);
  assert.equal(preparations,1);
});
