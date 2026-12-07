/** Read-only C qualification helpers. No fixture generation in candidate tests. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

export const SOURCE_KEY='lifesim.room01.v1';
export const BOUND_KEY=SOURCE_KEY+'.population-v1';
export const INPUT_SEAL='1af0ccc6530c3f49205b31ca62484bcf2bc402ac';
export const BASELINE='beedb74f6f479e298c75e24e2b236f01376af071';
export const copy=x=>JSON.parse(JSON.stringify(x));
export const ok=x=>{assert.equal(x?.ok,true,x?.reason||'expected success');return x;};
export const sha256=text=>createHash('sha256').update(text).digest('hex');
export const corpusDirectory=()=>resolve(process.env.WORLD02_C_CORPUS_DIR||fileURLToPath(new URL('../.world02-c-corpus/',import.meta.url)));
let verified;
export function loadVerifiedCorpus(){
 if(verified)return verified;
 const dir=corpusDirectory(),text=readFileSync(join(dir,'manifest.json'),'utf8'),manifest=JSON.parse(text);
 const seal=readFileSync(join(dir,'manifest.sha256'),'utf8').trim();
 assert.equal(sha256(text),seal,'frozen corpus manifest');
 if(process.env.WORLD02_C_CORPUS_SHA256)assert.equal(seal,process.env.WORLD02_C_CORPUS_SHA256);
 assert.equal(manifest.inputSealCommit,INPUT_SEAL);
 assert.equal(manifest.baseline.commit,BASELINE);
 assert.equal(manifest.processClass.platform,process.platform);
 assert.equal(manifest.processClass.arch,process.arch);
 assert.equal(manifest.processClass.nodeMajor,Number(process.versions.node.split('.')[0]));
 for(const file of manifest.files){
  assert.ok(!file.path.startsWith('/')&&!file.path.split('/').includes('..'));
  const bytes=readFileSync(join(dir,file.path));
  assert.equal(bytes.length,file.bytes,file.path);
  assert.equal(sha256(bytes),file.sha256,file.path);
 }
 verified=Object.freeze({dir,manifest,seal});return verified;
}
export function fixture(id){
 const {dir,manifest}=loadVerifiedCorpus();assert.ok(manifest.fixtureIds.includes(id));
 return {id,pair:JSON.parse(readFileSync(join(dir,'pairs',id+'.json'),'utf8')),
  expected:JSON.parse(readFileSync(join(dir,'expected',id+'.json'),'utf8')),
  checkpoint:readFileSync(join(dir,'expected',id+'.checkpoint'),'utf8'),meta:copy(manifest.fixtures[id])};
}
export function catalogFixture(id){
 const {dir}=loadVerifiedCorpus();
 return JSON.parse(readFileSync(join(dir,'catalogs',id+'.json'),'utf8'));
}
export async function historical(id,path){
 const {dir}=loadVerifiedCorpus();assert.ok(['pre-mob','old-bound','pre-c'].includes(id));
 assert.ok(path.startsWith('src/')&&!path.includes('..'));
 return import(pathToFileURL(join(dir,'readers',id,path)).href);
}
export function historicalText(id,path){
 const {dir}=loadVerifiedCorpus();assert.ok(['pre-mob','old-bound','pre-c'].includes(id));
 assert.ok(path.startsWith('src/')&&!path.includes('..'));
 return readFileSync(join(dir,'readers',id,path),'utf8');
}
export function mutationSeal(id,value){
 const text=typeof value==='string'?value:JSON.stringify(value);
 const seal=sha256(text);
 console.log(JSON.stringify({kind:'world-02-c-adversarial-input',id,sha256:seal,utf16:text.length,utf8:Buffer.byteLength(text)}));
 return text;
}
export function memory(pair){
 const values=new Map();if(pair.source!==null)values.set(SOURCE_KEY,pair.source);if(pair.bound!==null)values.set(BOUND_KEY,pair.bound);
 const calls=[];let fault='none',readHook=null,writeHook=null,afterWrite=null,attempted=false;
 return {
  values,calls,
  getItem(key){
   if(readHook)readHook(key);
   if(attempted&&fault==='unreadable-after')throw Error('synthetic readback denied');
   if(attempted&&fault==='mismatch-after'&&key===BOUND_KEY)return '{"synthetic":"readback mismatch"}';
   return values.get(key)??null;
  },
  setItem(key,value){
   calls.push({key,value});if(writeHook)writeHook(key,value);
   if(fault==='quota'||fault==='security')throw Object.assign(Error('synthetic '+fault),{name:fault==='quota'?'QuotaExceededError':'SecurityError'});
   attempted=true;if(fault==='noop')return;
   values.set(key,value);if(afterWrite)afterWrite(key,value);
   if(fault==='after-throw')throw Error('synthetic thrown after durable write');
  },
  pair(){return {source:values.get(SOURCE_KEY)??null,bound:values.get(BOUND_KEY)??null};},
  arm(next='none'){fault=next;attempted=false;calls.length=0;},
  onRead(fn){readHook=fn;},
  onWrite(fn){writeHook=fn;},
  afterWrite(fn){afterWrite=fn;},
  clear(){fault='none';readHook=null;writeHook=null;afterWrite=null;attempted=false;},
  boundWrites(){return calls.filter(x=>x.key===BOUND_KEY).length;},
  sourceWrites(){return calls.filter(x=>x.key===SOURCE_KEY).length;}
 };
}
/** A Web Locks provider model, exercising the real branded lease API. */
export function lockProvider(){
 const active=new Set(),requests=[];
 return {requests,request(name,options,callback){
  requests.push({name,options});
  if(active.has(name))return Promise.resolve(callback(null));
  active.add(name);
  return Promise.resolve(callback({name,mode:'exclusive'})).finally(()=>active.delete(name));
 }};
}
export function currentWriteKey(pair){
 const source=Array.isArray(pair)?pair[0]:pair.source,bound=Array.isArray(pair)?pair[1]:pair.bound;
 assert.ok(source===null||typeof source==='string');assert.ok(bound===null||typeof bound==='string');
 return bound===null?SOURCE_KEY:BOUND_KEY;
}
/** For existing production browser gates: adopted format, not ingress label.
 * Returns the same branded independent native adapter for V1, bound and city.
 * It never writes, applies effects, or makes malformed current data fall back.
 */
export async function createNativeStorageReader(){
 const [native,state,owner,registry,neighborhood]=await Promise.all([
  import('../src/independent-migration-stage.js'),import('../src/city/persisted-state.js'),import('../src/city/live-owner-read.js'),import('../src/resident-registry.js'),import('../src/city/neighborhood-content.js')
 ]);
 const top=ok(owner.createLegacyLocalOwnerTopology()),city2=ok(neighborhood.createNeighborhoodTopology());
 function readPair(values){
  const pair=Array.isArray(values)?{source:values[0],bound:values[1]}:values;
  if(pair.bound!==null){
   const header=JSON.parse(pair.bound);
   if(header?.kind==='lifesim-city-save'){
    assert.ok(header.schema===1||header.schema===2,'known selected city schema');
    const selected=header.schema===2?city2:top;
    const decoded=ok(state.parseCityEnvelope(pair.bound,selected.catalog,selected.mapping,undefined,selected.spatial));
    assert.equal(ok(state.readCitySourceFence(decoded.envelope)).source,pair.source,'city source fence');
    return decoded.root;
   }
   const storage={getItem:k=>k===SOURCE_KEY?pair.source:k===BOUND_KEY?pair.bound:null,setItem:()=>assert.fail('read-only durable inspection')};
   const session=native.openIndependentStorageSession(storage,SOURCE_KEY,BOUND_KEY,{allowPortableBackup:true});
   assert.equal(session.status,'ready',session.reason);return session.root;
  }
  assert.equal(typeof pair.source,'string','native current source exists');
  return ok(native.prepareIndependentCheckpointMigration(pair.source)).root;
 }
 function readStoredPair(source,outer){
  const root=readPair([source,outer]),format=outer===null?'v1':JSON.parse(outer).kind==='lifesim-city-save'?'city':'native-bound';
  return {format,root,layout:registry.snapshotIndependentHousehold(root)};
 }
 return Object.freeze({readPair,readStoredPair,currentWriteKey,topology:top});
}
