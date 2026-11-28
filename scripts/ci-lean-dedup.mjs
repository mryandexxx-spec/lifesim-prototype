// Conservative PR-only dedup pilot. Keep source/asset/IO-sensitive tests in
// raw checkout; only defer simple pure ESM test closures to required full job.
// This lexical heuristic is NOT a security boundary or general purity proof.
import {readFileSync,existsSync} from 'node:fs';
import path from 'node:path';
const testPath=/^tests\/[\w.-]+\.test\.js$/;
const safeBuiltins=new Set(['node:test','node:assert/strict','node:assert']);
const keep=new Set(['tests/ci-target.test.js','tests/ci-lean-dedup.test.js',
 'tests/browser-startup-graph.test.js','tests/cas-01-8-soak.test.js']);
const risky=/\b(?:process|globalThis|require|eval|Function|fetch|XMLHttpRequest|Worker|WebSocket|readFile(?:Sync)?|writeFile(?:Sync)?|existsSync|mkdirSync|createReadStream|execFileSync|spawnSync|setTimeout|setInterval|performance|Date)\b|import\s*\(|import\.meta|(?:\.skip|\.todo|\.only)\b|(?:\bskip|\btodo)\s*:|(?:assets|vendor|artifacts|site)\//;
export function partitionFullCoverage(tests,{root,fullRequired=false,pilot=false}={}){
 const raw=[...tests],deferred=[];
 if(!fullRequired||!pilot||!root)return {raw,deferred};
 try{
  if(JSON.parse(readFileSync(path.join(root,'package.json'),'utf8')).scripts.test!=='node --test tests/*.test.js')return {raw,deferred};
 }catch{return {raw,deferred};}
 const cache=new Map();
 function pure(file,stack=new Set()){
  if(stack.has(file))return false;
  if(cache.has(file))return cache.get(file);
  const mark=x=>{cache.set(file,x);return x;};
  if(!/^(?:src|tests)\/[\w./-]+\.(?:js|mjs)$/.test(file)||!existsSync(path.join(root,file)))return mark(false);
  let s;try{s=readFileSync(path.join(root,file),'utf8');}catch{return mark(false);}
  if(risky.test(s))return mark(false);
  // Only statically named imports/exports with explicit module paths.
  // Any unmatched import/export-from keyword is ambiguous: retain raw.
  const re=/\b(?:import\s+(?:[\w$*,{}\s]+?\s+from\s*)?|export\s+(?:\*|\{[\w$,\s]*\})(?:\s+as\s+[\w$]+)?\s+from\s*)['"]([^'"\n]+)['"]/g;
  const matches=[...s.matchAll(re)];
  const rest=s.replace(re,'');
  if(/\bimport\b|\bfrom\s*['"]/.test(rest))return mark(false);
  const next=new Set([...stack,file]);
  for(const [,spec] of matches){
   if(safeBuiltins.has(spec))continue;
   if(!/^\.{1,2}\/[\w./-]+\.(?:js|mjs)$/.test(spec))return mark(false);
   const child=path.posix.normalize(path.posix.join(path.posix.dirname(file),spec));
   if(!pure(child,next))return mark(false);
  }
  return mark(true);
 }
 const retained=[];
 for(const file of raw){
  if(testPath.test(file)&&!keep.has(file)&&pure(file))deferred.push(file);
  else retained.push(file);
 }
 return {raw:retained,deferred};
}
