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
// Match the actual bundled loop irrespective of indentation / bundler spacing.
// Preserve exact object/member names, matching receiver and the following
// rootBone assignment; never broaden to unrelated cache acquisitions.
const needle=/\b([A-Za-z_$][\w$]*)\.meshInstance\.skinInstance\s*=\s*SkinInstanceCache\.createCachedSkinInstance\(\s*\1\.meshInstance\.mesh\.skin\s*,\s*\1\.rootBone\s*,\s*\1\.entity\s*\)\s*;?\s*\1\.meshInstance\.node\.render\.rootBone\s*=\s*\1\.rootBone\s*;?/g;
const found=[...original.matchAll(needle)];
if(found.length!==1){
 const lines=original.split('\n');
 const candidates=lines.flatMap((line,i)=>line.includes('skinnedMeshInstances.forEach')||line.includes('createCachedSkinInstance(data.meshInstance')?[i]:[]);
 console.error('PLAYCANVAS_SKIN_ANCHOR_EVIDENCE',JSON.stringify({version:pkg.version,count:found.length,candidates:candidates.map(i=>({line:i+1,source:lines.slice(Math.max(0,i-2),i+5).join('\n').slice(0,2000)})),auditLine104076:lines.slice(104072,104083).join('\n').slice(0,3000)}));
}
assert.equal(found.length,1,'pinned GLB ownership anchor changed');
const match=found[0],receiver=match[1];
const split=match[0].indexOf(receiver+'.meshInstance.node.render.rootBone');
assert.ok(split>0,'pinned second statement');
const acquire=match[0].slice(0,split).trim().replace(/;?$/,';');
const root=match[0].slice(split).trim();
const replacement='if (!'+receiver+'.meshInstance.skinInstance) { '+acquire+' } '+root;
const fixed=original.slice(0,match.index)+replacement+original.slice(match.index+match[0].length);
console.log('PLAYCANVAS_SKIN_ANCHOR',JSON.stringify({original:match[0],replacement}));
assert.notEqual(fixed,original);
writeFileSync(path,fixed);
const hash=s=>createHash('sha256').update(s).digest('hex');
console.log('PLAYCANVAS_SKIN_PATCH',JSON.stringify({version:pkg.version,before:hash(original),after:hash(fixed)}));
