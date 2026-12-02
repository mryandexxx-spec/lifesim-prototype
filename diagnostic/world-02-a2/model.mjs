import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import Ajv from 'ajv';
import fc from 'fast-check';
import {recordFinanceChange} from '../../src/finance-ledger.js';
const seed=2202,runs=300;
const print=(kind,details)=>console.log(JSON.stringify({kind,...details}));
const hash=s=>createHash('sha256').update(s).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
const id={type:'string',pattern:'^[a-z][a-z0-9-]{0,39}$'};
const row=(properties)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const schema=row({schema:{const:1},districts:{type:'array',minItems:1,items:row({id})},lots:{type:'array',minItems:1,items:row({id,districtId:id})}});
const validate=new Ajv({strict:true,allErrors:true}).compile(schema);
const validId=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,39}$/.test(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const ref=x=>exact(x,['schema','districts','lots'])&&x.schema===1&&Array.isArray(x.districts)&&x.districts.length>0&&x.districts.every(d=>exact(d,['id'])&&validId(d.id))&&Array.isArray(x.lots)&&x.lots.length>0&&x.lots.every(l=>exact(l,['id','districtId'])&&validId(l.id)&&validId(l.districtId));
const semantic=x=>new Set(x.districts.map(d=>d.id)).size===x.districts.length&&new Set(x.lots.map(l=>l.id)).size===x.lots.length&&x.lots.every(l=>x.districts.some(d=>d.id===l.districtId));
const fixture={schema:1,districts:[{id:'d-z'},{id:'d-a'}],lots:[{id:'lot-z',districtId:'d-z'},{id:'lot-a',districtId:'d-a'}]};
print('catalog-fixture',{sha256:hash(JSON.stringify(fixture)),schemaSHA256:hash(JSON.stringify(schema))});
assert.ok(validate(fixture)&&semantic(fixture));
const held=copy(fixture);held.districts.push({id:'d-third'});held.lots.unshift({id:'lot-third',districtId:'d-third'});assert.ok(validate(held)&&semantic(held));
const bads=[{...fixture,schema:2},{...fixture,extra:true},{...fixture,districts:[{id:42}]},{...fixture,lots:[{id:'lot-z'}]},{...fixture,lots:[{id:'lot-z',districtId:'d-z',wallet:42}]}];
for(const x of bads)assert.equal(validate(x),false);
const dangling=copy(fixture);dangling.lots[0].districtId='d-missing';assert.ok(validate(dangling));assert.equal(semantic(dangling),false);
const duplicate=copy(fixture);duplicate.lots.push(copy(duplicate.lots[0]));assert.ok(validate(duplicate));assert.equal(semantic(duplicate),false);
const idArb=fc.oneof(fc.constantFrom('d-a','d-z','lot-z','lot-a'),fc.string({maxLength:45}),fc.integer());
const districtArb=fc.record({id:idArb}),lotArb=fc.record({id:idArb,districtId:idArb});
const catalogArb=fc.oneof(fc.jsonValue(),fc.constant(fixture),fc.constant(held),fc.record({schema:fc.integer({min:0,max:2}),districts:fc.array(districtArb,{maxLength:4}),lots:fc.array(lotArb,{maxLength:4})}));
fc.assert(fc.property(catalogArb,x=>assert.equal(validate(x),ref(x))),{seed,numRuns:runs});
print('ajv',{runs,malformed:bads.length,heldOut:true,semanticNegatives:2,scope:'candidate shape only'});
function make(){return {shop:{schema:1,credits:5000,nextId:1},financialHistory:{schema:1,nextId:1,entries:[]},minutes:0}}
const command=fc.record({hh:fc.integer({min:0,max:1}),delta:fc.integer({min:-50,max:50})});
let total=0;
fc.assert(fc.property(fc.array(command,{minLength:1,maxLength:40}),commands=>{
 const ctx=[make(),make()],balances=[5000,5000],seq=[1,1],receipts=new Set();
 for(const {hh,delta} of commands){
  const other=1-hh,previous=copy(ctx[other]);
  const r=recordFinanceChange(ctx[hh],{...ctx[hh].shop,credits:ctx[hh].shop.credits+delta},{kind:delta<0?'purchase':'sale',sourceId:'diagnostic'});
  assert.ok(r.ok,r.reason);ctx[hh].shop=r.shop;ctx[hh].financialHistory=r.financialHistory;balances[hh]+=delta;
  if(delta!==0){assert.equal(r.entry.id,'fin-'+seq[hh]++);const key=JSON.stringify([hh,r.entry.id]);assert.ok(!receipts.has(key));receipts.add(key);}
  assert.deepEqual(ctx[other],previous);assert.deepEqual(ctx.map(x=>x.shop.credits),balances);
  assert.deepEqual(ctx.map(x=>x.financialHistory.nextId),seq);total++;
 }
}),{seed,numRuns:runs});
const alias=make(),prior=copy(alias);const aliased=[alias,alias];const a=recordFinanceChange(aliased[0],{...alias.shop,credits:4999},{kind:'purchase',sourceId:'diagnostic',receiptId:'same'});assert.ok(a.ok);Object.assign(alias,{shop:a.shop,financialHistory:a.financialHistory});assert.notDeepEqual(aliased[1],prior);
assert.equal(recordFinanceChange(alias,{...alias.shop,credits:4998},{kind:'purchase',sourceId:'diagnostic',receiptId:'same'}).reason,'duplicate-transaction');
print('fast-check',{runs,commands:total,seed,aliasNegative:true,duplicateNegative:true,scope:'native finance commands on isolated contexts'});
