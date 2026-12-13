// Node-only observation helper. Importing this file imports no game module.
import assert from 'node:assert/strict';
import {Session} from 'node:inspector';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const targetText=readFileSync(new URL('./fixtures/world-04-native-social-phase-targets.json',import.meta.url),'utf8');
const packet=JSON.parse(targetText);
const position=(source,n)=>{const lines=source.slice(0,n).split('\n');return {lineNumber:lines.length-1,columnNumber:lines.at(-1).length};};
const offset=(source,p)=>source.split('\n').slice(0,p.lineNumber).reduce((n,s)=>n+s.length+1,0)+p.columnNumber;
export async function beginAggregateZeroObservation(includeDay=false){
 const mixed=includeDay==='mixed';
 const targets=mixed?packet.mixed:includeDay?[...packet.targets,packet.rollover[3]]:packet.targets;
 assert.equal(targets.length,mixed?7:includeDay?6:5);
 if(mixed)assert.deepEqual(targets.map(x=>x.name),['advanceSportsWorld','settleHouseholdSportsTime','tickIndependentSoloHousehold',
  'tickDetachedCompactOrdinarySocialAtClock','runDetachedCompactPhases','tickDetachedCompactCareAtClock','tickDetachedCompactCareerAtClock']);
 else if(includeDay)assert.equal(targets[5].name,'tickDetachedCompactOrdinarySocialDayRolloverAtClock');
 const session=new Session(),scripts=new Map(),evidence={node:process.version,v8:process.versions.v8,targetPacketHash:hash(targetText),protocolCalls:[],metadata:[],sources:[],observed:[]};
 let debugging=false,profiling=false,covering=false;
 const post=(method,params={})=>{evidence.protocolCalls.push({method,params});return new Promise((resolve,reject)=>session.post(method,params,(e,r)=>e?reject(e):resolve(r)));};
 session.on('Debugger.scriptParsed',({params})=>scripts.set(params.scriptId,params));
 const close=async()=>{
  const errors=[];
  if(covering)try{await post('Profiler.stopPreciseCoverage');covering=false;}catch(e){errors.push(e.message);}
  if(profiling)try{await post('Profiler.disable');profiling=false;}catch(e){errors.push(e.message);}
  if(debugging)try{await post('Debugger.disable');debugging=false;}catch(e){errors.push(e.message);}
  try{session.disconnect();}catch(e){errors.push(e.message);}
  if(errors.length){evidence.cleanupErrors=errors;throw Error(errors[0]);}
 };
 try{
  session.connect();await post('Debugger.enable');debugging=true;
  assert.equal([...scripts.values()].filter(s=>s.url.startsWith(new URL('../src/',import.meta.url).href)).length,0,'fresh game imports');
  await post('Profiler.enable');profiling=true;await post('Profiler.startPreciseCoverage',{callCount:true,detailed:true});covering=true;
 }catch(e){evidence.failure={stage:'start',message:e.message};try{await close();}catch{}throw e;}
 return {
  evidence,
  async compile(){
   const sources=new Map();
   for(const target of targets){
    const url=new URL('../'+target.file,import.meta.url).href,found=[...scripts.values()].filter(s=>s.url===url);assert.equal(found.length,1,url);
    const script=found[0];
    if(!sources.has(url)){
     const source=(await post('Debugger.getScriptSource',{scriptId:script.scriptId})).scriptSource;
     assert.equal(hash(source),target.sourceSha256);assert.equal(source,readFileSync(new URL(url),'utf8'));sources.set(url,source);
     evidence.sources.push({parsed:script,source,sourceSha256:hash(source)});
    }
    const source=sources.get(url),entry=target.entry;
    assert.ok(new RegExp('^function\\s+'+target.name+'\\(').test(source.slice(entry.startOffset,entry.endOffset)));
    const body=source.indexOf('{',entry.startOffset)+1;assert.ok(body>entry.startOffset&&body<entry.endOffset);
    const request={start:{scriptId:script.scriptId,...position(source,body)},end:{scriptId:script.scriptId,...position(source,entry.endOffset)},restrictToFunction:true};
    const response=await post('Debugger.getPossibleBreakpoints',request);evidence.metadata.push({target,url,request,response});
    assert.ok(response.locations.length);
    for(const p of response.locations){assert.equal(p.scriptId,script.scriptId);const n=offset(source,p);assert.ok(n>=body&&n<entry.endOffset);}
   }
  },
  async finish(){
   assert.equal(evidence.metadata.length,targets.length);assert.equal(evidence.sources.length,3);
   evidence.coverage=await post('Profiler.takePreciseCoverage');await post('Profiler.stopPreciseCoverage');covering=false;
   for(const target of targets){
    const url=new URL('../'+target.file,import.meta.url).href,ss=evidence.coverage.result.filter(s=>s.url===url);assert.equal(ss.length,1,url);
    const fs=ss[0].functions.filter(f=>f.functionName===target.name);assert.equal(fs.length,1,target.name);const entry=fs[0].ranges[0];
    const parents=ss[0].functions.filter(f=>f.functionName===''&&f.ranges[0].startOffset<=entry.startOffset&&f.ranges[0].endOffset>=entry.endOffset&&f.ranges[0].count>0);
    evidence.observed.push({url,name:target.name,entry,parents});
    assert.equal(entry.startOffset,target.entry.startOffset);assert.equal(entry.endOffset,target.entry.endOffset);
    assert.equal(entry.count,0,target.name+' measured aggregate0');assert.equal(parents.length,1,target.name+' real positive enclosing parent');
   }
   for(const m of ['Profiler.startPreciseCoverage','Profiler.takePreciseCoverage','Profiler.stopPreciseCoverage'])assert.equal(evidence.protocolCalls.filter(x=>x.method===m).length,1);
   evidence.aggregateZero=true;return evidence;
  },
  async failureSnapshot(){if(covering)try{evidence.failureCoverage=await post('Profiler.takePreciseCoverage');}catch(e){evidence.failureCoverageError=e.message;}},
  close
 };
}
