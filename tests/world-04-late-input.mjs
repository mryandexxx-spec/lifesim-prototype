import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync,renameSync} from 'node:fs';
import {citySocialLineageFixture,ok,topology} from './world-04-social-lineage-fixture.mjs';
import {parseCity3Envelope} from '../src/city/city3-envelope.js';
import {BOUND_KEY} from './world-02-c-storage-fixture.mjs';

test('WORLD-04 late clock input construction and cold storage equality',async t=>{
 const path=process.env.WORLD_BANK_REPORT;
 const r={options:{originCounter:100,startMinutes:1439.9},ids:[],calls:[],milestones:[]};
 function mark(update){
  Object.assign(r,update);r.milestones.push({cas:r.ids.length,writes:r.calls.length,ms:performance.now()});
  if(path){writeFileSync(path+'.tmp',JSON.stringify(r));renameSync(path+'.tmp',path);}
 }
 let f;
 try{
  mark({stage:'construction'});
  f=await citySocialLineageFixture(t,r.options,mark);
  const {source,selected,predecessor,cityState:state,layouts,owners,ids,preparationStorage}=f;
  mark({stage:'cold',packet:{options:r.options,source,selected,predecessor,state,layouts,owners,ids,preparationStorage}});
  assert.equal(ids.length,5);assert.deepEqual(ids,r.ids);
  assert.equal(r.calls.length,7);assert.deepEqual(r.calls,preparationStorage.calls);
  assert.ok(r.calls.every(x=>x.key===BOUND_KEY));assert.equal(preparationStorage.sourceWrites,0);
  assert.equal(r.calls[1].value,selected);assert.equal(r.calls[6].value,predecessor);
  assert.equal(JSON.parse(source).minutes,1439.9);assert.equal(JSON.parse(source).socialGraph.nextSeq,1);
  assert.equal(state.systems.socialGraph.nextSeq,100);
  for(const l of Object.values(layouts))assert.equal(l.clock.minutes,1439.9);
  const cold=ok(parseCity3Envelope(predecessor,topology));mark({cold});
  assert.equal(cold.envelope.recovery.bytes,selected);assert.equal(cold.source,source);
  assert.deepEqual(cold.envelope.state,state);assert.deepEqual(cold.layouts,layouts);
  f.unchanged();mark({finalPair:f.storage.pair(),boundWrites:f.storage.boundWrites(),sourceWrites:f.storage.sourceWrites()});
  assert.equal(f.session.retire(),true);f=null;
  mark({retired:true,result:'LATE_INPUT_ONLY'});
 }catch(e){mark({failure:e.stack});throw e;}
 finally{if(f)f.session.retire();}
});
