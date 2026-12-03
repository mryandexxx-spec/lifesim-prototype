/** Pinned PlayCanvas 2.24.1 GLB skin reference-count repair candidate.
 * MIT engine source: src/framework/parsers/glb-container-resource.js.
 * rootBone's setter already fills ALL missing mesh skins in a render
 * component. The following iteration must not acquire that same skin again.
 * Exact source anchor + version check; never silently patch another engine.
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const path=process.argv[2];
assert.ok(path,'usage: node scripts/patch-playcanvas-skin.mjs <bundle>');
const pkg=JSON.parse(readFileSync('node_modules/playcanvas/package.json','utf8'));
assert.equal(pkg.version,'2.24.1');
const original=readFileSync(path,'utf8');
const needle=/^([ \t]*)data\.meshInstance\.skinInstance = SkinInstanceCache\.createCachedSkinInstance\(data\.meshInstance\.mesh\.skin, data\.rootBone, data\.entity\);\r?\n([ \t]*)data\.meshInstance\.node\.render\.rootBone = data\.rootBone;/gm;
const found=[...original.matchAll(needle)];
assert.equal(found.length,1,'pinned GLB ownership anchor changed');
const fixed=original.replace(needle,(_,a,b)=>a+'if (!data.meshInstance.skinInstance) {\n'+a+'    data.meshInstance.skinInstance = SkinInstanceCache.createCachedSkinInstance(data.meshInstance.mesh.skin, data.rootBone, data.entity);\n'+a+'}\n'+b+'data.meshInstance.node.render.rootBone = data.rootBone;');
assert.notEqual(fixed,original);
writeFileSync(path,fixed);
const hash=s=>createHash('sha256').update(s).digest('hex');
console.log('PLAYCANVAS_SKIN_PATCH',JSON.stringify({version:pkg.version,before:hash(original),after:hash(fixed)}));
