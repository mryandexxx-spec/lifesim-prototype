// Match the native LOT-B0 entry order; compare actual native exports, not a copied formula.
import '../src/household.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {BUILD_LOT,BUILD_STEP} from '../src/construction.js';
import {outdoorCellAt,outdoorCellCenter,OUTDOOR_GRID_WIDTH,OUTDOOR_GRID_HEIGHT} from '../src/lot-surface.js';
import {createCityCatalog,resolveLegacyLot,lotCellAt,lotCellCenter} from '../src/city/catalog.js';
const bytes=readFileSync(new URL('./fixtures/world-02-b0.json',import.meta.url));
assert.equal(createHash('sha256').update(bytes).digest('hex'),'dfcf7d7d49b0a35658b8a2e632f2d539aa1fb14ede71f653ccb012f66df539ce');
const raw=()=>JSON.parse(bytes),ok=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r;},make=(r=raw())=>ok(createCityCatalog(r)).catalog;
test('starter grid: every native center and boundary samples',()=>{
 const c=make(),l=ok(resolveLegacyLot(c,1)).lot;
 assert.deepEqual(l.bounds,BUILD_LOT);assert.equal(l.step,BUILD_STEP);
 assert.equal(l.grid.width,OUTDOOR_GRID_WIDTH);assert.equal(l.grid.height,OUTDOOR_GRID_HEIGHT);
 for(let i=0;i<3072;i++){const p=outdoorCellCenter(i);assert.deepEqual(lotCellCenter(c,l.id,i),p);assert.equal(lotCellAt(c,l.id,p.x,p.z),outdoorCellAt(p.x,p.z));assert.equal(lotCellAt(c,l.id,p.x,p.z),i);}
 for(const x of [-9.00001,-9,-8.5,0,22.99999,23,23.00001,NaN])for(const z of [-12.00001,-12,-11.5,0,11.99999,12,12.00001,Infinity])assert.equal(lotCellAt(c,l.id,x,z),outdoorCellAt(x,z));
 for(const i of [-1,3072,1.5,NaN])assert.equal(lotCellCenter(c,l.id,i),outdoorCellCenter(i));
 assert.equal(resolveLegacyLot(c,2).reason,'unknown-legacy-mapping');
});

