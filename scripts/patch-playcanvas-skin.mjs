/** PlayCanvas 2.24.1 MIT distribution: GLB multi-primitive skin refcount fix.
 * The first render.rootBone setter already creates missing sibling skins.
 * Skip duplicate acquisition on later primitives. Preserve stock release.
 * This intentionally derives the published vendor bundle, never the source
 * package or pinned CAS release archive. Fail closed on any version/byte drift.
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const path=process.argv[2];assert.ok(path,'bundle path required');
assert.equal(JSON.parse(readFileSync('node_modules/playcanvas/package.json','utf8')).version,'2.24.1');
const original=readFileSync(path,'utf8'),hash=s=>createHash('sha256').update(s).digest('hex');
assert.equal(hash(original),'d250b142cf1dfae5e114b5762e1484381df8c4a90c2227507f22712382b927ef','unmodified pinned distribution');
const anchor='data2.meshInstance.skinInstance = SkinInstanceCache.createCachedSkinInstance(data2.meshInstance.mesh.skin, data2.rootBone, data2.entity);\n\t\t\tdata2.meshInstance.node.render.rootBone = data2.rootBone;';
const replacement='if (!data2.meshInstance.skinInstance) { data2.meshInstance.skinInstance = SkinInstanceCache.createCachedSkinInstance(data2.meshInstance.mesh.skin, data2.rootBone, data2.entity); } data2.meshInstance.node.render.rootBone = data2.rootBone;';
assert.equal(original.split(anchor).length,2,'unique audited ownership anchor');
const fixed=original.replace(anchor,replacement);
assert.equal(hash(fixed),'93350c8b02595872b6efc975185ceb4544e890122a2169b5f423fe51b9c80994','exact audited derivative');
writeFileSync(path,fixed);
console.log('PLAYCANVAS_SKIN_PATCH',JSON.stringify({version:'2.24.1',before:hash(original),after:hash(fixed)}));
