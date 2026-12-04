/** Bounded HTTP old-engine cache / new import-map identity qualification.
 * Actual assembled engine bytes, no request interception (which disables HTTP cache).
 * Isolated origin; does not change the production server or application state.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {webkit,chromium} from 'playwright';
const engine=process.argv[2],original=readFileSync('node_modules/playcanvas/build/playcanvas.mjs'),fixed=readFileSync('site/vendor/playcanvas.mjs');
const hash=b=>createHash('sha256').update(b).digest('hex');
const originalHash='d250b142cf1dfae5e114b5762e1484381df8c4a90c2227507f22712382b927ef',fixedHash='93350c8b02595872b6efc975185ceb4544e890122a2169b5f423fe51b9c80994';
assert.equal(hash(original),originalHash);assert.equal(hash(fixed),fixedHash);
const html=readFileSync('site/index.html','utf8'),map=JSON.parse(html.match(/<script\s+type="importmap">\s*([\s\S]*?)<\/script>/)[1]);
const alias=map.imports.playcanvas;assert.equal(alias,'./vendor/playcanvas.mjs?v=2.24.1-skin-93350c8b');
const entry=readFileSync('site/a5-preview/editor.html','utf8').match(/(?:\.\/)?(editor-[A-Za-z0-9_-]+\.mjs)\?mob=2e-r13-skin1/);assert.ok(entry);
const direct=readFileSync('site/a5-preview/'+entry[1],'utf8').match(/['"]\.\.\/vendor\/(playcanvas\.mjs\?v=[^'"]+)['"]/);
assert.ok(direct);assert.equal('./vendor/'+direct[1],alias);
let oldRequests=0,newRequests=0,changed=false;
const server=createServer((req,res)=>{
 if(req.url==='/vendor/playcanvas.mjs'){
  oldRequests++;res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'public, max-age=86400, immutable'});return res.end(changed?fixed:original);
 }
 if(req.url===alias.slice(1)){
  newRequests++;res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'public, max-age=86400, immutable'});return res.end(fixed);
 }
 if(req.url==='/old'||req.url==='/new'){
  const newer=req.url==='/new',imports={playcanvas:newer?alias:'./vendor/playcanvas.mjs'};
  res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});
  return res.end('<!doctype html><meta charset="utf-8"><script type="importmap">'+JSON.stringify({imports})+'</script><script type="module">import * as pc from "playcanvas"; window.pc=pc;window.ready=true;</script>');
 }
 res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await (engine==='chromium'?chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']}):webkit.launch());
try{
 const ctx=await browser.newContext({serviceWorkers:'block'}),page=await ctx.newPage();
 const digest=async (target,path,cache='default')=>target.evaluate(async ({path,cache})=>{const res=await fetch(path,{cache});if(!res.ok)throw Error('engine HTTP '+res.status);const hash=await crypto.subtle.digest('SHA-256',await res.arrayBuffer());return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')},{path,cache});
 await page.goto(base+'/old');await page.waitForFunction(()=>window.ready===true);
 assert.equal(await digest(page,'/vendor/playcanvas.mjs','force-cache'),originalHash);const warmed=oldRequests;assert.ok(warmed>=1);
 // Keep the old document alive: top-level navigation can evict WebKit's
 // document memory cache. Test the actual stale HTTP cache, not its retention
 // across navigation. The new entry is a separate document in the same context.
 changed=true;
 const staleBefore=await digest(page,'/vendor/playcanvas.mjs','force-cache');
 assert.equal(staleBefore,originalHash,'old bytes must really be cached after deployment');
 assert.equal(oldRequests,warmed,'old cache hit must not contact the server');
 const fresh=await ctx.newPage();await fresh.goto(base+'/new');await fresh.waitForFunction(()=>window.ready===true);
 assert.equal(await fresh.evaluate(async a=>window.pc===await import(a),alias),true);
 assert.equal(await digest(fresh,alias),fixedHash);assert.ok(newRequests>=1);
 const oldCacheHash=await digest(page,'/vendor/playcanvas.mjs','force-cache'),oldCacheHit=oldRequests===warmed&&oldCacheHash===originalHash;
 assert.ok(oldCacheHit,JSON.stringify({message:'old immutable cache must coexist with the new entry',warmed,oldRequests,oldCacheHash}));
 console.log('STUDIO_ENGINE_OLD_CACHE_NEW_ENTRY_PASS',engine,JSON.stringify({oldCacheHit,oldRequests,newRequests,originalHash,fixedHash,alias,sameModule:true}));
 await ctx.close();
}finally{await browser.close();await new Promise(r=>server.close(r))}
