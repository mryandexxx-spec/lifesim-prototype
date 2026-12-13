import assert from 'node:assert/strict';
import {SAVE_KEY} from '../src/simulation.js';
import {createLegacyLocalOwnerTopology} from '../src/city/live-owner-read.js';
import {createNeighborhoodTopology} from '../src/city/neighborhood-content.js';
import {parseCityEnvelope,readCitySourceFence} from '../src/city/persisted-state.js';
import {openIndependentStorageSession} from '../src/independent-migration-stage.js';

// On a normal reload the original v1 bytes may become the immutable
// source fence. Read the actual committed owner, including a city upgrade.
export async function savedHousehold(page){
 const bound=SAVE_KEY+'.population-v1';
 const [source,outer]=await page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),[SAVE_KEY,bound]);
 return decodeSavedHousehold(source,outer);
}
export function decodeSavedHousehold(source,outer){
 const bound=SAVE_KEY+'.population-v1';
 if(outer===null)return JSON.parse(source);
 const header=JSON.parse(outer);
 if(header.kind==='lifesim-city-save'){
  const top=header.schema===2?createNeighborhoodTopology():createLegacyLocalOwnerTopology();
  const result=parseCityEnvelope(outer,top.catalog,top.mapping,undefined,top.spatial);
  assert.ok(result.ok,result.reason);
  const fence=readCitySourceFence(result.envelope);
  assert.ok(fence.ok);assert.equal(fence.source,source);
  return result.root;
 }
 const store=new Map([[SAVE_KEY,source],[bound,outer]]);
 const result=openIndependentStorageSession({getItem:k=>store.get(k)??null,setItem:()=>assert.fail('read only')},SAVE_KEY,bound);
 assert.equal(result.status,'ready',result.reason);
 return result.root;
}
